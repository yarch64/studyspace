from fastapi import APIRouter

from app.api.v1 import (
    ai,
    auth,
    dashboard,
    discussions,
    documents,
    notes,
    notifications,
    rooms,
    search,
    statistics,
    users,
)
from app.websocket.room import router as ws_router

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(users.router)
api_router.include_router(dashboard.router)
api_router.include_router(rooms.router)
api_router.include_router(notes.router)
api_router.include_router(discussions.router)
api_router.include_router(documents.router)
api_router.include_router(statistics.router)
api_router.include_router(search.router)
api_router.include_router(notifications.router)
api_router.include_router(ai.router)
api_router.include_router(ws_router)
