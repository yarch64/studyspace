import logging

from sqlalchemy import select

from app.core.db import SessionLocal
from app.models import Document, Summary
from app.services.ai.base import AIProviderError, AIService
from app.services.ai.gigachat import GigaChatProvider
from app.services.ai.summarizer import Summarizer

logger = logging.getLogger(__name__)


async def process_document(
    document_id: int, provider: AIService | None = None
) -> None:
    """Обрабатывает документ и сохраняет конспект. Статус хранится в БД."""
    with SessionLocal() as db:
        document = db.get(Document, document_id)
        if document is None:
            return

        try:
            if provider is None:
                if not GigaChatProvider.is_configured():
                    raise AIProviderError("GigaChat не настроен на сервере")
                provider = GigaChatProvider()

            summarizer = Summarizer(provider)
            result = await summarizer.summarize(document.text_content or "")

            summary = db.scalar(
                select(Summary).where(Summary.document_id == document.id)
            )
            if summary is None:
                summary = Summary(
                    document_id=document.id,
                    user_id=document.user_id,
                    summary_content=result.summary,
                    key_concepts=[item.model_dump() for item in result.key_concepts],
                    main_points=list(result.main_points),
                    questions=list(result.questions),
                    flashcards=[item.model_dump() for item in result.flashcards],
                )
                db.add(summary)
            else:
                summary.summary_content = result.summary
                summary.key_concepts = [
                    item.model_dump() for item in result.key_concepts
                ]
                summary.main_points = list(result.main_points)
                summary.questions = list(result.questions)
                summary.flashcards = [item.model_dump() for item in result.flashcards]

            document.status = "ready"
            document.error_message = None
            db.commit()
        except Exception as exc:
            logger.exception("Не удалось обработать документ %s", document_id)
            db.rollback()
            document = db.get(Document, document_id)
            if document is None:
                return
            document.status = "failed"
            if isinstance(exc, (AIProviderError, ValueError)):
                document.error_message = str(exc)[:500]
            else:
                document.error_message = (
                    "Не удалось обработать документ. Исходный файл сохранён, "
                    "попробуйте сгенерировать конспект ещё раз."
                )
            db.commit()
