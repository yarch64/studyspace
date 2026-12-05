from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class RoomCreate(BaseModel):
    title: str = Field(min_length=3, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    category: Literal["programming", "math", "physics", "informatics", "english", "other"] = "other"
    visibility: Literal["public", "private"] = "public"
    max_members: int = Field(default=10, ge=2, le=50)


class RoomUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=120)
    description: str | None = Field(default=None, max_length=1000)
    category: Literal["programming", "math", "physics", "informatics", "english", "other"] | None = None
    visibility: Literal["public", "private"] | None = None
    max_members: int | None = Field(default=None, ge=2, le=50)


class JoinRoomRequest(BaseModel):
    invite_code: str | None = Field(default=None, max_length=32)


class JoinByCodeRequest(BaseModel):
    invite_code: str = Field(min_length=3, max_length=32)


class MemberRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    user_id: int
    username: str
    avatar_url: str | None
    role: str
    status: str
    joined_at: datetime
    online: bool = False


class TimerRead(BaseModel):
    mode: str
    duration_seconds: int
    remaining_seconds: int
    is_running: bool
    ends_at: datetime | None
    completed_work_sessions: int
    work_seconds: int
    break_seconds: int
    long_break_seconds: int
    server_time: datetime


class RoomListItem(BaseModel):
    id: int
    title: str
    description: str | None
    category: str
    visibility: str
    max_members: int
    owner_id: int
    owner_username: str
    members_count: int
    my_role: str | None
    created_at: datetime


class RoomDetail(RoomListItem):
    invite_code: str | None = None
    members: list[MemberRead]
    timer: TimerRead


class RoomHistoryItem(BaseModel):
    user_id: int
    username: str
    started_at: datetime
    ended_at: datetime | None
    duration_seconds: int | None
