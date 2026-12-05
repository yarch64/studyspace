import json
import re

from pydantic import ValidationError

from app.services.ai.base import AIProviderError, AIService
from app.services.ai.prompts import (
    AGGREGATE_PROMPT_TEMPLATE,
    CHUNK_PROMPT_TEMPLATE,
    SUMMARY_SYSTEM_PROMPT,
)
from app.services.ai.schemas import SummaryPayload, extract_json_object

DEFAULT_CHUNK_CHARS = 6000
DEFAULT_MAX_CHUNKS = 24
MAX_PARTIALS_CHARS = 14000


def normalize_text(text: str) -> str:
    text = text.replace("\r\n", "\n").replace("\r", "\n")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def split_text(text: str, chunk_chars: int = DEFAULT_CHUNK_CHARS) -> list[str]:
    paragraphs = [part.strip() for part in re.split(r"\n\s*\n", text) if part.strip()]
    chunks: list[str] = []
    current = ""

    for paragraph in paragraphs:
        if len(paragraph) > chunk_chars:
            if current:
                chunks.append(current)
                current = ""
            for start in range(0, len(paragraph), chunk_chars):
                chunks.append(paragraph[start : start + chunk_chars])
            continue

        candidate = f"{current}\n\n{paragraph}" if current else paragraph
        if len(candidate) <= chunk_chars:
            current = candidate
        else:
            chunks.append(current)
            current = paragraph

    if current:
        chunks.append(current)
    return chunks


class Summarizer:
    def __init__(
        self,
        provider: AIService,
        chunk_chars: int = DEFAULT_CHUNK_CHARS,
        max_chunks: int = DEFAULT_MAX_CHUNKS,
    ) -> None:
        self._provider = provider
        self._chunk_chars = chunk_chars
        self._max_chunks = max_chunks

    async def summarize(self, text: str) -> SummaryPayload:
        cleaned = normalize_text(text)
        if len(cleaned) < 40:
            raise ValueError("Текст слишком короткий для конспекта")

        chunks = split_text(cleaned, self._chunk_chars)[: self._max_chunks]
        partials: list[dict] = []

        for chunk in chunks:
            raw = await self._provider.complete_json(
                SUMMARY_SYSTEM_PROMPT,
                CHUNK_PROMPT_TEMPLATE.format(chunk=chunk),
            )
            try:
                partials.append(extract_json_object(raw))
            except (ValueError, json.JSONDecodeError) as exc:
                raise AIProviderError(
                    "Модель вернула некорректный JSON при обработке фрагмента"
                ) from exc

        if len(partials) == 1:
            aggregated = partials[0]
        else:
            serialized = json.dumps(partials, ensure_ascii=False)
            if len(serialized) > MAX_PARTIALS_CHARS:
                serialized = serialized[:MAX_PARTIALS_CHARS]
            raw = await self._provider.complete_json(
                SUMMARY_SYSTEM_PROMPT,
                AGGREGATE_PROMPT_TEMPLATE.format(partials=serialized),
            )
            try:
                aggregated = extract_json_object(raw)
            except (ValueError, json.JSONDecodeError) as exc:
                raise AIProviderError(
                    "Модель вернула некорректный JSON при сборке конспекта"
                ) from exc

        try:
            return SummaryPayload.model_validate(aggregated)
        except ValidationError as exc:
            raise AIProviderError("Модель вернула неполный конспект") from exc
