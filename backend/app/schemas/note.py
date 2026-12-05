from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

MAX_TAGS = 10


def _clean_tag(value: str) -> str:
    return " ".join(value.strip().lower().split())


def _clean_tags(values: list[str]) -> list[str]:
    cleaned: list[str] = []
    for raw in values:
        name = _clean_tag(raw)
        if not name:
            continue
        if len(name) > 30:
            raise ValueError("Тег длиннее 30 символов")
        if name not in cleaned:
            cleaned.append(name)
    if len(cleaned) > MAX_TAGS:
        raise ValueError(f"Не больше {MAX_TAGS} тегов")
    return cleaned


class NoteCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    content: str = Field(default="", max_length=200_000)
    visibility: Literal["private", "public"] = "private"
    tags: list[str] = Field(default_factory=list)

    @field_validator("title")
    @classmethod
    def strip_title(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Заголовок не может быть пустым")
        return value

    @field_validator("tags")
    @classmethod
    def clean_tags(cls, value: list[str]) -> list[str]:
        return _clean_tags(value)


class NoteUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    content: str | None = Field(default=None, max_length=200_000)
    visibility: Literal["private", "public"] | None = None
    tags: list[str] | None = None

    @field_validator("title")
    @classmethod
    def strip_title(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("Заголовок не может быть пустым")
        return value

    @field_validator("tags")
    @classmethod
    def clean_tags(cls, value: list[str] | None) -> list[str] | None:
        if value is None:
            return None
        return _clean_tags(value)


class NoteLinkCreate(BaseModel):
    target_note_id: int


class NoteListItem(BaseModel):
    id: int
    title: str
    excerpt: str
    visibility: Literal["private", "public"]
    tags: list[str]
    links_count: int
    author_id: int
    author_username: str
    created_at: datetime
    updated_at: datetime
    published_at: datetime | None


class NoteDetail(NoteListItem):
    content: str


class NoteGraphNode(BaseModel):
    id: int
    title: str
    visibility: Literal["private", "public"]


class NoteGraphEdge(BaseModel):
    source: int
    target: int


class NoteGraph(BaseModel):
    nodes: list[NoteGraphNode]
    edges: list[NoteGraphEdge]


class TagCount(BaseModel):
    name: str
    count: int
