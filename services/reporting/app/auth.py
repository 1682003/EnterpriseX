from typing import Any

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import text
from sqlalchemy.engine import Connection
from sqlalchemy.exc import SQLAlchemyError

from app.config import JWT_AUDIENCE, JWT_ISSUER, JWT_SECRET
from app.database import get_db

security = HTTPBearer(auto_error=False)

ALLOWED_ROLES = {
    "ADMIN",
    "FINANCE_OFFICER",
    "PROCUREMENT_OFFICER",
    "WAREHOUSE_OPERATOR",
    "SALES_USER",
    "DEPARTMENT_MANAGER",
}


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
    db: Connection = Depends(get_db),
) -> dict[str, Any]:

    # 1. Require bearer token
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=401,
            detail="A valid bearer access token is required.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # 2. Validate JWT
    try:
        claims = jwt.decode(
            credentials.credentials,
            JWT_SECRET,
            algorithms=["HS256"],
            issuer=JWT_ISSUER,
            audience=JWT_AUDIENCE,
            options={
                "require": [
                    "sub",
                    "organizationId",
                    "role",
                    "exp",
                    "iat",
                ],
            },
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=401,
            detail="Access token has expired.",
        )
    except jwt.InvalidTokenError:
        raise HTTPException(
            status_code=401,
            detail="Invalid access token.",
        )

    # 3. Validate token identity claims
    user_id = claims.get("sub")
    organization_id = claims.get("organizationId")
    token_role = claims.get("role")

    if (
        not isinstance(user_id, str)
        or not user_id
        or not isinstance(organization_id, str)
        or not organization_id
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid token identity claims.",
        )

    if token_role not in ALLOWED_ROLES:
        raise HTTPException(
            status_code=403,
            detail="Unsupported user role.",
        )

    # 4. Verify the user against the live database
    try:
        result = db.execute(
            text(
                '''
                SELECT
                    "id",
                    "organizationId",
                    "role",
                    "status"
                FROM "User"
                WHERE "id" = :user_id
                  AND "organizationId" = :organization_id
                LIMIT 1
                '''
            ),
            {
                "user_id": user_id,
                "organization_id": organization_id,
            },
        )

        user = result.mappings().one_or_none()

    except SQLAlchemyError:
        raise HTTPException(
            status_code=503,
            detail="Authentication service is temporarily unavailable.",
        )

    # 5. Reject deleted, unknown or cross-organization users
    if user is None:
        raise HTTPException(
            status_code=401,
            detail="User account is not valid.",
        )

    # 6. Reject inactive users
    if user["status"] != "ACTIVE":
        raise HTTPException(
            status_code=403,
            detail="User account is not active.",
        )

    # 7. Prevent stale or manipulated role claims
    database_role = user["role"]

    if database_role not in ALLOWED_ROLES:
        raise HTTPException(
            status_code=403,
            detail="User role is not permitted.",
        )

    if database_role != token_role:
        raise HTTPException(
            status_code=401,
            detail="Access token role is no longer valid.",
        )

    # 8. Return database-verified identity
    return {
        "user_id": user["id"],
        "organization_id": user["organizationId"],
        "role": database_role,
    }
