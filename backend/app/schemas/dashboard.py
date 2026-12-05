from datetime import date

from pydantic import BaseModel

from app.schemas.user import UserRead


class DashboardStats(BaseModel):
    study_minutes_week: int
    sessions_week: int
    notes_count: int
    rooms_count: int


class DailyActivity(BaseModel):
    day: date
    minutes: int


class ActivityItem(BaseModel):
    activity_type: str
    created_at: str


class DashboardOverview(BaseModel):
    user: UserRead
    stats: DashboardStats
    activity: list[DailyActivity]
    recent_notes: list[dict]
    active_rooms: list[dict]
    recent_activity: list[ActivityItem]
