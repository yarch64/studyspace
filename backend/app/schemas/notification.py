from datetime import datetime

from pydantic import BaseModel, Field


class NotificationRead(BaseModel):
    id: int
    type: str
    payload: dict
    is_read: bool
    created_at: datetime


class MarkReadRequest(BaseModel):
    ids: list[int] | None = Field(default=None)


class MarkReadResponse(BaseModel):
    updated: int


class UnreadCount(BaseModel):
    count: int
