import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app import models as m
from app.core.config import get_settings
from app.core.errors import ApiError
from app.core.security import hash_password, new_token, token_digest, verify_password
from app.modules.notifications.service import mail_adapter


def now() -> datetime:
    return datetime.now(timezone.utc)


def normalize_email(email: str) -> str:
    return email.strip().lower()


def user_out(db: Session, user: m.User) -> dict:
    roles = db.scalars(select(m.PlatformRole.role).where(m.PlatformRole.user_id == user.id)).all()
    orgs = db.execute(
        select(m.Organization, m.Membership.role)
        .join(m.Membership, m.Membership.organization_id == m.Organization.id)
        .where(m.Membership.user_id == user.id, m.Membership.status == "ACTIVE")
    ).all()
    return {"id": user.id, "email": user.email, "display_name": user.display_name,
            "city": user.city,
            "roles": sorted(roles) or ["CUSTOMER"],
            "organizations": [{"id": o.id, "name": o.name, "role": r} for o, r in orgs]}


def _issue_auth_token(db: Session, user: m.User, purpose: str, ttl: timedelta, topic: str) -> None:
    token = new_token()
    db.add(m.AuthToken(id=uuid.uuid4(), user_id=user.id, purpose=purpose,
                       token_digest=token_digest(token), expires_at=now() + ttl))
    db.flush()
    mail_adapter.queue(db, topic=topic, user_id=user.id, email=user.email, token=token)


def register(db: Session, email: str, display_name: str, password: str) -> bool:
    """Generic outcome regardless of whether the account already exists.

    Demo environment only: mail is local-capture and tokens are never
    delivered, so accounts auto-verify (ACTIVE + verified_at) and no token
    is issued. Staging/production keep the token flow unchanged.
    Returns True when demo auto-verify mode is on (mode indicator only,
    not account state, so responses stay enumeration-safe).
    """
    email = normalize_email(email)
    user = db.scalar(select(m.User).where(m.User.email == email))
    s = get_settings()
    demo = s.environment == "demo"
    if user is None:
        user = m.User(id=uuid.uuid4(), email=email, display_name=display_name.strip(),
                      password_hash=hash_password(password),
                      status="ACTIVE" if demo else "PENDING_VERIFICATION",
                      verified_at=now() if demo else None)
        db.add(user)
        db.flush()
        db.add(m.PlatformRole(user_id=user.id, role="CUSTOMER"))
        if not demo:
            _issue_auth_token(db, user, "VERIFY_EMAIL", timedelta(hours=s.verification_token_hours), "auth.verify_email")
    elif user.status == "PENDING_VERIFICATION":
        if demo:
            user.status = "ACTIVE"
            user.verified_at = now()
        else:
            _issue_auth_token(db, user, "VERIFY_EMAIL", timedelta(hours=s.verification_token_hours), "auth.verify_email")
    # Existing active/suspended account: silently do nothing (no enumeration).
    return demo


def _consume_auth_token(db: Session, token: str, purpose: str) -> m.User:
    row = db.scalar(select(m.AuthToken).where(
        m.AuthToken.token_digest == token_digest(token), m.AuthToken.purpose == purpose))
    if row is None or row.used_at is not None or row.expires_at <= now():
        raise ApiError(400, "INVALID_TOKEN", "This link is invalid or has expired.")
    row.used_at = now()
    user = db.get(m.User, row.user_id)
    if user is None:
        raise ApiError(400, "INVALID_TOKEN", "This link is invalid or has expired.")
    return user


def verify_email(db: Session, token: str) -> None:
    user = _consume_auth_token(db, token, "VERIFY_EMAIL")
    if user.status == "PENDING_VERIFICATION":
        user.status = "ACTIVE"
        user.verified_at = now()


def resend_verification(db: Session, email: str) -> None:
    user = db.scalar(select(m.User).where(m.User.email == normalize_email(email)))
    if user is not None and user.status == "PENDING_VERIFICATION":
        s = get_settings()
        _issue_auth_token(db, user, "VERIFY_EMAIL", timedelta(hours=s.verification_token_hours), "auth.verify_email")


def authenticate(db: Session, email: str, password: str) -> m.User:
    user = db.scalar(select(m.User).where(m.User.email == normalize_email(email)))
    ok = verify_password(password, user.password_hash if user else None)
    if user is None or not ok or user.status != "ACTIVE":
        raise ApiError(401, "INVALID_CREDENTIALS", "Email or password is incorrect.")
    return user


def create_session(db: Session, user: m.User, client: str, family_id=None) -> tuple[m.SessionRow, str]:
    s = get_settings()
    token = new_token()
    days = s.web_session_days if client == "WEB" else s.refresh_token_days
    row = m.SessionRow(id=uuid.uuid4(), user_id=user.id, refresh_token_hash=token_digest(token),
                       family_id=family_id or uuid.uuid4(), client=client,
                       expires_at=now() + timedelta(days=days))
    db.add(row)
    db.flush()
    return row, token


def revoke_family(db: Session, family_id) -> None:
    db.execute(update(m.SessionRow).where(
        m.SessionRow.family_id == family_id, m.SessionRow.revoked_at.is_(None)
    ).values(revoked_at=now()))


def rotate_session(db: Session, token: str) -> tuple[m.User, m.SessionRow, str]:
    row = db.scalar(select(m.SessionRow).where(m.SessionRow.refresh_token_hash == token_digest(token)))
    if row is None:
        raise ApiError(401, "INVALID_SESSION", "Session is invalid or has expired.")
    if row.revoked_at is not None:
        revoke_family(db, row.family_id)  # replay of rotated/revoked token
        db.commit()  # revocation must persist despite the error response
        raise ApiError(401, "INVALID_SESSION", "Session is invalid or has expired.")
    if row.expires_at <= now():
        raise ApiError(401, "INVALID_SESSION", "Session is invalid or has expired.")
    user = db.get(m.User, row.user_id)
    if user is None or user.status != "ACTIVE":
        raise ApiError(401, "INVALID_SESSION", "Session is invalid or has expired.")
    row.revoked_at = now()
    new_row, new_token_value = create_session(db, user, row.client, family_id=row.family_id)
    return user, new_row, new_token_value


def forgot_password(db: Session, email: str) -> None:
    user = db.scalar(select(m.User).where(m.User.email == normalize_email(email)))
    if user is not None and user.status == "ACTIVE":
        s = get_settings()
        _issue_auth_token(db, user, "RESET_PASSWORD", timedelta(minutes=s.reset_token_minutes), "auth.reset_password")


def reset_password(db: Session, token: str, password: str) -> None:
    user = _consume_auth_token(db, token, "RESET_PASSWORD")
    user.password_hash = hash_password(password)
    db.execute(update(m.SessionRow).where(
        m.SessionRow.user_id == user.id, m.SessionRow.revoked_at.is_(None)).values(revoked_at=now()))
    db.execute(update(m.AuthToken).where(
        m.AuthToken.user_id == user.id, m.AuthToken.used_at.is_(None)).values(used_at=now()))
