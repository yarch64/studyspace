def auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_register_returns_tokens_and_user(client):
    response = client.post(
        "/api/v1/auth/register",
        json={
            "username": "student_one",
            "email": "Student@Example.com",
            "password": "StrongPass123",
            "password_confirm": "StrongPass123",
        },
    )
    assert response.status_code == 201
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"]
    assert body["user"]["username"] == "student_one"
    assert body["user"]["email"] == "student@example.com"
    assert "password" not in body["user"]


def test_register_rejects_duplicates(client, registered_user):
    response = client.post(
        "/api/v1/auth/register",
        json={
            "username": "tester",
            "email": "other@example.com",
            "password": "StrongPass123",
            "password_confirm": "StrongPass123",
        },
    )
    assert response.status_code == 409


def test_register_validation(client):
    response = client.post(
        "/api/v1/auth/register",
        json={
            "username": "ab",
            "email": "not-an-email",
            "password": "short",
            "password_confirm": "different",
        },
    )
    assert response.status_code == 422


def test_login_and_me(client, registered_user):
    response = client.post(
        "/api/v1/auth/login",
        json={"email": registered_user["email"], "password": registered_user["password"]},
    )
    assert response.status_code == 200
    token = response.json()["access_token"]

    me = client.get("/api/v1/users/me", headers=auth_header(token))
    assert me.status_code == 200
    assert me.json()["username"] == registered_user["username"]


def test_login_rejects_wrong_password(client, registered_user):
    response = client.post(
        "/api/v1/auth/login",
        json={"email": registered_user["email"], "password": "WrongPass123"},
    )
    assert response.status_code == 401


def test_protected_routes_require_token(client):
    assert client.get("/api/v1/users/me").status_code == 401
    assert client.get("/api/v1/dashboard/overview").status_code == 401


def test_dashboard_returns_real_empty_state(client, registered_user):
    response = client.get(
        "/api/v1/dashboard/overview", headers=auth_header(registered_user["token"])
    )
    assert response.status_code == 200
    body = response.json()
    assert body["stats"] == {
        "study_minutes_week": 0,
        "sessions_week": 0,
        "notes_count": 0,
        "rooms_count": 0,
    }
    assert len(body["activity"]) == 7
    assert body["recent_notes"] == []
    assert body["active_rooms"] == []


def test_profile_update(client, registered_user):
    response = client.patch(
        "/api/v1/users/me",
        headers=auth_header(registered_user["token"]),
        json={"bio": "Изучаю алгоритмы", "avatar_url": "https://example.com/a.png"},
    )
    assert response.status_code == 200
    assert response.json()["bio"] == "Изучаю алгоритмы"


def test_public_profile(client, registered_user):
    response = client.get(f"/api/v1/users/{registered_user['username']}")
    assert response.status_code == 200
    assert response.json()["username"] == registered_user["username"]
    assert "email" not in response.json()

    missing = client.get("/api/v1/users/nobody_here")
    assert missing.status_code == 404


def test_refresh_rotates_token_and_logout_revokes(client, registered_user):
    refresh = client.post("/api/v1/auth/refresh")
    assert refresh.status_code == 200
    new_token = refresh.json()["access_token"]
    assert new_token

    logout = client.post("/api/v1/auth/logout")
    assert logout.status_code == 204

    after_logout = client.post("/api/v1/auth/refresh")
    assert after_logout.status_code == 401
