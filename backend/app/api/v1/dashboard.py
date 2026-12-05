from datetime import UTC, date, datetime, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import get_current_user
from app.models import ActivityLog, User
from app.schemas.dashboard import (
    ActivityItem,
    DailyActivity,
    DashboardOverview,
    DashboardStats,
)
from app.schemas.user import UserRead

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/overview", response_model=DashboardOverview)
def get_overview(
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> DashboardOverview:
    today = datetime.now(UTC).date()
    days = [today - timedelta(days=offset) for offset in range(6, -1, -1)]

    recent_logs = list(
        db.scalars(
            select(ActivityLog)
            .where(ActivityLog.user_id == current_user.id)
            .order_by(ActivityLog.created_at.desc())
            .limit(8)
        )
    )

    return DashboardOverview(
        user=UserRead.model_validate(current_user),
        stats=DashboardStats(
            study_minutes_week=0,
            sessions_week=0,
            notes_count=0,
            rooms_count=0,
        ),
        activity=[DailyActivity(day=day, minutes=0) for day in days],
        recent_notes=[],
        active_rooms=[],
        recent_activity=[
            ActivityItem(
                activity_type=log.activity_type,
                created_at=log.created_at.isoformat(),
            )
            for log in recent_logs
        ],
    )
