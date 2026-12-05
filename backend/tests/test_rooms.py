import time

from sqlalchemy import select

from app.models import UserSession


def headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def register(client, username: str, email: str | None = None) -> str:
    response = client.post(
        "/api/v1/auth/register",
        json={
            "username": username,
            "email": email or f"{username}@example.com",
            "password": "StrongPass123",
            "password_confirm": "StrongPass123",
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["access_token"]


def create_room(client, token: str, **overrides) -> dict:
    payload = {
        "title": "Алгоритмы и структуры данных",
        "description": "Готовимся к олимпиаде",
        "category": "programming",
        "visibility": "public",
        "max_members": 10,
    }
    payload.update(overrides)
    response = client.post("/api/v1/rooms", headers=headers(token), json=payload)
    assert response.status_code == 201, response.text
    return response.json()


def receive_until(websocket, message_type: str, limit: int = 8) -> dict:
    for _ in range(limit):
        message = websocket.receive_json()
        if message.get("type") == message_type:
            return message
    raise AssertionError(f"Сообщение {message_type} не получено")


def test_create_room_sets_owner_and_default_timer(client, registered_user):
    token = registered_user["token"]
    room = create_room(client, token)

    assert room["my_role"] == "owner"
    assert room["owner_id"] == room["members"][0]["user_id"]
    assert len(room["members"]) == 1
    assert room["timer"]["mode"] == "work"
    assert room["timer"]["remaining_seconds"] == 25 * 60
    assert room["timer"]["is_running"] is False
    assert room["visibility"] == "public"
    assert room["invite_code"] is None


def test_private_room_requires_invite_code(client, registered_user):
    owner_token = registered_user["token"]
    outsider_token = register(client, "outsider")
    room = create_room(client, owner_token, visibility="private", title="Закрытая комната")
    assert room["invite_code"]

    listed = client.get("/api/v1/rooms", headers=headers(outsider_token)).json()
    assert all(item["id"] != room["id"] for item in listed)

    denied = client.get(f"/api/v1/rooms/{room['id']}", headers=headers(outsider_token))
    assert denied.status_code == 403

    wrong = client.post(
        f"/api/v1/rooms/{room['id']}/join",
        headers=headers(outsider_token),
        json={"invite_code": "wrong-code"},
    )
    assert wrong.status_code == 403

    joined = client.post(
        f"/api/v1/rooms/{room['id']}/join",
        headers=headers(outsider_token),
        json={"invite_code": room["invite_code"]},
    )
    assert joined.status_code == 200
    assert joined.json()["my_role"] == "member"


def test_room_member_cannot_edit_or_delete(client, registered_user):
    owner_token = registered_user["token"]
    member_token = register(client, "member_one")
    room = create_room(client, owner_token)
    client.post(
        f"/api/v1/rooms/{room['id']}/join", headers=headers(member_token), json={}
    )

    patch = client.patch(
        f"/api/v1/rooms/{room['id']}",
        headers=headers(member_token),
        json={"title": "Взлом"},
    )
    assert patch.status_code == 403

    delete = client.delete(f"/api/v1/rooms/{room['id']}", headers=headers(member_token))
    assert delete.status_code == 403

    owner_patch = client.patch(
        f"/api/v1/rooms/{room['id']}",
        headers=headers(owner_token),
        json={"title": "Обновлённая комната"},
    )
    assert owner_patch.status_code == 200
    assert owner_patch.json()["title"] == "Обновлённая комната"


def test_room_max_members(client, registered_user):
    owner_token = registered_user["token"]
    room = create_room(client, owner_token, max_members=2)
    second = register(client, "second_user")
    third = register(client, "third_user")

    assert client.post(
        f"/api/v1/rooms/{room['id']}/join", headers=headers(second), json={}
    ).status_code == 200
    full = client.post(
        f"/api/v1/rooms/{room['id']}/join", headers=headers(third), json={}
    )
    assert full.status_code == 409


def test_leave_rules(client, registered_user):
    owner_token = registered_user["token"]
    member_token = register(client, "leaver")
    room = create_room(client, owner_token)
    client.post(f"/api/v1/rooms/{room['id']}/join", headers=headers(member_token), json={})

    owner_leave = client.post(
        f"/api/v1/rooms/{room['id']}/leave", headers=headers(owner_token)
    )
    assert owner_leave.status_code == 400

    member_leave = client.post(
        f"/api/v1/rooms/{room['id']}/leave", headers=headers(member_token)
    )
    assert member_leave.status_code == 204


def test_join_by_code(client, registered_user):
    owner_token = registered_user["token"]
    room = create_room(client, owner_token, visibility="private", title="По коду")
    outsider = register(client, "code_joiner")

    joined = client.post(
        "/api/v1/rooms/join-by-code",
        headers=headers(outsider),
        json={"invite_code": room["invite_code"]},
    )
    assert joined.status_code == 200
    assert joined.json()["my_role"] == "member"

    unknown = client.post(
        "/api/v1/rooms/join-by-code",
        headers=headers(outsider),
        json={"invite_code": "does-not-exist"},
    )
    assert unknown.status_code == 404


def test_websocket_snapshot_presence_and_timer(client, registered_user):
    owner_token = registered_user["token"]
    member_token = register(client, "ws_member")
    room = create_room(client, owner_token)
    client.post(f"/api/v1/rooms/{room['id']}/join", headers=headers(member_token), json={})

    path = f"/api/v1/ws/rooms/{room['id']}"
    with client.websocket_connect(
        path, subprotocols=["studyspace.v1", owner_token]
    ) as owner_ws:
        snapshot = owner_ws.receive_json()
        assert snapshot["type"] == "snapshot"
        assert snapshot["my_role"] == "owner"
        assert snapshot["timer"]["mode"] == "work"
        assert receive_until(owner_ws, "members")["members"][0]["role"] == "owner"

        with client.websocket_connect(
            path, subprotocols=["studyspace.v1", member_token]
        ) as member_ws:
            member_snapshot = member_ws.receive_json()
            assert member_snapshot["type"] == "snapshot"
            assert member_snapshot["my_role"] == "member"

            members = receive_until(owner_ws, "members")
            assert len(members["members"]) == 2

            owner_ws.send_json({"type": "timer", "action": "start"})
            owner_timer = receive_until(owner_ws, "timer", limit=10)
            assert owner_timer["timer"]["is_running"] is True

            member_timer = receive_until(member_ws, "timer", limit=10)
            assert member_timer["timer"]["is_running"] is True

            member_ws.send_json({"type": "timer", "action": "pause"})
            error = receive_until(member_ws, "error")
            assert "владелец" in error["message"]


def test_websocket_session_tracking(client, registered_user, db):
    token = registered_user["token"]
    room = create_room(client, token)
    path = f"/api/v1/ws/rooms/{room['id']}"

    with client.websocket_connect(path, subprotocols=["studyspace.v1", token]) as ws:
        assert ws.receive_json()["type"] == "snapshot"
        receive_until(ws, "members")

    time.sleep(0.3)
    sessions = []
    deadline = time.time() + 3
    while time.time() < deadline:
        db.expire_all()
        sessions = db.scalars(
            select(UserSession).where(UserSession.room_id == room["id"])
        ).all()
        if sessions and sessions[0].ended_at is not None:
            break
        time.sleep(0.1)
    assert len(sessions) == 1
    assert sessions[0].ended_at is not None
    assert sessions[0].duration_seconds is not None
    assert sessions[0].duration_seconds >= 0
