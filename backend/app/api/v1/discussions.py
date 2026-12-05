from collections import defaultdict
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import get_current_user
from app.models import Argument, ArgumentSource, ArgumentVote, Discussion, User
from app.models.discussion import MAX_ARGUMENT_DEPTH
from app.schemas.discussion import (
    ArgumentCreate,
    ArgumentRead,
    ArgumentUpdate,
    DiscussionCategory,
    DiscussionCreate,
    DiscussionDetail,
    DiscussionListItem,
    DiscussionUpdate,
    SourceInput,
    SourceRead,
    VoteResult,
)
from app.services.activity import log_activity
from app.services.notifications import notify, notify_mentions, preview

router = APIRouter(tags=["discussions"])


def _get_discussion(db: Session, discussion_id: int) -> Discussion:
    discussion = db.get(Discussion, discussion_id)
    if discussion is None:
        raise HTTPException(status_code=404, detail="Дискуссия не найдена")
    return discussion


def _get_argument(db: Session, argument_id: int) -> Argument:
    argument = db.get(Argument, argument_id)
    if argument is None:
        raise HTTPException(status_code=404, detail="Аргумент не найден")
    return argument


def _ensure_discussion_author(discussion: Discussion, user: User) -> None:
    if discussion.author_id != user.id:
        raise HTTPException(
            status_code=403, detail="Изменять дискуссию может только её автор"
        )


def _ensure_argument_author(argument: Argument, user: User) -> None:
    if argument.author_id != user.id:
        raise HTTPException(
            status_code=403, detail="Изменять аргумент может только его автор"
        )


def _author_map(db: Session, user_ids: set[int]) -> dict[int, str]:
    if not user_ids:
        return {}
    rows = db.execute(
        select(User.id, User.username).where(User.id.in_(list(user_ids)))
    ).all()
    return {user_id: username for user_id, username in rows}


def _notification_payload(
    discussion_id: int,
    argument_id: int,
    actor_username: str,
    content: str,
    parent_argument_id: int | None = None,
) -> dict:
    payload = {
        "discussion_id": discussion_id,
        "argument_id": argument_id,
        "actor_username": actor_username,
        "preview": preview(content),
    }
    if parent_argument_id is not None:
        payload["parent_argument_id"] = parent_argument_id
    return payload


def _sources_map(
    db: Session, argument_ids: list[int]
) -> dict[int, list[ArgumentSource]]:
    if not argument_ids:
        return {}
    rows = db.scalars(
        select(ArgumentSource)
        .where(ArgumentSource.argument_id.in_(argument_ids))
        .order_by(ArgumentSource.id)
    ).all()
    result: dict[int, list[ArgumentSource]] = defaultdict(list)
    for source in rows:
        result[source.argument_id].append(source)
    return result


def _votes_map(db: Session, argument_ids: list[int]) -> dict[int, int]:
    if not argument_ids:
        return {}
    rows = db.execute(
        select(ArgumentVote.argument_id, func.count())
        .where(ArgumentVote.argument_id.in_(argument_ids))
        .group_by(ArgumentVote.argument_id)
    ).all()
    return {argument_id: int(count) for argument_id, count in rows}


def _my_votes(db: Session, argument_ids: list[int], user_id: int) -> set[int]:
    if not argument_ids:
        return set()
    return set(
        db.scalars(
            select(ArgumentVote.argument_id).where(
                ArgumentVote.argument_id.in_(argument_ids),
                ArgumentVote.user_id == user_id,
            )
        ).all()
    )


def _source_read(source: ArgumentSource) -> SourceRead:
    return SourceRead(id=source.id, url=source.url, title=source.title)


def _single_argument(db: Session, argument: Argument, viewer: User) -> ArgumentRead:
    author = db.get(User, argument.author_id)
    votes = _votes_map(db, [argument.id]).get(argument.id, 0)
    my_vote = argument.id in _my_votes(db, [argument.id], viewer.id)
    sources = _sources_map(db, [argument.id]).get(argument.id, [])
    return ArgumentRead(
        id=argument.id,
        parent_id=argument.parent_id,
        author_id=argument.author_id,
        author_username=author.username if author else "unknown",
        content=argument.content,
        stance=argument.stance,
        depth=argument.depth,
        votes=votes,
        my_vote=my_vote,
        sources=[_source_read(source) for source in sources],
        replies=[],
        created_at=argument.created_at,
        updated_at=argument.updated_at,
    )


def _discussion_detail(
    db: Session,
    discussion: Discussion,
    viewer: User,
    sort: Literal["popularity", "time", "replies"],
) -> DiscussionDetail:
    arguments = db.scalars(
        select(Argument)
        .where(Argument.discussion_id == discussion.id)
        .order_by(Argument.created_at, Argument.id)
    ).all()
    argument_ids = [argument.id for argument in arguments]
    votes = _votes_map(db, argument_ids)
    my_votes = _my_votes(db, argument_ids, viewer.id)
    sources = _sources_map(db, argument_ids)
    authors = _author_map(db, {argument.author_id for argument in arguments})

    nodes = {
        argument.id: {"arg": argument, "children": []} for argument in arguments
    }
    roots: list[dict] = []
    for argument in arguments:
        node = nodes[argument.id]
        parent = nodes.get(argument.parent_id) if argument.parent_id else None
        if parent is not None:
            parent["children"].append(node)
        else:
            roots.append(node)

    def sort_key(node: dict) -> tuple:
        argument = node["arg"]
        if sort == "time":
            return (argument.created_at, argument.id)
        if sort == "replies":
            return (
                -len(node["children"]),
                -votes.get(argument.id, 0),
                argument.created_at,
            )
        return (-votes.get(argument.id, 0), argument.created_at)

    def build(node: dict) -> ArgumentRead:
        argument = node["arg"]
        return ArgumentRead(
            id=argument.id,
            parent_id=argument.parent_id,
            author_id=argument.author_id,
            author_username=authors.get(argument.author_id, "unknown"),
            content=argument.content,
            stance=argument.stance,
            depth=argument.depth,
            votes=votes.get(argument.id, 0),
            my_vote=argument.id in my_votes,
            sources=[
                _source_read(source) for source in sources.get(argument.id, [])
            ],
            replies=[build(child) for child in sorted(node["children"], key=sort_key)],
            created_at=argument.created_at,
            updated_at=argument.updated_at,
        )

    author = db.get(User, discussion.author_id)
    return DiscussionDetail(
        id=discussion.id,
        title=discussion.title,
        main_question=discussion.main_question,
        category=discussion.category,
        author_id=discussion.author_id,
        author_username=author.username if author else "unknown",
        arguments_count=len(arguments),
        votes_count=sum(votes.values()),
        created_at=discussion.created_at,
        updated_at=discussion.updated_at,
        description=discussion.description,
        arguments=[build(root) for root in sorted(roots, key=sort_key)],
    )


@router.get("/discussions", response_model=list[DiscussionListItem])
def list_discussions(
    search: str | None = Query(default=None, max_length=120),
    category: DiscussionCategory | None = Query(default=None),
    sort: Literal["recent", "popular"] = Query(default="recent"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[DiscussionListItem]:
    arguments_sq = (
        select(Argument.discussion_id, func.count().label("args"))
        .group_by(Argument.discussion_id)
        .subquery()
    )
    votes_sq = (
        select(
            Argument.discussion_id,
            func.count(ArgumentVote.id).label("votes"),
        )
        .join(Argument, Argument.id == ArgumentVote.argument_id)
        .group_by(Argument.discussion_id)
        .subquery()
    )
    stmt = (
        select(
            Discussion,
            User.username,
            func.coalesce(arguments_sq.c.args, 0),
            func.coalesce(votes_sq.c.votes, 0),
        )
        .join(User, User.id == Discussion.author_id)
        .outerjoin(arguments_sq, arguments_sq.c.discussion_id == Discussion.id)
        .outerjoin(votes_sq, votes_sq.c.discussion_id == Discussion.id)
    )
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Discussion.title.ilike(pattern),
                Discussion.main_question.ilike(pattern),
                Discussion.description.ilike(pattern),
            )
        )
    if category:
        stmt = stmt.where(Discussion.category == category)
    if sort == "popular":
        stmt = stmt.order_by(
            func.coalesce(votes_sq.c.votes, 0).desc(), Discussion.created_at.desc()
        )
    else:
        stmt = stmt.order_by(Discussion.created_at.desc())

    rows = db.execute(stmt.limit(100)).all()
    return [
        DiscussionListItem(
            id=discussion.id,
            title=discussion.title,
            main_question=discussion.main_question,
            category=discussion.category,
            author_id=discussion.author_id,
            author_username=username,
            arguments_count=int(arguments_count),
            votes_count=int(votes_count),
            created_at=discussion.created_at,
            updated_at=discussion.updated_at,
        )
        for discussion, username, arguments_count, votes_count in rows
    ]


@router.post(
    "/discussions", response_model=DiscussionDetail, status_code=status.HTTP_201_CREATED
)
def create_discussion(
    data: DiscussionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DiscussionDetail:
    discussion = Discussion(
        author_id=current_user.id,
        title=data.title,
        description=data.description,
        main_question=data.main_question,
        category=data.category,
    )
    db.add(discussion)
    db.flush()
    log_activity(
        db, current_user.id, "discussion_created", {"discussion_id": discussion.id}
    )
    db.commit()
    db.refresh(discussion)
    return _discussion_detail(db, discussion, current_user, "popularity")


@router.get("/discussions/{discussion_id}", response_model=DiscussionDetail)
def get_discussion(
    discussion_id: int,
    sort: Literal["popularity", "time", "replies"] = Query(default="popularity"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DiscussionDetail:
    discussion = _get_discussion(db, discussion_id)
    return _discussion_detail(db, discussion, current_user, sort)


@router.patch("/discussions/{discussion_id}", response_model=DiscussionDetail)
def update_discussion(
    discussion_id: int,
    data: DiscussionUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DiscussionDetail:
    discussion = _get_discussion(db, discussion_id)
    _ensure_discussion_author(discussion, current_user)
    if data.title is not None:
        discussion.title = data.title
    if data.description is not None:
        discussion.description = data.description
    if data.main_question is not None:
        discussion.main_question = data.main_question
    if data.category is not None:
        discussion.category = data.category
    db.commit()
    db.refresh(discussion)
    return _discussion_detail(db, discussion, current_user, "popularity")


@router.delete("/discussions/{discussion_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_discussion(
    discussion_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    discussion = _get_discussion(db, discussion_id)
    _ensure_discussion_author(discussion, current_user)
    db.delete(discussion)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


def _add_sources(
    db: Session, argument: Argument, sources: list[SourceInput]
) -> None:
    for source in sources:
        db.add(
            ArgumentSource(
                argument_id=argument.id,
                url=str(source.url),
                title=source.title,
            )
        )


@router.post(
    "/discussions/{discussion_id}/arguments",
    response_model=ArgumentRead,
    status_code=status.HTTP_201_CREATED,
)
def create_argument(
    discussion_id: int,
    data: ArgumentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ArgumentRead:
    discussion = _get_discussion(db, discussion_id)
    argument = Argument(
        discussion_id=discussion.id,
        parent_id=None,
        author_id=current_user.id,
        content=data.content,
        stance=data.stance,
        depth=0,
    )
    db.add(argument)
    db.flush()
    _add_sources(db, argument, data.sources)
    payload = _notification_payload(
        discussion.id, argument.id, current_user.username, data.content
    )
    if discussion.author_id != current_user.id:
        notify(db, discussion.author_id, "discussion_reply", payload)
    notify_mentions(
        db,
        data.content,
        current_user.id,
        payload,
        exclude_ids={discussion.author_id},
    )
    db.commit()
    db.refresh(argument)
    return _single_argument(db, argument, current_user)


@router.post(
    "/arguments/{argument_id}/reply",
    response_model=ArgumentRead,
    status_code=status.HTTP_201_CREATED,
)
def reply_to_argument(
    argument_id: int,
    data: ArgumentCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ArgumentRead:
    parent = _get_argument(db, argument_id)
    if parent.depth >= MAX_ARGUMENT_DEPTH:
        raise HTTPException(
            status_code=400,
            detail=f"Достигнута максимальная глубина обсуждения ({MAX_ARGUMENT_DEPTH + 1} уровней)",
        )
    argument = Argument(
        discussion_id=parent.discussion_id,
        parent_id=parent.id,
        author_id=current_user.id,
        content=data.content,
        stance=data.stance,
        depth=parent.depth + 1,
    )
    db.add(argument)
    db.flush()
    _add_sources(db, argument, data.sources)
    payload = _notification_payload(
        parent.discussion_id,
        argument.id,
        current_user.username,
        data.content,
        parent.id,
    )
    if parent.author_id != current_user.id:
        notify(db, parent.author_id, "argument_reply", payload)
    notify_mentions(
        db,
        data.content,
        current_user.id,
        payload,
        exclude_ids={parent.author_id},
    )
    db.commit()
    db.refresh(argument)
    return _single_argument(db, argument, current_user)


@router.patch("/arguments/{argument_id}", response_model=ArgumentRead)
def update_argument(
    argument_id: int,
    data: ArgumentUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ArgumentRead:
    argument = _get_argument(db, argument_id)
    _ensure_argument_author(argument, current_user)
    if data.content is not None:
        argument.content = data.content
    if data.stance is not None:
        argument.stance = data.stance
    db.commit()
    db.refresh(argument)
    return _single_argument(db, argument, current_user)


@router.delete("/arguments/{argument_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_argument(
    argument_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    argument = _get_argument(db, argument_id)
    _ensure_argument_author(argument, current_user)
    db.delete(argument)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/arguments/{argument_id}/vote",
    response_model=VoteResult,
    status_code=status.HTTP_201_CREATED,
)
def vote_argument(
    argument_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> VoteResult:
    argument = _get_argument(db, argument_id)
    if argument.author_id == current_user.id:
        raise HTTPException(
            status_code=400, detail="Нельзя голосовать за собственный аргумент"
        )
    existing = db.scalar(
        select(ArgumentVote).where(
            ArgumentVote.argument_id == argument.id,
            ArgumentVote.user_id == current_user.id,
        )
    )
    if existing is not None:
        raise HTTPException(status_code=409, detail="Вы уже голосовали за этот аргумент")
    db.add(ArgumentVote(argument_id=argument.id, user_id=current_user.id))
    notify(
        db,
        argument.author_id,
        "argument_vote",
        {
            "discussion_id": argument.discussion_id,
            "argument_id": argument.id,
            "actor_username": current_user.username,
            "preview": preview(argument.content),
        },
    )
    db.commit()
    votes = _votes_map(db, [argument.id]).get(argument.id, 0)
    return VoteResult(argument_id=argument.id, votes=votes, my_vote=True)


@router.delete(
    "/arguments/{argument_id}/vote", status_code=status.HTTP_204_NO_CONTENT
)
def unvote_argument(
    argument_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    argument = _get_argument(db, argument_id)
    vote = db.scalar(
        select(ArgumentVote).where(
            ArgumentVote.argument_id == argument.id,
            ArgumentVote.user_id == current_user.id,
        )
    )
    if vote is None:
        raise HTTPException(status_code=404, detail="Голос не найден")
    db.delete(vote)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/arguments/{argument_id}/sources",
    response_model=SourceRead,
    status_code=status.HTTP_201_CREATED,
)
def add_source(
    argument_id: int,
    data: SourceInput,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SourceRead:
    argument = _get_argument(db, argument_id)
    _ensure_argument_author(argument, current_user)
    count = int(
        db.scalar(
            select(func.count())
            .select_from(ArgumentSource)
            .where(ArgumentSource.argument_id == argument.id)
        )
        or 0
    )
    if count >= 5:
        raise HTTPException(status_code=400, detail="Не больше 5 источников")
    source = ArgumentSource(
        argument_id=argument.id, url=str(data.url), title=data.title
    )
    db.add(source)
    db.commit()
    db.refresh(source)
    return _source_read(source)


@router.delete(
    "/arguments/{argument_id}/sources/{source_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_source(
    argument_id: int,
    source_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    argument = _get_argument(db, argument_id)
    _ensure_argument_author(argument, current_user)
    source = db.get(ArgumentSource, source_id)
    if source is None or source.argument_id != argument.id:
        raise HTTPException(status_code=404, detail="Источник не найден")
    db.delete(source)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
