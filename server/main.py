import hashlib
import json
import os
import secrets
import sqlite3
from contextlib import asynccontextmanager, closing
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel, Field, model_validator

from .assessment import Assessment, assess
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
    return {key: state[key] for key in ("task", "messages", "complete", "solution")}


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/sessions", status_code=201)
def create_session(module: Literal["physics", "binary-search"] = "physics"):
    curriculum = MODULES[module]
    token = secrets.token_urlsafe(32)
    key = token_hash(f"Bearer {token}")
    state = {
        "module": module,
        "task": curriculum.TASK,
        "messages": [{"role": "tutor", "text": next(iter(curriculum.SKILLS.values()))[1]}],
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


@app.get("/session")
def get_session(authorization: str | None = Header(default=None)):
    with closing(connect()) as conn:
        return public(load(conn, token_hash(authorization))[0])


@app.post("/session/turns")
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

            step = current_step(state)
            assessment = Assessment()
            if not turn.simpler and step != "practice":
                assessment = assess(turn.text, state["task"], step, state["messages"][-12:], list(state["mastered"]), state.get("module", "physics"))
            message = turn.text if not turn.simpler else "Нужен вопрос попроще"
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
