import html as html_lib
import re
from collections import defaultdict
from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import get_current_user
from app.models import Note, NoteLink, NoteTag, Tag, User
from app.schemas.note import (
    NoteCreate,
    NoteDetail,
    NoteGraph,
    NoteGraphEdge,
    NoteGraphNode,
    NoteLinkCreate,
    NoteListItem,
    NoteUpdate,
    TagCount,
)
from app.services.activity import log_activity

router = APIRouter(prefix="/notes", tags=["notes"])


def _excerpt(content: str, limit: int = 200) -> str:
    text = re.sub(r"<[^>]+>", " ", content or "")
    text = html_lib.unescape(text)
    text = " ".join(text.split())
    if len(text) <= limit:
        return text
    return text[: limit - 1].rstrip() + "…"


def _get_note(db: Session, note_id: int) -> Note:
    note = db.get(Note, note_id)
    if note is None:
        raise HTTPException(status_code=404, detail="Заметка не найдена")
    return note


def _ensure_visible(note: Note, user: User) -> None:
    if note.user_id != user.id and note.visibility != "public":
        raise HTTPException(status_code=403, detail="Нет доступа к этой заметке")


def _ensure_owner(note: Note, user: User) -> None:
    if note.user_id != user.id:
        raise HTTPException(
            status_code=403, detail="Изменять заметку может только её автор"
        )


def _tags_map(db: Session, note_ids: list[int]) -> dict[int, list[str]]:
    if not note_ids:
        return {}
    rows = db.execute(
        select(NoteTag.note_id, Tag.name)
        .join(Tag, Tag.id == NoteTag.tag_id)
        .where(NoteTag.note_id.in_(note_ids))
        .order_by(Tag.name)
    ).all()
    result: dict[int, list[str]] = defaultdict(list)
    for note_id, name in rows:
        result[note_id].append(name)
    return result


def _links_count_map(db: Session, note_ids: list[int]) -> dict[int, int]:
    if not note_ids:
        return {}
    rows = db.execute(
        select(NoteLink.source_note_id, func.count())
        .where(NoteLink.source_note_id.in_(note_ids))
        .group_by(NoteLink.source_note_id)
    ).all()
    counts = {note_id: 0 for note_id in note_ids}
    for note_id, count in rows:
        counts[note_id] = int(count)
    return counts


def _author_map(db: Session, user_ids: set[int]) -> dict[int, str]:
    if not user_ids:
        return {}
    rows = db.execute(
        select(User.id, User.username).where(User.id.in_(list(user_ids)))
    ).all()
    return {user_id: username for user_id, username in rows}


def _item(
    note: Note, tags: list[str], links_count: int, author_username: str
) -> NoteListItem:
    return NoteListItem(
        id=note.id,
        title=note.title,
        excerpt=_excerpt(note.content),
        visibility=note.visibility,
        tags=tags,
        links_count=links_count,
        author_id=note.user_id,
        author_username=author_username,
        created_at=note.created_at,
        updated_at=note.updated_at,
        published_at=note.published_at,
    )


def _detail(db: Session, note: Note, author_username: str) -> NoteDetail:
    tags = _tags_map(db, [note.id]).get(note.id, [])
    links_count = _links_count_map(db, [note.id]).get(note.id, 0)
    base = _item(note, tags, links_count, author_username)
    return NoteDetail(**base.model_dump(), content=note.content)


def _set_tags(db: Session, note: Note, names: list[str]) -> None:
    db.execute(delete(NoteTag).where(NoteTag.note_id == note.id))
    seen: set[int] = set()
    for name in names:
        tag = db.scalar(select(Tag).where(Tag.name == name))
        if tag is None:
            tag = Tag(name=name)
            db.add(tag)
            db.flush()
        if tag.id not in seen:
            db.add(NoteTag(note_id=note.id, tag_id=tag.id))
            seen.add(tag.id)


def _author_username(db: Session, note: Note, current_user: User) -> str:
    if note.user_id == current_user.id:
        return current_user.username
    author = db.get(User, note.user_id)
    return author.username if author else "unknown"


@router.get("/public", response_model=list[NoteListItem])
def list_public_notes(
    search: str | None = Query(default=None, max_length=120),
    tag: str | None = Query(default=None, max_length=30),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[NoteListItem]:
    stmt = (
        select(Note, User.username)
        .join(User, User.id == Note.user_id)
        .where(Note.visibility == "public")
    )
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(Note.title.ilike(pattern), Note.content.ilike(pattern))
        )
    if tag and tag.strip():
        stmt = stmt.where(
            Note.id.in_(
                select(NoteTag.note_id)
                .join(Tag, Tag.id == NoteTag.tag_id)
                .where(Tag.name == tag.strip().lower())
            )
        )
    rows = db.execute(stmt.order_by(Note.updated_at.desc()).limit(100)).all()
    notes = [row[0] for row in rows]
    ids = [note.id for note in notes]
    tags_map = _tags_map(db, ids)
    counts = _links_count_map(db, ids)
    return [
        _item(note, tags_map.get(note.id, []), counts.get(note.id, 0), username)
        for note, username in rows
    ]


@router.get("/tags", response_model=list[TagCount])
def list_tags(
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> list[TagCount]:
    rows = db.execute(
        select(Tag.name, func.count())
        .join(NoteTag, NoteTag.tag_id == Tag.id)
        .join(Note, Note.id == NoteTag.note_id)
        .where(Note.user_id == current_user.id)
        .group_by(Tag.name)
        .order_by(func.count().desc(), Tag.name)
    ).all()
    return [TagCount(name=name, count=int(count)) for name, count in rows]


@router.get("/graph", response_model=NoteGraph)
def get_graph(
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
) -> NoteGraph:
    notes = db.scalars(
        select(Note).where(Note.user_id == current_user.id).order_by(Note.updated_at.desc())
    ).all()
    ids = {note.id for note in notes}
    edges: list[NoteGraphEdge] = []
    if ids:
        links = db.scalars(
            select(NoteLink).where(NoteLink.source_note_id.in_(list(ids)))
        ).all()
        edges = [
            NoteGraphEdge(source=link.source_note_id, target=link.target_note_id)
            for link in links
            if link.target_note_id in ids
        ]
    return NoteGraph(
        nodes=[
            NoteGraphNode(id=note.id, title=note.title, visibility=note.visibility)
            for note in notes
        ],
        edges=edges,
    )


@router.get("", response_model=list[NoteListItem])
def list_notes(
    search: str | None = Query(default=None, max_length=120),
    tag: str | None = Query(default=None, max_length=30),
    sort: Literal["updated", "created", "title"] = Query(default="updated"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[NoteListItem]:
    stmt = select(Note).where(Note.user_id == current_user.id)
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(Note.title.ilike(pattern), Note.content.ilike(pattern))
        )
    if tag and tag.strip():
        stmt = stmt.where(
            Note.id.in_(
                select(NoteTag.note_id)
                .join(Tag, Tag.id == NoteTag.tag_id)
                .where(Tag.name == tag.strip().lower())
            )
        )
    order_by = {
        "updated": Note.updated_at.desc(),
        "created": Note.created_at.desc(),
        "title": Note.title.asc(),
    }[sort]
    notes = db.scalars(stmt.order_by(order_by).limit(200)).all()
    ids = [note.id for note in notes]
    tags_map = _tags_map(db, ids)
    counts = _links_count_map(db, ids)
    return [
        _item(
            note,
            tags_map.get(note.id, []),
            counts.get(note.id, 0),
            current_user.username,
        )
        for note in notes
    ]


@router.post("", response_model=NoteDetail, status_code=status.HTTP_201_CREATED)
def create_note(
    data: NoteCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NoteDetail:
    note = Note(
        user_id=current_user.id,
        title=data.title,
        content=data.content,
        visibility=data.visibility,
    )
    if data.visibility == "public":
        note.published_at = datetime.now(UTC)
    db.add(note)
    db.flush()
    _set_tags(db, note, data.tags)
    log_activity(db, current_user.id, "note_created", {"note_id": note.id})
    db.commit()
    db.refresh(note)
    return _detail(db, note, current_user.username)


@router.get("/{note_id}", response_model=NoteDetail)
def get_note(
    note_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NoteDetail:
    note = _get_note(db, note_id)
    _ensure_visible(note, current_user)
    return _detail(db, note, _author_username(db, note, current_user))


@router.patch("/{note_id}", response_model=NoteDetail)
def update_note(
    note_id: int,
    data: NoteUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NoteDetail:
    note = _get_note(db, note_id)
    _ensure_owner(note, current_user)

    if data.title is not None:
        note.title = data.title
    if data.content is not None:
        note.content = data.content
    if data.visibility is not None:
        note.visibility = data.visibility
        if data.visibility == "public" and note.published_at is None:
            note.published_at = datetime.now(UTC)
    if data.tags is not None:
        _set_tags(db, note, data.tags)

    db.commit()
    db.refresh(note)
    return _detail(db, note, current_user.username)


@router.delete("/{note_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_note(
    note_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    note = _get_note(db, note_id)
    _ensure_owner(note, current_user)
    db.delete(note)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{note_id}/publish", response_model=NoteDetail)
def publish_note(
    note_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NoteDetail:
    note = _get_note(db, note_id)
    _ensure_owner(note, current_user)
    note.visibility = "public"
    if note.published_at is None:
        note.published_at = datetime.now(UTC)
    db.commit()
    db.refresh(note)
    return _detail(db, note, current_user.username)


@router.get("/{note_id}/links", response_model=list[NoteListItem])
def get_note_links(
    note_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[NoteListItem]:
    note = _get_note(db, note_id)
    _ensure_visible(note, current_user)

    targets = db.scalars(
        select(Note)
        .join(NoteLink, NoteLink.target_note_id == Note.id)
        .where(NoteLink.source_note_id == note.id)
        .order_by(Note.title)
    ).all()
    visible = [
        target
        for target in targets
        if target.user_id == current_user.id or target.visibility == "public"
    ]
    ids = [target.id for target in visible]
    tags_map = _tags_map(db, ids)
    counts = _links_count_map(db, ids)
    authors = _author_map(db, {target.user_id for target in visible})
    return [
        _item(
            target,
            tags_map.get(target.id, []),
            counts.get(target.id, 0),
            authors.get(target.user_id, current_user.username),
        )
        for target in visible
    ]


@router.post(
    "/{note_id}/links",
    response_model=NoteListItem,
    status_code=status.HTTP_201_CREATED,
)
def create_note_link(
    note_id: int,
    data: NoteLinkCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NoteListItem:
    note = _get_note(db, note_id)
    _ensure_owner(note, current_user)
    if data.target_note_id == note.id:
        raise HTTPException(status_code=400, detail="Нельзя связать заметку с собой")

    target = _get_note(db, data.target_note_id)
    if target.user_id != current_user.id and target.visibility != "public":
        raise HTTPException(status_code=404, detail="Заметка не найдена")

    existing = db.scalar(
        select(NoteLink).where(
            NoteLink.source_note_id == note.id,
            NoteLink.target_note_id == target.id,
        )
    )
    if existing is not None:
        raise HTTPException(status_code=409, detail="Связь уже существует")

    db.add(NoteLink(source_note_id=note.id, target_note_id=target.id))
    db.commit()

    tags = _tags_map(db, [target.id]).get(target.id, [])
    count = _links_count_map(db, [target.id]).get(target.id, 0)
    return _item(target, tags, count, _author_username(db, target, current_user))


@router.delete(
    "/{note_id}/links/{target_note_id}", status_code=status.HTTP_204_NO_CONTENT
)
def delete_note_link(
    note_id: int,
    target_note_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    note = _get_note(db, note_id)
    _ensure_owner(note, current_user)
    link = db.scalar(
        select(NoteLink).where(
            NoteLink.source_note_id == note.id,
            NoteLink.target_note_id == target_note_id,
        )
    )
    if link is None:
        raise HTTPException(status_code=404, detail="Связь не найдена")
    db.delete(link)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
