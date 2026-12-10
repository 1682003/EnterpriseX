from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse

from app.config import SERVICE_NAME
from app.database import check_database
from app.observability import metrics_response, observe_request
from app.routers import ai, reports
from app.schemas import HealthResponse, ReadinessResponse

app = FastAPI(

    title="EnterpriseX Reporting and AI Retrieval API",
    description=(
        "Organization-scoped ERP reporting and deterministic knowledge retrieval. "
        "All reporting operations use read-only database transactions."
    ),
    version="1.0.0",
    contact={
        "name": "EnterpriseX Engineering",
    },
    openapi_tags=[
        {"name": "Health", "description": "Service health and readiness"},
        {"name": "ERP Reporting", "description": "Organization-scoped ERP reports"},
        {"name": "AI Retrieval", "description": "Knowledge retrieval demonstration"},
    ],
)
@app.middleware("http")
async def collect_observability_metrics(request, call_next):
    return await observe_request(request, call_next)


app.include_router(reports.router)
app.include_router(ai.router)


@app.get(
    "/health",
    response_model=HealthResponse,
    tags=["Health"],
)
def health():
    return {
        "status": "healthy",
        "service": SERVICE_NAME,
    }


@app.get(
    "/ready",
    response_model=ReadinessResponse,
    tags=["Health"],
)
def readiness():
    if not check_database():
        raise HTTPException(
            status_code=503,
            detail="Database connection unavailable.",
        )

    return {
        "status": "ready",
        "database": "connected",
    }


@app.get("/metrics", include_in_schema=False)
def prometheus_metrics():
    return metrics_response()

@app.get("/", tags=["Health"])
def root():
    return {
        "service": SERVICE_NAME,
        "version": "1.0.0",
        "documentation": "/docs",
        "openapi": "/openapi.json",
    }


@app.exception_handler(Exception)
async def unexpected_error_handler(request, exc):
    # Do not expose database details, SQL, secrets, or stack traces.
    return JSONResponse(
        status_code=500,
        content={"detail": "An internal service error occurred."},
    )
