from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import get_current_user
from app.models import ActivityLog, Note, Room, RoomMember, User
from app.schemas.dashboard import (
    ActivityItem,
    DailyActivity,
    DashboardOverview,
    DashboardStats,
)
from app.schemas.user import UserRead
from app.services import rooms as room_service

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

    notes_count = int(
        db.scalar(
            select(func.count()).select_from(Note).where(Note.user_id == current_user.id)
        )
        or 0
    )
    rooms_count = int(
        db.scalar(
            select(func.count())
            .select_from(RoomMember)
            .where(RoomMember.user_id == current_user.id)
        )
        or 0
    )

    recent_notes = db.scalars(
        select(Note)
        .where(Note.user_id == current_user.id)
        .order_by(Note.updated_at.desc())
        .limit(4)
    ).all()

    room_rows = db.execute(
        select(Room, RoomMember.role)
        .join(RoomMember, RoomMember.room_id == Room.id)
        .where(RoomMember.user_id == current_user.id)
        .order_by(Room.created_at.desc())
        .limit(4)
    ).all()

    return DashboardOverview(
        user=UserRead.model_validate(current_user),
        stats=DashboardStats(
            study_minutes_week=0,
            sessions_week=0,
            notes_count=notes_count,
            rooms_count=rooms_count,
        ),
        activity=[DailyActivity(day=day, minutes=0) for day in days],
        recent_notes=[
            {
                "id": note.id,
                "title": note.title,
                "visibility": note.visibility,
                "updated_at": note.updated_at.isoformat(),
            }
            for note in recent_notes
        ],
        active_rooms=[
            {
                "id": room.id,
                "title": room.title,
                "role": role,
                "members_count": room_service.member_count(db, room.id),
            }
            for room, role in room_rows
        ],
        recent_activity=[
            ActivityItem(
                activity_type=log.activity_type,
                created_at=log.created_at.isoformat(),
            )
            for log in recent_logs
        ],
    )
