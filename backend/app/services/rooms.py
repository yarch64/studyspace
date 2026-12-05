import hmac
import secrets
from datetime import UTC, datetime

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Room, RoomMember, RoomTimer, User, UserSession
from app.schemas.room import (
    MemberRead,
    RoomDetail,
    RoomListItem,
    TimerRead,
)
from app.services import pomodoro

MANAGER_ROLES = ("owner", "moderator")


def utcnow() -> datetime:
    return datetime.now(UTC)


def get_room(db: Session, room_id: int) -> Room:
    room = db.get(Room, room_id)
    if room is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Комната не найдена")
    return room


def get_membership(db: Session, room_id: int, user_id: int) -> RoomMember | None:
    return db.scalar(
        select(RoomMember).where(
            RoomMember.room_id == room_id, RoomMember.user_id == user_id
        )
    )


def ensure_can_view(room: Room, membership: RoomMember | None) -> None:
    if room.visibility == "private" and membership is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Это приватная комната. Нужен код приглашения.",
        )


def ensure_member(membership: RoomMember | None) -> RoomMember:
    if membership is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="Вы не участник комнаты"
        )
    return membership


def ensure_manager(membership: RoomMember | None) -> RoomMember:
    member = ensure_member(membership)
    if member.role not in MANAGER_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Управлять таймером может только владелец или модератор",
        )
    return member


def get_or_create_timer(db: Session, room_id: int) -> RoomTimer:
    timer = db.get(RoomTimer, room_id)
    if timer is None:
        timer = RoomTimer(
            room_id=room_id,
            mode="work",
            work_seconds=pomodoro.DEFAULT_WORK_SECONDS,
            break_seconds=pomodoro.DEFAULT_BREAK_SECONDS,
            long_break_seconds=pomodoro.DEFAULT_LONG_BREAK_SECONDS,
            duration_seconds=pomodoro.DEFAULT_WORK_SECONDS,
            remaining_seconds=pomodoro.DEFAULT_WORK_SECONDS,
            is_running=False,
        )
        db.add(timer)
        db.commit()
        db.refresh(timer)
    return timer


def timer_read(timer: RoomTimer, now: datetime | None = None) -> TimerRead:
    current = now or utcnow()
    return TimerRead(
        mode=timer.mode,
        duration_seconds=timer.duration_seconds,
        remaining_seconds=pomodoro.remaining(timer, current),
        is_running=timer.is_running,
        ends_at=timer.ends_at,
        completed_work_sessions=timer.completed_work_sessions,
        work_seconds=timer.work_seconds,
        break_seconds=timer.break_seconds,
        long_break_seconds=timer.long_break_seconds,
        server_time=current,
    )


def members_list(db: Session, room_id: int) -> list[MemberRead]:
    rows = db.execute(
        select(RoomMember, User)
        .join(User, User.id == RoomMember.user_id)
        .where(RoomMember.room_id == room_id)
        .order_by(RoomMember.joined_at)
    ).all()
    return [
        MemberRead(
            user_id=member.user_id,
            username=user.username,
            avatar_url=user.avatar_url,
            role=member.role,
            status=member.status,
            joined_at=member.joined_at,
        )
        for member, user in rows
    ]


def member_count(db: Session, room_id: int) -> int:
    return int(
        db.scalar(
            select(func.count()).select_from(RoomMember).where(RoomMember.room_id == room_id)
        )
        or 0
    )


def room_list_item(
    room: Room, owner_username: str, members_count: int, my_role: str | None
) -> RoomListItem:
    return RoomListItem(
        id=room.id,
        title=room.title,
        description=room.description,
        category=room.category,
        visibility=room.visibility,
        max_members=room.max_members,
        owner_id=room.owner_id,
        owner_username=owner_username,
        members_count=members_count,
        my_role=my_role,
        created_at=room.created_at,
    )


def room_detail(
    db: Session, room: Room, membership: RoomMember | None, owner_username: str
) -> RoomDetail:
    timer = get_or_create_timer(db, room.id)
    base = room_list_item(room, owner_username, member_count(db, room.id), membership.role if membership else None)
    return RoomDetail(
        **base.model_dump(),
        invite_code=room.invite_code if membership is not None else None,
        members=members_list(db, room.id),
        timer=timer_read(timer),
    )


def generate_invite_code(db: Session) -> str:
    while True:
        code = secrets.token_urlsafe(6)
        exists = db.scalar(select(Room.id).where(Room.invite_code == code))
        if exists is None:
            return code


def invite_code_matches(room: Room, code: str | None) -> bool:
    if not room.invite_code or not code:
        return False
    return hmac.compare_digest(room.invite_code, code.strip())


def start_member_session(db: Session, room_id: int, user_id: int) -> None:
    open_session = db.scalar(
        select(UserSession)
        .where(
            UserSession.room_id == room_id,
            UserSession.user_id == user_id,
            UserSession.ended_at.is_(None),
        )
        .order_by(UserSession.started_at.desc())
        .limit(1)
    )
    if open_session is None:
        db.add(UserSession(room_id=room_id, user_id=user_id, session_type="study"))
        db.commit()


def end_member_sessions(db: Session, room_id: int, user_id: int) -> None:
    now = utcnow()
    sessions = db.scalars(
        select(UserSession).where(
            UserSession.room_id == room_id,
            UserSession.user_id == user_id,
            UserSession.ended_at.is_(None),
        )
    ).all()
    for session in sessions:
        session.ended_at = now
        started = session.started_at
        if started.tzinfo is None:
            started = started.replace(tzinfo=UTC)
        session.duration_seconds = max(0, int((now - started).total_seconds()))
    if sessions:
        db.commit()
