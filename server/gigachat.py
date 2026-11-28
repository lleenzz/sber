"""GigaChat REST transport with cached OAuth credentials."""

import logging
import os
import ssl
import time
from functools import cached_property
from pathlib import Path
from threading import Lock
from typing import Literal
from uuid import uuid4

import httpx
from dotenv import load_dotenv

OAUTH_URL = "https://ngw.devices.sberbank.ru:9443/api/v2/oauth"
CHAT_URL = "https://api.giga.chat/v1/chat/completions"
TutorModel = Literal["GigaChat-2", "GigaChat-2-Pro", "GigaChat-2-Max", "GigaChat-3-Ultra"]

logger = logging.getLogger("uvicorn.error.gigachat")

load_dotenv(Path(__file__).resolve().parents[1] / ".env")


class GigaChat:
    def __init__(self):
        self._lock = Lock()
        self._token = ""
        self._credentials = None
        self._expires_at = 0.0

    @cached_property
    def client(self) -> httpx.Client:
        tls = ssl.create_default_context()
        ca_bundle = os.getenv("GIGACHAT_CA_BUNDLE")
        if ca_bundle:
            tls.load_verify_locations(cafile=ca_bundle)
        return httpx.Client(
            transport=httpx.HTTPTransport(verify=tls, retries=1),
            timeout=httpx.Timeout(16.0, connect=4.0),
        )

    def _access_token(self, client: httpx.Client, key: str, scope: str, rejected: str = "") -> str:
        with self._lock:
            if (
                self._credentials == (key, scope)
                and self._token != rejected
                and time.time() + 30 < self._expires_at
            ):
                return self._token
            response = client.post(
                OAUTH_URL,
                headers={"Authorization": f"Basic {key}", "RqUID": str(uuid4())},
                data={"scope": scope},
            )
            response.raise_for_status()
            data = response.json()
            expires_at = float(data["expires_at"])
            self._expires_at = expires_at / 1000 if expires_at >= 10**12 else expires_at
            self._token = data["access_token"]
            self._credentials = (key, scope)
            return self._token

    def complete(
        self, key: str, messages: list[dict], schema: dict | None = None, *, max_tokens: int = 900, model: str | None = None,
    ) -> str:
        scope = os.getenv("GIGACHAT_SCOPE") or "GIGACHAT_API_PERS"
        payload = {
            "model": model or os.getenv("GIGACHAT_MODEL") or "GigaChat-2",
            "messages": messages,
            "temperature": 0.1,
            "max_tokens": max_tokens,
        }
        if schema is not None:
            payload["response_format"] = {"type": "json_schema", "schema": schema, "strict": True}
        started = time.monotonic()
        status = "error"
        usage = {}
        try:
            client = self.client
            token = self._access_token(client, key, scope)
            response = client.post(CHAT_URL, headers={"Authorization": f"Bearer {token}"}, json=payload)
            if response.status_code == 401:
                token = self._access_token(client, key, scope, rejected=token)
                response = client.post(CHAT_URL, headers={"Authorization": f"Bearer {token}"}, json=payload)
            status = response.status_code
            response.raise_for_status()
            result = response.json()
            choice = result["choices"][0]
            if isinstance(result.get("usage"), dict):
                usage = result["usage"]
            content = choice["message"]["content"]
            if choice.get("finish_reason") == "length" or not isinstance(content, str):
                raise ValueError("Incomplete GigaChat response")
            status = "ok"
            return content
        finally:
            logger.info(
                "GigaChat model=%s status=%s duration_ms=%.0f prompt_tokens=%s completion_tokens=%s",
                payload["model"], status, (time.monotonic() - started) * 1000,
                usage.get("prompt_tokens"), usage.get("completion_tokens"),
            )


gigachat = GigaChat()
