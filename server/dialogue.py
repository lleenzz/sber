from .assessment import Assessment
from .modules import MODULES


REDIRECT = "Давай вернёмся к задаче и продолжим решение."


def current_step(state: dict) -> str:
    module = MODULES[state.get("module", "physics")]
    return next(
        (skill for skill in module.SKILLS if skill not in state["mastered"]),
        "practice" if state.get("solution") else "final",
    )


def question(state: dict, step: str) -> str:
    module = MODULES[state.get("module", "physics")]
    level = min(2, state["attempts"].get(step, 0))
    if step == "practice":
        return module.practice_question(state["practice_index"])
    if step == "final":
        return module.FINAL_QUESTIONS[level]
    return module.SKILLS[step][level + 1]


def answer_practice(text: str, state: dict) -> str:
    index = state["practice_index"]
    module = MODULES[state.get("module", "physics")]
    correct = module.check_practice(text, index)
    if correct is None:
        return module.practice_question(index)
    if not correct:
        return module.PRACTICE_HINTS[index] + " " + module.practice_question(index)

    state["practice_index"] += 1
    if state["practice_index"] == len(module.PRACTICE):
        state["complete"] = True
        return "Модуль пройден. Твоё решение сохранено."
    return module.practice_question(state["practice_index"])


def advance(state: dict, text: str, simpler: bool, assessment: Assessment) -> str:
    module = MODULES[state.get("module", "physics")]
    step = current_step(state)
    attempts = state["attempts"]
    if simpler:
        help_key = f"help:{step}" if step != "practice" else f"help:practice:{state['practice_index']}"
        count = attempts.get(help_key, 0)
        attempts[help_key] = count + 1
        level = min(count, 1)
        if step == "practice":
            hints = module.PRACTICE_EXTRA_HINTS if level else module.PRACTICE_HINTS
            return hints[state["practice_index"]]
        if step == "final":
            return module.FINAL_QUESTIONS[level + 1]
        return module.SKILLS[step][level + 2]
    if assessment.off_topic:
        return REDIRECT + " " + question(state, step)
    if assessment.asks_for_solution:
        return question(state, step)
    if step == "practice":
        return answer_practice(text, state)

    # A model label alone cannot award credit. Keep a literal excerpt from this turn.
    evidence = {
        skill: quote for skill, quote in assessment.evidence.items()
        if len(quote.strip()) >= 12 and quote in text
    }
    for skill in module.SKILLS:
        if skill in evidence:
            state["mastered"].setdefault(skill, evidence[skill])
    if step == "final" and "final" in evidence:
        state["solution"] = text
        return question(state, "practice")
    if step == "final" and assessment.final_gap in module.SKILLS:
        state["difficulties"][step] = assessment.final_gap
        return module.SKILLS[assessment.final_gap][1] + " Дополни своё решение."

    next_step = current_step(state)
    previous_difficulty = state["difficulties"].get(step)
    if assessment.difficulty in module.DIFFICULTIES:
        attempts[next_step] = attempts.get(next_step, 0) + 1
        state["difficulties"][next_step] = assessment.difficulty
        hints = module.DIFFICULTIES[assessment.difficulty]
        return hints[int(previous_difficulty == assessment.difficulty)]
    if next_step != step:
        return question(state, next_step)
    attempts[step] = attempts.get(step, 0) + 1
    state["difficulties"][step] = assessment.difficulty
    return question(state, step)
