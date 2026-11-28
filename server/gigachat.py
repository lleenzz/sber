"""GigaChat REST transport with cached OAuth credentials."""

import os
import ssl
import time
from functools import cached_property
from pathlib import Path
from threading import Lock
from uuid import uuid4

import httpx
from dotenv import load_dotenv

OAUTH_URL = "https://ngw.devices.sberbank.ru:9443/api/v2/oauth"
CHAT_URL = "https://api.giga.chat/v1/chat/completions"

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
            timeout=httpx.Timeout(9.0, connect=4.0),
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

    def complete(self, key: str, messages: list[dict], schema: dict | None = None) -> str:
        scope = os.getenv("GIGACHAT_SCOPE") or "GIGACHAT_API_PERS"
        payload = {
            "model": os.getenv("GIGACHAT_MODEL") or "GigaChat-2",
            "messages": messages,
            "temperature": 0.1,
            "max_tokens": 900,

        }
        if schema is not None:
            payload["response_format"] = {"type": "json_schema", "schema": schema, "strict": True}
        client = self.client
        token = self._access_token(client, key, scope)
        response = client.post(CHAT_URL, headers={"Authorization": f"Bearer {token}"}, json=payload)
        if response.status_code == 401:
            token = self._access_token(client, key, scope, rejected=token)
            response = client.post(CHAT_URL, headers={"Authorization": f"Bearer {token}"}, json=payload)
        response.raise_for_status()
        return response.json()["choices"][0]["message"]["content"]


gigachat = GigaChat()
