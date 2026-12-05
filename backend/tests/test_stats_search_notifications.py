from datetime import UTC, datetime, timedelta

from app.models import UserSession


def headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def register(client, username: str) -> str:
    response = client.post(
        "/api/v1/auth/register",
        json={
            "username": username,
            "email": f"{username}@example.com",
            "password": "StrongPass123",
            "password_confirm": "StrongPass123",
        },
    )
    assert response.status_code == 201, response.text
    return response.json()["access_token"]


def me(client, token: str) -> dict:
    response = client.get("/api/v1/users/me", headers=headers(token))
    assert response.status_code == 200
    return response.json()


def create_room(client, token: str, title: str, category: str = "programming") -> dict:
    response = client.post(
        "/api/v1/rooms",
        headers=headers(token),
        json={
            "title": title,
            "description": "Описание комнаты",
            "category": category,
            "visibility": "public",
            "max_members": 10,
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def create_note(client, token: str, title: str, content: str, visibility: str) -> dict:
    response = client.post(
        "/api/v1/notes",
        headers=headers(token),
        json={
            "title": title,
            "content": content,
            "visibility": visibility,
            "tags": [],
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def create_discussion(client, token: str, title: str, question: str) -> dict:
    response = client.post(
        "/api/v1/discussions",
        headers=headers(token),
        json={
            "title": title,
            "main_question": question,
            "description": "Описание",
            "category": "other",
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def create_argument(
    client, token: str, discussion_id: int, content: str, stance: str = "pro"
) -> dict:
    response = client.post(
        f"/api/v1/discussions/{discussion_id}/arguments",
        headers=headers(token),
        json={"content": content, "stance": stance, "sources": []},
    )
    assert response.status_code == 201, response.text
    return response.json()


def reply(client, token: str, argument_id: int, content: str) -> dict:
    response = client.post(
        f"/api/v1/arguments/{argument_id}/reply",
        headers=headers(token),
        json={"content": content, "stance": "neutral", "sources": []},
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_statistics_from_real_sessions(client, registered_user, db):
    token = registered_user["token"]
    user = me(client, token)
    programming = create_room(client, token, "Программирование", "programming")
    math_room = create_room(client, token, "Математика", "math")

    now = datetime.now(UTC)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    sessions = [
        (programming["id"], today_start + timedelta(hours=10), 1800),
        (math_room["id"], today_start - timedelta(days=1) + timedelta(hours=12), 3600),
        (programming["id"], today_start - timedelta(days=40), 1200),
    ]
    for room_id, started, duration in sessions:
        db.add(
            UserSession(
                user_id=user["id"],
                room_id=room_id,
                started_at=started,
                ended_at=started + timedelta(seconds=duration),
                duration_seconds=duration,
                session_type="study",
            )
        )
    db.commit()

    overview = client.get(
        "/api/v1/statistics/overview", headers=headers(token)
    ).json()
    assert overview["total_seconds"] == 6600
    assert overview["sessions_count"] == 3
    assert overview["average_seconds"] == 2200
    assert overview["today_seconds"] == 1800
    assert overview["week_seconds"] == 5400
    assert overview["month_seconds"] == 5400
    assert overview["sessions_week"] == 2
    assert overview["rooms_visited"] == 2
    assert overview["notes_count"] == 0

    activity = client.get(
        "/api/v1/statistics/activity?days=7", headers=headers(token)
    ).json()
    assert len(activity) == 7
    assert sum(point["seconds"] for point in activity) == 5400
    assert activity[-1]["seconds"] == 1800

    categories = client.get(
        "/api/v1/statistics/categories", headers=headers(token)
    ).json()
    totals = {item["category"]: item["seconds"] for item in categories}
    assert totals == {"programming": 3000, "math": 3600}

    history = client.get(
        "/api/v1/statistics/sessions", headers=headers(token)
    ).json()
    assert len(history) == 3
    assert history[0]["room_title"] == "Программирование"
    assert history[0]["duration_seconds"] == 1800

    dashboard = client.get(
        "/api/v1/dashboard/overview", headers=headers(token)
    ).json()
    assert dashboard["stats"]["study_minutes_week"] == 90
    assert dashboard["stats"]["sessions_week"] == 2
    assert sum(point["minutes"] for point in dashboard["activity"]) == 90

    other_token = register(client, "stats_other")
    other_overview = client.get(
        "/api/v1/statistics/overview", headers=headers(other_token)
    ).json()
    assert other_overview["total_seconds"] == 0
    assert other_overview["sessions_count"] == 0


def test_global_search(client, registered_user):
    token = registered_user["token"]
    public_note = create_note(
        client,
        token,
        "Квантовая запутанность",
        "<p>Квантовая механика описывает связь частиц</p>",
        "public",
    )
    private_note = create_note(
        client, token, "Квантовая тайна", "<p>Секретная заметка</p>", "private"
    )
    room = create_room(client, token, "Квантовая физика", "physics")
    discussion = create_discussion(
        client, token, "Квантовая механика", "Как работает квантовая запутанность?"
    )
    register(client, "quantum_user")

    result = client.get(
        "/api/v1/search?q=квантовая", headers=headers(token)
    ).json()
    note_ids = [item["id"] for item in result["notes"]]
    assert public_note["id"] in note_ids
    assert private_note["id"] not in note_ids
    assert any(item["id"] == room["id"] for item in result["rooms"])
    assert any(item["id"] == discussion["id"] for item in result["discussions"])

    users = client.get(
        "/api/v1/search?q=quant&type=users", headers=headers(token)
    ).json()
    assert any(item["username"] == "quantum_user" for item in users["users"])

    notes_only = client.get(
        "/api/v1/search?q=квантовая&type=notes", headers=headers(token)
    ).json()
    assert notes_only["rooms"] == []
    assert notes_only["discussions"] == []

    short = client.get("/api/v1/search?q=я", headers=headers(token))
    assert short.status_code == 422


def test_notifications_flow(client, registered_user):
    a_token = registered_user["token"]
    a_id = me(client, a_token)["id"]
    b_token = register(client, "bob")
    alice_token = register(client, "alice")
    alice_id = me(client, alice_token)["id"]

    discussion = create_discussion(client, a_token, "Спор", "Нужен ли ИИ?")
    root_b = create_argument(client, b_token, discussion["id"], "Аргумент Боба")
    create_argument(client, b_token, discussion["id"], "@alice посмотри аргумент", "neutral")
    reply(client, a_token, root_b["id"], "Ответ автора дискуссии")
    root_a = create_argument(client, a_token, discussion["id"], "Аргумент автора")
    client.post(
        f"/api/v1/arguments/{root_a['id']}/vote", headers=headers(b_token)
    )
    client.post(
        f"/api/v1/arguments/{root_b['id']}/vote", headers=headers(a_token)
    )

    a_count = client.get(
        "/api/v1/notifications/unread-count", headers=headers(a_token)
    ).json()
    assert a_count["count"] == 3

    a_list = client.get(
        "/api/v1/notifications?unread_only=true", headers=headers(a_token)
    ).json()
    types = [item["type"] for item in a_list]
    assert types.count("discussion_reply") == 2
    assert types.count("argument_vote") == 1

    b_list = client.get(
        "/api/v1/notifications", headers=headers(b_token)
    ).json()
    b_types = [item["type"] for item in b_list]
    assert "argument_reply" in b_types
    assert "argument_vote" in b_types

    alice_list = client.get(
        "/api/v1/notifications", headers=headers(alice_token)
    ).json()
    assert len(alice_list) == 1
    assert alice_list[0]["type"] == "mention"
    assert alice_list[0]["payload"]["actor_username"] == "bob"
    assert alice_list[0]["payload"]["discussion_id"] == discussion["id"]

    marked = client.post(
        "/api/v1/notifications/read",
        headers=headers(a_token),
        json={},
    )
    assert marked.status_code == 200
    assert marked.json()["updated"] == 3
    assert (
        client.get(
            "/api/v1/notifications/unread-count", headers=headers(a_token)
        ).json()["count"]
        == 0
    )

    # Действие в собственной дискуссии не создаёт уведомление автору.
    create_argument(client, a_token, discussion["id"], "Ещё один аргумент автора")
    assert (
        client.get(
            "/api/v1/notifications/unread-count", headers=headers(a_token)
        ).json()["count"]
        == 0
    )

    notification_id = a_list[0]["id"]
    deleted = client.delete(
        f"/api/v1/notifications/{notification_id}", headers=headers(a_token)
    )
    assert deleted.status_code == 204
    remaining = client.get(
        "/api/v1/notifications", headers=headers(a_token)
    ).json()
    assert len(remaining) == 2

    stranger_token = register(client, "stranger")
    assert (
        client.delete(
            f"/api/v1/notifications/{remaining[0]['id']}",
            headers=headers(stranger_token),
        ).status_code
        == 404
    )
    assert (
        client.get("/api/v1/notifications", headers=headers(stranger_token)).json()
        == []
    )
