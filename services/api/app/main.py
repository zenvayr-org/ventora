import logging
import time
import uuid

from fastapi import Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session
from starlette.exceptions import HTTPException as StarletteHTTPException

from app import models  # noqa: F401  (register metadata)
from app.core.config import Settings, get_settings
from app.core.db import get_db
from app.core.errors import ApiError, api_error_handler, envelope, http_handler, unhandled_handler, validation_handler
from app.core.logging import configure_logging

log = logging.getLogger("ventora.api")


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    configure_logging()
    prod = settings.environment in {"staging", "production"}
    app = FastAPI(
        title="VENTORA API",
        version="0.1.0",
        description="Modular-monolith API. Development/demo data is fictional; "
                    "no live payments. Docs disabled in staging/production.",
        openapi_url=None if prod else "/api/v1/openapi.json",
        docs_url=None if prod else "/api/v1/docs",
        redoc_url=None,
    )
    app.state.settings = settings
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "PUT", "DELETE"],
        allow_headers=["Content-Type", "Authorization", "X-CSRF-Token", "Idempotency-Key", "X-Request-Id"],
    )
    app.add_exception_handler(ApiError, api_error_handler)
    app.add_exception_handler(RequestValidationError, validation_handler)
    app.add_exception_handler(StarletteHTTPException, http_handler)
    app.add_exception_handler(Exception, unhandled_handler)

    @app.middleware("http")
    async def request_context(request: Request, call_next):
        request.state.request_id = request.headers.get("x-request-id") or str(uuid.uuid4())
        start = time.perf_counter()
        response = await call_next(request)
        response.headers["X-Request-Id"] = request.state.request_id
        log.info("request", extra={
            "request_id": request.state.request_id, "method": request.method,
            "path": request.url.path, "status": response.status_code,
            "duration_ms": round((time.perf_counter() - start) * 1000, 1),
        })
        return response

    @app.get("/api/v1/health", tags=["Operations"], operation_id="healthStatus")
    def health():
        return {"status": "ok"}

    @app.get("/api/v1/readiness", tags=["Operations"], operation_id="readinessStatus")
    def readiness(request: Request, db: Session = Depends(get_db)):
        checks = {"database": "unknown", "redis": "not_configured"}
        try:
            db.execute(text("SELECT 1"))
            checks["database"] = "ok"
        except Exception:
            checks["database"] = "unavailable"
        if settings.redis_url:
            try:
                import redis as redis_lib

                redis_lib.Redis.from_url(settings.redis_url, socket_connect_timeout=2).ping()
                checks["redis"] = "ok"
            except Exception:
                checks["redis"] = "unavailable"
        ready = checks["database"] == "ok" and checks["redis"] in {"ok", "not_configured"}
        if not ready:
            return envelope(request, 503, "NOT_READY", "Service is not ready.", {"checks": checks})
        return {"status": "ready", "checks": checks, "environment": settings.environment}

    # Domain routers (5.2+); imported here to avoid circulars.
    from app.modules.identity.router import router as identity_router
    from app.modules.organizations.router import router as organizations_router
    from app.modules.catalog.router import router as catalog_router
    from app.modules.booking.router import router as booking_router
    from app.modules.payments.router import router as payments_router
    from app.modules.ticketing.router import router as ticketing_router
    from app.modules.reporting.router import router as reporting_router
    from app.modules.moderation.router import router as moderation_router
    from app.modules.notifications.router import router as notifications_router

    app.include_router(identity_router, prefix="/api/v1")
    app.include_router(organizations_router, prefix="/api/v1")
    app.include_router(catalog_router, prefix="/api/v1")
    app.include_router(booking_router, prefix="/api/v1")
    app.include_router(payments_router, prefix="/api/v1")
    app.include_router(ticketing_router, prefix="/api/v1")
    app.include_router(reporting_router, prefix="/api/v1")
    app.include_router(moderation_router, prefix="/api/v1")
    app.include_router(notifications_router, prefix="/api/v1")
    return app


app = create_app()
