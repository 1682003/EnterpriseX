import time

import jwt
import pytest
from fastapi.testclient import TestClient

from app.config import JWT_AUDIENCE, JWT_ISSUER, JWT_SECRET
from app.database import get_db
from app.main import app

TEST_USER_ID = "00000000-0000-0000-0000-000000000002"
TEST_ORG_ID = "00000000-0000-0000-0000-000000000001"

TEST_DB_USER = {
    "id": TEST_USER_ID,
    "organizationId": TEST_ORG_ID,
    "role": "ADMIN",
    "status": "ACTIVE",
}


class FakeResult:
    def __init__(self, user):
        self.user = user

    def mappings(self):
        return self

    def one_or_none(self):
        return self.user


class FakeConnection:
    def execute(self, statement, parameters=None):
        parameters = parameters or {}

        # Simulate the database's identity and organization filters.
        if (
            TEST_DB_USER is not None
            and TEST_DB_USER["id"] == parameters.get("user_id")
            and TEST_DB_USER["organizationId"]
            == parameters.get("organization_id")
        ):
            return FakeResult(TEST_DB_USER)

        return FakeResult(None)


def override_get_db():
    # Use a deterministic mock database; never connect to production data.
    yield FakeConnection()


app.dependency_overrides[get_db] = override_get_db

client = TestClient(app)


@pytest.fixture(autouse=True)
def reset_test_database_user():
    global TEST_DB_USER

    TEST_DB_USER = {
        "id": TEST_USER_ID,
        "organizationId": TEST_ORG_ID,
        "role": "ADMIN",
        "status": "ACTIVE",
    }

    yield

    TEST_DB_USER = {
        "id": TEST_USER_ID,
        "organizationId": TEST_ORG_ID,
        "role": "ADMIN",
        "status": "ACTIVE",
    }


def make_token(
    role="ADMIN",
    organization_id=TEST_ORG_ID,
    user_id=TEST_USER_ID,
):
    now = int(time.time())

    return jwt.encode(
        {
            "sub": user_id,
            "organizationId": organization_id,
            "role": role,
            "iat": now,
            "exp": now + 300,
            "iss": JWT_ISSUER,
            "aud": JWT_AUDIENCE,
        },
        JWT_SECRET,
        algorithm="HS256",
    )


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_root_documentation_links():
    response = client.get("/")
    assert response.status_code == 200
    assert response.json()["documentation"] == "/docs"


def test_openapi_available():
    response = client.get("/openapi.json")
    assert response.status_code == 200
    assert "/api/v1/reports/dashboard" in response.json()["paths"]


def test_dashboard_requires_authentication():
    response = client.get("/api/v1/reports/dashboard")
    assert response.status_code == 401


def test_ai_retrieval_requires_authentication():
    response = client.post(
        "/api/v1/ai/retrieve",
        json={"query": "finance policy"},
    )
    assert response.status_code == 401


def test_invalid_token_rejected():
    response = client.get(
        "/api/v1/reports/dashboard",
        headers={"Authorization": "Bearer invalid.token.value"},
    )
    assert response.status_code == 401


def test_unsupported_role_rejected():
    token = make_token(role="SUPERUSER")

    response = client.get(
        "/api/v1/reports/dashboard",
        headers={"Authorization": f"Bearer {token}"},
    )

    assert response.status_code == 403


def test_valid_database_user_passes_authentication():
    token = make_token()

    response = client.post(
        "/api/v1/ai/retrieve",
        headers={"Authorization": f"Bearer {token}"},
        json={"query": "x", "limit": 5},
    )

    # Authentication succeeds; request body validation rejects short query.
    assert response.status_code == 422


def test_unknown_database_user_rejected():
    global TEST_DB_USER
    TEST_DB_USER = None

    token = make_token()

    response = client.post(
        "/api/v1/ai/retrieve",
        headers={"Authorization": f"Bearer {token}"},
        json={"query": "finance policy", "limit": 5},
    )

    assert response.status_code == 401


def test_inactive_database_user_rejected():
    TEST_DB_USER["status"] = "INACTIVE"

    token = make_token()

    response = client.post(
        "/api/v1/ai/retrieve",
        headers={"Authorization": f"Bearer {token}"},
        json={"query": "finance policy", "limit": 5},
    )

    assert response.status_code == 403


def test_database_role_mismatch_rejected():
    TEST_DB_USER["role"] = "FINANCE_OFFICER"

    token = make_token(role="ADMIN")

    response = client.post(
        "/api/v1/ai/retrieve",
        headers={"Authorization": f"Bearer {token}"},
        json={"query": "finance policy", "limit": 5},
    )

    assert response.status_code == 401


def test_wrong_organization_rejected():
    token = make_token(
        organization_id="00000000-0000-0000-0000-000000000099"
    )

    response = client.post(
        "/api/v1/ai/retrieve",
        headers={"Authorization": f"Bearer {token}"},
        json={"query": "finance policy", "limit": 5},
    )

    assert response.status_code == 401


def test_retrieval_input_validation():
    token = make_token()

    response = client.post(
        "/api/v1/ai/retrieve",
        headers={"Authorization": f"Bearer {token}"},
        json={"query": "x", "limit": 5},
    )

    assert response.status_code == 422


def test_retrieval_limit_validation():
    token = make_token()

    response = client.post(
        "/api/v1/ai/retrieve",
        headers={"Authorization": f"Bearer {token}"},
        json={"query": "finance policy", "limit": 100},
    )

    assert response.status_code == 422


def test_retrieval_scoring():
    from app.routers.ai import score_document

    score = score_document(
        "finance policy",
        "Finance policy defines approved payment procedures.",
        "Finance Policy",
    )

    assert score > 0


def test_retrieval_no_unrelated_match():
    from app.routers.ai import score_document

    score = score_document(
        "warehouse inventory",
        "Employee leave and holiday policy.",
        "Human Resources",
    )

    assert score == 0


def test_tokenizer():
    from app.routers.ai import tokenize

    words = tokenize("The Finance Policy for EnterpriseX")

    assert "finance" in words
    assert "policy" in words
    assert "the" not in words

