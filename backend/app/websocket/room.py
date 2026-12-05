import asyncio
from collections import Counter, defaultdict
from datetime import UTC, datetime

import jwt
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.core.db import SessionLocal
from app.core.security import decode_access_token
from app.models import Room, User
from app.services import pomodoro
from app.services import rooms as room_service

router = APIRouter()

VALID_STATUSES = {"studying", "break", "away"}


class RoomHub:
    def __init__(self) -> None:
        self._connections: dict[int, set[WebSocket]] = defaultdict(set)
        self._user_connections: dict[int, Counter[int]] = defaultdict(Counter)
        self._tickers: dict[int, asyncio.Task] = {}

    def has_connections(self, room_id: int) -> bool:
        return bool(self._connections.get(room_id))

    def online_user_ids(self, room_id: int) -> set[int]:
        counter = self._user_connections.get(room_id)
        if not counter:
            return set()
        return {user_id for user_id in list(counter.keys()) if counter.get(user_id, 0) > 0}

    async def connect(self, websocket: WebSocket, room_id: int, user_id: int) -> None:
        self._connections[room_id].add(websocket)
        counter = self._user_connections[room_id]
        counter[user_id] += 1
        first_connection = counter[user_id] == 1
        ticker = self._tickers.get(room_id)
        if ticker is None or ticker.done():
            self._tickers[room_id] = asyncio.create_task(self._tick_room(room_id))
        if first_connection:
            with SessionLocal() as db:
                room_service.start_member_session(db, room_id, user_id)

    def disconnect(self, websocket: WebSocket, room_id: int, user_id: int) -> None:
        """Синхронно, чтобы гарантированно закрыть сессию даже при отмене задачи."""
        connections = self._connections.get(room_id)
        if connections is not None:
            connections.discard(websocket)
        counter = self._user_connections.get(room_id)
        last_connection = False
        if counter is not None:
            if counter[user_id] > 0:
                counter[user_id] -= 1
            last_connection = counter[user_id] == 0
            if last_connection:
                counter.pop(user_id, None)

        if not connections:
            self._connections.pop(room_id, None)
            self._user_connections.pop(room_id, None)
            ticker = self._tickers.pop(room_id, None)
            if ticker is not None:
                ticker.cancel()

        if last_connection:
            with SessionLocal() as db:
                room_service.end_member_sessions(db, room_id, user_id)

    async def broadcast(self, room_id: int, payload: dict) -> None:
        for websocket in list(self._connections.get(room_id, set())):
            try:
                await websocket.send_json(payload)
            except Exception:
                # Мёртвое соединение будет удалено своим обработчиком.
                continue

    async def _tick_room(self, room_id: int) -> None:
        try:
            while True:
                await asyncio.sleep(1)
                if not self._connections.get(room_id):
                    break
                changed = await asyncio.to_thread(self._sync_timer, room_id)
                if changed:
                    payload = await asyncio.to_thread(_timer_payload, room_id)
                    if payload is not None:
                        await self.broadcast(room_id, payload)
        except asyncio.CancelledError:
            raise
        finally:
            self._tickers.pop(room_id, None)

    @staticmethod
    def _sync_timer(room_id: int) -> bool:
        with SessionLocal() as db:
            timer = room_service.get_or_create_timer(db, room_id)
            changed = pomodoro.tick(timer, room_service.utcnow())
            if changed:
                db.commit()
            return changed


hub = RoomHub()


def _timer_payload(room_id: int) -> dict | None:
    with SessionLocal() as db:
        timer = room_service.get_or_create_timer(db, room_id)
        return {
            "type": "timer",
            "timer": room_service.timer_read(timer).model_dump(mode="json"),
        }


def _members_payload(room_id: int, online_ids: set[int]) -> dict:
    with SessionLocal() as db:
        members = room_service.members_list(db, room_id)
        for member in members:
            member.online = member.user_id in online_ids
        return {
            "type": "members",
            "members": [member.model_dump(mode="json") for member in members],
        }


def _snapshot_payload(room_id: int, user_id: int, online_ids: set[int]) -> dict | None:
    with SessionLocal() as db:
        room = db.get(Room, room_id)
        if room is None:
            return None
        membership = room_service.get_membership(db, room_id, user_id)
        if membership is None:
            return None
        owner = db.get(User, room.owner_id)
        detail = room_service.room_detail(
            db, room, membership, owner.username if owner else "unknown"
        )
        for member in detail.members:
            member.online = member.user_id in online_ids
        return {"type": "snapshot", **detail.model_dump(mode="json")}


def _update_status(room_id: int, user_id: int, status: str) -> bool:
    with SessionLocal() as db:
        membership = room_service.get_membership(db, room_id, user_id)
        if membership is None:
            return False
        membership.status = status
        db.commit()
        return True


def _control_timer(room_id: int, user_id: int, data: dict) -> str | None:
    with SessionLocal() as db:
        membership = room_service.get_membership(db, room_id, user_id)
        if membership is None or membership.role not in room_service.MANAGER_ROLES:
            return "Управлять таймером может только владелец или модератор"

        timer = room_service.get_or_create_timer(db, room_id)
        now = room_service.utcnow()
        action = data.get("action")

        if action == "start":
            pomodoro.start(timer, now)
        elif action == "pause":
            pomodoro.pause(timer, now)
        elif action == "reset":
            pomodoro.reset(timer)
        elif action == "set_mode":
            mode = data.get("mode")
            if mode not in pomodoro.DEFAULT_DURATIONS:
                return "Неизвестный режим таймера"
            pomodoro.set_mode(timer, mode)
        elif action == "configure":
            values = []
            for key in ("work_seconds", "break_seconds", "long_break_seconds"):
                raw = data.get(key)
                if raw is None:
                    values.append(None)
                    continue
                try:
                    seconds = int(raw)
                except (TypeError, ValueError):
                    return "Некорректная длительность интервала"
                if not 60 <= seconds <= pomodoro.MAX_CONFIGURED_SECONDS:
                    return "Длительность должна быть от 1 минуты до 4 часов"
                values.append(seconds)
            pomodoro.configure(timer, *values)
        else:
            return "Неизвестное действие с таймером"

        pomodoro.tick(timer, now)
        db.commit()
        return None


def _extract_token(websocket: WebSocket) -> str | None:
    header = websocket.headers.get("sec-websocket-protocol", "")
    protocols = [part.strip() for part in header.split(",") if part.strip()]
    if len(protocols) >= 2 and protocols[0] == "studyspace.v1":
        return protocols[1]
    return None


@router.websocket("/ws/rooms/{room_id}")
async def room_websocket(websocket: WebSocket, room_id: int) -> None:
    token = _extract_token(websocket)
    if not token:
        await websocket.close(code=4401, reason="Не передан токен")
        return

    try:
        user_id = decode_access_token(token)
    except jwt.PyJWTError:
        await websocket.close(code=4401, reason="Недействительный токен")
        return

    with SessionLocal() as db:
        user = db.get(User, user_id)
        if user is None:
            await websocket.close(code=4401, reason="Пользователь не найден")
            return
        if room_service.get_membership(db, room_id, user_id) is None:
            await websocket.close(code=4403, reason="Вы не участник комнаты")
            return

    await websocket.accept(subprotocol="studyspace.v1")
    await hub.connect(websocket, room_id, user_id)

    try:
        snapshot = await asyncio.to_thread(
            _snapshot_payload, room_id, user_id, hub.online_user_ids(room_id)
        )
        if snapshot is not None:
            await websocket.send_json(snapshot)
        await hub.broadcast(
            room_id,
            await asyncio.to_thread(
                _members_payload, room_id, hub.online_user_ids(room_id)
            ),
        )

        while True:
            data = await websocket.receive_json()
            message_type = data.get("type")

            if message_type == "ping":
                await websocket.send_json(
                    {
                        "type": "pong",
                        "server_time": datetime.now(UTC).isoformat(),
                    }
                )
            elif message_type == "status":
                status = data.get("status")
                if status not in VALID_STATUSES:
                    await websocket.send_json(
                        {"type": "error", "message": "Неизвестный статус"}
                    )
                    continue
                updated = await asyncio.to_thread(
                    _update_status, room_id, user_id, status
                )
                if updated:
                    await hub.broadcast(
                        room_id,
                        await asyncio.to_thread(
                            _members_payload, room_id, hub.online_user_ids(room_id)
                        ),
                    )
            elif message_type == "timer":
                error = await asyncio.to_thread(
                    _control_timer, room_id, user_id, data
                )
                if error:
                    await websocket.send_json({"type": "error", "message": error})
                else:
                    payload = await asyncio.to_thread(_timer_payload, room_id)
                    if payload is not None:
                        await hub.broadcast(room_id, payload)
            else:
                await websocket.send_json(
                    {"type": "error", "message": "Неизвестный тип сообщения"}
                )
    except WebSocketDisconnect:
        pass
    finally:
        hub.disconnect(websocket, room_id, user_id)
        if hub.has_connections(room_id):
            await hub.broadcast(
                room_id,
                await asyncio.to_thread(
                    _members_payload, room_id, hub.online_user_ids(room_id)
                ),
            )
