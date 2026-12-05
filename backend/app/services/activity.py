from typing import Any

from sqlalchemy.orm import Session

from app.models import ActivityLog


def log_activity(
    db: Session, user_id: int, activity_type: str, meta: dict[str, Any] | None = None
) -> None:
    db.add(ActivityLog(user_id=user_id, activity_type=activity_type, meta=meta or {}))
