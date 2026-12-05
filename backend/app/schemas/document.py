from datetime import datetime

from pydantic import BaseModel, Field

from app.services.ai.schemas import Flashcard, KeyConcept


class DocumentRead(BaseModel):
    id: int
    original_filename: str
    mime_type: str
    size_bytes: int
    status: str
    error_message: str | None
    text_length: int
    has_summary: bool
    created_at: datetime
    updated_at: datetime


class SummaryRead(BaseModel):
    summary_content: str
    key_concepts: list[KeyConcept]
    main_points: list[str]
    questions: list[str]
    flashcards: list[Flashcard]
    created_at: datetime
    updated_at: datetime


class DocumentDetail(DocumentRead):
    summary: SummaryRead | None = None


class SummaryUpdate(BaseModel):
    summary_content: str | None = Field(default=None, min_length=1, max_length=20_000)
    key_concepts: list[KeyConcept] | None = None
    main_points: list[str] | None = None
    questions: list[str] | None = None
    flashcards: list[Flashcard] | None = None


class SummaryJobResponse(BaseModel):
    document_id: int
    status: str
    message: str
