from fastapi import APIRouter, Depends
from sqlalchemy import select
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
from app.services import statistics as stats_service

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("/overview", response_model=DashboardOverview)
def get_overview(
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> DashboardOverview:
    overview = stats_service.overview(db, current_user.id)
    activity_points = stats_service.activity(db, current_user.id, 7)

    recent_logs = list(
        db.scalars(
            select(ActivityLog)
            .where(ActivityLog.user_id == current_user.id)
            .order_by(ActivityLog.created_at.desc())
            .limit(8)
        )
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
            study_minutes_week=overview["week_seconds"] // 60,
            sessions_week=overview["sessions_week"],
            notes_count=overview["notes_count"],
            rooms_count=overview["rooms_visited"],
        ),
        activity=[
            DailyActivity(day=point["day"], minutes=point["seconds"] // 60)
            for point in activity_points
        ],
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
