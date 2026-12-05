import json
import re
from typing import Any

from pydantic import BaseModel, Field, field_validator


class KeyConcept(BaseModel):
    term: str = Field(min_length=1, max_length=200)
    explanation: str = Field(min_length=1, max_length=800)


class Flashcard(BaseModel):
    question: str = Field(min_length=1, max_length=500)
    answer: str = Field(min_length=1, max_length=1500)


class SummaryPayload(BaseModel):
    summary: str = Field(min_length=1)
    key_concepts: list[KeyConcept]
    main_points: list[str]
    questions: list[str]
    flashcards: list[Flashcard]

    @field_validator("key_concepts", "main_points", "questions", "flashcards")
    @classmethod
    def not_empty(cls, value: list[Any]) -> list[Any]:
        if not value:
            raise ValueError("Список не должен быть пустым")
        return value


_FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.MULTILINE)


def extract_json_object(raw: str) -> dict[str, Any]:
    cleaned = _FENCE_RE.sub("", raw).strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start == -1 or end == -1 or end <= start:
        raise ValueError("Модель не вернула JSON-объект")
    payload = json.loads(cleaned[start : end + 1])
    if not isinstance(payload, dict):
        raise ValueError("Ожидался JSON-объект")
    return payload
