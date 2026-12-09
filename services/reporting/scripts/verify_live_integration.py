import json
import sys
import time
import urllib.error
import urllib.request

import jwt
from sqlalchemy import create_engine, text

from app.config import (
    DATABASE_URL,
    JWT_AUDIENCE,
    JWT_ISSUER,
    JWT_SECRET,
)

BASE_URL = "http://127.0.0.1:8011"
ORG_SLUG = "enterprisex-demo"
USER_EMAIL = "mulhaanuj@gmail.com"

engine = create_engine(DATABASE_URL, pool_pre_ping=True)

def request(method, path, token=None, body=None):
    headers = {"Accept": "application/json"}

    if token:
        headers["Authorization"] = f"Bearer {token}"

    data = None

    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["Content-Type"] = "application/json"

    req = urllib.request.Request(
        BASE_URL + path,
        data=data,
        headers=headers,
        method=method,
    )

    try:
        with urllib.request.urlopen(req, timeout=20) as response:
            payload = response.read().decode("utf-8")
            return response.status, json.loads(payload) if payload else {}

    except urllib.error.HTTPError as exc:
        payload = exc.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(payload)
        except json.JSONDecodeError:
            parsed = {"detail": "Non-JSON error response"}
        return exc.code, parsed

def fail(message):
    print(f"[FAIL] {message}")
    sys.exit(1)

print("\n========== REPORTING LIVE INTEGRATION ==========")

# Generate a JWT for an existing active database user.
# No password, secret, or generated token is printed.
with engine.connect() as connection:
    row = connection.execute(
        text("""
            SELECT
                u.id::text AS user_id,
                u."organizationId"::text AS organization_id,
                u.role::text AS role,
                u.status::text AS status
            FROM "User" u
            INNER JOIN "Organization" o
                ON o.id = u."organizationId"
            WHERE lower(u.email) = :email
              AND o.slug = :slug
            ORDER BY u."createdAt" DESC
            LIMIT 1
        """),
        {"email": USER_EMAIL.lower(), "slug": ORG_SLUG},
    ).mappings().first()

if row is None:
    fail(
        "Configured verification user was not found. "
        "No account was created or modified."
    )

if row["status"] != "ACTIVE":
    fail("Verification user is not ACTIVE.")

if row["role"] not in {
    "ADMIN",
    "FINANCE_OFFICER",
    "PROCUREMENT_OFFICER",
    "WAREHOUSE_OPERATOR",
    "SALES_USER",
    "DEPARTMENT_MANAGER",
}:
    fail("Verification user has an unsupported role.")

now = int(time.time())

token = jwt.encode(
    {
        "sub": row["user_id"],
        "organizationId": row["organization_id"],
        "role": row["role"],
        "iat": now,
        "exp": now + 300,
        "iss": JWT_ISSUER,
        "aud": JWT_AUDIENCE,
    },
    JWT_SECRET,
    algorithm="HS256",
)

print(f"[PASS] Existing database identity found; role={row['role']}")

# Health and readiness
checks = [
    ("GET", "/health", None),
    ("GET", "/ready", None),

    # All five organization-scoped ERP reports
    ("GET", "/api/v1/reports/dashboard", None),
    ("GET", "/api/v1/reports/finance", None),
    ("GET", "/api/v1/reports/sales", None),
    ("GET", "/api/v1/reports/procurement", None),
    ("GET", "/api/v1/reports/inventory", None),

    # Both AI endpoints
    (
        "POST",
        "/api/v1/ai/retrieve",
        {
            "query": "finance payment procurement inventory policy",
            "limit": 5,
        },
    ),
    (
        "POST",
        "/api/v1/ai/answer",
        {
                  "question": "What finance and procurement policies are available?"
        },
    ),
]

failures = []

for method, path, body in checks:
    status, payload = request(
        method,
        path,
        token=token if path not in ("/health", "/ready") else None,
        body=body,
    )

    if status != 200:
        failures.append((path, status))
        print(f"[FAIL] {method} {path}: HTTP {status}")
        print(json.dumps(payload, ensure_ascii=False)[:700])
        continue

    print(f"[PASS] {method} {path}: HTTP {status}")

    if path == "/api/v1/ai/retrieve":
        print("       Retrieved chunks:", len(payload.get("results", [])))

    elif path == "/api/v1/ai/answer":
        print("       Provider:", payload.get("provider"))
        print("       Evidence count:", payload.get("evidence_count"))

    elif path.startswith("/api/v1/reports/"):
        print("       Response fields:", ", ".join(payload.keys()))

engine.dispose()

print("\n========== INTEGRATION SUMMARY ==========")
print("Total endpoints:", len(checks))
print("Passed:", len(checks) - len(failures))
print("Failed:", len(failures))

if failures:
    for path, status in failures:
        print(f"FAILED: {path} HTTP {status}")
    sys.exit(1)

print("[PASS] All live reporting and AI endpoints passed.")

