import io
import re
import uuid
from pathlib import Path

from pypdf import PdfReader

from app.core.config import settings


class DocumentExtractionError(Exception):
    pass


PDF_MIME = "application/pdf"
TXT_MIME = "text/plain"


def clean_filename(filename: str) -> str:
    name = Path(filename or "document").name
    name = re.sub(r"[\x00-\x1f\x7f]", "", name).strip()
    return name[:255] or "document"


def detect_kind(filename: str, content: bytes, content_type: str | None) -> str:
    suffix = Path(filename).suffix.lower()
    if content.startswith(b"%PDF") or suffix == ".pdf" or content_type == PDF_MIME:
        return "pdf"
    if suffix == ".txt" or (content_type or "").startswith("text/"):
        return "txt"
    raise DocumentExtractionError("Поддерживаются только файлы PDF и TXT")


def _decode_text(content: bytes) -> str:
    for encoding in ("utf-8-sig", "utf-8", "cp1251"):
        try:
            return content.decode(encoding)
        except UnicodeDecodeError:
            continue
    raise DocumentExtractionError("Не удалось определить кодировку текстового файла")


def extract_text(content: bytes, kind: str) -> str:
    if kind == "txt":
        text = _decode_text(content)
    else:
        try:
            reader = PdfReader(io.BytesIO(content))
            if reader.is_encrypted:
                reader.decrypt("")
            pages = [page.extract_text() or "" for page in reader.pages]
            text = "\n".join(pages)
        except Exception as exc:
            raise DocumentExtractionError(
                "Не удалось прочитать PDF. Убедитесь, что файл не повреждён."
            ) from exc

    text = text.replace("\r\n", "\n").replace("\x00", "")
    if not text.strip():
        raise DocumentExtractionError("В документе не найден текст")
    return text


def mime_for(kind: str) -> str:
    return PDF_MIME if kind == "pdf" else TXT_MIME


def store_file(user_id: int, kind: str, content: bytes) -> str:
    base = Path(settings.UPLOAD_DIR)
    user_dir = base / str(user_id)
    user_dir.mkdir(parents=True, exist_ok=True)
    target = user_dir / f"{uuid.uuid4().hex}.{kind}"
    target.write_bytes(content)
    return str(target)


def delete_file(storage_path: str) -> None:
    base = Path(settings.UPLOAD_DIR).resolve()
    try:
        target = Path(storage_path).resolve()
    except OSError:
        return
    if base in target.parents or target.parent == base:
        try:
            target.unlink(missing_ok=True)
        except OSError:
            pass
