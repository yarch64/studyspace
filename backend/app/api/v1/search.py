from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.deps import get_current_user
from app.models import User
from app.schemas.search import (
    SearchDiscussionItem,
    SearchNoteItem,
    SearchResponse,
    SearchRoomItem,
    SearchUserItem,
)
from app.services import search as search_service

router = APIRouter(tags=["search"])


@router.get("/search", response_model=SearchResponse)
def global_search(
    q: str = Query(min_length=2, max_length=100),
    type: Literal["all", "notes", "rooms", "discussions", "users"] = Query(
        default="all"
    ),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SearchResponse:
    query = q.strip()
    response = SearchResponse()

    if type in ("all", "notes"):
        response.notes = [
            SearchNoteItem(**item)
            for item in search_service.search_notes(db, query)
        ]
    if type in ("all", "rooms"):
        response.rooms = [
            SearchRoomItem(**item)
            for item in search_service.search_rooms(db, query, current_user.id)
        ]
    if type in ("all", "discussions"):
        response.discussions = [
            SearchDiscussionItem(**item)
            for item in search_service.search_discussions(db, query)
        ]
    if type in ("all", "users"):
        response.users = [
            SearchUserItem(**item)
            for item in search_service.search_users(db, query)
        ]

    return response
