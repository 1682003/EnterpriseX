FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
ENV PIP_NO_CACHE_DIR=1

WORKDIR /app

COPY pyproject.toml requirements.txt ./
COPY src/ ./src/

RUN pip install --no-cache-dir .

RUN useradd --system --uid 10002 finance \
    && chown -R finance:finance /app

USER finance

ENTRYPOINT ["enterprisex-finance"]
