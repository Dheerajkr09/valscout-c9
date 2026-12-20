# Stage 1: Build React + Vite dashboard
FROM node:20-alpine AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm install --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# Stage 2: Python FastAPI runtime (Hugging Face Spaces compatible non-root user on port 7860)
FROM python:3.11-slim
WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends git \
    && rm -rf /var/lib/apt/lists/* \
    && useradd -m -u 1000 user

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/ ./backend/
COPY deploy/ ./deploy/
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist

RUN chown -R user:user /app
USER user

ENV PORT=7860 \
    PYTHONUNBUFFERED=1 \
    STL_DATA_DIR=/tmp/stl-hackathon-2026-grid-starter

EXPOSE 7860

CMD ["python", "deploy/start.py"]
