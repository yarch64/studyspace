from fastapi import APIRouter, Depends

from app.core.deps import get_current_user
from app.models import User
from app.services.ai.gigachat import GigaChatProvider

router = APIRouter(prefix="/ai", tags=["ai"])


@router.get("/status")
def ai_status(current_user: User = Depends(get_current_user)) -> dict[str, object]:
    return {
        "provider": "gigachat",
        "configured": GigaChatProvider.is_configured(),
        "model": GigaChatProvider().model,
    }
