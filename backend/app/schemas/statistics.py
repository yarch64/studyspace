from datetime import date, datetime

from pydantic import BaseModel


class StatsOverview(BaseModel):
    total_seconds: int
    today_seconds: int
    week_seconds: int
    month_seconds: int
    sessions_count: int
    sessions_week: int
    average_seconds: int
    notes_count: int
    rooms_visited: int
    discussions_count: int
    documents_count: int


class ActivityPoint(BaseModel):
    day: date
    seconds: int


class CategoryStat(BaseModel):
    category: str
    seconds: int


class SessionRead(BaseModel):
    id: int
    room_id: int
    room_title: str
    category: str
    started_at: datetime
    ended_at: datetime | None
    duration_seconds: int | None
