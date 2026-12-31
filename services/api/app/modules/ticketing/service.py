"""5.6 digital tickets + staff check-in.

- Tickets exist only from the 5.5 fulfillment transaction, unique
  (order_item_id, ordinal), quantity exactly matching the order.
- Credential: signed, versioned, no PII: v1.<kid>.<ticket_id>.<version>.<hmac>.
  Keys from VENTORA_TICKET_SIGNING_KEYS (kid:secret,...) so rotation = add a
  new kid, switch current, retire the old kid later; per-ticket rotation bumps
  credential_version and invalidates previously issued credentials.
- Real QR (segno) for test tickets; PDF labelled TEST/SANDBOX with the QR
  drawn as vector rectangles. Credential responses are no-store; raw
  credentials never appear in logs or URLs.
- Check-in: staff-assignment authorization, ticket row lock, unique accepted
  record -> exactly once. Idempotency-Key replay returns the same outcome.
"""
import hashlib
import hmac
import io
import json
import uuid
from datetime import datetime, timedelta, timezone

import segno
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models as m
from app.core.config import get_settings
from app.core.errors import ApiError
from app.modules.booking.service import _outbox
from app.modules.organizations.service import platform_roles


def now():
    return datetime.now(timezone.utc)


def err(s, c, msg, d=None):
    return ApiError(s, c, msg, d)


# ---------------------------------------------------------------- credentials
def _keys(settings) -> dict[str, str]:
    keys = {}
    for part in settings.ticket_signing_keys.split(","):
        part = part.strip()
        if ":" in part:
            kid, secret = part.split(":", 1)
            keys[kid.strip()] = secret.strip()
    return keys


def make_credential(ticket: m.Ticket, settings=None) -> str:
    settings = settings or get_settings()
    kid = settings.ticket_signing_current_kid
    secret = _keys(settings).get(kid)
    if not secret:
        raise err(503, "TICKET_SIGNING_UNCONFIGURED", "Ticket signing key is not configured.")
    body = f"v1.{kid}.{ticket.id}.{ticket.credential_version}"
    sig = hmac.new(secret.encode(), body.encode(), hashlib.sha256).hexdigest()
    return f"{body}.{sig}"


def verify_credential(db: Session, credential: str, settings=None):
    """Returns Ticket or None. Tamper/unknown kid/stale version -> None."""
    settings = settings or get_settings()
    try:
        version_tag, kid, ticket_id, cred_version, sig = credential.strip().split(".")
        ticket_uuid = uuid.UUID(ticket_id)
        cred_version = int(cred_version)
    except (ValueError, AttributeError):
        return None
    if version_tag != "v1":
        return None
    secret = _keys(settings).get(kid)
    if not secret:
        return None
    body = f"v1.{kid}.{ticket_uuid}.{cred_version}"
    expected = hmac.new(secret.encode(), body.encode(), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, sig):
        return None
    ticket = db.get(m.Ticket, ticket_uuid)
    if ticket is None or ticket.credential_version != cred_version:
        return None  # rotated credential: old copies are invalid
    return ticket


# --------------------------------------------------------------------- tickets
def _own_ticket(db, user, ticket_id):
    ticket = db.get(m.Ticket, ticket_id)
    if ticket is None:
        raise err(404, "NOT_FOUND", "Ticket not found.")
    item = db.get(m.OrderItem, ticket.order_item_id)
    order = db.get(m.Order, item.order_id) if item else None
    if order is None or order.user_id != user.id:
        raise err(404, "NOT_FOUND", "Ticket not found.")
    return ticket, item, order


def ticket_out(db, ticket: m.Ticket, item=None, order=None) -> dict:
    item = item or db.get(m.OrderItem, ticket.order_item_id)
    order = order or db.get(m.Order, item.order_id)
    occ = db.get(m.EventOccurrence, ticket.occurrence_id)
    event = db.get(m.Event, occ.event_id) if occ else None
    venue = db.get(m.Venue, occ.venue_id) if occ else None
    return {"id": str(ticket.id), "order_id": str(order.id),
            "booking_reference": order.booking_reference,
            "occurrence_id": str(ticket.occurrence_id),
            "event_title": event.title if event else None,
            "event_slug": event.slug if event else None,
            "cover_url": event.cover_url if event else None,
            "venue_name": venue.name if venue else None,
            "venue_city": venue.city if venue else None,
            "starts_at": occ.starts_at.isoformat() if occ else None,
            "timezone": occ.timezone if occ else None,
            "label": item.label_snapshot, "ordinal": ticket.ordinal,
            "state": ticket.state, "checkin_blocked": ticket.checkin_blocked,
            "credential_version": ticket.credential_version,
            "issued_at": ticket.issued_at.isoformat() if ticket.issued_at else None,
            "test_mode": True}


def list_tickets(db, user) -> list:
    rows = db.execute(
        select(m.Ticket, m.OrderItem, m.Order)
        .join(m.OrderItem, m.OrderItem.id == m.Ticket.order_item_id)
        .join(m.Order, m.Order.id == m.OrderItem.order_id)
        .where(m.Order.user_id == user.id)
        .order_by(m.Ticket.issued_at.desc())).all()
    return [ticket_out(db, t, i, o) for t, i, o in rows]


def get_ticket(db, user, ticket_id) -> dict:
    ticket, item, order = _own_ticket(db, user, ticket_id)
    return ticket_out(db, ticket, item, order)


def get_credential(db, user, ticket_id) -> dict:
    ticket, item, order = _own_ticket(db, user, ticket_id)
    return {"ticket_id": str(ticket.id), "credential": make_credential(ticket),
            "credential_version": ticket.credential_version, "test_mode": True}


def rotate_credential(db, user, ticket_id) -> dict:
    ticket, item, order = _own_ticket(db, user, ticket_id)
    locked = db.scalar(select(m.Ticket).where(m.Ticket.id == ticket.id).with_for_update())
    if locked.state != "VALID":
        db.rollback()
        raise err(409, "TICKET_NOT_VALID", f"Ticket is {locked.state}.")
    locked.credential_version += 1
    _outbox(db, "ticket.credential_rotated", locked.id, {"ticket_id": str(locked.id)})
    db.commit()
    return get_credential(db, user, ticket_id)


def qr_png(db, user, ticket_id) -> bytes:
    credential = get_credential(db, user, ticket_id)["credential"]
    buf = io.BytesIO()
    segno.make(credential, error="m").save(buf, kind="png", scale=8, border=2)
    return buf.getvalue()


def ticket_pdf(db, user, ticket_id) -> bytes:
    """Minimal hand-built PDF, labelled TEST/SANDBOX, QR as vector rectangles."""
    ticket, item, order = _own_ticket(db, user, ticket_id)
    info = ticket_out(db, ticket, item, order)
    credential = make_credential(ticket)
    qr = segno.make(credential, error="m")
    matrix = [list(row) for row in qr.matrix]
    size = len(matrix)
    cell = 6
    x0, y0 = 60, 300  # PDF points, origin bottom-left
    ops = ["BT /F1 20 Tf 60 760 Td (VENTORA TEST TICKET) Tj ET",
           "BT /F1 12 Tf 60 735 Td (TEST / SANDBOX - NOT VALID FOR COMMERCIAL ENTRY) Tj ET"]
    lines = [f"Event: {info['event_title']}", f"Venue: {info['venue_name']}",
             f"Starts: {info['starts_at']} ({info['timezone']})",
             f"Ticket: {info['label']}", f"Booking: {info['booking_reference']}",
             f"State: {info['state']}"]
    y = 705
    for line in lines:
        safe = line.replace("\\", " ").replace("(", " ").replace(")", " ")
        safe = safe.encode("latin-1", "replace").decode("latin-1")
        ops.append(f"BT /F1 12 Tf 60 {y} Td ({safe}) Tj ET")
        y -= 20
    for r, row in enumerate(matrix):
        for c, dark in enumerate(row):
            if dark:
                ops.append(f"{x0 + c * cell} {y0 + (size - 1 - r) * cell} "
                           f"{cell} {cell} re f")
    stream = "\n".join(ops).encode("latin-1")
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
        b"/Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for i, obj in enumerate(objects, start=1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n".encode() + obj + b"\nendobj\n"
    xref = len(out)
    out += f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode()
    for off in offsets:
        out += f"{off:010d} 00000 n \n".encode()
    out += (f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\n"
            f"startxref\n{xref}\n%%EOF\n").encode()
    return bytes(out)


# -------------------------------------------------------------------- check-in
def _is_staff(db, user, occurrence_id) -> bool:
    if "PLATFORM_ADMIN" in platform_roles(db, user):
        return True
    return db.scalar(select(m.StaffAssignment).where(
        m.StaffAssignment.occurrence_id == occurrence_id,
        m.StaffAssignment.user_id == user.id)) is not None


def check_in(db: Session, user, occurrence_id, credential: str,
             idempotency_key: str | None = None) -> dict:
    if not _is_staff(db, user, occurrence_id):
        raise err(403, "FORBIDDEN", "Staff assignment for this occurrence required.")
    request_hash = hashlib.sha256(json.dumps(
        {"occurrence_id": str(occurrence_id),
         "credential_digest": hashlib.sha256(credential.encode()).hexdigest()},
        sort_keys=True).encode()).hexdigest()
    if idempotency_key:
        rec = db.scalar(select(m.CheckinAttempt).where(
            m.CheckinAttempt.actor_id == user.id,
            m.CheckinAttempt.idempotency_key == idempotency_key))
        if rec is not None:
            if rec.request_hash != request_hash:
                raise err(409, "IDEMPOTENCY_CONFLICT",
                          "Idempotency-Key was already used with a different request.")
            return {"outcome": rec.outcome, "occurrence_id": str(occurrence_id),
                    "ticket_id": str(rec.ticket_id) if rec.ticket_id else None,
                    "replayed": True, "test_mode": True}
    settings = get_settings()
    ticket = verify_credential(db, credential, settings)
    outcome, ticket_id = "INVALID", None
    if ticket is not None:
        ticket_id = ticket.id
        if ticket.occurrence_id != occurrence_id:
            outcome = "WRONG_EVENT"
        else:
            occ = db.get(m.EventOccurrence, occurrence_id)
            event = db.get(m.Event, occ.event_id) if occ else None
            locked = db.scalar(select(m.Ticket).where(
                m.Ticket.id == ticket.id).with_for_update())
            t = now()
            if locked.state == "USED":
                outcome = "ALREADY_USED"
            elif locked.state == "REVOKED" or locked.checkin_blocked:
                outcome = "REVOKED"  # includes refund-pending block policy
            elif occ is None or occ.status != "SCHEDULED" or event is None \
                    or event.state != "PUBLISHED":
                outcome = "INVALID"
            elif t < occ.starts_at - timedelta(minutes=settings.checkin_early_minutes):
                outcome = "NOT_YET_VALID"
            elif t > occ.ends_at:
                outcome = "INVALID"
            else:
                locked.state = "USED"
                db.add(m.Checkin(id=uuid.uuid4(), ticket_id=locked.id,
                                 occurrence_id=occurrence_id, staff_user_id=user.id))
                _outbox(db, "ticket.checked_in", locked.id,
                        {"ticket_id": str(locked.id),
                         "occurrence_id": str(occurrence_id)})
                outcome = "ACCEPTED"
    if idempotency_key:
        db.add(m.CheckinAttempt(id=uuid.uuid4(), actor_id=user.id,
                                idempotency_key=idempotency_key,
                                request_hash=request_hash, outcome=outcome,
                                ticket_id=ticket_id, occurrence_id=occurrence_id))
    try:
        db.commit()
    except IntegrityError:
        # Concurrent scan won the unique accepted record, or same-key race.
        db.rollback()
        if idempotency_key:
            rec = db.scalar(select(m.CheckinAttempt).where(
                m.CheckinAttempt.actor_id == user.id,
                m.CheckinAttempt.idempotency_key == idempotency_key))
            if rec is not None and rec.request_hash == request_hash:
                return {"outcome": rec.outcome, "occurrence_id": str(occurrence_id),
                        "ticket_id": str(rec.ticket_id) if rec.ticket_id else None,
                        "replayed": True, "test_mode": True}
        return {"outcome": "ALREADY_USED", "occurrence_id": str(occurrence_id),
                "ticket_id": str(ticket_id) if ticket_id else None,
                "replayed": False, "test_mode": True}
    return {"outcome": outcome, "occurrence_id": str(occurrence_id),
            "ticket_id": str(ticket_id) if ticket_id else None,
            "replayed": False, "test_mode": True}


# --------------------------------------------------------------- attendee/staff
def staff_occurrences(db, user) -> list:
    rows = db.execute(
        select(m.StaffAssignment, m.EventOccurrence, m.Event)
        .join(m.EventOccurrence,
              m.EventOccurrence.id == m.StaffAssignment.occurrence_id)
        .join(m.Event, m.Event.id == m.EventOccurrence.event_id)
        .where(m.StaffAssignment.user_id == user.id)).all()
    return [{"occurrence_id": str(occ.id), "event_title": event.title,
             "starts_at": occ.starts_at.isoformat(), "role": a.role}
            for a, occ, event in rows]


def attendees(db, user, occurrence_id) -> list:
    if not _is_staff(db, user, occurrence_id):
        # Organizer OWNER/MANAGER of the event's org may also view attendees.
        occ = db.get(m.EventOccurrence, occurrence_id)
        event = db.get(m.Event, occ.event_id) if occ else None
        member = db.scalar(select(m.Membership).where(
            m.Membership.organization_id == event.organization_id,
            m.Membership.user_id == user.id,
            m.Membership.role.in_(["OWNER", "MANAGER"]),
            m.Membership.status == "ACTIVE")) if event else None
        if member is None:
            raise err(403, "FORBIDDEN", "Staff or organizer access required.")
    rows = db.execute(
        select(m.Ticket, m.OrderItem, m.Order, m.Checkin)
        .join(m.OrderItem, m.OrderItem.id == m.Ticket.order_item_id)
        .join(m.Order, m.Order.id == m.OrderItem.order_id)
        .outerjoin(m.Checkin, m.Checkin.ticket_id == m.Ticket.id)
        .where(m.Ticket.occurrence_id == occurrence_id)
        .order_by(m.Order.created_at, m.Ticket.ordinal)).all()
    # Minimal authorized fields: no email, no credential.
    return [{"ticket_id": str(t.id), "label": i.label_snapshot,
             "booking_reference": o.booking_reference, "state": t.state,
             "checked_in_at": c.checked_in_at.isoformat() if c else None}
            for t, i, o, c in rows]


def checkins(db, user, occurrence_id) -> list:
    if not _is_staff(db, user, occurrence_id):
        raise err(403, "FORBIDDEN", "Staff assignment for this occurrence required.")
    rows = db.scalars(select(m.Checkin).where(
        m.Checkin.occurrence_id == occurrence_id)
        .order_by(m.Checkin.checked_in_at)).all()
    return [{"ticket_id": str(c.ticket_id), "staff_user_id": str(c.staff_user_id),
             "checked_in_at": c.checked_in_at.isoformat()} for c in rows]
