import hashlib
import json
import os
import secrets
import sqlite3
from contextlib import asynccontextmanager, closing
from pathlib import Path
from urllib.parse import unquote
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from starlette.concurrency import run_in_threadpool
from pydantic import BaseModel, Field, model_validator

from .assessment import Assessment, assess
from .custom_tutor import custom_turn
from .lecture import INTRO as LECTURE_INTRO, TASK as LECTURE_TASK, prepare_lecture
from .materials import MAX_FILE_BYTES, MAX_MATERIALS, MaterialError, extract_material, material_context
from .modules import MODULES
from .dialogue import advance, current_step, question


def connect():
    conn = sqlite3.connect(os.getenv("TUTOR_DB", str(Path(__file__).with_name("tutor.sqlite3"))))
    conn.row_factory = sqlite3.Row
    return conn


@asynccontextmanager
async def lifespan(app: FastAPI):
    with closing(connect()) as conn, conn:
        conn.executescript("""
            CREATE TABLE IF NOT EXISTS sessions (
                token_hash TEXT PRIMARY KEY,
                state TEXT NOT NULL,
                revision INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS turns (
                token_hash TEXT NOT NULL,
                request_id TEXT NOT NULL,
                payload TEXT NOT NULL,
                PRIMARY KEY (token_hash, request_id)
            );
        """)
    yield


app = FastAPI(title="Сократовский тутор", lifespan=lifespan)


class NewSession(BaseModel):
    topic: str = Field(min_length=1, max_length=120)
    category: str = Field(min_length=1, max_length=60)

    @model_validator(mode="after")
    def normalize(self):
        self.topic = " ".join(self.topic.split())
        self.category = " ".join(self.category.split())
        if not self.topic or not self.category:
            raise ValueError("Введите тему и категорию")
        return self


class Turn(BaseModel):
    request_id: str = Field(pattern=r"^[A-Za-z0-9-]{16,64}$")
    text: str = Field(default="", max_length=6000)
    simpler: bool = False

    @model_validator(mode="after")
    def validate_action(self):
        if (self.simpler and self.text) or (not self.simpler and not self.text.strip()):
            raise ValueError("Expected a message or a request for a simpler question")
        return self


def token_hash(authorization: str | None) -> str:
    scheme, _, token = (authorization or "").partition(" ")
    if scheme.lower() != "bearer" or len(token) != 43:
        raise HTTPException(401, "Требуется токен сессии")
    return hashlib.sha256(token.encode()).hexdigest()


def load(conn, key):
    row = conn.execute("SELECT state, revision FROM sessions WHERE token_hash = ?", (key,)).fetchone()
    if row is None:
        raise HTTPException(404, "Сессия не найдена")
    state = json.loads(row["state"])
    if "practice_index" not in state:
        module = state.get("module")
        if "awaiting_task" not in state and module != "lecture":
            raise HTTPException(404, "Сессия относится к предыдущему учебному модулю")
        state.update(mastered={}, attempts={}, difficulties={}, practice_index=0, solution=None)
        if module == "custom" and not state.get("awaiting_task"):
            state["problem"] = state["task"]["description"]
    return state, row["revision"]


def public(state):
    response = {key: state[key] for key in ("task", "messages", "complete", "solution")}
    if state.get("category"):
        response["category"] = state["category"]
    if state.get("materials"):
        response["materials"] = [
            {"name": material["name"], "truncated": material["truncated"]}
            for material in state["materials"]
        ]
    if state.get("module") == "lecture":
        return response
    response["understanding"] = {
        "hints": sum(count for step, count in state["attempts"].items() if step.startswith("help:")),
        "difficulties": sorted({difficulty for difficulty in state["difficulties"].values() if difficulty}),
    }
    if state.get("module") == "custom":
        response["visible_progress"] = 100 if state["complete"] else state.get("visible_progress", 0)
        return response
    module = MODULES[state.get("module", "physics")]
    steps = [
        {"label": label, "done": skill in state["mastered"]}
        for skill, label in module.STEP_LABELS.items()
    ]
    steps.append({"label": "Самостоятельное решение", "done": bool(state["solution"])})
    practice = state["practice_index"]
    response["progress"] = {
        "steps": steps,
        "current": next((step["label"] for step in steps if not step["done"]), None),
        "practice_done": practice,
        "practice_total": len(module.PRACTICE),
    }
    return response


def require_invitation(x_tutor_invite: str = Header(default="")):
    configured = os.getenv("TUTOR_INVITE_HASHES")
    if configured is None:
        return
    digest = hashlib.sha256(x_tutor_invite.encode()).hexdigest()
    if not x_tutor_invite or not any(
        secrets.compare_digest(digest, allowed.strip()) for allowed in configured.split(",")
    ):
        raise HTTPException(403, "Введите действующий код приглашения")


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/sessions", status_code=201, dependencies=[Depends(require_invitation)])
def create_session(
    module: Literal["physics", "binary-search", "linear-equations", "lecture", "custom"] = "physics",
    details: NewSession | None = None,
):
    curriculum = MODULES.get(module)
    task, intro = (curriculum.TASK, next(iter(curriculum.SKILLS.values()))[1]) if curriculum else (LECTURE_TASK, LECTURE_INTRO)
    if module == "custom":
        task = {"title": "Своя задача", "description": "Разбор с тутором", "goal": "Реши задачу по шагам."}
        intro = "Введи условие своей задачи и расскажи, что уже удалось сделать."
    if details:
        if module not in {"custom", "lecture"}:
            raise HTTPException(422, "Свою тему можно создать в свободном режиме")
        task = {**task, "title": details.topic}
        if module == "custom":
            intro = "Что ты уже знаешь по своей теме или какую задачу хочешь разобрать?"
        else:
            intro = "Какой результат ты хочешь получить и для какой аудитории готовится занятие?"
    token = secrets.token_urlsafe(32)
    key = token_hash(f"Bearer {token}")
    state = {
        "module": module,
        "task": task,
        "messages": [{"role": "tutor", "text": intro}],
        "mastered": {},
        "attempts": {},
        "difficulties": {},
        "practice_index": 0,
        "complete": False,
        "solution": None,
    }
    if details:
        state["category"] = details.category
        if module == "custom":
            state["problem"] = details.topic
    with closing(connect()) as conn, conn:
        conn.execute("INSERT INTO sessions(token_hash, state) VALUES (?, ?)", (key, json.dumps(state)))
    return {"token": token, "session": public(state)}


@app.get("/session", dependencies=[Depends(require_invitation)])
def get_session(authorization: str | None = Header(default=None)):
    with closing(connect()) as conn:
        return public(load(conn, token_hash(authorization))[0])


def material_session(key: str):
    with closing(connect()) as conn:
        state, _ = load(conn, key)
    if state.get("module") not in {"custom", "lecture"} or state["complete"]:
        raise HTTPException(409, "Материал можно добавить в открытый чат со своей темой.")


def save_material(key: str, name: str, content: bytes):
    digest = hashlib.sha256(content).hexdigest()
    with closing(connect()) as conn:
        state, _ = load(conn, key)
    if any(item["digest"] == digest for item in state.get("materials", [])):
        return public(state)
    if len(state.get("materials", [])) >= MAX_MATERIALS:
        raise HTTPException(409, "В один чат можно добавить до пяти материалов.")
    try:
        text, truncated = extract_material(name, content)
    except MaterialError as error:
        raise HTTPException(422, str(error)) from error

    with closing(connect()) as conn, conn:
        conn.execute("BEGIN IMMEDIATE")
        state, revision = load(conn, key)
        materials = state.setdefault("materials", [])
        if any(item["digest"] == digest for item in materials):
            return public(state)
        if state["complete"]:
            raise HTTPException(409, "Этот чат уже завершён.")
        if len(materials) >= MAX_MATERIALS:
            raise HTTPException(409, "В один чат можно добавить до пяти материалов.")
        materials.append({"digest": digest, "name": name, "text": text, "truncated": truncated})
        conn.execute(
            "UPDATE sessions SET state = ?, revision = ? WHERE token_hash = ?",
            (json.dumps(state), revision + 1, key),
        )
        return public(state)


@app.post("/session/materials", dependencies=[Depends(require_invitation)])
async def add_material(
    request: Request,
    authorization: str | None = Header(default=None),
    x_document_name: str = Header(default="", max_length=2048),
):
    key = token_hash(authorization)
    await run_in_threadpool(material_session, key)
    name = unquote(x_document_name).replace("\\", "/").rsplit("/", 1)[-1].strip()
    if not name or len(name) > 180 or not name.isprintable():
        raise HTTPException(422, "Некорректное имя файла.")
    content = bytearray()
    async for chunk in request.stream():
        if len(content) + len(chunk) > MAX_FILE_BYTES:
            raise HTTPException(413, "Файл превышает 10 МБ.")
        content.extend(chunk)
    if not content:
        raise HTTPException(422, "Файл пуст.")
    return await run_in_threadpool(save_material, key, name, bytes(content))


@app.post("/session/turns", dependencies=[Depends(require_invitation)])
def post_turn(turn: Turn, authorization: str | None = Header(default=None)):
    key = token_hash(authorization)
    payload = turn.model_dump_json()
    with closing(connect()) as conn:
        for _ in range(3):
            state, revision = load(conn, key)
            existing = conn.execute(
                "SELECT payload FROM turns WHERE token_hash = ? AND request_id = ?",
                (key, turn.request_id),
            ).fetchone()
            if existing:
                if existing["payload"] != payload:
                    raise HTTPException(409, "Этот идентификатор уже был использован")
                return public(load(conn, key)[0])
            if state["complete"]:
                return public(state)

            message = "Я в тупике" if turn.simpler else turn.text
            if state.get("module") == "custom":
                reply = custom_turn(state, turn.text, turn.simpler)
            elif state.get("module") == "lecture":
                if turn.simpler:
                    raise HTTPException(422, "Для подготовки к лекции введи запрос")
                reply = prepare_lecture(
                    turn.text, state["messages"][-12:],
                    topic=state["task"]["title"] if state.get("category") else "",
                    materials=material_context(state.get("materials", []), state["task"]["title"], turn.text),
                )
            else:
                step = current_step(state)
                assessment = Assessment()
                if not turn.simpler and (
                    step != "practice" or MODULES[state.get("module", "physics")].check_practice(
                        turn.text, state["practice_index"],
                    ) is None
                ):
                    assessment = assess(
                        turn.text, state["task"], step, state["messages"][-12:],
                        list(state["mastered"]), state.get("module", "physics"),
                    )
                if assessment is None:
                    reply = question(state, step)
                else:
                    reply = advance(state, turn.text, turn.simpler, assessment)
            state["messages"].extend([
                {"role": "student", "text": message, "request_id": turn.request_id},
                {"role": "tutor", "text": reply},
            ])

            # The compare-and-swap keeps the model call outside the write transaction.
            with conn:
                updated = conn.execute(
                    "UPDATE sessions SET state = ?, revision = revision + 1 WHERE token_hash = ? AND revision = ?",
                    (json.dumps(state), key, revision),
                )
                if updated.rowcount:
                    conn.execute("INSERT INTO turns VALUES (?, ?, ?)", (key, turn.request_id, payload))
                    return public(state)
    raise HTTPException(409, "Сессия изменилась. Повтори отправку.")
