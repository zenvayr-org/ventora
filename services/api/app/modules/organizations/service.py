"""Authorization service: ownership + organization/event scope, server-side."""
import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app import models as m
from app.core.errors import ApiError


def platform_roles(db: Session, user: m.User) -> set[str]:
    return set(db.scalars(select(m.PlatformRole.role).where(m.PlatformRole.user_id == user.id)))


def is_platform_admin(db: Session, user: m.User) -> bool:
    return bool(platform_roles(db, user) & {"PLATFORM_ADMIN", "SUPPORT"})


def membership(db: Session, user: m.User, organization_id) -> m.Membership | None:
    row = db.get(m.Membership, (organization_id, user.id))
    return row if row is not None and row.status == "ACTIVE" else None


def require_org_role(db: Session, user: m.User, organization_id, roles: set[str],
                     allow_admin_read: bool = False) -> m.Membership | None:
    row = membership(db, user, organization_id)
    if row is not None and row.role in roles:
        return row
    if allow_admin_read and is_platform_admin(db, user):
        return None
    # 404-style for non-members avoids leaking other organizations.
    raise ApiError(404, "NOT_FOUND", "Organization not found.")


def require_staff(db: Session, user: m.User, occurrence_id, roles: set[str]) -> m.StaffAssignment:
    row = db.scalar(select(m.StaffAssignment).where(
        m.StaffAssignment.occurrence_id == occurrence_id,
        m.StaffAssignment.user_id == user.id,
        m.StaffAssignment.role.in_(roles)))
    if row is None:
        raise ApiError(403, "FORBIDDEN", "Not assigned to this event.")
    return row


_SENSITIVE = ("token", "password", "secret", "credential", "email", "card", "signature")


def redact_metadata(metadata: dict | None) -> dict:
    """Audit metadata is redacted by construction: sensitive keys dropped,
    long strings truncated, only JSON scalars kept."""
    out = {}
    for key, value in (metadata or {}).items():
        if any(word in key.lower() for word in _SENSITIVE):
            continue
        if isinstance(value, str):
            out[key] = value[:200]
        elif isinstance(value, (int, float, bool)) or value is None:
            out[key] = value
    return out


def audit(db: Session, actor: m.User, organization_id, action: str, resource_type: str,
          resource_id, metadata: dict | None = None) -> None:
    db.add(m.AuditLog(id=uuid.uuid4(), actor_id=actor.id, organization_id=organization_id,
                      action=action, resource_type=resource_type, resource_id=resource_id,
                      metadata_redacted=redact_metadata(metadata)))
