# EnterpriseX Reporting and AI Retrieval Service

## Overview
FastAPI service for organization-scoped ERP reporting and deterministic knowledge retrieval using PostgreSQL.

## Technology
Python 3.12, FastAPI, Uvicorn, SQLAlchemy, Psycopg 3, PostgreSQL, PyJWT, Pydantic, Pytest, pytest-cov and Ruff.

## Configuration
Reads DATABASE_URL and JWT_SECRET from apps/api/.env. Uses HS256, issuer enterprisex-api and audience enterprisex-client. Never commit secrets.

## Run
Start PostgreSQL with docker compose up -d postgres.
From services/reporting run: .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8011

## API endpoints
GET /health
GET /ready
GET /
GET /api/v1/reports/dashboard
GET /api/v1/reports/finance
GET /api/v1/reports/sales
GET /api/v1/reports/procurement
GET /api/v1/reports/inventory
POST /api/v1/ai/retrieve
POST /api/v1/ai/answer

## Security
Protected endpoints require a bearer JWT. JWT signature, issuer, audience, expiry, user status, organization membership and role consistency are verified against PostgreSQL. Reports and knowledge retrieval are organization-scoped. Reporting transactions are read-only.

## Testing
From services/reporting run: .\.venv\Scripts\python.exe -m pytest --cov=app --cov-report=term-missing
Run Ruff: .\.venv\Scripts\python.exe -m ruff check app tests scripts
Run compile: .\.venv\Scripts\python.exe -m compileall -q app tests scripts
Live integration: .\.venv\Scripts\python.exe scripts/verify_live_integration.py

## AI limitations
Current AI uses deterministic keyword-based retrieval and local mock answers. It does not implement external LLM calls, real embedding generation, vector database integration or semantic vector similarity. Retrieval can return zero evidence when no matching indexed chunks exist.

## Deployment limitations
This is a local assessment configuration. Production HTTPS, reverse proxy, monitoring, backups and production AI infrastructure require separate implementation.
