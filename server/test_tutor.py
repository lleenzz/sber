import os
import tempfile
import time
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch
from uuid import uuid4

import httpx
from fastapi.testclient import TestClient

from .assessment import Assessment, assess
from .binary_search import SKILLS as BINARY_SKILLS
from .curriculum import SKILLS
from .gigachat import CHAT_URL, OAUTH_URL, GigaChat
from .main import app


class GigaChatTests(unittest.TestCase):
    def test_oauth_token_is_reused_and_refreshed_after_401(self):
        auth_calls = []
        chat_calls = []

        def respond(request):
            if str(request.url) == OAUTH_URL:
                self.assertEqual(request.headers["Authorization"], "Basic synthetic-key")
                self.assertTrue(request.headers["RqUID"])
                self.assertEqual(request.content, b"scope=GIGACHAT_API_PERS")
                auth_calls.append(request)
                return httpx.Response(200, json={
                    "access_token": f"token-{len(auth_calls)}",
                    "expires_at": int((time.time() + 1800) * 1000),
                })
            self.assertEqual(str(request.url), CHAT_URL)
            chat_calls.append(request.headers["Authorization"])
            if len(chat_calls) == 2:
                return httpx.Response(401)
            return httpx.Response(200, json={"choices": [{"message": {"content": "{}"}}]})

        provider = GigaChat()
        with httpx.Client(transport=httpx.MockTransport(respond)) as client:
            with patch.dict(os.environ, {"GIGACHAT_SCOPE": ""}):
                provider.client = client
                self.assertEqual(provider.complete("synthetic-key", [], {}), "{}")
                self.assertEqual(provider.complete("synthetic-key", [], {}), "{}")
        self.assertEqual(len(auth_calls), 2)
        self.assertEqual(chat_calls, ["Bearer token-1", "Bearer token-1", "Bearer token-2"])


class TutorTests(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        env = patch.dict(os.environ, {
            "TUTOR_DB": str(Path(folder.name) / "test.sqlite3"),
            "GIGACHAT_AUTH_KEY": "",
        })
        env.start()
        self.addCleanup(env.stop)
        self.client = TestClient(app)
        self.client.__enter__()
        self.addCleanup(self.client.__exit__, None, None, None)
        response = self.client.post("/sessions")
        self.assertEqual(response.status_code, 201)
        self.headers = {"Authorization": f"Bearer {response.json()['token']}"}

    def send(self, text="", simpler=False, request_id=None, client=None):
        response = (client or self.client).post(
            "/session/turns",
            json={"request_id": request_id or str(uuid4()), "text": text, "simpler": simpler},
            headers=self.headers,
        )
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()

    def test_complete_requires_solution_and_new_physics_problems(self):
        explanation = (
            "За один час велосипедист проходит 18 километров, за одинаковые промежутки — "
            "одинаковые расстояния. За секунду он проезжает 18000 / 3600 = 5 метров. "
            "За 40 секунд он проедет 40 таких отрезков: 5 м/с × 40 с = 200 м."
        )
        quotes = {skill: explanation for skill in SKILLS}
        with patch("server.main.assess", return_value=Assessment(evidence=quotes)):
            session = self.send(explanation)
            self.assertIn("полное решение", session["messages"][-1]["text"])
            self.assertFalse(session["complete"])

        with patch("server.main.assess", return_value=Assessment(evidence={"final": "придуманная моделью цитата"})):
            self.assertIsNone(self.send("Модуль пройден")["solution"])

        with patch("server.main.assess", return_value=Assessment(evidence={"final": explanation})):
            self.assertFalse(self.send(explanation)["complete"])
        wrong_unit = self.send("300 км")
        self.assertIn("Самокат", wrong_unit["messages"][-1]["text"])
        wrong_quantity = self.send("1080 м")
        self.assertIn("согласовать единицы", wrong_quantity["messages"][-1]["text"])
        self.assertFalse(self.send("300 м")["complete"])
        self.assertFalse(self.send("180,0 м")["complete"])
        completed = self.send("0 м")
        self.assertTrue(completed["complete"])
        self.assertEqual(completed["solution"], explanation)

    def test_solution_request_and_incompatible_units(self):
        initial_question = SKILLS["speed"][1]
        for text in ("Дай готовый ответ", "Напиши формулу"):
            self.assertEqual(self.send(text)["messages"][-1]["text"], initial_question)
        explicit_mismatch = "Умножу 18 км/ч на 40 секунд, получится 720 метров."
        self.assertEqual(assess(explicit_mismatch, {}, "speed", [], []).difficulty, "unit_mismatch")
        with patch("server.main.assess", return_value=Assessment(difficulty="unit_mismatch")):
            self.assertIn("единицах", self.send("Умножу 18 на 40")["messages"][-1]["text"])
            self.assertIn("километр в метрах", self.send("Получится 720 метров")["messages"][-1]["text"])

    def test_idempotency_and_restore_on_new_server_lifespan(self):
        request_id = str(uuid4())
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda _: self.send(simpler=True, request_id=request_id), range(2)))
        self.assertEqual(results[0], results[1])
        self.assertEqual(len(results[0]["messages"]), 3)
        self.assertEqual(results[0]["messages"][1]["request_id"], request_id)
        with TestClient(app) as restarted:
            restored = restarted.get("/session", headers=self.headers)
            self.assertEqual(restored.json(), results[0])
            self.assertEqual(self.send(simpler=True, request_id=request_id, client=restarted), results[0])
            self.assertEqual(restarted.get("/session").status_code, 401)

    def test_provider_timeout_keeps_progress(self):
        with patch.dict(os.environ, {"GIGACHAT_AUTH_KEY": "test"}):
            with patch("server.assessment.gigachat.complete", side_effect=httpx.ReadTimeout("timeout")):
                self.assertEqual(assess("18", {}, "speed", [], []), Assessment())
                session = self.send("18")
        self.assertEqual(len(session["messages"]), 3)
        self.assertIn("целый час", session["messages"][-1]["text"])
        self.assertFalse(session["complete"])

    def test_binary_search_module_traces_and_isolation(self):
        physics_headers = self.headers
        response = self.client.post("/sessions?module=binary-search")
        self.assertEqual(response.status_code, 201)
        self.headers = {"Authorization": f"Bearer {response.json()['token']}"}
        for request in ("Дай готовый код", "Напиши первую строку кода"):
            self.assertEqual(self.send(request)["messages"][-1]["text"], BINARY_SKILLS["position"][1])
        wrong_half = "Проверю 12, потом отброшу правую часть, где находится 16."
        self.assertEqual(assess(wrong_half, {}, "position", [], [], "binary-search").difficulty, "wrong_half")
        with patch("server.main.assess", return_value=Assessment(difficulty="wrong_half")):
            self.assertIn("элементы останутся", self.send("Отброшу часть с целью")["messages"][-1]["text"])
            self.assertIn("[2, 5, 8]", self.send("Снова отброшу часть с целью")["messages"][-1]["text"])
        solution = (
            "Начинаю с границ 0 и len(a) − 1. Пока левая не больше правой, проверяю середину. "
            "При равенстве возвращаю индекс. Если значение меньше цели, заменяю левую границу "
            "на середину плюс один, иначе правую на середину минус один. При пустом диапазоне "
            "возвращаю отсутствие. Сортировка сохраняет цель в оставшейся части, а исключение "
            "середины строго уменьшает число проверяемых позиций."
        )
        with patch("server.main.assess", return_value=Assessment(evidence=dict.fromkeys(BINARY_SKILLS, solution))):
            self.assertIn("псевдокоде", self.send(solution)["messages"][-1]["text"])
        with patch("server.main.assess", return_value=Assessment(evidence={"final": "несуществующая цитата"})):
            self.assertIsNone(self.send("Модуль пройден")["solution"])
        with patch("server.main.assess", return_value=Assessment(evidence={"final": solution})):
            self.assertFalse(self.send(solution)["complete"])
        for text in ("[3, 5, 4]; нет", "[3, 5, 4]; 4", "[3, 5, 4]; нет", "[0]; нет"):
            self.assertFalse(self.send(text)["complete"])
        completed = self.send("[]; нет")
        self.assertTrue(completed["complete"])
        self.assertEqual(completed["solution"], solution)
        self.assertEqual(len(self.client.get("/session", headers=physics_headers).json()["messages"]), 1)


if __name__ == "__main__":
    unittest.main()
