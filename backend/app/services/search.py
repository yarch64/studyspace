import html
import re

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models import Argument, Discussion, Note, Room, RoomMember, User


def _excerpt(content: str, limit: int = 180) -> str:
    text = re.sub(r"<[^>]+>", " ", content or "")
    text = html.unescape(text)
    text = " ".join(text.split())
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def _vector(*parts) -> object:
    return func.to_tsvector("russian", func.concat(*parts))


def _query(query: str) -> object:
    return func.plainto_tsquery("russian", query)


def search_notes(db: Session, query: str, limit: int = 8) -> list[dict]:
    tsquery = _query(query)
    vector = _vector(Note.title, " ", func.coalesce(Note.content, ""))
    rank = func.ts_rank(vector, tsquery)
    rows = db.execute(
        select(Note, User.username, rank.label("rank"))
        .join(User, User.id == Note.user_id)
        .where(Note.visibility == "public", vector.op("@@")(tsquery))
        .order_by(rank.desc(), Note.updated_at.desc())
        .limit(limit)
    ).all()
    return [
        {
            "id": note.id,
            "title": note.title,
            "excerpt": _excerpt(note.content),
            "author_username": username,
        }
        for note, username, _rank in rows
    ]


def search_rooms(
    db: Session, query: str, user_id: int, limit: int = 8
) -> list[dict]:
    tsquery = _query(query)
    vector = _vector(Room.title, " ", func.coalesce(Room.description, ""))
    rank = func.ts_rank(vector, tsquery)
    member_rooms = select(RoomMember.room_id).where(
        RoomMember.user_id == user_id
    )
    rows = db.execute(
        select(Room, rank.label("rank"))
        .where(
            or_(Room.visibility == "public", Room.id.in_(member_rooms)),
            vector.op("@@")(tsquery),
        )
        .order_by(rank.desc(), Room.created_at.desc())
        .limit(limit)
    ).all()
    result = []
    for room, _rank in rows:
        members_count = int(
            db.scalar(
                select(func.count())
                .select_from(RoomMember)
                .where(RoomMember.room_id == room.id)
            )
            or 0
        )
        result.append(
            {
                "id": room.id,
                "title": room.title,
                "description": room.description,
                "category": room.category,
                "members_count": members_count,
            }
        )
    return result


def search_discussions(db: Session, query: str, limit: int = 8) -> list[dict]:
    tsquery = _query(query)
    vector = _vector(
        Discussion.title,
        " ",
        Discussion.main_question,
        " ",
        func.coalesce(Discussion.description, ""),
    )
    rank = func.ts_rank(vector, tsquery)
    rows = db.execute(
        select(Discussion, rank.label("rank"))
        .where(vector.op("@@")(tsquery))
        .order_by(rank.desc(), Discussion.created_at.desc())
        .limit(limit)
    ).all()
    result = []
    for discussion, _rank in rows:
        arguments_count = int(
            db.scalar(
                select(func.count())
                .select_from(Argument)
                .where(Argument.discussion_id == discussion.id)
            )
            or 0
        )
        result.append(
            {
                "id": discussion.id,
                "title": discussion.title,
                "main_question": discussion.main_question,
                "category": discussion.category,
                "arguments_count": arguments_count,
            }
        )
    return result


def search_users(db: Session, query: str, limit: int = 8) -> list[dict]:
    pattern = f"%{query}%"
    users = db.scalars(
        select(User)
        .where(or_(User.username.ilike(pattern), User.bio.ilike(pattern)))
        .order_by(User.username)
        .limit(limit)
    ).all()
    return [
        {"id": user.id, "username": user.username, "bio": user.bio}
        for user in users
    ]
