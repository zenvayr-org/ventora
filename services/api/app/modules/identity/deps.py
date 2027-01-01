import secrets
import uuid
from datetime import datetime, timezone

from fastapi import Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import models as m
from app.core.config import get_settings
from app.core.db import get_db
from app.core.errors import ApiError
from app.core.security import decode_access_claims, token_digest


class Principal:
    def __init__(self, user: m.User, session: m.SessionRow | None, via: str):
        self.user, self.session, self.via = user, session, via


def _unauthorized():
    return ApiError(401, "UNAUTHORIZED", "Authentication required.")


def current_principal(request: Request, db: Session = Depends(get_db)) -> Principal:
    auth = request.headers.get("authorization", "")
    if auth.lower().startswith("bearer "):
        claims = decode_access_claims(auth[7:].strip())
        if claims and claims.get("sub"):
            try:
                user = db.get(m.User, uuid.UUID(claims["sub"]))
            except ValueError:
                user = None
            if user is not None and user.status == "ACTIVE":
                session_row = None
                if claims.get("fid"):
                    try:
                        family_id = uuid.UUID(claims["fid"])
                    except ValueError:
                        raise _unauthorized()
                    session_row = db.scalar(
                        select(m.SessionRow)
                        .where(m.SessionRow.family_id == family_id,
                               m.SessionRow.user_id == user.id,
                               m.SessionRow.revoked_at.is_(None))
                        .order_by(m.SessionRow.expires_at.desc()))
                    if session_row is None:
                        # Family revoked (sign-out / replay): access ends too.
                        raise _unauthorized()
                return Principal(user, session_row, "bearer")
        raise _unauthorized()
    s = get_settings()
    token = request.cookies.get(s.session_cookie_name)
    if token:
        row = db.scalar(select(m.SessionRow).where(m.SessionRow.refresh_token_hash == token_digest(token)))
        if row is not None and row.revoked_at is None and row.expires_at > datetime.now(timezone.utc):
            user = db.get(m.User, row.user_id)
            if user is not None and user.status == "ACTIVE":
                return Principal(user, row, "cookie")
    raise _unauthorized()


def require_csrf(request: Request, principal: Principal = Depends(current_principal)) -> Principal:
    """Cookie-authenticated mutations: double-submit token + trusted origin.

    Safe methods (GET/HEAD/OPTIONS) need authentication only — browsers
    cannot attach the CSRF header to <img>/<a> requests (ticket QR/PDF).
    """
    if principal.via == "cookie" and request.method.upper() not in {"GET", "HEAD", "OPTIONS"}:
        s = get_settings()
        origin = request.headers.get("origin")
        if origin and origin not in s.origins:
            raise ApiError(403, "CSRF_FAILED", "Request origin is not trusted.")
        cookie = request.cookies.get(s.csrf_cookie_name, "")
        header = request.headers.get("x-csrf-token", "")
        if not cookie or not header or not secrets.compare_digest(cookie, header):
            raise ApiError(403, "CSRF_FAILED", "CSRF token is missing or invalid.")
    return principal
