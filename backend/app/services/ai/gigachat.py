import asyncio
import base64
import time
import uuid

import httpx

from app.core.config import Settings, settings
from app.services.ai.base import AIProviderError, AIService


class GigaChatProvider(AIService):
    def __init__(self, config: Settings | None = None) -> None:
        cfg = config or settings
        self._client_id = cfg.GIGACHAT_CLIENT_ID
        self._client_secret = cfg.GIGACHAT_CLIENT_SECRET
        self._scope = cfg.GIGACHAT_SCOPE
        self._model = cfg.GIGACHAT_MODEL
        self._oauth_url = cfg.GIGACHAT_OAUTH_URL
        self._api_url = cfg.GIGACHAT_API_URL
        self._verify_ssl = cfg.GIGACHAT_VERIFY_SSL
        self._timeout = cfg.GIGACHAT_TIMEOUT_SECONDS
        self._access_token: str | None = None
        self._expires_at: float = 0.0
        self._lock = asyncio.Lock()

    @property
    def model(self) -> str:
        return self._model

    @staticmethod
    def is_configured() -> bool:
        return bool(settings.GIGACHAT_CLIENT_ID and settings.GIGACHAT_CLIENT_SECRET)

    def _basic_auth(self) -> str:
        raw = f"{self._client_id}:{self._client_secret}".encode("utf-8")
        return base64.b64encode(raw).decode("ascii")

    async def _fetch_token(self) -> None:
        headers = {
            "Authorization": f"Basic {self._basic_auth()}",
            "RqUID": str(uuid.uuid4()),
            "Content-Type": "application/x-www-form-urlencoded",
            "Accept": "application/json",
        }
        try:
            async with httpx.AsyncClient(verify=self._verify_ssl, timeout=self._timeout) as client:
                response = await client.post(
                    self._oauth_url,
                    headers=headers,
                    content=f"scope={self._scope}",
                )
        except httpx.HTTPError as exc:
            raise AIProviderError("GigaChat недоступен: ошибка соединения") from exc

        if response.status_code != 200:
            raise AIProviderError(
                f"GigaChat: не удалось получить access token ({response.status_code})"
            )

        data = response.json()
        token = data.get("access_token")
        if not token:
            raise AIProviderError("GigaChat: ответ без access_token")

        self._access_token = token
        expires_at_ms = data.get("expires_at")
        self._expires_at = (
            expires_at_ms / 1000 if expires_at_ms else time.time() + 1500
        )

    async def _get_token(self, force: bool = False) -> str:
        async with self._lock:
            if force or not self._access_token or time.time() >= self._expires_at - 60:
                await self._fetch_token()
            assert self._access_token is not None
            return self._access_token

    async def _chat_once(
        self, token: str, payload: dict
    ) -> tuple[int, dict]:
        try:
            async with httpx.AsyncClient(verify=self._verify_ssl, timeout=self._timeout) as client:
                response = await client.post(
                    f"{self._api_url}/chat/completions",
                    headers={"Authorization": f"Bearer {token}"},
                    json=payload,
                )
        except httpx.HTTPError as exc:
            raise AIProviderError("GigaChat недоступен: ошибка соединения") from exc
        try:
            body = response.json()
        except ValueError:
            body = {}
        return response.status_code, body

    async def chat(
        self,
        messages: list[dict[str, str]],
        temperature: float = 0.2,
        max_tokens: int | None = None,
    ) -> str:
        payload: dict = {
            "model": self._model,
            "messages": messages,
            "temperature": temperature,
        }
        if max_tokens is not None:
            payload["max_tokens"] = max_tokens

        token = await self._get_token()
        status_code, body = await self._chat_once(token, payload)
        if status_code == 401:
            token = await self._get_token(force=True)
            status_code, body = await self._chat_once(token, payload)

        if status_code != 200:
            message = body.get("message") if isinstance(body, dict) else None
            raise AIProviderError(
                f"GigaChat: ошибка генерации ({status_code})"
                + (f": {message}" if message else "")
            )

        try:
            content = body["choices"][0]["message"]["content"]
        except (KeyError, IndexError, TypeError) as exc:
            raise AIProviderError("GigaChat: неожиданный формат ответа") from exc
        if not isinstance(content, str) or not content.strip():
            raise AIProviderError("GigaChat: пустой ответ модели")
        return content

    async def complete_json(self, system_prompt: str, user_prompt: str) -> str:
        return await self.chat(
            [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            temperature=0.1,
        )
