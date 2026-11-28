import hashlib
import json
import os
import secrets
import sqlite3
from contextlib import asynccontextmanager, closing
from pathlib import Path
from typing import Literal
from urllib.parse import unquote

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from starlette.concurrency import run_in_threadpool
from pydantic import BaseModel, Field, model_validator

from . import binary_search
from .student_reply import student_reply
from .assessment import Assessment, assess
from .custom_tutor import transfer_question, update_custom_progress
from .lecture import INTRO as LECTURE_INTRO, TASK as LECTURE_TASK, prepare_lecture
from .gigachat import TutorModel
from .materials import MAX_FILE_BYTES, MAX_MATERIALS, MaterialError, extract_material, material_context
from .modules import MODULES
from .student_intent import SOLUTION_REFUSAL, asks_for_solution
from .tutor_orchestrator import TutorServiceError, continue_dialogue, create_state, start_diagnostic
from .dialogue import advance, current_step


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
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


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
    model: TutorModel | None = None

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
        state.setdefault("solution", None)
        if "awaiting_task" not in state and state.get("module") != "lecture":
            raise HTTPException(404, "Сессия относится к предыдущему учебному модулю")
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
    if "needs_diagnostic" in state:
        response["awaiting_task"] = state.get("awaiting_task", False)
        response["visible_progress"] = state.get("visible_progress", 0)
        return response
    if state.get("module") == "custom":
        response["awaiting_task"] = not state.get("problem")
        response["visible_progress"] = 100 if state["complete"] else state.get("visible_progress", 0)
    response["understanding"] = {
        "hints": sum(count for step, count in state["attempts"].items() if step.startswith("help:")),
        "difficulties": sorted({difficulty for difficulty in state["difficulties"].values() if difficulty}),
    }
    if state.get("module") == "custom":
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
    if os.getenv("TUTOR_GUEST_ACCESS") == "1":
        return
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
    if curriculum:
        task = curriculum.TASK
        intro = next(iter(curriculum.SKILLS.values()))[1]
    elif module == "custom":
        task = {"title": "Своя задача", "description": "", "goal": "Реши задачу по шагам."}
        intro = "Введи условие задачи или прикрепи PDF или DOCX."
    else:
        task, intro = LECTURE_TASK, LECTURE_INTRO

    if details:
        if module not in {"custom", "lecture"}:
            raise HTTPException(422, "Свою тему можно создать в свободном режиме")
        task = {**task, "title": details.topic}
        if module == "custom":
            intro = f"Разберём тему «{details.topic}». Что ты уже о ней знаешь?"

    if module == "lecture":
        state = {
            "module": module, "task": task, "messages": [{"role": "tutor", "text": intro}],
            "complete": False, "solution": None,
        }
    else:
        state = create_state(module, task, intro)
        state["solution"] = None
        if details:
            state["awaiting_task"] = False
    if details:
        state["category"] = details.category

    token = secrets.token_urlsafe(32)
    key = token_hash(f"Bearer {token}")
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
    if state["complete"]:
        raise HTTPException(409, "Материал можно добавить в открытый чат.")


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


def tutor_message(text: str) -> dict:
    message = {"role": "tutor", "text": text}
    if text == SOLUTION_REFUSAL:
        message["anti_cheat_triggered"] = True
    return message


def reply_to_turn(state: dict, turn: Turn, message: str) -> dict:
    module_id = state.get("module", "physics")
    if module_id == "lecture":
        if turn.simpler:
            raise HTTPException(422, "Для подготовки к лекции введи запрос")
        return tutor_message(prepare_lecture(
            turn.text, state["messages"][-12:], topic=state["task"]["title"] if state.get("category") else "",
            materials=material_context(state.get("materials", []), state["task"]["title"], turn.text),
            model=turn.model,
        ))
    if asks_for_solution(turn.text):
        return tutor_message(SOLUTION_REFUSAL)
    if "needs_diagnostic" in state:
        return modular_reply(state, turn, message)
    return tutor_message(legacy_reply(state, turn, message, module_id))


def modular_reply(state: dict, turn: Turn, message: str) -> dict:
    if state["module"] == "binary-search" and binary_search.first_index_is_wrong(message):
        return tutor_message(
            "Проверь первый шаг на исходном диапазоне от 0 до 6. "
            "Какой индекс делит его на две части с одинаковым числом позиций?"
        )
    if state.get("awaiting_task"):
        if turn.simpler:
            raise HTTPException(422, "Сначала введи или прикрепи условие задачи.")
        state["task"] = {
            **state["task"], "description": turn.text,
        }
    state["last_student_message"] = message
    try:
        if state["needs_diagnostic"]:
            reply = start_diagnostic(state, model=turn.model, simpler=turn.simpler)
        else:
            reply = continue_dialogue(state, model=turn.model, simpler=turn.simpler)
    except TutorServiceError as error:
        raise HTTPException(503, str(error)) from error
    if not reply.get("anti_cheat_triggered"):
        state["awaiting_task"] = False
    return reply


def legacy_reply(state: dict, turn: Turn, message: str, module_id: str) -> str:
    if module_id == "custom":
        exercise = update_custom_progress(state, turn.text, turn.simpler)
        return exercise or student_reply(state, message, exercise=transfer_question(state), model=turn.model)
    module = MODULES[module_id]
    step = current_step(state)
    practice_index = state["practice_index"]
    assessment = Assessment()
    if not turn.simpler and (
        step != "practice" or module.check_practice(turn.text, state["practice_index"]) is None
    ):
        assessment = assess(
            turn.text, state["task"], step, state["messages"][-12:], list(state["mastered"]), module_id,
        )
    if assessment is not None:
        if assessment.asks_for_solution:
            return SOLUTION_REFUSAL
        advance(state, turn.text, turn.simpler, assessment)
    next_step = current_step(state)
    exercise = None
    if next_step == "practice" and not state["complete"]:
        exercise = module.practice_question(state["practice_index"])
    return student_reply(
        state, message, objective=module.STEP_LABELS.get(next_step, next_step), exercise=exercise,
        new_exercise=exercise is not None and (step != "practice" or practice_index != state["practice_index"]),
        model=turn.model,
    )


@app.post("/session/turns", dependencies=[Depends(require_invitation)])
def post_turn(turn: Turn, authorization: str | None = Header(default=None)):
    key = token_hash(authorization)
    payload = turn.model_dump_json(exclude_none=True)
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
            reply = reply_to_turn(state, turn, message)
            state["messages"].extend([
                {"role": "student", "text": message, "request_id": turn.request_id},
                reply,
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
