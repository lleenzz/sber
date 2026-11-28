import hashlib
import json
import os
import secrets
import sqlite3
from contextlib import asynccontextmanager, closing
from pathlib import Path
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field, model_validator

from . import binary_search, curriculum, linear_equations
from .lecture import INTRO as LECTURE_INTRO, TASK as LECTURE_TASK, prepare_lecture
from .tutor_orchestrator import TutorServiceError, continue_dialogue, create_state, start_diagnostic


TASKS = {
    "physics": curriculum.TASK,
    "binary-search": binary_search.TASK,
    "linear-equations": linear_equations.TASK,
}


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
    if "awaiting_task" not in state and state.get("module") != "lecture":
        raise HTTPException(409, "Сессия создана предыдущей версией тьютора. Создайте новую сессию.")
    return state, row["revision"]


def public(state):
    response = {key: state[key] for key in ("task", "messages", "complete")}
    if state.get("module") != "lecture":
        response["visible_progress"] = state.get("visible_progress", 0)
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


def service_error(error: TutorServiceError) -> HTTPException:
    return HTTPException(503, str(error))


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/sessions", status_code=201, dependencies=[Depends(require_invitation)])
def create_session(module: Literal["physics", "binary-search", "linear-equations", "lecture", "custom"] = "physics"):
    if module == "lecture":
        state = {
            "module": module,
            "task": LECTURE_TASK,
            "messages": [{"role": "tutor", "text": LECTURE_INTRO, "student_context": None, "visualization": None}],
            "complete": False,
        }
    else:
        task = TASKS[module] if module in TASKS else {
            "title": "Своя задача", "description": "Разбор с тутором", "goal": "Сформулируй условие задачи.",
        }
        state = create_state(module, task, "")
        if module != "custom":
            try:
                reply = start_diagnostic(state)
            except TutorServiceError as error:
                raise service_error(error)
            state["messages"].append(reply)

    token = secrets.token_urlsafe(32)
    key = token_hash(f"Bearer {token}")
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
                "SELECT payload FROM turns WHERE token_hash = ? AND request_id = ?", (key, turn.request_id),
            ).fetchone()
            if existing:
                if existing["payload"] != payload:
                    raise HTTPException(409, "Этот идентификатор уже был использован")
                return public(load(conn, key)[0])
            if state["complete"]:
                return public(state)

            message = "Мне нужен вопрос попроще" if turn.simpler else turn.text
            try:
                if state.get("module") == "lecture":
                    if turn.simpler:
                        raise HTTPException(422, "Для подготовки к лекции введи запрос")
                    reply = {"role": "tutor", "text": prepare_lecture(turn.text, state["messages"][-12:]), "student_context": None, "visualization": None}
                else:
                    state["last_student_message"] = message
                    if state.get("awaiting_task"):
                        if turn.simpler:
                            raise HTTPException(422, "Сначала введи условие задачи")
                        state["task"] = {"title": "Своя задача", "description": turn.text, "goal": "Самостоятельно реши задачу и обоснуй ход рассуждений."}
                        reply = start_diagnostic(state)
                        state["awaiting_task"] = False
                    elif state.get("needs_diagnostic"):
                        reply = start_diagnostic(state)
                    else:
                        reply = continue_dialogue(state)
            except TutorServiceError as error:
                raise service_error(error)

            state["messages"].extend([
                {"role": "student", "text": message, "request_id": turn.request_id},
                reply,
            ])
            with conn:
                updated = conn.execute(
                    "UPDATE sessions SET state = ?, revision = revision + 1 WHERE token_hash = ? AND revision = ?",
                    (json.dumps(state), key, revision),
                )
                if updated.rowcount:
                    conn.execute("INSERT INTO turns VALUES (?, ?, ?)", (key, turn.request_id, payload))
                    return public(state)
    raise HTTPException(409, "Сессия изменилась. Повтори отправку.")
