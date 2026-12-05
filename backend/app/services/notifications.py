import re

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Notification, User

MENTION_RE = re.compile(r"@([A-Za-z0-9_]{3,32})")
MAX_MENTIONS = 5


def preview(text: str, limit: int = 160) -> str:
    return " ".join(text.split())[:limit]


def notify(
    db: Session, user_id: int, notification_type: str, payload: dict
) -> None:
    db.add(
        Notification(
            user_id=user_id,
            type=notification_type,
            payload=payload,
            is_read=False,
        )
    )


def notify_mentions(
    db: Session,
    content: str,
    actor_id: int,
    payload: dict,
    exclude_ids: set[int] | None = None,
) -> None:
    names = {match.lower() for match in MENTION_RE.findall(content)}
    if not names:
        return
    users = db.scalars(
        select(User)
        .where(func.lower(User.username).in_(list(names)))
        .limit(MAX_MENTIONS)
    ).all()
    excluded = exclude_ids or set()
    for user in users:
        if user.id == actor_id or user.id in excluded:
            continue
        notify(
            db,
            user.id,
            "mention",
            {**payload, "mentioned_username": user.username},
        )
