import html
import re
from datetime import UTC, datetime

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    HTTPException,
    Response,
    UploadFile,
    status,
)
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.deps import get_current_user
from app.models import Document, Note, NoteTag, Summary, Tag, User
from app.schemas.document import (
    DocumentDetail,
    DocumentRead,
    SummaryRead,
    SummaryUpdate,
)
from app.schemas.note import NoteDetail
from app.services import documents as doc_service
from app.services.activity import log_activity
from app.services.ai.gigachat import GigaChatProvider
from app.services.ai.queue import process_document
from app.services.ai.schemas import Flashcard, KeyConcept

router = APIRouter(prefix="/documents", tags=["documents"])


def _get_document(db: Session, document_id: int, user: User) -> Document:
    document = db.get(Document, document_id)
    if document is None or document.user_id != user.id:
        raise HTTPException(status_code=404, detail="Документ не найден")
    return document


def _summary_read(summary: Summary) -> SummaryRead:
    return SummaryRead(
        summary_content=summary.summary_content,
        key_concepts=[
            KeyConcept.model_validate(item) for item in summary.key_concepts or []
        ],
        main_points=[str(item) for item in summary.main_points or []],
        questions=[str(item) for item in summary.questions or []],
        flashcards=[
            Flashcard.model_validate(item) for item in summary.flashcards or []
        ],
        created_at=summary.created_at,
        updated_at=summary.updated_at,
    )


def _doc_read(document: Document, has_summary: bool) -> DocumentRead:
    return DocumentRead(
        id=document.id,
        original_filename=document.original_filename,
        mime_type=document.mime_type,
        size_bytes=document.size_bytes,
        status=document.status,
        error_message=document.error_message,
        text_length=len(document.text_content or ""),
        has_summary=has_summary,
        created_at=document.created_at,
        updated_at=document.updated_at,
    )


def _detail(db: Session, document: Document) -> DocumentDetail:
    summary = db.scalar(
        select(Summary).where(Summary.document_id == document.id)
    )
    base = _doc_read(document, summary is not None)
    return DocumentDetail(**base.model_dump(), summary=_summary_read(summary) if summary else None)


@router.get("", response_model=list[DocumentRead])
def list_documents(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[DocumentRead]:
    documents = db.scalars(
        select(Document)
        .where(Document.user_id == current_user.id)
        .order_by(Document.created_at.desc())
        .limit(100)
    ).all()
    summary_ids = set(
        db.scalars(
            select(Summary.document_id).where(Summary.user_id == current_user.id)
        ).all()
    )
    return [
        _doc_read(document, document.id in summary_ids) for document in documents
    ]


@router.post(
    "/upload", response_model=DocumentDetail, status_code=status.HTTP_201_CREATED
)
async def upload_document(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentDetail:
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="Файл пустой")
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"Файл больше {settings.MAX_UPLOAD_MB} МБ",
        )

    filename = doc_service.clean_filename(file.filename or "document")
    try:
        kind = doc_service.detect_kind(filename, content, file.content_type)
        text = doc_service.extract_text(content, kind)
    except doc_service.DocumentExtractionError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if len(text.strip()) < 20:
        raise HTTPException(
            status_code=400, detail="В документе слишком мало текста для конспекта"
        )

    storage_path = doc_service.store_file(current_user.id, kind, content)
    document = Document(
        user_id=current_user.id,
        original_filename=filename,
        storage_path=storage_path,
        mime_type=doc_service.mime_for(kind),
        size_bytes=len(content),
        status="uploaded",
        text_content=text,
    )
    db.add(document)
    db.flush()
    log_activity(
        db, current_user.id, "document_uploaded", {"document_id": document.id}
    )
    try:
        db.commit()
    except Exception:
        db.rollback()
        doc_service.delete_file(storage_path)
        raise
    db.refresh(document)
    return _detail(db, document)


@router.get("/{document_id}", response_model=DocumentDetail)
def get_document(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentDetail:
    document = _get_document(db, document_id, current_user)
    return _detail(db, document)


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    document = _get_document(db, document_id, current_user)
    doc_service.delete_file(document.storage_path)
    db.delete(document)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/{document_id}/generate-summary",
    response_model=DocumentDetail,
    status_code=status.HTTP_202_ACCEPTED,
)
def generate_summary(
    document_id: int,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentDetail:
    document = _get_document(db, document_id, current_user)
    if not GigaChatProvider.is_configured():
        raise HTTPException(
            status_code=400, detail="GigaChat не настроен на сервере"
        )
    if document.status == "processing":
        raise HTTPException(
            status_code=409, detail="Конспект уже генерируется"
        )
    document.status = "processing"
    document.error_message = None
    db.commit()
    db.refresh(document)
    background_tasks.add_task(process_document, document.id)
    return _detail(db, document)


@router.get("/{document_id}/summary", response_model=SummaryRead)
def get_summary(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SummaryRead:
    document = _get_document(db, document_id, current_user)
    summary = db.scalar(
        select(Summary).where(Summary.document_id == document.id)
    )
    if summary is None:
        raise HTTPException(status_code=404, detail="Конспект ещё не готов")
    return _summary_read(summary)


@router.patch("/{document_id}/summary", response_model=SummaryRead)
def update_summary(
    document_id: int,
    data: SummaryUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> SummaryRead:
    document = _get_document(db, document_id, current_user)
    summary = db.scalar(
        select(Summary).where(Summary.document_id == document.id)
    )
    if summary is None:
        raise HTTPException(status_code=404, detail="Конспект ещё не готов")

    if data.summary_content is not None:
        summary.summary_content = data.summary_content
    if data.key_concepts is not None:
        summary.key_concepts = [item.model_dump() for item in data.key_concepts]
    if data.main_points is not None:
        summary.main_points = [item.strip() for item in data.main_points if item.strip()]
    if data.questions is not None:
        summary.questions = [item.strip() for item in data.questions if item.strip()]
    if data.flashcards is not None:
        summary.flashcards = [item.model_dump() for item in data.flashcards]
    db.commit()
    db.refresh(summary)
    return _summary_read(summary)


def _excerpt(content: str, limit: int = 200) -> str:
    text = re.sub(r"<[^>]+>", " ", content or "")
    text = html.unescape(text)
    text = " ".join(text.split())
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def _escape(value: str) -> str:
    return html.escape(value, quote=False)


def _summary_html(document: Document, summary: Summary) -> str:
    parts = [
        f"<h1>Конспект: {_escape(document.original_filename)}</h1>",
        f"<p>{_escape(summary.summary_content)}</p>",
    ]
    concepts = summary.key_concepts or []
    if concepts:
        parts.append("<h2>Ключевые понятия</h2><ul>")
        for item in concepts:
            concept = KeyConcept.model_validate(item)
            parts.append(
                f"<li><strong>{_escape(concept.term)}</strong> — "
                f"{_escape(concept.explanation)}</li>"
            )
        parts.append("</ul>")
    if summary.main_points:
        parts.append("<h2>Основные тезисы</h2><ul>")
        parts.extend(f"<li>{_escape(str(point))}</li>" for point in summary.main_points)
        parts.append("</ul>")
    if summary.questions:
        parts.append("<h2>Вопросы для самопроверки</h2><ol>")
        parts.extend(f"<li>{_escape(str(question))}</li>" for question in summary.questions)
        parts.append("</ol>")
    cards = summary.flashcards or []
    if cards:
        parts.append("<h2>Карточки</h2><ul>")
        for item in cards:
            card = Flashcard.model_validate(item)
            parts.append(
                f"<li><strong>{_escape(card.question)}</strong> — "
                f"{_escape(card.answer)}</li>"
            )
        parts.append("</ul>")
    return "".join(parts)


def _attach_tag(db: Session, note: Note, name: str) -> None:
    tag = db.scalar(select(Tag).where(Tag.name == name))
    if tag is None:
        tag = Tag(name=name)
        db.add(tag)
        db.flush()
    db.add(NoteTag(note_id=note.id, tag_id=tag.id))


@router.post(
    "/{document_id}/summary/to-note",
    response_model=NoteDetail,
    status_code=status.HTTP_201_CREATED,
)
def summary_to_note(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> NoteDetail:
    document = _get_document(db, document_id, current_user)
    summary = db.scalar(
        select(Summary).where(Summary.document_id == document.id)
    )
    if summary is None:
        raise HTTPException(status_code=404, detail="Конспект ещё не готов")

    note = Note(
        user_id=current_user.id,
        title=f"Конспект: {document.original_filename}"[:200],
        content=_summary_html(document, summary),
        visibility="private",
    )
    db.add(note)
    db.flush()
    _attach_tag(db, note, "конспект")
    log_activity(
        db,
        current_user.id,
        "note_created",
        {"note_id": note.id, "source": "summary"},
    )
    db.commit()
    db.refresh(note)
    return NoteDetail(
        id=note.id,
        title=note.title,
        excerpt=_excerpt(note.content),
        visibility="private",
        tags=["конспект"],
        links_count=0,
        author_id=current_user.id,
        author_username=current_user.username,
        created_at=note.created_at,
        updated_at=note.updated_at,
        published_at=None,
        content=note.content,
    )
