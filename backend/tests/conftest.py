import os

os.environ["DATABASE_URL"] = os.environ.get(
    "TEST_DATABASE_URL",
    "postgresql+psycopg://a12345@localhost:5432/studyspace_test",
)
os.environ["RATE_LIMIT_ENABLED"] = "false"
os.environ["SECRET_KEY"] = "test-secret-key-not-for-production"
os.environ["GIGACHAT_CLIENT_ID"] = ""
os.environ["GIGACHAT_CLIENT_SECRET"] = ""
os.environ["UPLOAD_DIR"] = "/tmp/studyspace_test_uploads"
os.environ["MAX_UPLOAD_MB"] = "2"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402

from app import models  # noqa: E402, F401
from app.core.db import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402

engine = create_engine(os.environ["DATABASE_URL"], pool_pre_ping=True)
TestingSession = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


@pytest.fixture(autouse=True)
def prepare_database():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield
    Base.metadata.drop_all(engine)


@pytest.fixture
def client():
    def override_get_db():
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


@pytest.fixture
def registered_user(client):
    payload = {
        "username": "tester",
        "email": "tester@example.com",
        "password": "StrongPass123",
        "password_confirm": "StrongPass123",
    }
    response = client.post("/api/v1/auth/register", json=payload)
    assert response.status_code == 201
    return {**payload, "token": response.json()["access_token"]}


@pytest.fixture
def db():
    session = TestingSession()
    try:
        yield session
    finally:
        session.close()
