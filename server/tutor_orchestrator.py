"""Server-side orchestration for the Markdown-defined AI tutor pipeline."""

from __future__ import annotations

import json
import os
from copy import deepcopy
from pathlib import Path
from typing import Any, Callable

import httpx

from .gigachat import gigachat


PROMPT_DIR = Path(__file__).resolve().parents[1] / "prompts"
PROMPT_FILES = {
    "system": "system_prompt.md",
    "diagnostic": "diagnostic_prompt.md",
    "evaluation": "evaluation_prompt.md",
    "tutor": "tutor_prompt.md",
    "guardrail": "guardrail_prompt.md",
    "summary": "summary_prompt.md",
}
MASTERY_LEVELS = {0, 25, 50, 75, 100}
QUESTION_TYPES = {
    "clarification", "recall", "reasoning", "justification", "contradiction",
    "decomposition", "analogy", "verification", "transfer",
}


class TutorServiceError(RuntimeError):
    """A model or protocol failure which must not be hidden with fake tutoring."""


def _read_prompt(name: str) -> str:
    try:
        return (PROMPT_DIR / PROMPT_FILES[name]).read_text(encoding="utf-8")
    except OSError as error:
        raise TutorServiceError(f"Не удалось загрузить промпт {PROMPT_FILES[name]}") from error


def _model_key() -> str:
    key = os.getenv("GIGACHAT_AUTH_KEY")
    if not key:
        raise TutorServiceError("GigaChat не настроен: задайте GIGACHAT_AUTH_KEY в корневом .env или окружении сервера.")
    return key


def _json_content(raw: str) -> dict[str, Any]:
    text = raw.strip()
    if text.startswith("```"):
        text = text.partition("\n")[2].rsplit("```", 1)[0].strip()
    try:
        value = json.loads(text)
    except json.JSONDecodeError as error:
        raise TutorServiceError("GigaChat вернул ответ не в требуемом JSON-формате.") from error
    if not isinstance(value, dict):
        raise TutorServiceError("GigaChat вернул JSON неверной структуры.")
    return value


def call_json(module: str, payload: dict[str, Any]) -> dict[str, Any]:
    """Call one named module with immutable System Prompt and its Markdown prompt."""
    try:
        raw = gigachat.complete(_model_key(), [
            {"role": "system", "content": _read_prompt("system")},
            {"role": "system", "content": _read_prompt(module)},
            {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
        ])
    except (httpx.HTTPError, OSError, ValueError, KeyError, IndexError, TypeError) as error:
        raise TutorServiceError("GigaChat временно недоступен. Повторите запрос позже.") from error
    return _json_content(raw)


def _message(candidate: dict[str, Any]) -> dict[str, Any]:
    text = candidate.get("student_message")
    context = candidate.get("student_context")
    visualization = candidate.get("visualization")
    if not isinstance(text, str) or not text.strip():
        raise TutorServiceError("GigaChat не сформировал видимое сообщение студенту.")
    if context is not None and not isinstance(context, str):
        raise TutorServiceError("GigaChat вернул неверный student_context.")
    if visualization is not None and not isinstance(visualization, dict):
        raise TutorServiceError("GigaChat вернул неверную визуализацию.")
    return {
        "role": "tutor",
        "text": text.strip(),
        "student_context": context,
        "visualization": visualization,
    }


def _validate_stage(stage: Any) -> dict[str, Any]:
    if not isinstance(stage, dict):
        raise TutorServiceError("План этапов имеет неверную структуру.")
    required = {"id", "title", "is_required", "completion_criterion", "mastery_criteria"}
    if not required.issubset(stage) or not isinstance(stage["id"], str) or not stage["id"]:
        raise TutorServiceError("В плане этапов отсутствуют обязательные поля.")
    if not isinstance(stage["is_required"], bool) or not isinstance(stage["mastery_criteria"], dict):
        raise TutorServiceError("В плане этапов заданы неверные критерии освоения.")
    criteria = stage["mastery_criteria"]
    if set(criteria) != {"0", "25", "50", "75", "100"} or not all(isinstance(v, str) and v for v in criteria.values()):
        raise TutorServiceError("Критерии освоения этапа должны содержать уровни 0, 25, 50, 75 и 100.")
    return deepcopy(stage)


def _validate_plan(value: Any) -> list[dict[str, Any]]:
    if not isinstance(value, list) or not value:
        raise TutorServiceError("Diagnostic Prompt не сформировал план этапов.")
    plan = [_validate_stage(stage) for stage in value]
    ids = [stage["id"] for stage in plan]
    if len(ids) != len(set(ids)):
        raise TutorServiceError("В плане этапов повторяются идентификаторы.")
    return plan


def _status(percent: int) -> str:
    return "completed" if percent == 100 else "in_progress" if percent else "pending"


def _apply_updates(state: dict[str, Any], updates: Any) -> None:
    if not isinstance(updates, list):
        raise TutorServiceError("stage_updates должен быть массивом.")
    known = {stage["id"] for stage in state["stage_plan"]}
    seen: set[str] = set()
    for update in updates:
        if not isinstance(update, dict):
            raise TutorServiceError("Обновление этапа имеет неверную структуру.")
        stage_id = update.get("stage_id")
        percent = update.get("mastery_percent")
        evidence = update.get("evidence")
        if stage_id not in known or stage_id in seen or percent not in MASTERY_LEVELS:
            raise TutorServiceError("Получено недопустимое обновление этапа.")
        if update.get("status") != _status(percent) or not isinstance(evidence, str) or not evidence.strip():
            raise TutorServiceError("Обновление этапа не прошло серверную валидацию.")
        seen.add(stage_id)
        state["stage_mastery"][stage_id] = percent


def _recalculate_progress(state: dict[str, Any]) -> None:
    plan = state["stage_plan"]
    mastery = state["stage_mastery"]
    state["mastery_score"] = sum(mastery.get(stage["id"], 0) for stage in plan) / len(plan)
    if state["complete"]:
        state["visible_progress"] = 100
    else:
        state["visible_progress"] = min(99, max(state["visible_progress"], int(state["mastery_score"])))


def _guardrail_payload(state: dict[str, Any], source: str, candidate: dict[str, Any], evaluation: dict[str, Any] | None = None) -> dict[str, Any]:
    return {
        "discipline": state.get("discipline"),
        "task": state["task"],
        "student_message": state.get("last_student_message", ""),
        "history": state["messages"][-30:],
        "session_state": _internal_state(state),
        "stage_plan": state.get("stage_plan"),
        "evaluation_result": evaluation,
        "source": source,
        "candidate_response": candidate,
        "rendered_content": None,
    }


def _checked_candidate(
    state: dict[str, Any],
    source: str,
    factory: Callable[[str | None], dict[str, Any]],
    evaluation: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Generate a candidate, then require Guardrail approval before it is persisted."""
    guidance: str | None = None
    for _ in range(2):
        result = factory(guidance)
        candidate = {
            "student_context": result.get("student_context"),
            "visualization": result.get("visualization"),
            "student_message": result.get("student_message"),
        }
        _message(candidate)
        decision = call_json("guardrail", _guardrail_payload(state, source, candidate, evaluation))
        action = decision.get("decision")
        if action == "allow":
            return result
        if action == "remove_visualization":
            candidate["visualization"] = None
            decision = call_json("guardrail", _guardrail_payload(state, source, candidate, evaluation))
            if decision.get("decision") == "allow":
                return {**result, "visualization": None}
        if action not in {"regenerate", "needs_context", "remove_visualization"}:
            raise TutorServiceError("Guardrail вернул неизвестное решение.")
        guidance = decision.get("regeneration_guidance") or "Сформируй безопасный один наводящий вопрос без раскрытия решения."
    raise TutorServiceError("Guardrail не подтвердил безопасный ответ. Повторите запрос позже.")


def _internal_state(state: dict[str, Any]) -> dict[str, Any]:
    return {
        "knowledge_level": state.get("knowledge_level", "unknown"),
        "confirmed_knowledge": state.get("confirmed_knowledge", []),
        "knowledge_gaps": state.get("knowledge_gaps", []),
        "unverified_knowledge": state.get("unverified_knowledge", []),
        "stage_mastery": state.get("stage_mastery", {}),
        "current_stage_id": state.get("current_stage_id"),
        "completion_confirmed": state.get("complete", False),
    }


def _diagnostic_payload(state: dict[str, Any], guidance: str | None = None) -> dict[str, Any]:
    payload = {
        "discipline": state.get("discipline"),
        "task": state["task"],
        "student_message": state.get("last_student_message", ""),
        "history": state["messages"][-30:],
        "session_state": _internal_state(state),
        "stage_plan": state.get("stage_plan"),
    }
    if guidance:
        payload["guardrail_guidance"] = guidance
    return payload


def start_diagnostic(state: dict[str, Any]) -> dict[str, Any]:
    def factory(guidance: str | None) -> dict[str, Any]:
        return call_json("diagnostic", _diagnostic_payload(state, guidance))

    result = _checked_candidate(state, "diagnostic", factory)
    if result.get("diagnostic_status") not in {"in_progress", "ready", "needs_clarification"}:
        raise TutorServiceError("Diagnostic Prompt вернул неизвестный статус.")
    if result.get("new_session_required"):
        raise TutorServiceError("Для изменённой учебной цели требуется новая сессия.")
    state["needs_diagnostic"] = result.get("diagnostic_status") == "needs_clarification"
    if not state["needs_diagnostic"]:
        plan = _validate_plan(result.get("stage_plan"))
        state["stage_plan"] = plan
        state["stage_mastery"] = {stage["id"]: 0 for stage in plan}
        _apply_updates(state, result.get("stage_updates", []))
        _recalculate_progress(state)
    state["discipline"] = result.get("discipline") or state.get("discipline")
    state["task_goal"] = result.get("task_goal")
    state["knowledge_level"] = result.get("knowledge_level", "unknown")
    state["confirmed_knowledge"] = result.get("confirmed_knowledge", [])
    state["knowledge_gaps"] = result.get("knowledge_gaps", [])
    state["unverified_knowledge"] = result.get("unverified_knowledge", [])
    state["current_stage_id"] = result.get("current_stage_id")
    return _message(result)


def _evaluation_payload(state: dict[str, Any]) -> dict[str, Any]:
    return {
        "discipline": state.get("discipline"),
        "task": state["task"],
        "student_message": state["last_student_message"],
        "history": state["messages"][-30:],
        "session_state": _internal_state(state),
        "stage_plan": state["stage_plan"],
        "verification_results": None,
    }


def _apply_evaluation(state: dict[str, Any], result: dict[str, Any]) -> None:
    if result.get("new_session_required"):
        raise TutorServiceError("Для изменённой учебной цели требуется новая сессия.")
    if result.get("answer_status") not in {
        "correct", "partially_correct", "incorrect", "unsubstantiated", "insufficient_context", "no_attempt", "off_topic",
    }:
        raise TutorServiceError("Evaluation Prompt вернул неизвестный статус ответа.")
    _apply_updates(state, result.get("stage_updates", []))
    state["knowledge_level"] = result.get("knowledge_level", state["knowledge_level"])
    for name in ("confirmed_knowledge", "knowledge_gaps", "unverified_knowledge"):
        value = result.get(name)
        if isinstance(value, list):
            state[name] = value
    state["current_stage_id"] = result.get("current_stage_id")
    _recalculate_progress(state)


def _completion_is_valid(state: dict[str, Any], evaluation: dict[str, Any]) -> bool:
    completion = evaluation.get("completion")
    if not isinstance(completion, dict) or completion.get("status") != "ready":
        return False
    if any(state["stage_mastery"].get(stage["id"], 0) != 100 for stage in state["stage_plan"] if stage["is_required"]):
        return False
    return bool(state.get("last_student_message", "").strip())


def _tutor_payload(state: dict[str, Any], evaluation: dict[str, Any], guidance: str | None = None) -> dict[str, Any]:
    payload = {
        "discipline": state.get("discipline"),
        "task": state["task"],
        "student_message": state["last_student_message"],
        "history": state["messages"][-30:],
        "session_state": _internal_state(state),
        "stage_plan": state["stage_plan"],
        "evaluation_result": evaluation,
        "supported_visualizations": ["table", "diagram", "graph"],
    }
    if guidance:
        payload["guardrail_guidance"] = guidance
    return payload


def continue_dialogue(state: dict[str, Any]) -> dict[str, Any]:
    evaluation = call_json("evaluation", _evaluation_payload(state))
    _apply_evaluation(state, evaluation)
    if _completion_is_valid(state, evaluation):
        state["complete"] = True
        _recalculate_progress(state)

        def summary_factory(guidance: str | None) -> dict[str, Any]:
            payload = {
                "discipline": state.get("discipline"), "task": state["task"],
                "student_message": state["last_student_message"], "history": state["messages"][-30:],
                "session_state": _internal_state(state), "stage_plan": state["stage_plan"],
                "evaluation_result": evaluation,
            }
            if guidance:
                payload["guardrail_guidance"] = guidance
            return call_json("summary", payload)

        return _message(_checked_candidate(state, "summary", summary_factory, evaluation))

    def tutor_factory(guidance: str | None) -> dict[str, Any]:
        return call_json("tutor", _tutor_payload(state, evaluation, guidance))

    result = _checked_candidate(state, "tutor", tutor_factory, evaluation)
    if result.get("dialogue_status") not in {"continue", "needs_clarification"}:
        raise TutorServiceError("Tutor Prompt вернул неизвестный статус диалога.")
    if result.get("question_type") not in QUESTION_TYPES:
        raise TutorServiceError("Tutor Prompt вернул неизвестный тип вопроса.")
    if result.get("support_level") not in {"low", "medium", "high"}:
        raise TutorServiceError("Tutor Prompt вернул неизвестный уровень помощи.")
    return _message(result)


def create_state(module: str, task: dict[str, Any], intro: str) -> dict[str, Any]:
    return {
        "module": module,
        "task": task,
        "messages": [],
        "discipline": None,
        "task_goal": None,
        "knowledge_level": "unknown",
        "confirmed_knowledge": [],
        "knowledge_gaps": [],
        "unverified_knowledge": [],
        "stage_plan": [],
        "stage_mastery": {},
        "current_stage_id": None,
        "mastery_score": 0,
        "visible_progress": 0,
        "last_student_message": "",
        "complete": False,
        "awaiting_task": module == "custom",
        "needs_diagnostic": module != "custom",
    }
