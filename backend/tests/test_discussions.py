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


def create_discussion(client, token: str, **overrides) -> dict:
    payload = {
        "title": "ИИ в образовании",
        "description": "Спор о роли искусственного интеллекта",
        "main_question": "Нужно ли использовать ИИ в обучении?",
        "category": "other",
    }
    payload.update(overrides)
    response = client.post(
        "/api/v1/discussions", headers=headers(token), json=payload
    )
    assert response.status_code == 201, response.text
    return response.json()


def create_argument(client, token: str, discussion_id: int, **overrides) -> dict:
    payload = {
        "content": "ИИ помогает персонализировать обучение",
        "stance": "pro",
        "sources": [],
    }
    payload.update(overrides)
    response = client.post(
        f"/api/v1/discussions/{discussion_id}/arguments",
        headers=headers(token),
        json=payload,
    )
    assert response.status_code == 201, response.text
    return response.json()


def reply(client, token: str, argument_id: int, **overrides) -> dict:
    payload = {"content": "Контраргумент", "stance": "con", "sources": []}
    payload.update(overrides)
    response = client.post(
        f"/api/v1/arguments/{argument_id}/reply",
        headers=headers(token),
        json=payload,
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_create_list_and_filter_discussions(client, registered_user):
    token = registered_user["token"]
    discussion = create_discussion(client, token)
    assert discussion["author_username"] == registered_user["username"]
    assert discussion["arguments_count"] == 0
    assert discussion["votes_count"] == 0
    assert discussion["arguments"] == []

    create_discussion(
        client,
        token,
        title="Сортировки в Python",
        category="programming",
        main_question="Как устроены алгоритмы сортировки?",
        description="Разбираем quicksort и mergesort",
    )

    listed = client.get("/api/v1/discussions", headers=headers(token)).json()
    assert len(listed) == 2

    filtered = client.get(
        "/api/v1/discussions?category=programming", headers=headers(token)
    ).json()
    assert len(filtered) == 1
    assert filtered[0]["category"] == "programming"

    searched = client.get(
        "/api/v1/discussions?search=ИИ", headers=headers(token)
    ).json()
    assert len(searched) == 1
    assert searched[0]["id"] == discussion["id"]


def test_argument_tree_and_depth_limit(client, registered_user):
    token = registered_user["token"]
    discussion = create_discussion(client, token)
    root = create_argument(
        client,
        token,
        discussion["id"],
        sources=[{"url": "https://example.com/ai", "title": "Исследование"}],
    )
    assert root["depth"] == 0
    assert root["votes"] == 0
    assert root["my_vote"] is False
    assert len(root["sources"]) == 1

    child = reply(client, token, root["id"])
    assert child["depth"] == 1
    assert child["parent_id"] == root["id"]

    detail = client.get(
        f"/api/v1/discussions/{discussion['id']}", headers=headers(token)
    ).json()
    assert len(detail["arguments"]) == 1
    assert len(detail["arguments"][0]["replies"]) == 1
    assert detail["arguments"][0]["replies"][0]["content"] == "Контраргумент"

    parent = root
    for expected_depth in range(1, 6):
        parent = reply(
            client,
            token,
            parent["id"],
            content=f"Уровень {expected_depth}",
        )
        assert parent["depth"] == expected_depth

    too_deep = client.post(
        f"/api/v1/arguments/{parent['id']}/reply",
        headers=headers(token),
        json={"content": "Слишком глубоко", "stance": "neutral"},
    )
    assert too_deep.status_code == 400


def test_voting_rules(client, registered_user):
    owner_token = registered_user["token"]
    voter_token = register(client, "voter")
    discussion = create_discussion(client, owner_token)
    argument = create_argument(client, owner_token, discussion["id"])

    self_vote = client.post(
        f"/api/v1/arguments/{argument['id']}/vote", headers=headers(owner_token)
    )
    assert self_vote.status_code == 400

    voted = client.post(
        f"/api/v1/arguments/{argument['id']}/vote", headers=headers(voter_token)
    )
    assert voted.status_code == 201
    assert voted.json()["votes"] == 1
    assert voted.json()["my_vote"] is True

    duplicate = client.post(
        f"/api/v1/arguments/{argument['id']}/vote", headers=headers(voter_token)
    )
    assert duplicate.status_code == 409

    detail = client.get(
        f"/api/v1/discussions/{discussion['id']}", headers=headers(voter_token)
    ).json()
    node = detail["arguments"][0]
    assert node["votes"] == 1
    assert node["my_vote"] is True

    unvoted = client.delete(
        f"/api/v1/arguments/{argument['id']}/vote", headers=headers(voter_token)
    )
    assert unvoted.status_code == 204

    detail_after = client.get(
        f"/api/v1/discussions/{discussion['id']}", headers=headers(voter_token)
    ).json()
    assert detail_after["arguments"][0]["votes"] == 0
    assert detail_after["arguments"][0]["my_vote"] is False


def test_permissions_and_cascade_delete(client, registered_user):
    owner_token = registered_user["token"]
    other_token = register(client, "other_user")
    discussion = create_discussion(client, owner_token)

    patch_forbidden = client.patch(
        f"/api/v1/discussions/{discussion['id']}",
        headers=headers(other_token),
        json={"title": "Чужое изменение"},
    )
    assert patch_forbidden.status_code == 403

    delete_forbidden = client.delete(
        f"/api/v1/discussions/{discussion['id']}", headers=headers(other_token)
    )
    assert delete_forbidden.status_code == 403

    root = create_argument(client, owner_token, discussion["id"])
    foreign_reply = reply(client, other_token, root["id"])

    edit_foreign = client.patch(
        f"/api/v1/arguments/{foreign_reply['id']}",
        headers=headers(owner_token),
        json={"content": "Правка чужого аргумента"},
    )
    assert edit_foreign.status_code == 403

    edit_own = client.patch(
        f"/api/v1/arguments/{foreign_reply['id']}",
        headers=headers(other_token),
        json={"content": "Обновлённый контраргумент"},
    )
    assert edit_own.status_code == 200
    assert edit_own.json()["content"] == "Обновлённый контраргумент"

    reply(client, other_token, root["id"], content="Ещё один ответ")

    deleted = client.delete(
        f"/api/v1/arguments/{root['id']}", headers=headers(owner_token)
    )
    assert deleted.status_code == 204

    detail = client.get(
        f"/api/v1/discussions/{discussion['id']}", headers=headers(owner_token)
    ).json()
    assert detail["arguments"] == []
    assert detail["arguments_count"] == 0


def test_sorting_and_counts(client, registered_user):
    owner_token = registered_user["token"]
    voter_token = register(client, "sort_voter")
    discussion = create_discussion(client, owner_token)
    first = create_argument(
        client, owner_token, discussion["id"], content="Первый аргумент"
    )
    second = create_argument(
        client, owner_token, discussion["id"], content="Второй аргумент"
    )
    reply(client, owner_token, first["id"])
    client.post(
        f"/api/v1/arguments/{second['id']}/vote", headers=headers(voter_token)
    )

    popular = client.get(
        f"/api/v1/discussions/{discussion['id']}", headers=headers(owner_token)
    ).json()
    assert popular["arguments"][0]["id"] == second["id"]
    assert popular["arguments_count"] == 3
    assert popular["votes_count"] == 1

    by_replies = client.get(
        f"/api/v1/discussions/{discussion['id']}?sort=replies",
        headers=headers(owner_token),
    ).json()
    assert by_replies["arguments"][0]["id"] == first["id"]

    by_time = client.get(
        f"/api/v1/discussions/{discussion['id']}?sort=time",
        headers=headers(owner_token),
    ).json()
    assert by_time["arguments"][0]["id"] == first["id"]

    listed = client.get("/api/v1/discussions", headers=headers(owner_token)).json()
    target = next(item for item in listed if item["id"] == discussion["id"])
    assert target["arguments_count"] == 3
    assert target["votes_count"] == 1


def test_sources_endpoints(client, registered_user):
    token = registered_user["token"]
    discussion = create_discussion(client, token)
    argument = create_argument(client, token, discussion["id"], sources=[])

    added = client.post(
        f"/api/v1/arguments/{argument['id']}/sources",
        headers=headers(token),
        json={"url": "https://example.org/paper", "title": "Статья"},
    )
    assert added.status_code == 201
    assert added.json()["url"] == "https://example.org/paper"

    detail = client.get(
        f"/api/v1/discussions/{discussion['id']}", headers=headers(token)
    ).json()
    sources = detail["arguments"][0]["sources"]
    assert len(sources) == 1
    assert sources[0]["title"] == "Статья"

    removed = client.delete(
        f"/api/v1/arguments/{argument['id']}/sources/{sources[0]['id']}",
        headers=headers(token),
    )
    assert removed.status_code == 204
