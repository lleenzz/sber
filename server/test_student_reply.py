import os
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient

from .main import app


class StudentReplyTests(unittest.TestCase):
    def test_failed_generation_can_be_retried_without_duplicate_turn_or_hint(self):
        with TemporaryDirectory() as folder, patch.dict(os.environ, {
            "TUTOR_DB": str(Path(folder) / "test.db"),
            "GIGACHAT_AUTH_KEY": "test",
            "GIGACHAT_TUTOR_MODEL": "selected-tutor",
        }):
            os.environ.pop("TUTOR_INVITE_HASHES", None)
            with TestClient(app) as client, patch("server.student_reply.gigachat.complete") as complete:
                created = client.post("/sessions?module=physics").json()
                headers = {"Authorization": "Bearer " + created["token"]}
                turn = {"simpler": True, "request_id": "quality-retry-0001"}
                complete.side_effect = [
                    httpx.ReadTimeout("timeout"),
                    '{"intent":"hint","notes":"Внутренняя проверка","feedback":"Готовый путь 200 м",'
                    '"next_step":"Перечитай единицу времени."}',
                ]
                self.assertEqual(client.post("/session/turns", headers=headers, json=turn).status_code, 503)
                self.assertEqual(client.get("/session", headers=headers).json(), created["session"])
                success = client.post("/session/turns", headers=headers, json=turn)
                self.assertEqual(success.status_code, 200)
                session = success.json()
                self.assertEqual(session["understanding"]["hints"], 1)
                self.assertEqual(session["messages"][-1]["text"], "Перечитай единицу времени.")
                self.assertEqual(client.post("/session/turns", headers=headers, json=turn).json(), session)
                self.assertEqual(complete.call_count, 2)
                self.assertEqual(complete.call_args.kwargs["model"], "selected-tutor")
                self.assertNotIn("Внутренняя проверка", success.text)
