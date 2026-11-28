FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TUTOR_DB=/var/lib/tutor/tutor.sqlite3

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt \
    && useradd --system --uid 10001 tutor \
    && install -d -o tutor -g tutor /var/lib/tutor

COPY __init__.py assessment.py custom_tutor.py binary_search.py modules.py curriculum.py dialogue.py gigachat.py lecture.py linear_equations.py main.py ./server/
USER tutor
EXPOSE 8000
CMD ["uvicorn", "server.main:app", "--host", "0.0.0.0", "--port", "8000"]
