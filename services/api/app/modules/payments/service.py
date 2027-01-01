"""5.5 payments: hosted checkout (test double), signed webhooks, fulfillment,
late-payment review, refunds, reconciliation.

Invariants:
- Server quote only; amount/currency re-validated from webhook payload.
- Unique provider event persisted (committed) BEFORE processing.
- Fulfillment in the canonical occurrence-lock transaction: verify held
  inventory still owned, consume hold, held->sold, distinct tickets, receipt,
  outbox. Late payment never steals inventory -> review/refund-pending.
- One payable attempt per order; duplicate successful payment -> review.
- Refund: over-refund impossible; tickets check-in-blocked while processing,
  revoked only on confirmed refund; inventory released on confirmed refund
  (documented policy; used tickets can never be refunded).
"""
import hashlib
import json
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from urllib.parse import urlparse

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import models as m
from app.core.config import get_settings
from app.core.errors import ApiError
from app.modules.booking.realtime import publish_inventory
from app.modules.booking.service import _delta, _ga_state, _outbox, order_out, reconcile_expired
from app.modules.organizations.service import platform_roles
from app.modules.payments.provider import ProviderError, ProviderTimeout, get_provider


def now():
    return datetime.now(timezone.utc)


def err(s, c, msg, d=None):
    return ApiError(s, c, msg, d)


def is_admin(db, user):
    return "PLATFORM_ADMIN" in platform_roles(db, user)


def _own_order(db, user, order_id):
    order = db.get(m.Order, order_id)
    if order is None or order.user_id != user.id:
        raise err(404, "NOT_FOUND", "Order not found.")
    return order


def _validate_return_url(url: str | None, settings) -> str:
    url = url or (settings.origins[0] + "/booking/return")
    parsed = urlparse(url)
    origin = f"{parsed.scheme}://{parsed.netloc}"
    if origin not in settings.origins:
        raise err(422, "RETURN_URL_NOT_ALLOWED", "Return URL origin is not allowlisted.")
    return url


def internal_checkout_url(attempt_id) -> str:
    return f"{get_settings().web_origin}/checkout/pay/{attempt_id}"


def attempt_out(a: m.PaymentAttempt) -> dict:
    # The configured provider has no external hosted page; its checkout
    # lives on the VENTORA domain. Never surface a placeholder URL.
    url = internal_checkout_url(a.id) if a.provider == "test_double" else a.hosted_checkout_url
    return {"id": str(a.id), "order_id": str(a.order_id), "provider": a.provider,
            "status": a.status, "amount_minor": a.amount_minor, "currency": a.currency,
            "hosted_checkout_url": url,
            "test_mode": a.provider == "test_double"}


# ---------------------------------------------------------------- fulfillment
def _fulfill(db: Session, occ, order, hold, attempt) -> list:
    """Caller holds occurrence lock. Returns changed-seat deltas.
    Raises ApiError if held inventory is no longer owned by this hold."""
    items = db.scalars(select(m.OrderItem).where(m.OrderItem.order_id == order.id)).all()
    changed = []
    for item in items:
        if item.seat_id:
            row = db.scalar(select(m.EventSeatInventory).where(
                m.EventSeatInventory.occurrence_id == occ.id,
                m.EventSeatInventory.seat_id == item.seat_id).with_for_update())
            if row is None or row.state != "HELD" or row.hold_id != hold.id:
                raise err(409, "INVENTORY_NOT_HELD", "Held seat is no longer owned.")
            row.state, row.hold_id = "SOLD", None
            changed.append({"seat_id": str(item.seat_id), "state": "SOLD"})
        else:
            tt = db.scalar(select(m.TicketType).where(
                m.TicketType.id == item.ticket_type_id).with_for_update())
            if tt is None or tt.held_quantity < item.quantity:
                raise err(409, "INVENTORY_NOT_HELD", "Held GA quantity is no longer owned.")
            tt.held_quantity -= item.quantity
            tt.sold_quantity += item.quantity
    for item in items:  # distinct tickets, unique (order_item, ordinal)
        for ordinal in range(1, item.quantity + 1):
            exists = db.scalar(select(m.Ticket).where(
                m.Ticket.order_item_id == item.id, m.Ticket.ordinal == ordinal))
            if exists is None:
                db.add(m.Ticket(id=uuid.uuid4(), order_item_id=item.id,
                                occurrence_id=occ.id, ordinal=ordinal, state="VALID"))
    red = db.scalar(select(m.PromoRedemption).where(m.PromoRedemption.hold_id == hold.id))
    if red is not None and red.state == "HELD":
        red.state = "CONSUMED"
    hold.state = "CONSUMED"
    order.status = "PAID"
    order.paid_at = now()
    if db.scalar(select(m.Receipt).where(m.Receipt.order_id == order.id)) is None:
        db.add(m.Receipt(id=uuid.uuid4(), order_id=order.id,
                         payment_attempt_id=attempt.id if attempt else None,
                         reference=f"RCPT-{order.booking_reference}",
                         amount_minor=order.total_minor, currency=order.currency))
    occ.inventory_version += 1
    _outbox(db, "order.paid", order.id, {"order_id": str(order.id),
                                         "occurrence_id": str(occ.id),
                                         "version": occ.inventory_version})
    _outbox(db, "tickets.issued", order.id, {"order_id": str(order.id)})
    return changed


def _review(db, order, attempt, reason, amount=None, currency=None):
    row = m.PaymentReview(id=uuid.uuid4(), order_id=order.id if order else None,
                          payment_attempt_id=attempt.id if attempt else None,
                          reason=reason, status="OPEN", amount_minor=amount,
                          currency=currency)
    db.add(row)
    _outbox(db, "payment.review", row.id, {"review_id": str(row.id), "reason": reason})
    return row


# ------------------------------------------------------------------- checkout
def create_checkout(db: Session, user, order_id, return_url=None, provider=None) -> dict:
    settings = get_settings()
    provider = provider or get_provider(settings)
    return_url = _validate_return_url(return_url, settings)
    order = _own_order(db, user, order_id)
    occ = db.scalar(select(m.EventOccurrence).where(
        m.EventOccurrence.id == order.occurrence_id).with_for_update())
    hold = db.scalar(select(m.Hold).where(m.Hold.id == order.hold_id).with_for_update())
    changed = reconcile_expired(db, occ)
    db.flush(); db.refresh(hold); db.refresh(order)
    if order.status == "PAID":
        db.rollback()
        raise err(409, "ORDER_ALREADY_PAID", "Order is already paid.")
    if hold.state not in {"ACTIVE", "PAYMENT_PENDING"}:
        db.rollback()
        raise err(409, "HOLD_NOT_ACTIVE", f"Hold is {hold.state}; checkout is not possible.")
    # Explicit free-order policy: zero total fulfils server-side, no fake charge.
    if order.total_minor == 0:
        if not settings.free_orders_enabled:
            db.rollback()
            raise err(422, "FREE_ORDERS_DISABLED", "Zero-total orders are not enabled.")
        changed += _fulfill(db, occ, order, hold, None)
        result = {"order": order_out(db, order), "attempt": None,
                  "hosted_checkout_url": None, "free_order": True, "test_mode": True}
        delta = _delta(occ, changed, _ga_state(db, occ))
        db.commit(); publish_inventory(occ.id, delta)
        return result
    existing = db.scalar(select(m.PaymentAttempt).where(
        m.PaymentAttempt.order_id == order.id,
        m.PaymentAttempt.status.in_(["CREATING", "PENDING"]))
        .order_by(m.PaymentAttempt.created_at.desc()))
    if existing is not None:  # one payable attempt policy: reuse
        hold.state = "PAYMENT_PENDING"
        hold.payment_deadline = max(hold.payment_deadline or now(),
                                    now() + timedelta(minutes=settings.payment_grace_minutes))
        order.status = "PAYMENT_PENDING"
        db.commit()
        return {"order": order_out(db, order), "attempt": attempt_out(existing),
                "hosted_checkout_url": internal_checkout_url(existing.id),
                "free_order": False, "test_mode": True}
    attempt = m.PaymentAttempt(
        id=uuid.uuid4(), order_id=order.id, provider=provider.name,
        provider_idempotency_key=f"ventora-attempt-{uuid.uuid4()}",
        currency=order.currency, amount_minor=order.total_minor, status="CREATING")
    db.add(attempt)
    hold.state = "PAYMENT_PENDING"
    hold.payment_deadline = now() + timedelta(minutes=settings.payment_grace_minutes)
    order.status = "PAYMENT_PENDING"
    db.commit()  # durable attempt BEFORE provider call (outside DB locks)
    try:
        result = provider.create_checkout(
            attempt_id=attempt.id, order_id=order.id, amount_minor=order.total_minor,
            currency=order.currency, return_url=return_url,
            idempotency_key=attempt.provider_idempotency_key)
    except (ProviderTimeout, ProviderError) as exc:
        attempt.status = "REVIEW" if isinstance(exc, ProviderTimeout) else "FAILED"
        attempt.failure_reason = type(exc).__name__
        attempt.updated_at = now()
        if isinstance(exc, ProviderTimeout):  # unknown outcome -> reconciliation
            _review(db, order, attempt, "provider_timeout_unknown_outcome",
                    order.total_minor, order.currency)
        db.commit()
        raise err(502, "PAYMENT_PROVIDER_UNAVAILABLE",
                  "Payment provider did not confirm checkout creation; "
                  "the attempt is recorded for reconciliation.")
    attempt.provider_payment_id = result["provider_payment_id"]
    attempt.hosted_checkout_url = internal_checkout_url(attempt.id)
    attempt.status = result.get("status", "PENDING")
    attempt.updated_at = now()
    db.commit()
    return {"order": order_out(db, order), "attempt": attempt_out(attempt),
            "hosted_checkout_url": attempt.hosted_checkout_url,
            "free_order": False, "test_mode": True}


def _own_attempt(db, user, attempt_id):
    attempt = db.get(m.PaymentAttempt, attempt_id)
    if attempt is None:
        raise err(404, "NOT_FOUND", "Payment not found.")
    order = _own_order(db, user, attempt.order_id)
    return attempt, order


def get_payment_attempt(db, user, attempt_id) -> dict:
    attempt, order = _own_attempt(db, user, attempt_id)
    return {"attempt": attempt_out(attempt), "order": order_out(db, order)}


def confirm_payment(db, user, attempt_id, provider=None) -> dict:
    """Internal hosted payment page confirmation.

    Only available where the isolated provider runs (local/demo/test);
    staging/production must use a genuine provider webhook. Runs the
    exact signed-webhook fulfillment path with a deterministic event id,
    so repeat confirmation is idempotent and issues tickets once.
    Amount/currency/order always come from the database attempt.
    """
    settings = get_settings()
    if settings.environment not in {"local", "demo", "test"}:
        raise err(404, "NOT_FOUND", "Payment not found.")
    provider = provider or get_provider(settings)
    attempt, order = _own_attempt(db, user, attempt_id)
    if order.status == "PAID":
        return {"attempt": attempt_out(attempt), "order": order_out(db, order)}
    if not attempt.provider_payment_id:
        raise err(409, "PAYMENT_NOT_READY", "Payment is not ready yet.")
    if attempt.status in {"FAILED", "REVIEW"}:
        raise err(409, "PAYMENT_NOT_PAYABLE", f"Payment is {attempt.status}.")
    raw, sig = provider.make_event(
        "payment.succeeded",
        {"provider_payment_id": attempt.provider_payment_id,
         "order_id": str(order.id), "amount_minor": attempt.amount_minor,
         "currency": attempt.currency},
        event_id=f"internal-confirm-{attempt.id}")
    handle_webhook(db, provider.name, raw, sig, provider=provider)
    db.expire_all()
    attempt, order = _own_attempt(db, user, attempt_id)
    return {"attempt": attempt_out(attempt), "order": order_out(db, order)}


def get_order(db, user, order_id) -> dict:
    order = _own_order(db, user, order_id)
    attempts = db.scalars(select(m.PaymentAttempt).where(
        m.PaymentAttempt.order_id == order.id)
        .order_by(m.PaymentAttempt.created_at.desc())).all()
    out = order_out(db, order)
    out["payment_attempts"] = [attempt_out(a) for a in attempts]
    out["test_mode"] = True
    return out


def list_own_orders(db, user) -> list:
    orders = db.scalars(select(m.Order).where(m.Order.user_id == user.id)
                        .order_by(m.Order.created_at.desc()).limit(100)).all()
    return [{**order_out(db, o), "test_mode": True} for o in orders]


def list_own_refunds(db, user) -> list:
    refunds = db.scalars(
        select(m.Refund).join(m.Order, m.Order.id == m.Refund.order_id)
        .where(m.Order.user_id == user.id)
        .order_by(m.Refund.created_at.desc()).limit(100)).all()
    out = []
    for r in refunds:
        order = db.get(m.Order, r.order_id)
        out.append({**refund_out(db, r),
                    "booking_reference": order.booking_reference if order else None})
    return out


def get_receipt(db, user, order_id) -> dict:
    order = _own_order(db, user, order_id)
    receipt = db.scalar(select(m.Receipt).where(m.Receipt.order_id == order.id))
    if receipt is None:
        raise err(404, "NOT_FOUND", "Receipt not found.")
    return {"reference": receipt.reference, "order_id": str(order.id),
            "booking_reference": order.booking_reference,
            "amount_minor": receipt.amount_minor, "currency": receipt.currency,
            "issued_at": receipt.issued_at.isoformat(), "test_mode": True}


# ------------------------------------------------------------------- webhooks
def handle_webhook(db: Session, provider_name: str, raw_body: bytes,
                   signature: str | None, provider=None) -> dict:
    settings = get_settings()
    provider = provider or get_provider(settings)
    if provider_name != provider.name:
        raise err(404, "NOT_FOUND", "Unknown payment provider.")
    try:
        event = provider.verify_webhook(raw_body, signature)  # exact raw body
    except Exception:
        raise err(400, "WEBHOOK_SIGNATURE_INVALID", "Webhook signature verification failed.")
    event_id, event_type, data = event.get("id"), event.get("type"), event.get("data") or {}
    if not event_id or not event_type:
        raise err(400, "WEBHOOK_MALFORMED", "Webhook event is malformed.")
    # Persist unique provider event FIRST (own commit), then process.
    row = m.PaymentEvent(id=uuid.uuid4(), provider=provider_name,
                         provider_event_id=str(event_id), event_type=str(event_type),
                         processing_state="RECEIVED",
                         payload_redacted={"type": event_type,
                                           "amount_minor": data.get("amount_minor"),
                                           "currency": data.get("currency")})
    db.add(row)
    try:
        db.commit()
    except IntegrityError:  # replayed webhook: already persisted/processed
        db.rollback()
        existing = db.scalar(select(m.PaymentEvent).where(
            m.PaymentEvent.provider == provider_name,
            m.PaymentEvent.provider_event_id == str(event_id)))
        return {"received": True, "duplicate": True,
                "processing_state": existing.processing_state if existing else "RECEIVED"}
    outcome = _process_event(db, provider, row, event_type, data)
    return {"received": True, "duplicate": False, **outcome}


def _process_event(db, provider, event_row, event_type, data) -> dict:
    if event_type.startswith("refund."):
        return _process_refund_event(db, event_row, event_type, data)
    attempt = None
    if data.get("provider_payment_id"):
        attempt = db.scalar(select(m.PaymentAttempt).where(
            m.PaymentAttempt.provider == provider.name,
            m.PaymentAttempt.provider_payment_id == data["provider_payment_id"]))
    if attempt is None:
        event_row.processing_state = "REVIEW"
        _review(db, None, None, "webhook_unknown_payment",
                data.get("amount_minor"), data.get("currency"))
        db.commit()
        return {"processing_state": "REVIEW"}
    event_row.payment_attempt_id = attempt.id
    order = db.get(m.Order, attempt.order_id)
    # Independent amount/currency/order validation; never trust redirect.
    if (data.get("amount_minor") != attempt.amount_minor
            or data.get("currency") != attempt.currency
            or str(data.get("order_id")) != str(order.id)
            or attempt.amount_minor != order.total_minor
            or attempt.currency != order.currency):
        attempt.status = "REVIEW"
        attempt.updated_at = now()
        event_row.processing_state = "REVIEW"
        _review(db, order, attempt, "webhook_amount_currency_mismatch",
                data.get("amount_minor"), data.get("currency"))
        db.commit()
        return {"processing_state": "REVIEW", "order_status": order.status}

    occ = db.scalar(select(m.EventOccurrence).where(
        m.EventOccurrence.id == order.occurrence_id).with_for_update())
    order = db.scalar(select(m.Order).where(m.Order.id == order.id).with_for_update())
    attempt = db.scalar(select(m.PaymentAttempt).where(
        m.PaymentAttempt.id == attempt.id).with_for_update())
    hold = db.scalar(select(m.Hold).where(m.Hold.id == order.hold_id).with_for_update())

    if event_type == "payment.pending":
        if attempt.status not in {"SUCCEEDED", "FAILED"}:
            attempt.status = "PENDING"
        event_row.processing_state = "PROCESSED"
        db.commit()
        return {"processing_state": "PROCESSED", "order_status": order.status}
    if event_type == "payment.failed":
        if attempt.status == "SUCCEEDED" or order.status == "PAID":
            pass  # out-of-order failure never downgrades a success
        else:
            attempt.status = "FAILED"
            attempt.failure_reason = str(data.get("failure_code") or "provider_failed")[:100]
            if hold.state in {"ACTIVE", "PAYMENT_PENDING"}:
                order.status = "PENDING"  # customer may retry with a new attempt
                hold.state = "ACTIVE"
        attempt.updated_at = now()
        event_row.processing_state = "PROCESSED"
        db.commit()
        return {"processing_state": "PROCESSED", "order_status": order.status}
    if event_type != "payment.succeeded":
        event_row.processing_state = "REVIEW"
        _review(db, order, attempt, f"unknown_event_type:{event_type}",
                attempt.amount_minor, attempt.currency)
        db.commit()
        return {"processing_state": "REVIEW", "order_status": order.status}

    # payment.succeeded
    if order.status in {"PAID", "PARTIALLY_REFUNDED", "REFUNDED"}:
        paid_attempt = db.scalar(select(m.PaymentAttempt).where(
            m.PaymentAttempt.order_id == order.id,
            m.PaymentAttempt.status == "SUCCEEDED", m.PaymentAttempt.id != attempt.id))
        attempt.status = "SUCCEEDED"
        attempt.updated_at = now()
        if paid_attempt is not None:  # duplicate successful payment -> refund review
            event_row.processing_state = "REVIEW"
            _review(db, order, attempt, "duplicate_successful_payment",
                    attempt.amount_minor, attempt.currency)
            db.commit()
            return {"processing_state": "REVIEW", "order_status": order.status}
        event_row.processing_state = "PROCESSED"  # same attempt replayed success
        db.commit()
        return {"processing_state": "PROCESSED", "order_status": order.status}

    changed = reconcile_expired(db, occ)
    db.flush(); db.refresh(hold)
    attempt.status = "SUCCEEDED"
    attempt.updated_at = now()
    still_held = hold.state in {"ACTIVE", "PAYMENT_PENDING"} and (
        hold.expires_at > now()
        or (hold.payment_deadline and hold.payment_deadline > now()))
    if still_held:
        try:
            changed += _fulfill(db, occ, order, hold, attempt)
        except ApiError:
            still_held = False
    if not still_held:
        # Late payment: never steal inventory, never issue tickets.
        order.status = "REFUND_PENDING"
        event_row.processing_state = "REVIEW"
        _review(db, order, attempt, "late_payment_after_release",
                attempt.amount_minor, attempt.currency)
        refund = m.Refund(id=uuid.uuid4(), order_id=order.id,
                          payment_attempt_id=attempt.id, currency=attempt.currency,
                          amount_minor=attempt.amount_minor, status="REQUESTED",
                          provider=provider.name, reason="late_payment_after_release",
                          provider_idempotency_key=f"ventora-refund-{uuid.uuid4()}")
        db.add(refund)
        _outbox(db, "payment.late_refund_pending", order.id,
                {"order_id": str(order.id), "refund_id": str(refund.id)})
        db.commit()
        return {"processing_state": "REVIEW", "order_status": order.status}
    event_row.processing_state = "PROCESSED"
    delta = _delta(occ, changed, _ga_state(db, occ))
    db.commit()
    publish_inventory(occ.id, delta)
    return {"processing_state": "PROCESSED", "order_status": order.status}


# -------------------------------------------------------------------- refunds
def _refunded_total(db, order_id, statuses) -> int:
    return db.scalar(select(func.coalesce(func.sum(m.Refund.amount_minor), 0)).where(
        m.Refund.order_id == order_id, m.Refund.status.in_(statuses))) or 0


def refund_out(db, r: m.Refund) -> dict:
    tickets = db.scalars(select(m.RefundTicket).where(
        m.RefundTicket.refund_id == r.id)).all()
    return {"id": str(r.id), "order_id": str(r.order_id), "status": r.status,
            "amount_minor": r.amount_minor, "currency": r.currency,
            "reason": r.reason, "ticket_ids": [str(t.ticket_id) for t in tickets],
            "created_at": r.created_at.isoformat() if r.created_at else None,
            "test_mode": r.provider == "test_double"}


def request_refund(db, user, order_id, reason=None, ticket_ids=None,
                   idempotency_key=None) -> dict:
    order = _own_order(db, user, order_id)
    payload = {"order_id": str(order_id), "ticket_ids": sorted(map(str, ticket_ids or []))}
    request_hash = hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()
    if idempotency_key:
        rec = db.get(m.IdempotencyRecord, (user.id, "request_refund", idempotency_key))
        if rec is not None:
            if rec.request_hash != request_hash:
                raise err(409, "IDEMPOTENCY_CONFLICT",
                          "Idempotency-Key was already used with a different request.")
            refund = db.get(m.Refund, uuid.UUID(rec.response_body_redacted["refund_id"]))
            return refund_out(db, refund)
    occ = db.scalar(select(m.EventOccurrence).where(
        m.EventOccurrence.id == order.occurrence_id).with_for_update())
    order = db.scalar(select(m.Order).where(m.Order.id == order.id).with_for_update())
    if order.status not in {"PAID", "PARTIALLY_REFUNDED"}:
        db.rollback()
        raise err(409, "ORDER_NOT_REFUNDABLE", f"Order is {order.status}.")
    attempt = db.scalar(select(m.PaymentAttempt).where(
        m.PaymentAttempt.order_id == order.id, m.PaymentAttempt.status == "SUCCEEDED")
        .order_by(m.PaymentAttempt.created_at.desc()))
    if attempt is None:
        db.rollback()
        raise err(409, "NO_SUCCESSFUL_PAYMENT", "No successful payment to refund.")
    items = {i.id: i for i in db.scalars(select(m.OrderItem).where(
        m.OrderItem.order_id == order.id))}
    tickets = db.scalars(select(m.Ticket).where(
        m.Ticket.order_item_id.in_(list(items))).with_for_update()).all()
    if ticket_ids:
        wanted = {uuid.UUID(str(t)) for t in ticket_ids}
        selected = [t for t in tickets if t.id in wanted]
        if len(selected) != len(wanted):
            db.rollback()
            raise err(422, "UNKNOWN_TICKET", "Ticket does not belong to this order.")
    else:
        selected = [t for t in tickets if t.state == "VALID"]
    if not selected or any(t.state != "VALID" for t in selected):
        db.rollback()
        raise err(409, "TICKET_NOT_REFUNDABLE",
                  "Only valid, unused tickets can be refunded.")
    if any(t.checkin_blocked for t in selected):
        db.rollback()
        raise err(409, "REFUND_ALREADY_PENDING", "A refund is already pending for a ticket.")
    amount = sum(items[t.order_item_id].unit_price_minor for t in selected)
    if not ticket_ids:  # full remaining incl. fee/tax/discount reconciliation
        amount = order.total_minor - _refunded_total(
            db, order.id, ["SUCCEEDED", "PROCESSING", "APPROVED", "REQUESTED"])
    committed = _refunded_total(db, order.id,
                                ["SUCCEEDED", "PROCESSING", "APPROVED", "REQUESTED"])
    if amount <= 0 or committed + amount > order.total_minor:
        db.rollback()
        raise err(409, "OVER_REFUND", "Refund would exceed the paid amount.")
    refund = m.Refund(id=uuid.uuid4(), order_id=order.id, payment_attempt_id=attempt.id,
                      currency=order.currency, amount_minor=amount, status="REQUESTED",
                      provider=attempt.provider, reason=(reason or "customer_request")[:500],
                      requested_by=user.id,
                      provider_idempotency_key=f"ventora-refund-{uuid.uuid4()}")
    db.add(refund); db.flush()
    for t in selected:
        db.add(m.RefundTicket(refund_id=refund.id, ticket_id=t.id,
                              amount_minor=items[t.order_item_id].unit_price_minor))
        t.checkin_blocked = True  # policy: no check-in while refund is pending
    order.status = "REFUND_PENDING"
    _outbox(db, "refund.requested", refund.id, {"refund_id": str(refund.id),
                                                "order_id": str(order.id)})
    if idempotency_key:
        db.add(m.IdempotencyRecord(actor_id=user.id, operation="request_refund",
                                   key=idempotency_key, request_hash=request_hash,
                                   response_status=201,
                                   response_body_redacted={"refund_id": str(refund.id)},
                                   expires_at=now() + timedelta(days=1)))
    db.commit()
    return refund_out(db, refund)


def list_refunds(db, user, status=None) -> list:
    if not is_admin(db, user):
        raise err(403, "FORBIDDEN", "Platform admin required.")
    q = select(m.Refund).order_by(m.Refund.created_at.desc())
    if status:
        q = q.where(m.Refund.status == status)
    return [refund_out(db, r) for r in db.scalars(q.limit(200))]


def decide_refund(db, user, refund_id, approve: bool, provider=None) -> dict:
    if not is_admin(db, user):
        raise err(403, "FORBIDDEN", "Platform admin required.")
    settings = get_settings()
    provider = provider or get_provider(settings)
    refund = db.get(m.Refund, refund_id)
    if refund is None:
        raise err(404, "NOT_FOUND", "Refund not found.")
    order = db.get(m.Order, refund.order_id)
    occ = db.scalar(select(m.EventOccurrence).where(
        m.EventOccurrence.id == order.occurrence_id).with_for_update())
    order = db.scalar(select(m.Order).where(m.Order.id == order.id).with_for_update())
    refund = db.scalar(select(m.Refund).where(m.Refund.id == refund.id).with_for_update())
    if refund.status in {"SUCCEEDED", "PROCESSING", "REJECTED"}:
        result = refund_out(db, refund)  # replay-safe decision
        db.rollback()
        return result
    tickets = db.scalars(select(m.Ticket).join(
        m.RefundTicket, m.RefundTicket.ticket_id == m.Ticket.id).where(
        m.RefundTicket.refund_id == refund.id).with_for_update()).all()
    refund.decided_by, refund.decided_at, refund.updated_at = user.id, now(), now()
    if not approve:
        refund.status = "REJECTED"
        for t in tickets:
            t.checkin_blocked = False
        if order.status == "REFUND_PENDING":
            order.status = "PARTIALLY_REFUNDED" if _refunded_total(
                db, order.id, ["SUCCEEDED"]) else "PAID"
        _outbox(db, "refund.rejected", refund.id, {"refund_id": str(refund.id)})
        db.commit()
        return refund_out(db, refund)
    if any(t.state == "USED" for t in tickets):  # check-in/refund race: ticket lock held
        db.rollback()
        raise err(409, "TICKET_ALREADY_USED", "A used ticket cannot be refunded.")
    others = _refunded_total(db, order.id, ["SUCCEEDED", "PROCESSING", "APPROVED"])
    if others + refund.amount_minor > order.total_minor:
        db.rollback()
        raise err(409, "OVER_REFUND", "Refund would exceed the paid amount.")
    attempt = db.get(m.PaymentAttempt, refund.payment_attempt_id)
    refund.status = "PROCESSING"
    _outbox(db, "refund.approved", refund.id, {"refund_id": str(refund.id)})
    db.commit()  # provider call outside DB locks; tickets stay check-in-blocked
    try:
        result = provider.create_refund(
            provider_payment_id=attempt.provider_payment_id,
            amount_minor=refund.amount_minor, currency=refund.currency,
            idempotency_key=refund.provider_idempotency_key)
    except (ProviderTimeout, ProviderError):
        _review(db, order, attempt, "refund_provider_unknown_outcome",
                refund.amount_minor, refund.currency)
        db.commit()
        return refund_out(db, refund)  # stays PROCESSING for reconciliation
    refund.provider_refund_id = result["provider_refund_id"]
    refund.updated_at = now()
    db.commit()
    return refund_out(db, refund)


def _process_refund_event(db, event_row, event_type, data) -> dict:
    refund = None
    if data.get("provider_refund_id"):
        refund = db.scalar(select(m.Refund).where(
            m.Refund.provider_refund_id == data["provider_refund_id"]))
    if refund is None:
        event_row.processing_state = "REVIEW"
        _review(db, None, None, "webhook_unknown_refund",
                data.get("amount_minor"), data.get("currency"))
        db.commit()
        return {"processing_state": "REVIEW"}
    if (data.get("amount_minor") not in (None, refund.amount_minor)
            or data.get("currency") not in (None, refund.currency)):
        event_row.processing_state = "REVIEW"
        _review(db, db.get(m.Order, refund.order_id), None,
                "refund_amount_currency_mismatch", data.get("amount_minor"),
                data.get("currency"))
        db.commit()
        return {"processing_state": "REVIEW"}
    order = db.get(m.Order, refund.order_id)
    occ = db.scalar(select(m.EventOccurrence).where(
        m.EventOccurrence.id == order.occurrence_id).with_for_update())
    order = db.scalar(select(m.Order).where(m.Order.id == order.id).with_for_update())
    refund = db.scalar(select(m.Refund).where(m.Refund.id == refund.id).with_for_update())
    if refund.status == "SUCCEEDED":  # replay/out-of-order safe
        event_row.processing_state = "PROCESSED"
        db.commit()
        return {"processing_state": "PROCESSED", "order_status": order.status}
    tickets = db.scalars(select(m.Ticket).join(
        m.RefundTicket, m.RefundTicket.ticket_id == m.Ticket.id).where(
        m.RefundTicket.refund_id == refund.id).with_for_update()).all()
    changed = []
    if event_type == "refund.succeeded":
        refund.status = "SUCCEEDED"
        items = {i.id: i for i in db.scalars(select(m.OrderItem).where(
            m.OrderItem.order_id == order.id))}
        for t in tickets:
            if t.state == "VALID":
                t.state = "REVOKED"
            t.checkin_blocked = False
            item = items.get(t.order_item_id)
            if item and item.seat_id:  # policy: confirmed refund releases inventory
                row = db.scalar(select(m.EventSeatInventory).where(
                    m.EventSeatInventory.occurrence_id == occ.id,
                    m.EventSeatInventory.seat_id == item.seat_id).with_for_update())
                if row is not None and row.state == "SOLD":
                    row.state, row.hold_id = "AVAILABLE", None
                    changed.append({"seat_id": str(item.seat_id), "state": "AVAILABLE"})
            elif item:
                tt = db.scalar(select(m.TicketType).where(
                    m.TicketType.id == item.ticket_type_id).with_for_update())
                if tt is not None and tt.sold_quantity > 0:
                    tt.sold_quantity -= 1
        db.flush()  # autoflush is off; make SUCCEEDED visible to the sum
        total_refunded = _refunded_total(db, order.id, ["SUCCEEDED"])
        order.status = "REFUNDED" if total_refunded >= order.total_minor \
            else "PARTIALLY_REFUNDED"
        occ.inventory_version += 1
        _outbox(db, "refund.succeeded", refund.id, {"refund_id": str(refund.id),
                                                    "order_id": str(order.id)})
    elif event_type == "refund.failed":
        refund.status = "FAILED"
        for t in tickets:
            t.checkin_blocked = False
        if order.status == "REFUND_PENDING":
            order.status = "PARTIALLY_REFUNDED" if _refunded_total(
                db, order.id, ["SUCCEEDED"]) else "PAID"
        _review(db, order, None, "refund_failed_at_provider",
                refund.amount_minor, refund.currency)
    else:
        event_row.processing_state = "REVIEW"
        db.commit()
        return {"processing_state": "REVIEW", "order_status": order.status}
    refund.updated_at = now()
    event_row.processing_state = "PROCESSED"
    delta = _delta(occ, changed, _ga_state(db, occ)) if changed else None
    db.commit()
    if delta:
        publish_inventory(occ.id, delta)
    return {"processing_state": "PROCESSED", "order_status": order.status}


# ------------------------------------------------------------- reconciliation
def list_reviews(db, user) -> list:
    if not is_admin(db, user):
        raise err(403, "FORBIDDEN", "Platform admin required.")
    rows = db.scalars(select(m.PaymentReview).where(m.PaymentReview.status == "OPEN")
                      .order_by(m.PaymentReview.created_at).limit(200)).all()
    return [{"id": str(r.id), "reason": r.reason, "status": r.status,
             "order_id": str(r.order_id) if r.order_id else None,
             "payment_attempt_id": str(r.payment_attempt_id) if r.payment_attempt_id else None,
             "amount_minor": r.amount_minor, "currency": r.currency,
             "created_at": r.created_at.isoformat() if r.created_at else None}
            for r in rows]


def resolve_review(db, user, review_id) -> dict:
    if not is_admin(db, user):
        raise err(403, "FORBIDDEN", "Platform admin required.")
    row = db.get(m.PaymentReview, review_id)
    if row is None:
        raise err(404, "NOT_FOUND", "Review not found.")
    row.status, row.resolved_at = "RESOLVED", now()
    db.commit()
    return {"id": str(row.id), "status": row.status}


def reconcile(db, user, provider=None) -> dict:
    """Manual/job reconciliation: ask provider about stuck attempts/refunds and
    replay the outcome through the same processing path as webhooks."""
    if not is_admin(db, user):
        raise err(403, "FORBIDDEN", "Platform admin required.")
    provider = provider or get_provider(get_settings())
    checked = resolved = 0
    attempts = db.scalars(select(m.PaymentAttempt).where(
        m.PaymentAttempt.status.in_(["CREATING", "PENDING", "REVIEW"]),
        m.PaymentAttempt.provider_payment_id.is_not(None))).all()
    for attempt in attempts:
        checked += 1
        status = provider.get_payment_status(attempt.provider_payment_id)
        if status in {"SUCCEEDED", "FAILED"}:
            order = db.get(m.Order, attempt.order_id)
            raw, sig = provider.make_event(
                f"payment.{status.lower()}",
                {"provider_payment_id": attempt.provider_payment_id,
                 "order_id": str(order.id), "amount_minor": attempt.amount_minor,
                 "currency": attempt.currency},
                event_id=f"recon-{attempt.id}-{status}")
            handle_webhook(db, provider.name, raw, sig, provider=provider)
            resolved += 1
    refunds = db.scalars(select(m.Refund).where(
        m.Refund.status == "PROCESSING",
        m.Refund.provider_refund_id.is_not(None))).all()
    for refund in refunds:
        checked += 1
        status = provider.get_refund_status(refund.provider_refund_id)
        if status in {"SUCCEEDED", "FAILED"}:
            raw, sig = provider.make_event(
                f"refund.{status.lower()}",
                {"provider_refund_id": refund.provider_refund_id,
                 "amount_minor": refund.amount_minor, "currency": refund.currency},
                event_id=f"recon-refund-{refund.id}-{status}")
            handle_webhook(db, provider.name, raw, sig, provider=provider)
            resolved += 1
    open_reviews = db.scalar(select(func.count()).select_from(m.PaymentReview).where(
        m.PaymentReview.status == "OPEN"))
    return {"checked": checked, "resolved": resolved, "open_reviews": open_reviews,
            "test_mode": True}
