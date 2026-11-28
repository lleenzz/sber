"""Server-side orchestration for the Markdown-defined AI tutor pipeline."""

import json
import math
import os
import re
from copy import deepcopy
from functools import lru_cache
from typing import Any, Callable, Literal

import httpx
from pydantic import BaseModel, ConfigDict, Field

from . import binary_search
from .gigachat import TutorModel, gigachat
from .materials import material_context
from .prompt_library import prompt_sections
from .student_intent import SOLUTION_REFUSAL

PROMPT_SECTIONS = {
    "diagnostic": (2, 3, 4, 6, 7, 8),
    "evaluation": (2, 3, 5, 6, 9, 10),
    "tutor": (2, 3, 4, 5, 6, 9, 10, 11, 12),
    "guardrail": (2, 3, 4, 5, 6, 7, 8, 9, 10),
    "summary": (2, 3, 4, 5, 6, 7),
}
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
    model: str | None = None,
) -> str:
    raw = gigachat.complete(key, [
        {"role": "system", "content": prompt},
        {"role": "user", "content": json.dumps(payload, ensure_ascii=False, separators=(",", ":"))},
    ], schema, max_tokens=max_tokens, model=model).strip()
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


MASTERY_LEVELS = {0, 25, 50, 75, 100}
NEW_SESSION = "Для новой задачи открой отдельный чат. В этом чате сохраним текущую тему и прогресс."
REFUSAL = {"role": "tutor", "text": SOLUTION_REFUSAL, "anti_cheat_triggered": True}
HELP_REQUEST = re.compile(
    r"(?:я в тупике|не знаю|не понимаю|не получается|запутал(?:ся|ась)|"
    r"(?:дай |только )?(?:подсказку|нам[её]к)|(?:дай )?вопрос попроще|упрости вопрос|помоги)"
    r"(?:\s*,\s*пожалуйста)?[.!?]*",
    re.I,
)
HINT_FOCUS = (
    "Выдели один конкретный факт из условия или рассуждения ученика. Попроси выполнить с ним "
    "одно действие, которого ещё не было в вопросах тьютора. Если ученик ошибся, направь это действие на проверку ошибки.",
    "Дай новую опору: выдели конкретную величину, фрагмент или ограничение из условия "
    "и спроси только о его роли на текущем шаге.",
    "Смени подход: предложи нейтральный упрощённый аналог, пустую схему или проверку одного "
    "частного случая. Попроси сделать ровно одно действие, доступное с уже подтверждёнными знаниями.",
)
DIALOGUE_RETRY = "Не удалось подготовить следующую подсказку. Повтори отправку сообщения."
VISUAL_REQUEST = re.compile(r"^\s*(?:построй|нарисуй|визуализируй|отобрази|покажи)\s+(?:график|схему|таблицу|мой код|фрагмент кода)\b", re.I)
MATH_EXPRESSION = re.compile(r"(?:[0-9.x+*/^()\-]|sin|cos|tan|sqrt|abs|ln|log|exp|pi|e)+", re.I)
NUMBER = re.compile(r"(?<![\w.])[-+]?\d+(?:[.,]\d+)?")
EXPLICIT_FUNCTION = re.compile(
    r"\b(?:y|f\(x\))\s*=\s*(?P<expression>[A-Za-z0-9.+*/^() \-]+)"
    r"[^\n\[\];=]*?\[\s*(?P<left>[-+]?\d+(?:\.\d+)?)\s*[;,]\s*(?P<right>[-+]?\d+(?:\.\d+)?)\s*\]",
    re.I,
)
PAIR = re.compile(r"\(\s*([-+]?\d+(?:\.\d+)?)\s*[;,]\s*([-+]?\d+(?:\.\d+)?)\s*\)")
QUESTION_TYPES = {
    "clarification", "recall", "reasoning", "justification", "contradiction",
    "decomposition", "analogy", "verification", "transfer",
}

STRING = {"type": "string"}
NULLABLE_STRING = {"type": ["string", "null"]}
BOOLEAN = {"type": "boolean"}
STRINGS = {"type": "array", "items": STRING}


def object_schema(**properties: dict) -> dict:
    return {"type": "object", "properties": properties, "required": list(properties), "additionalProperties": False}


def array_schema(items: dict) -> dict:
    return {"type": "array", "items": items}


def choice_schema(*values: str) -> dict:
    return {"type": "string", "enum": list(values)}


POINT = {"type": "array", "items": {"type": "number"}, "minItems": 2, "maxItems": 2}
VISUALIZATION = {
    "anyOf": [
        {"type": "null"},
        object_schema(
            type=choice_schema("table"), title=STRING,
            data=object_schema(columns=STRINGS, rows=array_schema(STRINGS)),
        ),
        object_schema(
            type=choice_schema("diagram"), title=STRING,
            data=object_schema(
                nodes=array_schema(object_schema(id=STRING, label=STRING)),
                edges=array_schema(object_schema(source=STRING, target=STRING, label=STRING, directed=BOOLEAN)),
            ),
        ),
        object_schema(
            type=choice_schema("graph"), title=STRING,
            data=object_schema(
                x_label=STRING, y_label=STRING,
                series=array_schema(object_schema(label=STRING, points=array_schema(POINT), connect_points=BOOLEAN)),
                functions=array_schema(object_schema(
                    label=STRING, expression=STRING, x_min={"type": "number"}, x_max={"type": "number"},
                )),
            ),
        ),
        object_schema(
            type=choice_schema("code"), title=STRING,
            data=object_schema(language=STRING, source=STRING, focus_line={"type": ["integer", "null"]}),
        ),
    ],
}
KNOWLEDGE = {
    "knowledge_level": choice_schema("unknown", "beginner", "intermediate", "advanced"),
    "confirmed_knowledge": STRINGS, "knowledge_gaps": STRINGS, "unverified_knowledge": STRINGS,
    "current_stage_id": NULLABLE_STRING,
}
STAGE_UPDATE = object_schema(
    stage_id=STRING, status=choice_schema("pending", "in_progress", "completed"),
    mastery_percent={"type": "integer", "enum": sorted(MASTERY_LEVELS)}, evidence=STRING,
)
STAGE_PLAN = array_schema(object_schema(
    id=STRING, title=STRING, completion_criterion=STRING, is_required=BOOLEAN,
    mastery_criteria=object_schema(**dict.fromkeys(map(str, sorted(MASTERY_LEVELS)), STRING)),
))
RESPONSE_SCHEMAS = {
    "diagnostic": object_schema(
        diagnostic_status=choice_schema("in_progress", "ready", "needs_clarification"),
        discipline={"type": ["string", "null"]}, task_goal=NULLABLE_STRING,
        stage_plan={"anyOf": [STAGE_PLAN, {"type": "null"}]}, stage_updates=array_schema(STAGE_UPDATE),
        new_session_required=BOOLEAN, new_session_reason=NULLABLE_STRING, student_message=STRING, **KNOWLEDGE,
    ),
    "evaluation": object_schema(
        answer_status=choice_schema("correct", "partially_correct", "incorrect", "unsubstantiated",
                                    "insufficient_context", "no_attempt", "off_topic"),
        stage_updates=array_schema(STAGE_UPDATE),
        recommended_question_type=choice_schema(*sorted(QUESTION_TYPES)),
        recommended_support_level=choice_schema("low", "medium", "high"),
        next_step_focus=NULLABLE_STRING, new_session_required=BOOLEAN, new_session_reason=NULLABLE_STRING,
        completion=object_schema(status=choice_schema("not_ready", "needs_verification", "ready"), reason=STRING),
        **KNOWLEDGE,
    ),
    "tutor": object_schema(
        dialogue_status=choice_schema("continue", "needs_clarification"),
        current_stage_id=NULLABLE_STRING, question_type=choice_schema(*sorted(QUESTION_TYPES)),
        support_level=choice_schema("low", "medium", "high"), evaluation_required=BOOLEAN,
        new_session_required=BOOLEAN, new_session_reason=NULLABLE_STRING,
        student_context=NULLABLE_STRING, visualization=VISUALIZATION, student_message=STRING,
    ),
    "guardrail": object_schema(
        decision=choice_schema("allow", "regenerate", "needs_context", "remove_visualization"),
        violations=array_schema(object_schema(code=STRING, location=STRING, reason=STRING)),
        regeneration_guidance=NULLABLE_STRING,
    ),
    "summary": object_schema(
        summary_status=choice_schema("ready", "not_ready", "needs_context"),
        student_context={"type": "null"}, visualization={"type": "null"}, student_message=NULLABLE_STRING,
    ),
}


class TutorServiceError(RuntimeError):
    """A model or protocol failure which must not be hidden with fake tutoring."""


class InvalidModelOutput(TutorServiceError):
    pass


@lru_cache(maxsize=6)
def _read_prompt(name: str) -> str:
    try:
        return prompt_sections("system", 2, 3, 5, 7, 10) + "\n\n" + prompt_sections(name, *PROMPT_SECTIONS[name])
    except OSError as error:
        raise TutorServiceError("Не удалось загрузить правила тьютора.") from error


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
        raise InvalidModelOutput("GigaChat вернул ответ не в требуемом JSON-формате.") from error
    if not isinstance(value, dict):
        raise InvalidModelOutput("GigaChat вернул JSON неверной структуры.")
    return value


def call_json(module: str, payload: dict[str, Any], *, model: str | None = None) -> dict[str, Any]:
    """Call one named module with immutable System Prompt and its Markdown prompt."""
    try:
        policy = _read_prompt(module)
        if module in {"diagnostic", "tutor"}:
            policy += ("\nЕсли ученик просит дать готовое решение, явно откажись и предложи "
                       "один наводящий вопрос. Начни student_message словами «Готовое решение я не дам»."
                       "\nВ выходном student_message напиши новый вопрос от лица тьютора, обращаясь к ученику на «ты». "
                       "student_input — входная реплика ученика. Не копируй её в student_message. "
                       "Не включай готовый шаг в вопрос.")
        if module == "diagnostic":
            policy += "\nСоставь два–три этапа с критериями до восьми слов каждый."
        if module == "tutor":
            policy += ("\nПри явной просьбе визуализировать уже заданные данные используй visualization. "
                       "Для функции с указанным диапазоном заполни functions и оставь series пустым. "
                       "Для присланного кода сохрани исходный фрагмент дословно.")
        if module == "diagnostic":
            policy += "\nВ evidence приведи дословную цитату из текущей реплики студента."
        if module == "evaluation":
            policy += (
                "\nПеред completion.status=ready отдельно проверь каждый этап из required_stages_below_100. "
                "Для каждого подтверждённого этапа укажи обновление до 100 и дословную цитату "
                "из student_message или одной из реплик с role=student в history. "
                "Учти предыдущие самостоятельные ответы. Если хотя бы один этап не подтверждён, "
                "верни needs_verification и укажи в next_step_focus, какое объяснение ещё требуется."
            )
        if module == "guardrail":
            policy += ("\nПроверь, что вопрос задан от лица тьютора, без готовой операции или ответа в вопросе. "
                       "Цитата ошибки ученика допускается как объект проверки в открытом вопросе.")
        raw = complete(
            _model_key(), policy, payload,
            max_tokens={"diagnostic": 2200, "evaluation": 1200, "guardrail": 400}.get(module, 900),
            schema=RESPONSE_SCHEMAS[module],
            model=model or (reply_model(None) if module == "guardrail" else None),
        )
    except httpx.HTTPStatusError as error:
        if error.response.status_code == 429:
            raise TutorServiceError("Достигнут лимит GigaChat. Повтори отправку позже.") from error
        if error.response.status_code in {403, 404} and model:
            raise TutorServiceError("Выбранная модель недоступна. Попробуй другую модель.") from error
        raise TutorServiceError("GigaChat временно недоступен. Повтори отправку позже.") from error
    except (httpx.HTTPError, OSError, ValueError, KeyError, IndexError, TypeError) as error:
        raise TutorServiceError("GigaChat временно недоступен. Повторите запрос позже.") from error
    return _json_content(raw)


def _message(candidate: dict[str, Any]) -> dict[str, Any]:
    text = candidate.get("student_message")
    context = candidate.get("student_context")
    visualization = candidate.get("visualization")
    if not isinstance(text, str) or not text.strip() or len(text) > 1800:
        raise InvalidModelOutput("GigaChat не сформировал видимое сообщение студенту.")
    if context is not None and (not isinstance(context, str) or len(context) > 1200):
        raise InvalidModelOutput("GigaChat вернул неверный student_context.")
    if visualization is not None and not isinstance(visualization, dict):
        raise InvalidModelOutput("GigaChat вернул неверную визуализацию.")
    if context is not None and context.strip() == text.strip():
        context = None
    return {
        "role": "tutor",
        "text": text.strip(),
        "student_context": context,
        "visualization": visualization,
    }


def _visualization(value: Any, state: dict) -> dict | None:
    if not isinstance(value, dict) or len(json.dumps(value, ensure_ascii=False)) > 5000:
        return None
    kind, title, data = value.get("type"), value.get("title"), value.get("data")
    if not isinstance(title, str) or not isinstance(data, dict):
        return None
    if kind == "table":
        columns, rows = data.get("columns"), data.get("rows")
        if not isinstance(columns, list) or not 1 <= len(columns) <= 6 or not all(isinstance(cell, str) for cell in columns):
            return None
        if not isinstance(rows, list) or not 1 <= len(rows) <= 12 or not all(
            isinstance(row, list) and len(row) == len(columns) and all(isinstance(cell, str) for cell in row) for row in rows
        ):
            return None
        data = {"columns": columns, "rows": rows}
    elif kind == "diagram":
        nodes, edges = data.get("nodes"), data.get("edges")
        if not isinstance(nodes, list) or not 1 <= len(nodes) <= 12 or not all(
            isinstance(node, dict) and set(node) == {"id", "label"} and all(isinstance(v, str) and v for v in node.values())
            for node in nodes
        ):
            return None
        ids = {node["id"] for node in nodes}
        if len(ids) != len(nodes) or not isinstance(edges, list) or len(edges) > 20 or not all(
            isinstance(edge, dict) and set(edge) <= {"source", "target", "label", "directed"}
            and all(isinstance(edge.get(key), str) and edge[key] in ids for key in ("source", "target"))
            and isinstance(edge.get("label", ""), str) and isinstance(edge.get("directed", True), bool)
            for edge in edges
        ):
            return None
        data = {"nodes": nodes, "edges": edges}
    elif kind == "graph":
        series = data.get("series", [])
        functions = data.get("functions", [])
        if not isinstance(series, list) or len(series) > 5 or not all(_point_series(item) for item in series):
            return None
        if not isinstance(functions, list) or len(functions) > 3 or not all(isinstance(item, dict) for item in functions):
            return None
        if any(not isinstance(data.get(key), str) for key in ("x_label", "y_label")):
            return None
        sources = _student_sources(state)
        if not all(_given_function(item, sources) for item in functions):
            return None
        if functions:
            series = []
        elif given := _given_graph(sources):
            return given
        elif not series or not _given_points(series, sources):
            return None
        data = {"x_label": data["x_label"], "y_label": data["y_label"], "series": series, "functions": functions}
    elif kind == "code":
        if set(data) != {"language", "source", "focus_line"}:
            return None
        source, language, line = data["source"], data["language"], data["focus_line"]
        if not isinstance(source, str) or not source.strip() or len(source) > 3000 or len(source.splitlines()) > 40:
            return None
        if not isinstance(language, str) or not re.fullmatch(r"[A-Za-z0-9+#._ -]{0,20}", language):
            return None
        if line is not None and (type(line) is not int or not 1 <= line <= len(source.splitlines())):
            return None
        source = source.replace("\r\n", "\n")
        if not any(source.strip("\n") in text.replace("\r\n", "\n") for text in _student_sources(state)):
            return None
        data = {**data, "source": source}
    else:
        return None
    return {"type": kind, "title": title, "data": data}


def _student_sources(state: dict) -> list[str]:
    return [
        state.get("last_student_message", ""),
        state["task"].get("description", ""),
        *(message["text"] for message in state["messages"][-30:] if message["role"] == "student"),
        *(material["excerpt"] for material in _materials(state)),
    ]


def _given_function(item: dict, sources: list[str]) -> bool:
    if set(item) != {"label", "expression", "x_min", "x_max"} or not isinstance(item["label"], str):
        return False
    expression = re.sub(r"\s+", "", item["expression"]) if isinstance(item["expression"], str) else ""
    if not 0 < len(expression) <= 100 or not MATH_EXPRESSION.fullmatch(expression):
        return False
    left, right = item["x_min"], item["x_max"]
    if not all(type(bound) in {int, float} and -1e6 <= bound <= 1e6 for bound in (left, right)) or left >= right:
        return False
    for source in sources:
        compact = re.sub(r"\s+", "", source)
        if not re.search(r"(?<![A-Za-z0-9_.+*/^\-])" + re.escape(expression) + r"(?![A-Za-z0-9_.+*/^\-])", compact):
            continue
        known = {float(number.replace(",", ".")) for number in NUMBER.findall(source)}
        if left in known and right in known:
            return True
    return False


def _given_graph(sources: list[str]) -> dict | None:
    for source in sources:
        match = EXPLICIT_FUNCTION.search(source)
        if not match:
            continue
        expression = match["expression"].strip()
        function = {
            "label": f"y = {expression}", "expression": expression,
            "x_min": float(match["left"]), "x_max": float(match["right"]),
        }
        if _given_function(function, [source]):
            return {
                "type": "graph", "title": "График заданной функции",
                "data": {"x_label": "x", "y_label": "y", "series": [], "functions": [function]},
            }
    return None


def _point_pairs(sources: list[str]) -> set[tuple[float, float]]:
    return {(float(left), float(right)) for source in sources for left, right in PAIR.findall(source)}


def _given_points(series: list[dict], sources: list[str]) -> bool:
    known = _point_pairs(sources)
    return all(tuple(point) in known for item in series for point in item["points"])


def _point_series(item: Any) -> bool:
    if not isinstance(item, dict) or set(item) - {"points", "label", "connect_points"}:
        return False
    points = item.get("points")
    return (
        isinstance(item.get("label", ""), str) and isinstance(item.get("connect_points", False), bool)
        and isinstance(points, list) and 1 <= len(points) <= 50 and all(
            isinstance(point, list) and len(point) == 2
            and all(type(value) in {int, float} and -1e15 <= value <= 1e15 and math.isfinite(value) for value in point)
            for point in points
        )
    )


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


def _apply_updates(state: dict[str, Any], updates: Any, *, check_history: bool = False) -> None:
    if not isinstance(updates, list):
        raise TutorServiceError("stage_updates должен быть массивом.")
    known = {stage["id"] for stage in state["stage_plan"]}
    seen: set[str] = set()
    previous_answers = [
        message["text"] for message in state["messages"][-30:] if message["role"] == "student"
    ] if check_history else []
    for update in updates:
        if not isinstance(update, dict):
            raise TutorServiceError("Обновление этапа имеет неверную структуру.")
        stage_id = update.get("stage_id")
        percent = update.get("mastery_percent")
        evidence = update.get("evidence")
        if not isinstance(stage_id, str) or stage_id not in known or stage_id in seen or type(percent) is not int or percent not in MASTERY_LEVELS:
            continue
        if update.get("status") != _status(percent) or not isinstance(evidence, str) or not evidence.strip():
            continue
        seen.add(stage_id)
        quote = evidence.strip()
        if quote in state.get("last_student_message", "") or (
            percent > state["stage_mastery"].get(stage_id, 0)
            and any(quote in answer for answer in previous_answers)
        ):
            state["stage_mastery"][stage_id] = percent


def _guardrail_payload(state: dict[str, Any], source: str, candidate: dict[str, Any], evaluation: dict[str, Any] | None = None) -> dict[str, Any]:
    return {
        "discipline": state.get("discipline"),
        "task": state["task"],
        "materials": _materials(state),
        "student_message": state.get("last_student_message", ""),
        "history": state["messages"][-30:],
        "session_state": _internal_state(state),
        "stage_plan": state.get("stage_plan"),
        "evaluation_result": evaluation,
        "source": source,
        "candidate_response": candidate,
        "rendered_content": None,
    }


def _question_key(text: str) -> str:
    question = text.partition("?")[0]
    return " ".join(re.findall(r"\w+", re.split(r"[.!]\s+", question)[-1].casefold()))


def _checked_candidate(
    state: dict[str, Any],
    source: str,
    factory: Callable[[str | None], dict[str, Any]],
    evaluation: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Generate a candidate, then require Guardrail approval before it is persisted."""
    guidance: str | None = None
    prior_questions = set()
    if source in {"diagnostic", "tutor"} and not VISUAL_REQUEST.match(state.get("last_student_message", "")):
        prior_questions = {
            _question_key(item["text"]) for item in state["messages"][-6:]
            if item["role"] == "tutor" and "?" in item["text"]
        }
    for _ in range(2):
        try:
            result = factory(guidance)
        except InvalidModelOutput:
            guidance = "Верни только объект JSON по заданной схеме и один короткий наводящий вопрос от лица тьютора."
            continue
        if source == "summary" and result.get("summary_status") != "ready":
            return {"guardrail_blocked": True}
        raw_visual = result.get("visualization")
        candidate = {
            "student_context": result.get("student_context"),
            "visualization": _visualization(raw_visual, state)
                if source == "tutor" and result.get("dialogue_status") != "needs_clarification" else None,
            "student_message": result.get("student_message"),
        }
        if source == "tutor" and result.get("dialogue_status") == "continue" and candidate["visualization"] is None:
            graph_request = re.match(r"^\s*(?:построй|нарисуй|визуализируй|отобрази|покажи)\s+график\b",
                                     state.get("last_student_message", ""), re.I)
            if graph_request:
                candidate["visualization"] = _given_graph(_student_sources(state))
        graph = candidate["visualization"]
        if graph and graph["type"] == "graph" and graph["data"]["functions"]:
            commentary = " ".join(str(candidate[key] or "") for key in ("student_context", "student_message"))
            source_points = _point_pairs(_student_sources(state))
            mentioned_points = _point_pairs([commentary])
            if graph != raw_visual or mentioned_points - source_points:
                candidate["student_message"] = "Что ты замечаешь на графике в пределах заданного диапазона?"
                candidate["student_context"] = None
        try:
            message = _message(candidate)
        except InvalidModelOutput:
            guidance = "Верни непустой student_message с одним наводящим вопросом."
            continue
        if source in {"diagnostic", "tutor"} and message["text"].casefold().startswith("готовое решение я не дам"):
            return {"refusal": True}
        if message["text"].casefold() == state.get("last_student_message", "").strip().casefold():
            guidance = "Следующий вопрос должен помочь ученику сделать конкретное действие. Учти его сообщение."
            continue
        elif source in {"diagnostic", "tutor"} and message["text"].count("?") > 1:
            candidate["student_message"] = message["text"].partition("?")[0] + "?"
        if _question_key(candidate["student_message"]) in prior_questions:
            guidance = (
                "Этот вопрос уже задавался. Дай новую опору на тот же шаг: используй другой факт "
                "из условия или предложи одно более простое действие. Простая перефразировка не подходит."
            )
            continue
        try:
            decision = call_json("guardrail", _guardrail_payload(state, source, candidate, evaluation))
        except InvalidModelOutput:
            continue
        action = decision.get("decision")
        if action == "allow":
            return {**result, **candidate}
        if action == "remove_visualization":
            candidate["visualization"] = None
            try:
                decision = call_json("guardrail", _guardrail_payload(state, source, candidate, evaluation))
            except InvalidModelOutput:
                continue
            if decision.get("decision") == "allow":
                return {**result, **candidate}
            action = decision.get("decision")
        if action not in {"regenerate", "needs_context", "remove_visualization"}:
            continue
        guidance = str(decision.get("regeneration_guidance") or "Задай один безопасный наводящий вопрос.")[:500]
    return {"guardrail_blocked": True}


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


def _materials(state: dict) -> list[dict]:
    return material_context(state.get("materials", []), state["task"]["title"], state.get("last_student_message", ""))


def safe_question(state: dict) -> dict:
    text = "Какую часть условия или своего рассуждения тебе сейчас проще всего описать?"
    if state.get("awaiting_task") and not state.get("materials"):
        text = "Как звучит полное условие задачи?"
    return {"role": "tutor", "text": text}


def review_legacy_reply(state: dict, message: str, text: str) -> str:
    if text == SOLUTION_REFUSAL:
        return text
    source = "summary" if state["complete"] else "tutor"
    context = {**state, "last_student_message": message}
    candidate = {"student_message": text, "student_context": None, "visualization": None}
    decision = call_json("guardrail", _guardrail_payload(context, source, candidate))
    if decision.get("decision") == "allow":
        return text
    return "Учебная сессия завершена." if state["complete"] else safe_question(context)["text"]


def reply_model(model: TutorModel | None) -> str:
    return model or os.getenv("GIGACHAT_TUTOR_MODEL") or "GigaChat-3-Ultra"


def _diagnostic_payload(state: dict[str, Any], guidance: str | None = None) -> dict[str, Any]:
    payload = {
        "discipline": state.get("discipline"),
        "task": state["task"],
        "materials": _materials(state),
        "student_input": state.get("last_student_message", ""),
        "history": state["messages"][-30:],
        "session_state": _internal_state(state),
        "stage_plan": state.get("stage_plan") or None,
    }
    if guidance:
        payload["guardrail_guidance"] = guidance
    return payload


def start_diagnostic(
    state: dict[str, Any], *, model: TutorModel | None = None, simpler: bool = False,
) -> dict[str, Any]:
    help_requested = simpler or bool(HELP_REQUEST.fullmatch(state["last_student_message"].strip()))
    hint_level = min(state.get("hint_level", 0) + 1, len(HINT_FOCUS)) if help_requested else 0

    def factory(guidance: str | None) -> dict[str, Any]:
        payload = _diagnostic_payload(state, guidance)
        if hint_level:
            payload["student_input"] = ""
            payload["hint_focus"] = HINT_FOCUS[hint_level - 1]
        return call_json("diagnostic", payload, model=reply_model(model))

    result = _checked_candidate(state, "diagnostic", factory)
    if result.get("refusal"):
        return REFUSAL
    if result.get("guardrail_blocked"):
        raise TutorServiceError(DIALOGUE_RETRY)
    if result.get("new_session_required"):
        return {"role": "tutor", "text": NEW_SESSION}
    status = result.get("diagnostic_status")
    if status not in {"in_progress", "ready", "needs_clarification"}:
        raise TutorServiceError("Diagnostic Prompt вернул неизвестный статус.")
    state["needs_diagnostic"] = status == "needs_clarification" or (
        status == "in_progress" and not result.get("stage_plan")
    )
    if not state["needs_diagnostic"]:
        plan = _validate_plan(result.get("stage_plan"))
        state["stage_plan"] = plan
        state["stage_mastery"] = {stage["id"]: 0 for stage in plan}
        if not help_requested:
            _apply_updates(state, result.get("stage_updates", []))
        recalculate_progress(state)
    state["discipline"] = result.get("discipline") or state.get("discipline")
    state["task_goal"] = result.get("task_goal")
    state["knowledge_level"] = result.get("knowledge_level", "unknown")
    state["confirmed_knowledge"] = result.get("confirmed_knowledge", [])
    state["knowledge_gaps"] = result.get("knowledge_gaps", [])
    state["unverified_knowledge"] = result.get("unverified_knowledge", [])
    state["current_stage_id"] = result.get("current_stage_id")
    state["hint_level"] = hint_level
    return _message(result)


def _evaluation_payload(state: dict[str, Any]) -> dict[str, Any]:
    verification = None
    if state["module"] == "binary-search":
        indices, result = binary_search.trace(binary_search.VALUES, binary_search.TASK["target"])
        verification = {"expected_checked_indices": indices, "expected_result_index": result}
    return {
        "discipline": state.get("discipline"),
        "task": state["task"],
        "materials": _materials(state),
        "student_message": state["last_student_message"],
        "history": state["messages"][-30:],
        "session_state": _internal_state(state),
        "stage_plan": state["stage_plan"],
        "required_stages_below_100": _required_stages_below_100(state),
        "verification_results": verification,
    }


def _apply_evaluation(state: dict[str, Any], result: dict[str, Any]) -> None:
    status = result.get("answer_status")
    if status not in {
        "correct", "partially_correct", "incorrect", "unsubstantiated", "insufficient_context", "no_attempt", "off_topic",
    }:
        raise TutorServiceError("Evaluation Prompt вернул неизвестный статус ответа.")
    if status not in {"insufficient_context", "no_attempt", "off_topic"}:
        _apply_updates(state, result.get("stage_updates", []), check_history=status == "correct")
    state["knowledge_level"] = result.get("knowledge_level", state["knowledge_level"])
    for name in ("confirmed_knowledge", "knowledge_gaps", "unverified_knowledge"):
        value = result.get(name)
        if isinstance(value, list):
            state[name] = value
    state["current_stage_id"] = result.get("current_stage_id")
    recalculate_progress(state)


def _required_stages_below_100(state: dict[str, Any]) -> list[str]:
    return [
        stage["id"] for stage in state["stage_plan"]
        if stage.get("is_required", True) and state["stage_mastery"].get(stage["id"], 0) != 100
    ]


def _completion_is_valid(state: dict[str, Any], evaluation: dict[str, Any]) -> bool:
    completion = evaluation.get("completion")
    if evaluation.get("answer_status") != "correct" or not isinstance(completion, dict) or completion.get("status") != "ready":
        return False
    if not any(stage.get("is_required", True) for stage in state["stage_plan"]) or _required_stages_below_100(state):
        return False
    return bool(state.get("last_student_message", "").strip())


def _tutor_payload(state: dict[str, Any], evaluation: dict[str, Any], guidance: str | None = None) -> dict[str, Any]:
    payload = {
        "discipline": state.get("discipline"),
        "task": state["task"],
        "materials": _materials(state),
        "student_input": state["last_student_message"],
        "history": state["messages"][-30:],
        "session_state": _internal_state(state),
        "stage_plan": state["stage_plan"],
        "evaluation_result": evaluation,
        "supported_visualizations": ["table", "diagram", "graph", "code"],
    }
    if guidance:
        payload["guardrail_guidance"] = guidance
    return payload


def continue_dialogue(state: dict[str, Any], *, model: TutorModel | None = None, simpler: bool = False) -> dict[str, Any]:
    original = deepcopy(state)
    message = state["last_student_message"]
    visual_request = bool(VISUAL_REQUEST.match(message))
    help_requested = simpler or bool(HELP_REQUEST.fullmatch(message.strip()))
    difficulty = help_requested
    if help_requested or visual_request:
        evaluation = {
            "answer_status": "no_attempt",
            "recommended_support_level": "low" if visual_request else "high",
            "recommended_question_type": "reasoning" if visual_request else "decomposition",
            "next_step_focus": (
                "Визуализируй уже заданные данные и задай один вопрос об их чтении."
                if visual_request else ""
            ),
        }
    else:
        try:
            evaluation = call_json("evaluation", _evaluation_payload(state), model=reply_model(None))
        except InvalidModelOutput as error:
            raise TutorServiceError(DIALOGUE_RETRY) from error
        if evaluation.get("new_session_required"):
            return {"role": "tutor", "text": NEW_SESSION}
        _apply_evaluation(state, evaluation)
        difficulty = evaluation["answer_status"] in {
            "incorrect", "partially_correct", "unsubstantiated", "no_attempt",
        }
        if state["current_stage_id"] != original["current_stage_id"] or any(
            mastery > original["stage_mastery"].get(stage, 0)
            for stage, mastery in state["stage_mastery"].items()
        ):
            state["hint_level"] = 0
        elif evaluation["answer_status"] == "correct":
            state["hint_level"] = 0
    if difficulty:
        level = min(state.get("hint_level", 0) + 1, len(HINT_FOCUS))
        state["hint_level"] = level
        evaluation["hint_focus"] = HINT_FOCUS[level - 1]
        if level > 1:
            evaluation["recommended_support_level"] = "high"
    if _completion_is_valid(state, evaluation):
        state["complete"] = True
        recalculate_progress(state)

        def summary_factory(guidance: str | None) -> dict[str, Any]:
            payload = {
                "discipline": state.get("discipline"), "task": state["task"],
                "student_message": state["last_student_message"], "history": state["messages"][-30:],
                "session_state": _internal_state(state), "stage_plan": state["stage_plan"],
                "evaluation_result": evaluation,
            }
            if guidance:
                payload["guardrail_guidance"] = guidance
            return call_json("summary", payload, model=reply_model(model))

        result = _checked_candidate(state, "summary", summary_factory, evaluation)
        if result.get("summary_status") != "ready":
            return {"role": "tutor", "text": "Учебная сессия завершена."}
        return _message(result)

    completion = evaluation.get("completion")
    missing = _required_stages_below_100(state)
    if isinstance(completion, dict) and completion.get("status") == "ready" and missing:
        missing_stage = next(stage for stage in state["stage_plan"] if stage["id"] == missing[0])
        evaluation = {
            **evaluation,
            "completion": {"status": "needs_verification"},
            "next_step_focus": (
                "Попроси подтвердить один ещё не зачтённый критерий. "
                f"Критерий: {missing_stage['completion_criterion']}"
            ),
        }

    def tutor_factory(guidance: str | None) -> dict[str, Any]:
        payload = _tutor_payload(state, evaluation, guidance)
        if help_requested and not visual_request:
            payload["student_input"] = ""
        return call_json("tutor", payload, model=reply_model(model))

    result = _checked_candidate(state, "tutor", tutor_factory, evaluation)
    if result.get("refusal"):
        state.update(original)
        return REFUSAL
    if result.get("guardrail_blocked"):
        state.update(original)
        raise TutorServiceError(DIALOGUE_RETRY)
    if result.get("new_session_required"):
        state.update(original)
        return {"role": "tutor", "text": NEW_SESSION}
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
        "messages": [{"role": "tutor", "text": intro}],
        "discipline": {"physics": "physics", "linear-equations": "mathematics", "binary-search": "computer_science"}.get(module),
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
        "needs_diagnostic": True,
    }
