import hashlib
import json
import os
import secrets
import sqlite3
from contextlib import asynccontextmanager, closing
from pathlib import Path
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, model_validator

from .student_reply import student_reply
from .assessment import Assessment, assess
from .custom_tutor import transfer_question, update_custom_progress
from .lecture import INTRO as LECTURE_INTRO, TASK as LECTURE_TASK, prepare_lecture
from .modules import MODULES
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
        raise HTTPException(404, "Сессия относится к предыдущему учебному модулю")
    return state, row["revision"]


def public(state):
    response = {key: state[key] for key in ("task", "messages", "complete", "solution")}
    if state.get("module") == "lecture":
        return response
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
def create_session(module: Literal["physics", "binary-search", "linear-equations", "lecture", "custom"] = "physics"):
    curriculum = MODULES.get(module)
    task, intro = (curriculum.TASK, next(iter(curriculum.SKILLS.values()))[1]) if curriculum else (LECTURE_TASK, LECTURE_INTRO)
    if module == "custom":
        task = {"title": "Своя задача", "description": "Разбор с тутором", "goal": "Реши задачу по шагам."}
        intro = "Введи условие своей задачи и расскажи, что уже удалось сделать."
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
    with closing(connect()) as conn, conn:
        conn.execute("INSERT INTO sessions(token_hash, state) VALUES (?, ?)", (key, json.dumps(state)))
    return {"token": token, "session": public(state)}


@app.get("/session", dependencies=[Depends(require_invitation)])
def get_session(authorization: str | None = Header(default=None)):
    with closing(connect()) as conn:
        return public(load(conn, token_hash(authorization))[0])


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
                exercise = update_custom_progress(state, turn.text, turn.simpler)
                reply = exercise or student_reply(state, message, exercise=transfer_question(state))
            elif state.get("module") == "lecture":
                if turn.simpler:
                    raise HTTPException(422, "Для подготовки к лекции введи запрос")
                reply = prepare_lecture(turn.text, state["messages"][-12:])
            else:
                step = current_step(state)
                practice_index = state["practice_index"]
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
                if assessment is not None:
                    advance(state, turn.text, turn.simpler, assessment)
                module = MODULES[state.get("module", "physics")]
                next_step = current_step(state)
                objective = module.STEP_LABELS.get(next_step, next_step)
                exercise = None
                if next_step == "practice" and not state["complete"]:
                    exercise = module.practice_question(state["practice_index"])
                reply = student_reply(
                    state, message, objective=objective, exercise=exercise,
                    new_exercise=exercise is not None and (step != "practice" or practice_index != state["practice_index"]),
                )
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
