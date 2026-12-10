FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
ENV PIP_NO_CACHE_DIR=1

WORKDIR /app/services/reporting

COPY services/reporting/pyproject.toml ./
COPY services/reporting/requirements.txt ./

RUN pip install --no-cache-dir -r requirements.txt && pip install --no-cache-dir --no-deps .

COPY services/reporting/ ./

RUN useradd --system --uid 10001 reporting \
    && chown -R reporting:reporting /app

USER reporting

EXPOSE 8011

HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8011/health', timeout=3)"

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8011"]
