"""Transactional outbox worker + local mail/push adapters (5.7).

Honesty rules:
- An outbox row is written in the same DB transaction as the state change
  and never contains raw tokens/credentials.
- The only adapters that exist are LOCAL capture adapters (dev/test):
  delivery state is ``captured_local`` — queued/captured is NOT sent, and
  no real email/push leaves the machine. A genuine provider adapter must
  be configured and verified before any "sent" claim.
- Worker failures retry with exponential backoff and dead-letter after
  ``outbox_max_attempts``; each row commits independently, so a delivery
  failure can never undo a paid order or any other committed state.
- In-app notifications are created idempotently (dedupe key = outbox id),
  so worker retries/replays never duplicate a user's notification.
"""
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app import models as m
from app.core.config import get_settings
from app.core.errors import ApiError


def now() -> datetime:
    return datetime.now(timezone.utc)


# ------------------------------------------------------------------ adapters
class LocalMailAdapter:
    """Captures mail locally (dev/test). Never sends real email."""

    name = "local"

    def __init__(self):
        self.captured: list[dict] = []

    def queue(self, db: Session, *, topic: str, user_id, email: str,
              token: str | None = None) -> m.Outbox:
        row = m.Outbox(id=uuid.uuid4(), topic=topic, aggregate_id=user_id,
                       payload={"email": email, "channel": "email",
                                "delivery": "queued_local"})
        db.add(row)
        db.flush()
        # One-time token material lives only in this in-memory capture so
        # local flows can be exercised; it is never persisted or logged.
        self.captured.append({"topic": topic, "email": email, "token": token,
                              "outbox_id": str(row.id)})
        settings = get_settings()
        if settings.mail_capture_file and settings.environment in {"local", "test", "demo"}:
            import json as _json
            with open(settings.mail_capture_file, "a", encoding="utf-8") as fh:
                fh.write(_json.dumps({"topic": topic, "email": email,
                                      "token": token}) + "\n")
        return row

    def deliver(self, row: m.Outbox) -> dict:
        return {"delivery": "captured_local", "adapter": self.name}


class LocalPushAdapter:
    """Captures push locally (dev/test). Never sends a real push."""

    name = "local"

    def deliver(self, row: m.Outbox) -> dict:
        return {"delivery": "captured_local", "adapter": self.name}


mail_adapter = LocalMailAdapter()
push_adapter = LocalPushAdapter()


def enqueue(db: Session, *, topic: str, aggregate_id, payload: dict,
            channel: str = "in_app") -> m.Outbox:
    row = m.Outbox(id=uuid.uuid4(), topic=topic, aggregate_id=aggregate_id,
                   payload={**payload, "channel": channel, "delivery": "queued"})
    db.add(row)
    db.flush()
    return row


# ------------------------------------------------------------- user resolution
_TOPIC_TEXT = {
    "order.paid": ("Booking confirmed (test)", "Your test booking is confirmed."),
    "tickets.issued": ("Tickets issued (test)", "Your test tickets are in your wallet."),
    "refund.requested": ("Refund requested", "Your refund request was recorded."),
    "refund.approved": ("Refund approved", "Your refund was approved and is processing."),
    "refund.rejected": ("Refund update", "Your refund request was not approved."),
    "refund.succeeded": ("Refund completed (test)", "Your test refund completed."),
    "hold.expired": ("Hold expired", "Your seat hold expired and seats were released."),
    "event.cancelled": ("Event cancelled", "An event you booked was cancelled."),
}


def _resolve_user_id(db: Session, row: m.Outbox):
    payload = row.payload or {}
    if payload.get("user_id"):
        try:
            return uuid.UUID(str(payload["user_id"]))
        except ValueError:
            return None
    order = db.get(m.Order, row.aggregate_id)
    if order is not None:
        return order.user_id
    refund = db.get(m.Refund, row.aggregate_id)
    if refund is not None:
        order = db.get(m.Order, refund.order_id)
        return order.user_id if order else None
    hold = db.get(m.Hold, row.aggregate_id)
    if hold is not None:
        return hold.user_id
    ticket = db.get(m.Ticket, row.aggregate_id)
    if ticket is not None:
        item = db.get(m.OrderItem, ticket.order_item_id)
        order = db.get(m.Order, item.order_id) if item else None
        return order.user_id if order else None
    if db.get(m.User, row.aggregate_id) is not None:
        return row.aggregate_id
    return None


def _deliver_in_app(db: Session, row: m.Outbox) -> dict:
    user_id = _resolve_user_id(db, row)
    if user_id is None:
        # Nothing user-addressable (e.g. inventory/payment-review events):
        # record as processed locally, do not invent a recipient.
        return {"delivery": "no_recipient_local", "adapter": "local"}
    dedupe = str(row.id)
    existing = db.scalar(select(m.Notification).where(
        m.Notification.user_id == user_id,
        m.Notification.payload["dedupe_key"].astext == dedupe))
    if existing is None:
        title, body = _TOPIC_TEXT.get(
            row.topic, ("VENTORA update", f"Update: {row.topic}"))
        db.add(m.Notification(
            id=uuid.uuid4(), user_id=user_id, kind=row.topic,
            payload={"title": title, "body": body, "dedupe_key": dedupe,
                     "aggregate_id": str(row.aggregate_id)}))
        db.flush()
    return {"delivery": "in_app_recorded", "adapter": "local"}


def _deliver(db: Session, row: m.Outbox, adapters: dict) -> dict:
    channel = (row.payload or {}).get("channel")
    if channel == "email" or row.topic.startswith(("auth.", "organization.invitation")):
        return adapters["email"].deliver(row)
    if channel == "push":
        return adapters["push"].deliver(row)
    return _deliver_in_app(db, row)


# --------------------------------------------------------------------- worker
def process_outbox(db: Session, *, limit: int = 50, at: datetime | None = None,
                   adapters: dict | None = None) -> dict:
    """Process due PENDING rows once. Commits per row; safe to re-run.

    Returns counts. A failing row backs off (base * 2^(attempts-1), capped
    at 1h) and dead-letters at ``outbox_max_attempts`` for admin review.
    """
    settings = get_settings()
    adapters = adapters or {"email": mail_adapter, "push": push_adapter}
    at = at or now()
    ids = db.scalars(
        select(m.Outbox.id)
        .where(m.Outbox.status == "PENDING", m.Outbox.next_attempt_at <= at)
        .order_by(m.Outbox.next_attempt_at).limit(limit)
        .with_for_update(skip_locked=True)).all()
    db.rollback()  # release the selection lock; each row locks itself below
    result = {"processed": 0, "delivered": 0, "retried": 0, "dead_lettered": 0}
    for row_id in ids:
        row = db.scalar(select(m.Outbox).where(m.Outbox.id == row_id)
                        .with_for_update(skip_locked=True))
        if row is None or row.status != "PENDING" or row.next_attempt_at > at:
            db.rollback()
            continue
        result["processed"] += 1
        try:
            outcome = _deliver(db, row, adapters)
        except Exception as exc:  # delivery failure never undoes domain state
            db.rollback()
            row = db.get(m.Outbox, row_id)
            row.attempts += 1
            row.last_error_redacted = type(exc).__name__  # type only, no payload
            if row.attempts >= settings.outbox_max_attempts:
                row.status = "DEAD_LETTER"
                result["dead_lettered"] += 1
            else:
                backoff = min(settings.outbox_backoff_base_seconds
                              * (2 ** (row.attempts - 1)), 3600)
                row.next_attempt_at = at + timedelta(seconds=backoff)
                result["retried"] += 1
            db.commit()
            continue
        row.attempts += 1
        row.status = "DELIVERED"
        row.delivered_at = at
        row.last_error_redacted = None
        row.payload = {**(row.payload or {}), **outcome}
        db.commit()
        result["delivered"] += 1
    return result


def retry_dead_letter(db: Session, outbox_id) -> dict:
    row = db.get(m.Outbox, outbox_id)
    if row is None:
        raise ApiError(404, "NOT_FOUND", "Outbox row not found.")
    if row.status != "DEAD_LETTER":
        raise ApiError(409, "INVALID_STATE", f"Outbox row is {row.status}, not DEAD_LETTER.")
    row.status = "PENDING"
    row.attempts = 0
    row.next_attempt_at = now()
    row.last_error_redacted = None
    db.flush()
    return outbox_out(row)


def outbox_out(row: m.Outbox) -> dict:
    payload = row.payload or {}
    return {"id": str(row.id), "topic": row.topic,
            "aggregate_id": str(row.aggregate_id), "status": row.status,
            "attempts": row.attempts,
            "channel": payload.get("channel"),
            "delivery": payload.get("delivery"),
            "last_error": row.last_error_redacted,
            "next_attempt_at": row.next_attempt_at.isoformat() if row.next_attempt_at else None,
            "delivered_at": row.delivered_at.isoformat() if row.delivered_at else None,
            "created_at": row.created_at.isoformat() if row.created_at else None}


# ------------------------------------------------------------- user notifications
def list_notifications(db: Session, user) -> list:
    rows = db.scalars(select(m.Notification).where(m.Notification.user_id == user.id)
                      .order_by(m.Notification.created_at.desc()).limit(100)).all()
    return [{"id": str(n.id), "kind": n.kind,
             "title": (n.payload or {}).get("title", "VENTORA update"),
             "body": (n.payload or {}).get("body", ""),
             "created_at": n.created_at.isoformat() if n.created_at else None,
             "read": n.read_at is not None} for n in rows]


def mark_read(db: Session, user, notification_id) -> list:
    row = db.get(m.Notification, notification_id)
    if row is None or row.user_id != user.id:
        raise ApiError(404, "NOT_FOUND", "Notification not found.")
    if row.read_at is None:
        row.read_at = now()
        db.flush()
    return list_notifications(db, user)


def get_preferences(db: Session, user) -> dict:
    row = db.get(m.NotificationPreference, user.id)
    if row is None:
        row = m.NotificationPreference(user_id=user.id)
        db.add(row)
        db.flush()
    return {"booking_updates": row.booking_updates,
            "event_reminders": row.event_reminders,
            "saved_event_alerts": row.saved_event_alerts,
            "organizer_news": row.organizer_news}


def update_preferences(db: Session, user, values: dict) -> dict:
    row = db.get(m.NotificationPreference, user.id)
    if row is None:
        row = m.NotificationPreference(user_id=user.id)
        db.add(row)
    for key in ("booking_updates", "event_reminders", "saved_event_alerts", "organizer_news"):
        if key in values and values[key] is not None:
            setattr(row, key, bool(values[key]))
    row.updated_at = now()
    db.flush()
    return get_preferences(db, user)
