"""5.7 admin moderation + platform management.

Permissions per action:
- PLATFORM_ADMIN: read + write (moderation decisions, org/user status,
  outbox retry/process; refunds stay in the payments module, admin-only).
- SUPPORT: read-only (overview, queue, orgs, users, transactions, audit).
- Everyone else: 403. There is NO impersonation capability, by design.
Emails are masked in admin lists; audit metadata is redacted; health is
from actual checks only (unknown stays unknown/not_configured).
"""
import uuid
from datetime import datetime, timezone

from sqlalchemy import func, select, text, update
from sqlalchemy.orm import Session

from app import models as m
from app.core.config import get_settings
from app.core.errors import ApiError
from app.modules.organizations import service as authz


def require_admin(db: Session, user, *, write: bool = False) -> set[str]:
    roles = authz.platform_roles(db, user)
    if write:
        if "PLATFORM_ADMIN" not in roles:
            raise ApiError(403, "FORBIDDEN", "Platform admin permission required.")
    elif not roles & {"PLATFORM_ADMIN", "SUPPORT"}:
        raise ApiError(403, "FORBIDDEN", "Platform admin/support permission required.")
    return roles


def mask_email(email: str) -> str:
    local, _, domain = email.partition("@")
    return f"{local[:1]}•••@{domain}" if domain else "•••"


def health(db: Session) -> dict:
    settings = get_settings()
    checks = {"database": "unknown", "redis": "not_configured",
              "payment_provider": settings.payment_provider,
              "payment_provider_verified": False,  # test double only
              "mail_adapter": settings.mail_adapter, "mail_verified": False,
              "push_adapter": settings.push_adapter, "push_verified": False}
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
    checks["outbox"] = {
        status.lower(): count for status, count in db.execute(
            select(m.Outbox.status, func.count()).group_by(m.Outbox.status)).all()}
    checks["environment"] = settings.environment
    checks["hold_minutes"] = settings.hold_minutes
    checks["max_tickets_per_hold"] = settings.max_tickets_per_hold
    checks["checked_at"] = datetime.now(timezone.utc).isoformat()
    return checks


def overview(db: Session, user) -> dict:
    require_admin(db, user)
    currencies = {}
    for currency, gross, orders in db.execute(
            select(m.Order.currency, func.coalesce(func.sum(m.Order.total_minor), 0),
                   func.count()).where(m.Order.paid_at.is_not(None))
            .group_by(m.Order.currency)).all():
        currencies[currency] = {"currency": currency, "gross_minor": int(gross),
                                "refunded_minor": 0, "net_minor": int(gross),
                                "paid_orders": orders}
    for currency, refunded in db.execute(
            select(m.Refund.currency, func.coalesce(func.sum(m.Refund.amount_minor), 0))
            .where(m.Refund.status == "SUCCEEDED").group_by(m.Refund.currency)).all():
        bucket = currencies.setdefault(currency, {
            "currency": currency, "gross_minor": 0, "refunded_minor": 0,
            "net_minor": 0, "paid_orders": 0})
        bucket["refunded_minor"] = int(refunded)
        bucket["net_minor"] = bucket["gross_minor"] - bucket["refunded_minor"]
    count = lambda stmt: db.scalar(stmt) or 0  # noqa: E731
    return {
        "published_events": count(select(func.count()).select_from(m.Event)
                                  .where(m.Event.state == "PUBLISHED")),
        "pending_reviews": count(select(func.count()).select_from(m.Event)
                                 .where(m.Event.state == "PENDING_REVIEW")),
        "active_organizations": count(select(func.count()).select_from(m.Organization)
                                      .where(m.Organization.status == "ACTIVE")),
        "pending_refunds": count(select(func.count()).select_from(m.Refund)
                                 .where(m.Refund.status == "REQUESTED")),
        "open_payment_reviews": count(select(func.count()).select_from(m.PaymentReview)
                                      .where(m.PaymentReview.status == "OPEN")),
        "currencies": currencies,  # per-currency; never summed across currencies
        "health": health(db),
    }


# ---------------------------------------------------------------- moderation
def moderation_queue(db: Session, user, state: str = "PENDING_REVIEW") -> list:
    require_admin(db, user)
    events = db.scalars(select(m.Event).where(m.Event.state == state)
                        .order_by(m.Event.updated_at)).all()
    out = []
    for event in events:
        org = db.get(m.Organization, event.organization_id)
        cat = db.get(m.Category, event.category_id)
        occ = db.scalar(select(m.EventOccurrence).where(
            m.EventOccurrence.event_id == event.id)
            .order_by(m.EventOccurrence.starts_at))
        venue = db.get(m.Venue, occ.venue_id) if occ else None
        decision = db.scalar(select(m.ModerationDecision).where(
            m.ModerationDecision.event_id == event.id)
            .order_by(m.ModerationDecision.created_at.desc()))
        out.append({
            "id": str(event.id), "slug": event.slug, "title": event.title,
            "description": event.description, "state": event.state,
            "category": cat.name if cat else None,
            "organization_id": str(event.organization_id),
            "organization_name": org.name if org else None,
            "cover_url": event.cover_url, "policy_text": event.policy_text,
            "submitted_at": event.updated_at.isoformat() if event.updated_at else None,
            "next_occurrence": ({"id": str(occ.id),
                                 "starts_at": occ.starts_at.isoformat(),
                                 "timezone": occ.timezone, "currency": occ.currency,
                                 "venue_name": venue.name if venue else None}
                                if occ else None),
            "latest_decision": ({"outcome": decision.outcome, "reason": decision.reason,
                                 "created_at": decision.created_at.isoformat()}
                                if decision else None),
        })
    return out


def moderate(db: Session, principal, event_id, decision: str, reason: str | None) -> dict:
    """Approve/reject/unpublish via the catalog lifecycle state machine
    (reason required for reject/unpublish; decision + audit recorded)."""
    require_admin(db, principal.user, write=True)
    if decision not in {"approve", "reject", "unpublish"}:
        raise ApiError(422, "INVALID_DECISION", "Decision must be approve, reject or unpublish.")
    from app.modules.catalog.router import TransitionIn, lifecycle
    result = lifecycle(event_id, decision, TransitionIn(reason=reason), db, principal)
    return result


# ------------------------------------------------------------ orgs and users
_ORG_TRANSITIONS = {"PENDING": {"ACTIVE", "SUSPENDED"},
                    "ACTIVE": {"SUSPENDED"}, "SUSPENDED": {"ACTIVE"}}


def list_organizations(db: Session, user, q=None, status=None) -> list:
    require_admin(db, user)
    stmt = select(m.Organization).order_by(m.Organization.created_at)
    if status:
        stmt = stmt.where(m.Organization.status == status)
    if q:
        stmt = stmt.where(func.lower(m.Organization.name).contains(q.lower())
                          | func.lower(m.Organization.slug).contains(q.lower()))
    out = []
    for org in db.scalars(stmt.limit(200)):
        members = db.scalar(select(func.count()).select_from(m.Membership).where(
            m.Membership.organization_id == org.id, m.Membership.status == "ACTIVE")) or 0
        events = db.scalar(select(func.count()).select_from(m.Event).where(
            m.Event.organization_id == org.id)) or 0
        out.append({"id": str(org.id), "name": org.name, "slug": org.slug,
                    "status": org.status, "members": members, "events": events,
                    "created_at": org.created_at.isoformat() if org.created_at else None})
    return out


def set_organization_status(db: Session, user, organization_id, status: str,
                            reason: str | None) -> dict:
    require_admin(db, user, write=True)
    org = db.get(m.Organization, organization_id)
    if org is None:
        raise ApiError(404, "NOT_FOUND", "Organization not found.")
    if status not in _ORG_TRANSITIONS.get(org.status, set()):
        raise ApiError(409, "INVALID_TRANSITION",
                       f"Cannot move organization from {org.status} to {status}.")
    if status == "SUSPENDED" and not (reason or "").strip():
        raise ApiError(422, "REASON_REQUIRED", "A reason is required to suspend.")
    previous = org.status
    org.status = status
    authz.audit(db, user, org.id, "admin.organization_status", "organization", org.id,
                {"from": previous, "to": status, "reason_present": bool(reason)})
    db.flush()
    return {"id": str(org.id), "name": org.name, "slug": org.slug, "status": org.status}


def list_users(db: Session, user, q=None, status=None) -> list:
    require_admin(db, user)
    stmt = select(m.User).order_by(m.User.created_at)
    if status:
        stmt = stmt.where(m.User.status == status)
    if q:
        stmt = stmt.where(func.lower(m.User.email).contains(q.lower())
                          | func.lower(m.User.display_name).contains(q.lower()))
    out = []
    for row in db.scalars(stmt.limit(200)):
        orders = db.scalar(select(func.count()).select_from(m.Order).where(
            m.Order.user_id == row.id)) or 0
        tickets = db.scalar(
            select(func.count()).select_from(m.Ticket)
            .join(m.OrderItem, m.OrderItem.id == m.Ticket.order_item_id)
            .join(m.Order, m.Order.id == m.OrderItem.order_id)
            .where(m.Order.user_id == row.id)) or 0
        out.append({"id": str(row.id), "display_name": row.display_name,
                    "masked_email": mask_email(row.email), "status": row.status,
                    "roles": sorted(authz.platform_roles(db, row)),
                    "orders": orders, "tickets": tickets,
                    "created_at": row.created_at.isoformat() if row.created_at else None})
    return out


def set_user_status(db: Session, user, user_id, status: str, reason: str | None) -> dict:
    require_admin(db, user, write=True)
    if status not in {"ACTIVE", "SUSPENDED"}:
        raise ApiError(422, "INVALID_STATUS", "Status must be ACTIVE or SUSPENDED.")
    target = db.get(m.User, user_id)
    if target is None:
        raise ApiError(404, "NOT_FOUND", "User not found.")
    if target.id == user.id:
        raise ApiError(409, "INVALID_TRANSITION", "You cannot change your own status.")
    if "PLATFORM_ADMIN" in authz.platform_roles(db, target):
        raise ApiError(403, "FORBIDDEN", "Platform admins cannot be suspended here.")
    if status == "SUSPENDED" and not (reason or "").strip():
        raise ApiError(422, "REASON_REQUIRED", "A reason is required to suspend.")
    previous = target.status
    target.status = status
    if status == "SUSPENDED":  # revoke live sessions immediately
        db.execute(update(m.SessionRow).where(
            m.SessionRow.user_id == target.id,
            m.SessionRow.revoked_at.is_(None)).values(
            revoked_at=datetime.now(timezone.utc)))
    authz.audit(db, user, None, "admin.user_status", "user", target.id,
                {"from": previous, "to": status, "reason_present": bool(reason)})
    db.flush()
    return {"id": str(target.id), "display_name": target.display_name,
            "masked_email": mask_email(target.email), "status": target.status}


# --------------------------------------------------------------- transactions
def list_transactions(db: Session, user, *, q=None, status=None, currency=None,
                      limit=50, offset=0) -> dict:
    require_admin(db, user)
    stmt = (select(m.Order, m.Event, m.Organization, m.User)
            .join(m.EventOccurrence, m.EventOccurrence.id == m.Order.occurrence_id)
            .join(m.Event, m.Event.id == m.EventOccurrence.event_id)
            .join(m.Organization, m.Organization.id == m.Event.organization_id)
            .join(m.User, m.User.id == m.Order.user_id))
    if status:
        stmt = stmt.where(m.Order.status == status)
    if currency:
        stmt = stmt.where(m.Order.currency == currency.upper())
    if q:
        stmt = stmt.where(func.lower(m.Order.booking_reference).contains(q.lower())
                          | func.lower(m.Event.title).contains(q.lower()))
    stmt = stmt.order_by(m.Order.created_at.desc())
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    items = []
    for order, event, org, buyer in db.execute(stmt.limit(limit).offset(offset)).all():
        attempt = db.scalar(select(m.PaymentAttempt).where(
            m.PaymentAttempt.order_id == order.id)
            .order_by(m.PaymentAttempt.created_at.desc()))
        provider_ref = None
        if attempt is not None and attempt.provider_payment_id:
            provider_ref = f"{attempt.provider}_•••{attempt.provider_payment_id[-4:]}"
        ticket_count = db.scalar(select(func.coalesce(func.sum(m.OrderItem.quantity), 0))
                                 .where(m.OrderItem.order_id == order.id)) or 0
        items.append({
            "order_id": str(order.id), "booking_reference": order.booking_reference,
            "event_title": event.title, "organization_name": org.name,
            "buyer_name": order.contact_name or buyer.display_name,
            "status": order.status, "currency": order.currency,
            "total_minor": order.total_minor, "ticket_count": int(ticket_count),
            "provider_ref_redacted": provider_ref,
            "provider": attempt.provider if attempt else None,
            "test_mode": True,
            "created_at": order.created_at.isoformat() if order.created_at else None,
            "paid_at": order.paid_at.isoformat() if order.paid_at else None,
        })
    return {"items": items, "total": total, "limit": limit, "offset": offset}


# ---------------------------------------------------------------------- audit
def list_audit(db: Session, user, *, action=None, organization_id=None,
               limit=50, offset=0) -> dict:
    require_admin(db, user)
    stmt = select(m.AuditLog).order_by(m.AuditLog.created_at.desc())
    if action:
        stmt = stmt.where(m.AuditLog.action == action)
    if organization_id:
        stmt = stmt.where(m.AuditLog.organization_id == organization_id)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    items = []
    for row in db.scalars(stmt.limit(limit).offset(offset)):
        actor = db.get(m.User, row.actor_id) if row.actor_id else None
        items.append({
            "id": str(row.id), "action": row.action,
            "actor": actor.display_name if actor else "system",
            "organization_id": str(row.organization_id) if row.organization_id else None,
            "resource_type": row.resource_type,
            "resource_id": str(row.resource_id) if row.resource_id else None,
            "metadata": authz.redact_metadata(row.metadata_redacted),
            "created_at": row.created_at.isoformat() if row.created_at else None,
        })
    return {"items": items, "total": total, "limit": limit, "offset": offset}
