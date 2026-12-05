import asyncio
import json

from app.services.ai.base import AIService
from app.services.ai.queue import process_document

SAMPLE_TEXT = (
    "Динамическое программирование — метод решения задач путём разбиения "
    "на подзадачи. Мемоизация сохраняет результаты подзадач, чтобы не "
    "вычислять их повторно. Теория графов помогает моделировать связи."
)

SUMMARY_PAYLOAD = {
    "summary": "Краткое содержание про динамическое программирование.",
    "key_concepts": [
        {"term": "Мемоизация", "explanation": "Кеширование результатов подзадач"}
    ],
    "main_points": ["Разбиение задачи на подзадачи", "Повторное использование результатов"],
    "questions": ["Что такое мемоизация?", "Зачем нужно разбиение?"],
    "flashcards": [{"question": "Что такое ДП?", "answer": "Метод разбиения на подзадачи"}],
}


class FakeProvider(AIService):
    def __init__(self, payload: dict) -> None:
        self.payload = payload
        self.calls = 0

    async def chat(self, messages, temperature=0.2, max_tokens=None) -> str:
        return "ok"

    async def complete_json(self, system_prompt: str, user_prompt: str) -> str:
        self.calls += 1
        return json.dumps(self.payload, ensure_ascii=False)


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


def upload_text(client, token: str, text: str = SAMPLE_TEXT, filename: str = "notes.txt"):
    return client.post(
        "/api/v1/documents/upload",
        headers=headers(token),
        files={"file": (filename, text.encode("utf-8"), "text/plain")},
    )


def test_upload_txt_and_list(client, registered_user):
    token = registered_user["token"]
    response = upload_text(client, token)
    assert response.status_code == 201, response.text
    document = response.json()
    assert document["original_filename"] == "notes.txt"
    assert document["status"] == "uploaded"
    assert document["has_summary"] is False
    assert document["text_length"] >= len(SAMPLE_TEXT) - 5
    assert document["mime_type"] == "text/plain"

    listed = client.get("/api/v1/documents", headers=headers(token)).json()
    assert len(listed) == 1
    assert listed[0]["id"] == document["id"]

    detail = client.get(
        f"/api/v1/documents/{document['id']}", headers=headers(token)
    )
    assert detail.status_code == 200
    assert detail.json()["summary"] is None


def test_upload_rejects_invalid_and_large_files(client, registered_user):
    token = registered_user["token"]

    invalid = client.post(
        "/api/v1/documents/upload",
        headers=headers(token),
        files={"file": ("app.exe", b"MZ\x90\x00binary", "application/octet-stream")},
    )
    assert invalid.status_code == 400

    too_large = upload_text(
        client, token, text="а" * (2 * 1024 * 1024 + 10), filename="big.txt"
    )
    assert too_large.status_code == 413

    short = upload_text(client, token, text="мало", filename="short.txt")
    assert short.status_code == 400

    broken_pdf = client.post(
        "/api/v1/documents/upload",
        headers=headers(token),
        files={"file": ("broken.pdf", b"%PDF-1.4 not real", "application/pdf")},
    )
    assert broken_pdf.status_code == 400


def test_documents_are_private(client, registered_user):
    owner_token = registered_user["token"]
    other_token = register(client, "doc_other")
    document = upload_text(client, owner_token).json()

    assert (
        client.get(
            f"/api/v1/documents/{document['id']}", headers=headers(other_token)
        ).status_code
        == 404
    )
    assert (
        client.delete(
            f"/api/v1/documents/{document['id']}", headers=headers(other_token)
        ).status_code
        == 404
    )
    listed = client.get("/api/v1/documents", headers=headers(other_token)).json()
    assert listed == []


def test_generate_requires_configured_provider(client, registered_user):
    token = registered_user["token"]
    document = upload_text(client, token).json()
    response = client.post(
        f"/api/v1/documents/{document['id']}/generate-summary",
        headers=headers(token),
    )
    assert response.status_code == 400
    assert "не настроен" in response.json()["detail"]


def test_summary_generation_edit_and_note(client, registered_user):
    token = registered_user["token"]
    document = upload_text(client, token).json()

    provider = FakeProvider(SUMMARY_PAYLOAD)
    asyncio.run(process_document(document["id"], provider=provider))
    assert provider.calls == 1

    detail = client.get(
        f"/api/v1/documents/{document['id']}", headers=headers(token)
    ).json()
    assert detail["status"] == "ready"
    assert detail["has_summary"] is True
    summary = detail["summary"]
    assert summary["key_concepts"][0]["term"] == "Мемоизация"
    assert len(summary["questions"]) == 2

    updated = client.patch(
        f"/api/v1/documents/{document['id']}/summary",
        headers=headers(token),
        json={
            "summary_content": "Отредактированное содержание",
            "main_points": ["Новый тезис"],
        },
    )
    assert updated.status_code == 200
    assert updated.json()["summary_content"] == "Отредактированное содержание"
    assert updated.json()["main_points"] == ["Новый тезис"]

    note_response = client.post(
        f"/api/v1/documents/{document['id']}/summary/to-note",
        headers=headers(token),
    )
    assert note_response.status_code == 201, note_response.text
    note = note_response.json()
    assert note["tags"] == ["конспект"]
    assert "Мемоизация" in note["content"]
    assert note["title"].startswith("Конспект:")

    fetched_note = client.get(
        f"/api/v1/notes/{note['id']}", headers=headers(token)
    )
    assert fetched_note.status_code == 200


def test_regeneration_replaces_summary(client, registered_user):
    token = registered_user["token"]
    document = upload_text(client, token).json()

    asyncio.run(process_document(document["id"], provider=FakeProvider(SUMMARY_PAYLOAD)))
    first = client.get(
        f"/api/v1/documents/{document['id']}/summary", headers=headers(token)
    ).json()

    second_payload = {**SUMMARY_PAYLOAD, "summary": "Второй вариант конспекта"}
    asyncio.run(process_document(document["id"], provider=FakeProvider(second_payload)))
    second = client.get(
        f"/api/v1/documents/{document['id']}/summary", headers=headers(token)
    ).json()

    assert first["summary_content"] != second["summary_content"]
    assert second["summary_content"] == "Второй вариант конспекта"


def test_delete_document_removes_summary(client, registered_user):
    token = registered_user["token"]
    document = upload_text(client, token).json()
    asyncio.run(process_document(document["id"], provider=FakeProvider(SUMMARY_PAYLOAD)))

    deleted = client.delete(
        f"/api/v1/documents/{document['id']}", headers=headers(token)
    )
    assert deleted.status_code == 204

    assert (
        client.get(
            f"/api/v1/documents/{document['id']}", headers=headers(token)
        ).status_code
        == 404
    )
    assert (
        client.get(
            f"/api/v1/documents/{document['id']}/summary", headers=headers(token)
        ).status_code
        == 404
    )
