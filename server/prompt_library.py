"""Load the product's prompt policies once and select the sections used by the API."""

import re
from functools import lru_cache
from pathlib import Path

PROMPTS = Path(__file__).resolve().parents[1] / "prompts"


@lru_cache(maxsize=32)
def prompt_sections(name: str, *numbers: int) -> str:
    document = (PROMPTS / f"{name}_prompt.md").read_text(encoding="utf-8")
    headings = list(re.finditer(r"^## (\d+)\. .+$", document, re.MULTILINE))
    sections = {
        int(heading[1]): document[heading.end():headings[index + 1].start() if index + 1 < len(headings) else len(document)].strip()
        for index, heading in enumerate(headings)
    }
    return "\n\n".join(sections[number] for number in numbers)


@lru_cache(maxsize=16)
def tutor_policy(name: str, *numbers: int) -> str:
    return prompt_sections("system", 2, 7) + "\n\n" + prompt_sections(name, *numbers)
