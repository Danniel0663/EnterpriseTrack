FROM python:3.13.17-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt && useradd -u 10001 app
COPY backend/app app
COPY backend/sql sql
USER app
CMD ["python","-m","uvicorn","app.main:app","--host","0.0.0.0","--port","8000"]
