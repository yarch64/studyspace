from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Discussion, Document, Note, Room, UserSession


def _now() -> datetime:
    return datetime.now(UTC)


def _start_of_day(value: datetime) -> datetime:
    return value.replace(hour=0, minute=0, second=0, microsecond=0)


def _period_start(days: int) -> datetime:
    return _start_of_day(_now()) - timedelta(days=days - 1)


def _sessions_with_rooms(db: Session, user_id: int):
    return db.execute(
        select(UserSession, Room.title, Room.category)
        .join(Room, Room.id == UserSession.room_id)
        .where(UserSession.user_id == user_id, UserSession.ended_at.is_not(None))
        .order_by(UserSession.started_at.desc())
    ).all()


def overview(db: Session, user_id: int) -> dict:
    rows = _sessions_with_rooms(db, user_id)
    now = _now()
    today_start = _start_of_day(now)
    week_start = today_start - timedelta(days=6)
    month_start = today_start - timedelta(days=29)

    total = 0
    today = 0
    week = 0
    month = 0
    sessions_week = 0
    rooms: set[int] = set()

    for session, _title, _category in rows:
        duration = session.duration_seconds or 0
        total += duration
        rooms.add(session.room_id)
        started = session.started_at
        if started.tzinfo is None:
            started = started.replace(tzinfo=UTC)
        if started >= today_start:
            today += duration
        if started >= week_start:
            week += duration
            sessions_week += 1
        if started >= month_start:
            month += duration

    sessions_count = len(rows)
    average = round(total / sessions_count) if sessions_count else 0

    notes_count = int(
        db.scalar(
            select(func.count()).select_from(Note).where(Note.user_id == user_id)
        )
        or 0
    )
    discussions_count = int(
        db.scalar(
            select(func.count())
            .select_from(Discussion)
            .where(Discussion.author_id == user_id)
        )
        or 0
    )
    documents_count = int(
        db.scalar(
            select(func.count())
            .select_from(Document)
            .where(Document.user_id == user_id)
        )
        or 0
    )

    return {
        "total_seconds": total,
        "today_seconds": today,
        "week_seconds": week,
        "month_seconds": month,
        "sessions_count": sessions_count,
        "sessions_week": sessions_week,
        "average_seconds": average,
        "notes_count": notes_count,
        "rooms_visited": len(rooms),
        "discussions_count": discussions_count,
        "documents_count": documents_count,
    }


def activity(db: Session, user_id: int, days: int = 7) -> list[dict]:
    start = _period_start(days)
    rows = db.execute(
        select(UserSession)
        .where(
            UserSession.user_id == user_id,
            UserSession.ended_at.is_not(None),
            UserSession.started_at >= start,
        )
    ).all()

    totals: dict = {}
    for (session,) in rows:
        started = session.started_at
        if started.tzinfo is None:
            started = started.replace(tzinfo=UTC)
        day = started.date()
        totals[day] = totals.get(day, 0) + (session.duration_seconds or 0)

    result = []
    for offset in range(days):
        day = (start + timedelta(days=offset)).date()
        result.append({"day": day, "seconds": totals.get(day, 0)})
    return result


def categories(db: Session, user_id: int) -> list[dict]:
    rows = _sessions_with_rooms(db, user_id)
    totals: dict[str, int] = {}
    for session, _title, category in rows:
        totals[category] = totals.get(category, 0) + (session.duration_seconds or 0)
    return [
        {"category": category, "seconds": seconds}
        for category, seconds in sorted(totals.items(), key=lambda item: -item[1])
    ]


def sessions(db: Session, user_id: int, limit: int = 50) -> list[dict]:
    rows = db.execute(
        select(UserSession, Room.title, Room.category)
        .join(Room, Room.id == UserSession.room_id)
        .where(UserSession.user_id == user_id)
        .order_by(UserSession.started_at.desc())
        .limit(limit)
    ).all()
    return [
        {
            "id": session.id,
            "room_id": session.room_id,
            "room_title": title,
            "category": category,
            "started_at": session.started_at,
            "ended_at": session.ended_at,
            "duration_seconds": session.duration_seconds,
        }
        for session, title, category in rows
    ]
