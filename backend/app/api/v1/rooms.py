import secrets

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, aliased

from app.core.db import get_db
from app.core.deps import get_current_user
from app.models import Room, RoomMember, RoomTimer, User, UserSession
from app.models.room import ROOM_CATEGORIES
from app.schemas.room import (
    JoinByCodeRequest,
    JoinRoomRequest,
    MemberRead,
    RoomCreate,
    RoomDetail,
    RoomHistoryItem,
    RoomListItem,
    RoomUpdate,
)
from app.services import rooms as room_service

router = APIRouter(prefix="/rooms", tags=["rooms"])


def _owner_username(db: Session, room: Room) -> str:
    owner = db.get(User, room.owner_id)
    return owner.username if owner else "unknown"


@router.get("", response_model=list[RoomListItem])
def list_rooms(
    category: str | None = Query(default=None),
    search: str | None = Query(default=None, max_length=120),
    mine: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[RoomListItem]:
    if category is not None and category not in ROOM_CATEGORIES:
        raise HTTPException(status_code=400, detail="Неизвестная категория")

    counts = (
        select(RoomMember.room_id, func.count().label("cnt"))
        .group_by(RoomMember.room_id)
        .subquery()
    )
    mine_member = aliased(RoomMember)

    stmt = (
        select(
            Room,
            User.username,
            func.coalesce(counts.c.cnt, 0).label("members_count"),
            mine_member.role,
        )
        .join(User, User.id == Room.owner_id)
        .outerjoin(counts, counts.c.room_id == Room.id)
        .outerjoin(
            mine_member,
            (mine_member.room_id == Room.id) & (mine_member.user_id == current_user.id),
        )
    )

    if mine:
        stmt = stmt.where(mine_member.id.is_not(None))
    else:
        stmt = stmt.where(
            or_(Room.visibility == "public", mine_member.id.is_not(None))
        )
    if category:
        stmt = stmt.where(Room.category == category)
    if search and search.strip():
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(Room.title.ilike(pattern), Room.description.ilike(pattern))
        )

    stmt = stmt.order_by(Room.created_at.desc()).limit(100)
    rows = db.execute(stmt).all()
    return [
        room_service.room_list_item(room, username, int(count), role)
        for room, username, count, role in rows
    ]


@router.post("", response_model=RoomDetail, status_code=status.HTTP_201_CREATED)
def create_room(
    data: RoomCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RoomDetail:
    room = Room(
        owner_id=current_user.id,
        title=data.title.strip(),
        description=(data.description or "").strip() or None,
        category=data.category,
        visibility=data.visibility,
        max_members=data.max_members,
        invite_code=(
            room_service.generate_invite_code(db) if data.visibility == "private" else None
        ),
    )
    db.add(room)
    db.flush()
    db.add(RoomMember(room_id=room.id, user_id=current_user.id, role="owner"))
    db.add(RoomTimer(room_id=room.id))
    db.commit()
    db.refresh(room)
    return room_service.room_detail(db, room, room_service.get_membership(db, room.id, current_user.id), current_user.username)


@router.get("/{room_id}", response_model=RoomDetail)
def get_room_detail(
    room_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RoomDetail:
    room = room_service.get_room(db, room_id)
    membership = room_service.get_membership(db, room.id, current_user.id)
    room_service.ensure_can_view(room, membership)
    owner = db.get(User, room.owner_id)
    return room_service.room_detail(db, room, membership, owner.username if owner else "unknown")


@router.patch("/{room_id}", response_model=RoomDetail)
def update_room(
    room_id: int,
    data: RoomUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RoomDetail:
    room = room_service.get_room(db, room_id)
    membership = room_service.ensure_member(
        room_service.get_membership(db, room.id, current_user.id)
    )
    if membership.role != "owner":
        raise HTTPException(status_code=403, detail="Редактировать комнату может только владелец")

    if data.max_members is not None:
        current_count = room_service.member_count(db, room.id)
        if data.max_members < current_count:
            raise HTTPException(
                status_code=400,
                detail=f"В комнате уже {current_count} участников",
            )
        room.max_members = data.max_members
    if data.title is not None:
        room.title = data.title.strip()
    if data.description is not None:
        room.description = data.description.strip() or None
    if data.category is not None:
        room.category = data.category
    if data.visibility is not None:
        room.visibility = data.visibility
        if data.visibility == "private" and not room.invite_code:
            room.invite_code = room_service.generate_invite_code(db)
        if data.visibility == "public":
            room.invite_code = None

    db.commit()
    db.refresh(room)
    return room_service.room_detail(db, room, membership, current_user.username)


@router.delete("/{room_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_room(
    room_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    room = room_service.get_room(db, room_id)
    if room.owner_id != current_user.id:
        raise HTTPException(status_code=403, detail="Удалить комнату может только владелец")
    db.delete(room)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/join-by-code", response_model=RoomDetail)
def join_by_code(
    data: JoinByCodeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RoomDetail:
    room = db.scalar(select(Room).where(Room.invite_code == data.invite_code.strip()))
    if room is None:
        raise HTTPException(status_code=404, detail="Комната с таким кодом не найдена")

    membership = room_service.get_membership(db, room.id, current_user.id)
    if membership is None:
        if room_service.member_count(db, room.id) >= room.max_members:
            raise HTTPException(status_code=409, detail="В комнате нет свободных мест")
        membership = RoomMember(
            room_id=room.id, user_id=current_user.id, role="member"
        )
        db.add(membership)
        db.commit()
        db.refresh(membership)

    return room_service.room_detail(
        db, room, membership, _owner_username(db, room)
    )


@router.post("/{room_id}/join", response_model=RoomDetail)
def join_room(
    room_id: int,
    data: JoinRoomRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> RoomDetail:
    room = room_service.get_room(db, room_id)
    membership = room_service.get_membership(db, room.id, current_user.id)
    if membership is not None:
        return room_service.room_detail(
            db, room, membership, _owner_username(db, room)
        )

    if room.visibility == "private" and not room_service.invite_code_matches(
        room, data.invite_code
    ):
        raise HTTPException(status_code=403, detail="Неверный код приглашения")

    if room_service.member_count(db, room.id) >= room.max_members:
        raise HTTPException(status_code=409, detail="В комнате нет свободных мест")

    membership = RoomMember(room_id=room.id, user_id=current_user.id, role="member")
    db.add(membership)
    db.commit()
    db.refresh(membership)
    return room_service.room_detail(
        db, room, membership, _owner_username(db, room)
    )


@router.post("/{room_id}/leave", status_code=status.HTTP_204_NO_CONTENT)
def leave_room(
    room_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    room = room_service.get_room(db, room_id)
    membership = room_service.ensure_member(
        room_service.get_membership(db, room.id, current_user.id)
    )
    if membership.role == "owner":
        raise HTTPException(
            status_code=400,
            detail="Владелец не может покинуть комнату — удалите её",
        )
    room_service.end_member_sessions(db, room.id, current_user.id)
    db.delete(membership)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{room_id}/members", response_model=list[MemberRead])
def get_room_members(
    room_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[MemberRead]:
    room = room_service.get_room(db, room_id)
    membership = room_service.get_membership(db, room.id, current_user.id)
    room_service.ensure_can_view(room, membership)
    return room_service.members_list(db, room.id)


@router.get("/{room_id}/history", response_model=list[RoomHistoryItem])
def get_room_history(
    room_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[RoomHistoryItem]:
    room = room_service.get_room(db, room_id)
    room_service.ensure_member(room_service.get_membership(db, room.id, current_user.id))
    rows = db.execute(
        select(UserSession, User.username)
        .join(User, User.id == UserSession.user_id)
        .where(UserSession.room_id == room.id)
        .order_by(UserSession.started_at.desc())
        .limit(100)
    ).all()
    return [
        RoomHistoryItem(
            user_id=session.user_id,
            username=username,
            started_at=session.started_at,
            ended_at=session.ended_at,
            duration_seconds=session.duration_seconds,
        )
        for session, username in rows
    ]
