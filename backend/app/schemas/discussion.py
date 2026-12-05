from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, HttpUrl, field_validator

DiscussionCategory = Literal[
    "programming", "math", "physics", "informatics", "english", "other"
]
Stance = Literal["pro", "con", "neutral"]


class SourceInput(BaseModel):
    url: HttpUrl
    title: str | None = Field(default=None, max_length=200)


class SourceRead(BaseModel):
    id: int
    url: str
    title: str | None


class DiscussionCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    main_question: str = Field(min_length=5, max_length=500)
    category: DiscussionCategory = "other"

    @field_validator("title", "main_question")
    @classmethod
    def strip_required(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Поле не может быть пустым")
        return value

    @field_validator("description")
    @classmethod
    def strip_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value or None


class DiscussionUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    main_question: str | None = Field(default=None, min_length=5, max_length=500)
    category: DiscussionCategory | None = None

    @field_validator("title", "main_question")
    @classmethod
    def strip_required(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("Поле не может быть пустым")
        return value

    @field_validator("description")
    @classmethod
    def strip_optional(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value or None


class ArgumentCreate(BaseModel):
    content: str = Field(min_length=1, max_length=4000)
    stance: Stance = "neutral"
    sources: list[SourceInput] = Field(default_factory=list)

    @field_validator("content")
    @classmethod
    def strip_content(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Аргумент не может быть пустым")
        return value

    @field_validator("sources")
    @classmethod
    def limit_sources(cls, value: list[SourceInput]) -> list[SourceInput]:
        if len(value) > 5:
            raise ValueError("Не больше 5 источников")
        return value


class ArgumentUpdate(BaseModel):
    content: str | None = Field(default=None, min_length=1, max_length=4000)
    stance: Stance | None = None

    @field_validator("content")
    @classmethod
    def strip_content(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("Аргумент не может быть пустым")
        return value


class ArgumentRead(BaseModel):
    id: int
    parent_id: int | None
    author_id: int
    author_username: str
    content: str
    stance: Stance
    depth: int
    votes: int
    my_vote: bool
    sources: list[SourceRead] = Field(default_factory=list)
    replies: list["ArgumentRead"] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


ArgumentRead.model_rebuild()


class DiscussionListItem(BaseModel):
    id: int
    title: str
    main_question: str
    category: DiscussionCategory
    author_id: int
    author_username: str
    arguments_count: int
    votes_count: int
    created_at: datetime
    updated_at: datetime


class DiscussionDetail(DiscussionListItem):
    description: str | None
    arguments: list[ArgumentRead]


class VoteResult(BaseModel):
    argument_id: int
    votes: int
    my_vote: bool
