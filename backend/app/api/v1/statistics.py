from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import get_current_user
from app.models import User
from app.schemas.statistics import (
    ActivityPoint,
    CategoryStat,
    SessionRead,
    StatsOverview,
)
from app.services import statistics as stats_service

router = APIRouter(prefix="/statistics", tags=["statistics"])


@router.get("/overview", response_model=StatsOverview)
def get_overview(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> StatsOverview:
    return StatsOverview(**stats_service.overview(db, current_user.id))


@router.get("/activity", response_model=list[ActivityPoint])
def get_activity(
    days: int = Query(default=7, ge=1, le=90),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ActivityPoint]:
    return [
        ActivityPoint(**point)
        for point in stats_service.activity(db, current_user.id, days)
    ]


@router.get("/categories", response_model=list[CategoryStat])
def get_categories(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[CategoryStat]:
    return [
        CategoryStat(**item)
        for item in stats_service.categories(db, current_user.id)
    ]


@router.get("/sessions", response_model=list[SessionRead])
def get_sessions(
    limit: int = Query(default=50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[SessionRead]:
    return [
        SessionRead(**item)
        for item in stats_service.sessions(db, current_user.id, limit)
    ]
