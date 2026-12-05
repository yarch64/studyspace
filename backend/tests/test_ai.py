import asyncio
import json

import pytest

from app.services.ai.base import AIProviderError, AIService
from app.services.ai.schemas import extract_json_object
from app.services.ai.summarizer import Summarizer, normalize_text, split_text


class FakeProvider(AIService):
    def __init__(self, responses: list[dict]) -> None:
        self._responses = responses
        self.calls = 0

    async def chat(self, messages, temperature=0.2, max_tokens=None) -> str:
        return "ok"

    async def complete_json(self, system_prompt: str, user_prompt: str) -> str:
        response = self._responses[min(self.calls, len(self._responses) - 1)]
        self.calls += 1
        return json.dumps(response, ensure_ascii=False)


def make_payload(term: str) -> dict:
    return {
        "summary": f"Краткое содержание про {term}.",
        "key_concepts": [{"term": term, "explanation": "Объяснение"}],
        "main_points": ["Первый тезис", "Второй тезис"],
        "questions": ["Вопрос первый?", "Вопрос второй?"],
        "flashcards": [{"question": "Что это?", "answer": "Это пример"}],
    }


def test_extract_json_strips_markdown_fences():
    raw = '```json\n{"answer": 42}\n```'
    assert extract_json_object(raw) == {"answer": 42}


def test_normalize_and_split_text():
    text = "Первый абзац.\n\n\n\nВторой абзац.   С пробелами."
    normalized = normalize_text(text)
    assert "\n\n\n" not in normalized
    assert "  " not in normalized
    chunks = split_text(normalized, chunk_chars=20)
    assert len(chunks) >= 2


def test_summarizer_single_chunk():
    provider = FakeProvider([make_payload("рекурсия")])
    result = asyncio.run(Summarizer(provider, chunk_chars=1000).summarize("Текст " * 30))
    assert result.key_concepts[0].term == "рекурсия"
    assert provider.calls == 1


def test_summarizer_aggregates_chunks():
    provider = FakeProvider([make_payload("граф"), make_payload("итог")])
    text = "Первый абзац. " * 20 + "\n\n" + "Второй абзац. " * 20
    result = asyncio.run(Summarizer(provider, chunk_chars=300).summarize(text))
    assert result.key_concepts[0].term == "итог"
    assert provider.calls == 3


def test_summarizer_rejects_invalid_json():
    class BrokenProvider(FakeProvider):
        async def complete_json(self, system_prompt: str, user_prompt: str) -> str:
            return "не json"

    with pytest.raises(AIProviderError):
        asyncio.run(Summarizer(BrokenProvider([{}]), chunk_chars=1000).summarize("Текст " * 30))


def test_ai_status_requires_auth(client):
    assert client.get("/api/v1/ai/status").status_code == 401


def test_ai_status_reports_configuration(client, registered_user):
    response = client.get(
        "/api/v1/ai/status",
        headers={"Authorization": f"Bearer {registered_user['token']}"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["provider"] == "gigachat"
    assert body["configured"] is False
    assert "secret" not in str(body).lower()
