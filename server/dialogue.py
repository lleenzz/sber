from .assessment import Assessment
from .modules import MODULES


def current_step(state: dict) -> str:
    module = MODULES[state.get("module", "physics")]
    return next(
        (skill for skill in module.SKILLS if skill not in state["mastered"]),
        "practice" if state.get("solution") else "final",
    )


def advance(state: dict, text: str, simpler: bool, assessment: Assessment) -> None:
    module = MODULES[state.get("module", "physics")]
    step = current_step(state)
    attempts = state["attempts"]
    if simpler:
        help_key = f"help:{step}" if step != "practice" else f"help:practice:{state['practice_index']}"
        attempts[help_key] = attempts.get(help_key, 0) + 1
        return
    if assessment.off_topic or assessment.asks_for_solution:
        return
    if step == "practice":
        if module.check_practice(text, state["practice_index"]) is True:
            state["practice_index"] += 1
            state["complete"] = state["practice_index"] == len(module.PRACTICE)
        return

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
        return
    if step == "final" and assessment.final_gap in module.SKILLS:
        state["difficulties"][step] = assessment.final_gap
        return

    next_step = current_step(state)
    if assessment.difficulty in module.DIFFICULTIES or next_step == step:
        attempts[next_step] = attempts.get(next_step, 0) + 1
        state["difficulties"][next_step] = assessment.difficulty
