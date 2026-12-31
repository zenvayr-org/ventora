from fastapi import Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str, details: dict | None = None):
        self.status, self.code, self.message, self.details = status, code, message, details


def envelope(request: Request, status: int, code: str, message: str, details=None) -> JSONResponse:
    body = {"code": code, "message": message, "request_id": getattr(request.state, "request_id", "unknown")}
    if details:
        body["details"] = details
    return JSONResponse(status_code=status, content=body)


async def api_error_handler(request: Request, exc: ApiError):
    return envelope(request, exc.status, exc.code, exc.message, exc.details)


async def validation_handler(request: Request, exc: RequestValidationError):
    # Never echo submitted values (may contain passwords/tokens).
    details = {"fields": sorted({".".join(str(p) for p in e["loc"] if p != "body") for e in exc.errors()})}
    return envelope(request, 422, "VALIDATION_FAILED", "Request validation failed.", details)


async def http_handler(request: Request, exc: StarletteHTTPException):
    code = {401: "UNAUTHORIZED", 403: "FORBIDDEN", 404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED"}.get(
        exc.status_code, "HTTP_ERROR"
    )
    return envelope(request, exc.status_code, code, str(exc.detail) if exc.status_code < 500 else "Request failed.")


async def unhandled_handler(request: Request, exc: Exception):
    return envelope(request, 500, "INTERNAL_ERROR", "Internal server error.")
