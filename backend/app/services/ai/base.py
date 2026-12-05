from abc import ABC, abstractmethod


class AIProviderError(Exception):
    """Безопасная для клиента ошибка AI-провайдера (без секретов и контента)."""


class AIService(ABC):
    @abstractmethod
    async def chat(
        self,
        messages: list[dict[str, str]],
        temperature: float = 0.2,
        max_tokens: int | None = None,
    ) -> str:
        """Возвращает текстовый ответ модели."""

    @abstractmethod
    async def complete_json(self, system_prompt: str, user_prompt: str) -> str:
        """Возвращает сырой JSON-ответ модели для последующей валидации Pydantic."""
