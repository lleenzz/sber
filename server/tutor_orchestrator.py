"""Shared model transport and server-owned progress for the modular tutor."""

import json
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from .gigachat import gigachat

Mastery = Literal[0, 25, 50, 75, 100]


class Stage(BaseModel):
    id: str = Field(min_length=1, max_length=40)
    title: str = Field(min_length=1, max_length=100)
    completion_criterion: str = Field(min_length=1, max_length=200)
    is_required: bool = True


class StageUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    stage_id: str = Field(min_length=1, max_length=40)
    mastery_percent: Mastery
    evidence: str = Field(min_length=1, max_length=6000)


def complete(
    key: str, prompt: str, payload: dict, *, max_tokens: int = 320, schema: dict | None = None,
) -> str:
    raw = gigachat.complete(key, [
        {"role": "system", "content": prompt},
        {"role": "user", "content": json.dumps(payload, ensure_ascii=False, separators=(",", ":"))},
    ], schema, max_tokens=max_tokens).strip()
    if raw.startswith("```"):
        return raw.partition("\n")[2].removesuffix("```").strip()
    return raw


def set_stage_plan(state: dict, plan: list[Stage]) -> None:
    if state.get("stage_plan") or not plan or len({stage.id for stage in plan}) != len(plan):
        return
    state["stage_plan"] = [stage.model_dump() for stage in plan]
    state["stage_mastery"] = {stage.id: 0 for stage in plan}
    recalculate_progress(state)


def apply_stage_updates(state: dict, updates: list[StageUpdate], student_message: str) -> None:
    if not updates or len({update.stage_id for update in updates}) != len(updates):
        return
    known = {stage["id"] for stage in state.get("stage_plan", [])}
    mastery = state.setdefault("stage_mastery", {})
    for update in updates:
        if update.stage_id in known and update.evidence.strip() and update.evidence in student_message:
            mastery[update.stage_id] = update.mastery_percent
    recalculate_progress(state)


def confirm_required_stages(state: dict) -> None:
    mastery = state.setdefault("stage_mastery", {})
    for stage in state.get("stage_plan", []):
        if stage.get("is_required", True):
            mastery[stage["id"]] = 100
    recalculate_progress(state)


def recalculate_progress(state: dict) -> None:
    plan = state.get("stage_plan", [])
    mastery = state.get("stage_mastery", {})
    score = sum(mastery.get(stage["id"], 0) for stage in plan) / len(plan) if plan else 0
    state["mastery_score"] = score
    state["visible_progress"] = (
        100 if state["complete"] else min(99, max(state.get("visible_progress", 0), int(score)))
    )
