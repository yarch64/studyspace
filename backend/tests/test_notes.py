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


def create_note(client, token: str, **overrides) -> dict:
    payload = {
        "title": "Динамическое программирование",
        "content": "<p>Разбираем задачи на графы и рекурсию</p>",
        "visibility": "private",
        "tags": ["алгоритмы", "ДП"],
    }
    payload.update(overrides)
    response = client.post("/api/v1/notes", headers=headers(token), json=payload)
    assert response.status_code == 201, response.text
    return response.json()


def test_create_note_with_tags(client, registered_user):
    token = registered_user["token"]
    note = create_note(client, token)

    assert note["title"] == "Динамическое программирование"
    assert note["content"].startswith("<p>")
    assert note["visibility"] == "private"
    assert note["tags"] == ["алгоритмы", "дп"]
    assert "графы" in note["excerpt"]
    assert note["author_username"] == registered_user["username"]
    assert note["published_at"] is None


def test_private_note_is_hidden_from_others(client, registered_user):
    owner_token = registered_user["token"]
    other_token = register(client, "other_reader")
    note = create_note(client, owner_token)

    denied = client.get(f"/api/v1/notes/{note['id']}", headers=headers(other_token))
    assert denied.status_code == 403

    own_list = client.get("/api/v1/notes", headers=headers(other_token)).json()
    assert all(item["id"] != note["id"] for item in own_list)


def test_publish_makes_note_public_and_read_only(client, registered_user):
    owner_token = registered_user["token"]
    reader_token = register(client, "public_reader")
    note = create_note(client, owner_token)

    published = client.post(
        f"/api/v1/notes/{note['id']}/publish", headers=headers(owner_token)
    )
    assert published.status_code == 200
    assert published.json()["visibility"] == "public"
    assert published.json()["published_at"] is not None

    readable = client.get(
        f"/api/v1/notes/{note['id']}", headers=headers(reader_token)
    )
    assert readable.status_code == 200
    assert readable.json()["content"] == note["content"]

    forbidden = client.patch(
        f"/api/v1/notes/{note['id']}",
        headers=headers(reader_token),
        json={"title": "Чужое изменение"},
    )
    assert forbidden.status_code == 403

    catalog = client.get("/api/v1/notes/public", headers=headers(reader_token)).json()
    assert any(item["id"] == note["id"] for item in catalog)


def test_update_replaces_tags_and_content(client, registered_user):
    token = registered_user["token"]
    note = create_note(client, token)

    response = client.patch(
        f"/api/v1/notes/{note['id']}",
        headers=headers(token),
        json={
            "title": "Обновлённая заметка",
            "content": "<p>Новое содержимое</p>",
            "tags": ["графы"],
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["title"] == "Обновлённая заметка"
    assert body["tags"] == ["графы"]
    assert "Новое содержимое" in body["content"]


def test_tags_endpoint_and_filter(client, registered_user):
    token = registered_user["token"]
    create_note(client, token, title="Первая", tags=["математика", "графы"])
    create_note(client, token, title="Вторая", tags=["графы"])

    tags = client.get("/api/v1/notes/tags", headers=headers(token)).json()
    by_name = {tag["name"]: tag["count"] for tag in tags}
    assert by_name["графы"] == 2
    assert by_name["математика"] == 1

    filtered = client.get(
        "/api/v1/notes?tag=графы", headers=headers(token)
    ).json()
    assert len(filtered) == 2

    searched = client.get(
        "/api/v1/notes?search=Вторая", headers=headers(token)
    ).json()
    assert len(searched) == 1


def test_note_links_and_graph(client, registered_user):
    token = registered_user["token"]
    source = create_note(client, token, title="Источник", tags=[])
    target = create_note(client, token, title="Цель", tags=[])

    connected = client.post(
        f"/api/v1/notes/{source['id']}/links",
        headers=headers(token),
        json={"target_note_id": target["id"]},
    )
    assert connected.status_code == 201
    assert connected.json()["id"] == target["id"]

    duplicate = client.post(
        f"/api/v1/notes/{source['id']}/links",
        headers=headers(token),
        json={"target_note_id": target["id"]},
    )
    assert duplicate.status_code == 409

    self_link = client.post(
        f"/api/v1/notes/{source['id']}/links",
        headers=headers(token),
        json={"target_note_id": source["id"]},
    )
    assert self_link.status_code == 400

    graph = client.get("/api/v1/notes/graph", headers=headers(token)).json()
    assert {node["id"] for node in graph["nodes"]} == {source["id"], target["id"]}
    assert graph["edges"] == [{"source": source["id"], "target": target["id"]}]

    links = client.get(
        f"/api/v1/notes/{source['id']}/links", headers=headers(token)
    ).json()
    assert len(links) == 1

    removed = client.delete(
        f"/api/v1/notes/{source['id']}/links/{target['id']}",
        headers=headers(token),
    )
    assert removed.status_code == 204
    graph_after = client.get("/api/v1/notes/graph", headers=headers(token)).json()
    assert graph_after["edges"] == []


def test_delete_note(client, registered_user):
    token = registered_user["token"]
    note = create_note(client, token)
    deleted = client.delete(f"/api/v1/notes/{note['id']}", headers=headers(token))
    assert deleted.status_code == 204
    missing = client.get(f"/api/v1/notes/{note['id']}", headers=headers(token))
    assert missing.status_code == 404


def test_dashboard_counts_notes_and_rooms(client, registered_user, db):
    token = registered_user["token"]
    create_note(client, token, title="Заметка 1", tags=[])
    create_note(client, token, title="Заметка 2", tags=[])

    room = client.post(
        "/api/v1/rooms",
        headers=headers(token),
        json={
            "title": "Комната для дашборда",
            "description": "",
            "category": "other",
            "visibility": "public",
            "max_members": 5,
        },
    )
    assert room.status_code == 201

    user_id = client.get(
        "/api/v1/users/me", headers=headers(token)
    ).json()["id"]
    now = datetime.now(UTC)
    db.add(
        UserSession(
            user_id=user_id,
            room_id=room.json()["id"],
            started_at=now,
            ended_at=now + timedelta(seconds=600),
            duration_seconds=600,
            session_type="study",
        )
    )
    db.commit()

    overview = client.get("/api/v1/dashboard/overview", headers=headers(token)).json()
    assert overview["stats"]["notes_count"] == 2
    assert overview["stats"]["rooms_count"] == 1
    assert len(overview["recent_notes"]) == 2
    assert overview["active_rooms"][0]["title"] == "Комната для дашборда"
