import os
from pathlib import Path

from dotenv import dotenv_values
from sqlalchemy.engine import make_url

ROOT = Path(__file__).resolve().parents[3]
API_ENV_FILE = ROOT / "apps" / "api" / ".env"

# Load existing API configuration without printing secrets.
_file_values = dotenv_values(API_ENV_FILE) if API_ENV_FILE.exists() else {}

DATABASE_URL = os.getenv("DATABASE_URL") or _file_values.get("DATABASE_URL")
JWT_SECRET = os.getenv("JWT_SECRET") or _file_values.get("JWT_SECRET")

if not DATABASE_URL:
    raise RuntimeError(
        "DATABASE_URL is missing. Configure it in apps/api/.env "
        "or provide it through the environment."
    )

if not JWT_SECRET or len(JWT_SECRET) < 32:
    raise RuntimeError(
        "JWT_SECRET is missing or invalid. Configure the existing API JWT secret."
    )

# Convert Prisma's PostgreSQL URL into a SQLAlchemy/Psycopg URL.
# Prisma's schema query parameter is not a valid Psycopg connection option.
parsed_url = make_url(DATABASE_URL)

if parsed_url.drivername in ("postgresql", "postgres"):
    parsed_url = parsed_url.set(drivername="postgresql+psycopg")

url_query = dict(parsed_url.query)
url_query.pop("schema", None)

DATABASE_URL = parsed_url.set(query=url_query)

SERVICE_NAME = "EnterpriseX Reporting Service"
JWT_ISSUER = "enterprisex-api"
JWT_AUDIENCE = "enterprisex-client"
