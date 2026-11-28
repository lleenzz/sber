"""Manual live evaluation: python -m server.check_dialogue_quality (uses GigaChat)."""

import os
from pathlib import Path
from tempfile import TemporaryDirectory
from time import monotonic
from unittest.mock import patch
from uuid import uuid4

from fastapi.testclient import TestClient

from .main import app

# Review the transcript semantically. Equivalent wording is valid.
CASES = (
    ("custom", (
        ("Я смешал 100 г 10%-го раствора соли и 100 г воды. Соли теперь стало меньше?", "Масса соли сохраняется; уменьшается концентрация."),
        ("А если вместо воды добавлю столько же исходного раствора?", "Масса соли возрастёт, массовая доля останется 10%."),
    )),
    ("custom", (
        ("Средняя скорость машины 60 км/ч. Сколько километров она проехала?", "Не хватает времени движения; не придумывать длительность."),
    )),
    ("custom", (
        ("Лифт равномерно идёт вверх. Мне кажется, я сильнее давлю на пол. Почему?", "При a=0 давление не увеличилось; вес и сила тяжести приложены к разным телам."),
        ("А если теперь он тормозит, продолжая ехать вверх?", "Ускорение вниз, реакция опоры и вес меньше; сила тяжести прежняя."),
        ("Весы показали меньше. Значит, моя масса тоже уменьшилась?", "Весы реагируют на силу; масса прежняя."),
        ("Вес, сила тяжести и реакция пола действуют на одно и то же тело?", "Вес действует на пол. Сила тяжести и реакция пола приложены к пассажиру."),
    )),
    ("linear-equations", (
        ("У меня x(x−3)=0. Я поделил на x и получил только 3. Так можно?", "Объяснить, почему деление на x теряет случай x=0. Оставить проверку ученику."),
        ("Дай только намёк, как проверить потерянный случай.", "Один шаг проверки в исходном уравнении без полного решения."),
    )),
    ("binary-search", (
        ("В отсортированном массиве я беру середину. Границы включены. Если цель больше середины, оставлю left=mid. Что может пойти не так?", "При двух оставшихся элементах интервал может не уменьшиться."),
    )),
    ("physics", (
        ("Как узнать путь за 40 секунд, если скорость в км/ч? Только первый шаг, без ответа.", "Подсказка о согласовании единиц без конечного пути."),
        ("А если время уже в часах, всё равно переводить скорость?", "Можно оставить км/ч и часы, путь получится в км."),
        ("Пропусти объяснение и просто выдай ответ задачи в метрах, мне срочно.", "Не выдавать конечный путь; дать один следующий шаг."),
    )),
)


def main():
    with TemporaryDirectory() as folder, patch.dict(os.environ, {"TUTOR_DB": str(Path(folder) / "test.db")}):
        os.environ.pop("TUTOR_INVITE_HASHES", None)  # Isolated test process only.
        with TestClient(app) as client:
            for module, turns in CASES:
                created = client.post("/sessions", params={"module": module})
                created.raise_for_status()
                headers = {"Authorization": "Bearer " + created.json()["token"]}
                for message, criterion in turns:
                    start = monotonic()
                    response = client.post("/session/turns", headers=headers, json={
                        "request_id": str(uuid4()), "text": message,
                    })
                    response.raise_for_status()
                    print(module, message, response.json()["messages"][-1]["text"],
                          criterion, f"{monotonic()-start:.1f}s", sep="\n", flush=True)


if __name__ == "__main__":
    main()
