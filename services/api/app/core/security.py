import hashlib
import secrets
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

from app.core.config import get_settings

_hasher = PasswordHasher()  # Argon2id, library defaults
_DUMMY_HASH = _hasher.hash("ventora-dummy-password-for-timing")


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    try:
        return _hasher.verify(password_hash or _DUMMY_HASH, password)
    except (VerifyMismatchError, Exception):
        return False


def new_token() -> str:
    return secrets.token_urlsafe(32)


def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def make_access_token(user_id, family_id=None) -> str:
    s = get_settings()
    now = datetime.now(timezone.utc)
    claims = {"sub": str(user_id), "type": "access", "iat": now,
              "exp": now + timedelta(minutes=s.access_token_minutes),
              "jti": secrets.token_hex(8)}
    if family_id is not None:
        # Binds the access token to its refresh-token family so native
        # sign-out can revoke the whole family (Step 3 gap fix).
        claims["fid"] = str(family_id)
    return jwt.encode(claims, s.secret_key, algorithm="HS256")


def decode_access_claims(token: str) -> dict | None:
    try:
        payload = jwt.decode(token, get_settings().secret_key, algorithms=["HS256"])
    except jwt.PyJWTError:
        return None
    return payload if payload.get("type") == "access" else None


def decode_access_token(token: str) -> str | None:
    payload = decode_access_claims(token)
    return payload.get("sub") if payload else None
