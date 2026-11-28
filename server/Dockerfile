FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TUTOR_DB=/var/lib/tutor/tutor.sqlite3

WORKDIR /app
COPY server/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt \
    && useradd --system --uid 10001 tutor \
    && install -d -o tutor -g tutor /var/lib/tutor

COPY server/*.py ./server/
COPY prompts/*_prompt.md ./prompts/
USER tutor
EXPOSE 8000
CMD ["uvicorn", "server.main:app", "--host", "0.0.0.0", "--port", "8000"]
