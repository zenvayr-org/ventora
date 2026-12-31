"""5.4 Transactional booking engine.

Correctness rules (architecture package):
- ONE atomic transaction; occurrence row locked FIRST, then inventory /
  ticket-type / promo rows in deterministic (id-sorted) order.
- Expiry reconciliation happens inside the same lock, before allocation.
- All-or-nothing: any conflict rolls back the whole hold.
- GA invariant held+sold<=capacity enforced in code and by DB CHECK.
- Server computes the quote; client amounts are never accepted.
- Idempotency: (actor, operation, key) + request hash; replay returns the
  original outcome, a different request with the same key conflicts.
- Outbox row written in the same transaction; Redis publish only AFTER commit.
"""
import hashlib
import json
import secrets
import time
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import Session

from app import models as m
from app.core.config import get_settings
from app.core.errors import ApiError
from app.modules.booking.realtime import publish_inventory
from app.modules.catalog.router import find_valid_promo, promo_discount


def now() -> datetime:
    return datetime.now(timezone.utc)


def err(status, code, msg, details=None):
    return ApiError(status, code, msg, details)


def _hash(payload: dict) -> str:
    return hashlib.sha256(json.dumps(payload, sort_keys=True, default=str).encode()).hexdigest()


def _outbox(db, topic, aggregate_id, payload):
    db.add(m.Outbox(id=uuid.uuid4(), topic=topic, aggregate_id=aggregate_id, payload=payload))


def _delta(occ, changed_seats, ga):
    return {"type": "inventory.updated", "occurrence_id": str(occ.id),
            "version": occ.inventory_version, "server_time": now().isoformat(),
            "seats": changed_seats, "ga": ga}


def _ga_state(db, occ):
    return [{"ticket_type_id": str(t.id), "available": max(0, (t.capacity or 0)
             - t.held_quantity - t.sold_quantity)}
            for t in db.scalars(select(m.TicketType).where(
                m.TicketType.occurrence_id == occ.id,
                m.TicketType.kind == "GENERAL_ADMISSION"))]


def reconcile_expired(db: Session, occ: m.EventOccurrence) -> list[dict]:
    """Expire holds past deadline. Caller must hold the occurrence lock."""
    t = now()
    expired = db.scalars(select(m.Hold).where(
        m.Hold.occurrence_id == occ.id, m.Hold.state.in_(["ACTIVE", "PAYMENT_PENDING"]),
        m.Hold.expires_at <= t).with_for_update()).all()
    changed = []
    for hold in expired:
        if hold.payment_deadline and hold.payment_deadline > t:
            continue  # bounded payment grace
        changed += _release_inventory(db, hold)
        hold.state = "EXPIRED"
        _outbox(db, "hold.expired", hold.id, {"hold_id": str(hold.id),
                                              "occurrence_id": str(occ.id)})
    if changed or expired:
        occ.inventory_version += 1
    return changed


def _release_inventory(db: Session, hold: m.Hold) -> list[dict]:
    """Release only inventory still owned by this hold (idempotent)."""
    changed = []
    rows = db.scalars(select(m.EventSeatInventory).where(
        m.EventSeatInventory.hold_id == hold.id).order_by(
        m.EventSeatInventory.seat_id).with_for_update()).all()
    for row in rows:
        row.state, row.hold_id = "AVAILABLE", None
        changed.append({"seat_id": str(row.seat_id), "state": "AVAILABLE"})
    for item in db.scalars(select(m.HoldItem).where(
            m.HoldItem.hold_id == hold.id, m.HoldItem.seat_id.is_(None))):
        t = db.get(m.TicketType, item.ticket_type_id)
        if t is not None and hold.state in {"ACTIVE", "PAYMENT_PENDING"}:
            t.held_quantity = max(0, t.held_quantity - item.quantity)
    red = db.scalar(select(m.PromoRedemption).where(
        m.PromoRedemption.hold_id == hold.id, m.PromoRedemption.state == "HELD"))
    if red is not None:
        red.state = "RELEASED"
    return changed


def snapshot(db: Session, occurrence_id) -> dict:
    occ = db.scalar(select(m.EventOccurrence).where(
        m.EventOccurrence.id == occurrence_id).with_for_update())
    if occ is None:
        raise err(404, "NOT_FOUND", "Occurrence not found.")
    event = db.get(m.Event, occ.event_id)
    if event is None or event.state != "PUBLISHED":
        raise err(404, "NOT_FOUND", "Occurrence not found.")
    changed = reconcile_expired(db, occ)
    db.commit()
    if changed:
        publish_inventory(occ.id, _delta(occ, changed, _ga_state(db, occ)))
    seats = []
    if occ.layout_id:
        rows = db.execute(
            select(m.EventSeatInventory, m.Seat)
            .join(m.Seat, m.Seat.id == m.EventSeatInventory.seat_id)
            .where(m.EventSeatInventory.occurrence_id == occ.id)
            .order_by(m.Seat.y, m.Seat.x)).all()
        seats = [{"seat_id": str(inv.seat_id), "ticket_type_id": str(inv.ticket_type_id),
                  "row_label": seat.row_label, "seat_label": seat.seat_label,
                  "x": float(seat.x), "y": float(seat.y), "accessible": seat.accessible,
                  "state": inv.state} for inv, seat in rows]
    from app.modules.catalog.router import occ_out
    return {"occurrence_id": str(occ.id), "version": occ.inventory_version,
            "server_time": now().isoformat(), "currency": occ.currency,
            "seats": seats, "ga": _ga_state(db, occ),
            "occurrence": occ_out(db, occ),
            "event": {"id": str(event.id), "slug": event.slug,
                      "title": event.title, "cover_url": event.cover_url}}


def _item_label(db: Session, item) -> str:
    tt = db.get(m.TicketType, item.ticket_type_id)
    label = tt.name if tt else "Ticket"
    if item.seat_id:
        seat = db.get(m.Seat, item.seat_id)
        if seat:
            label = f"{label} · Row {seat.row_label} Seat {seat.seat_label}"
    return label


def hold_out(db: Session, hold: m.Hold) -> dict:
    items = db.scalars(select(m.HoldItem).where(m.HoldItem.hold_id == hold.id)).all()
    return {"id": str(hold.id), "occurrence_id": str(hold.occurrence_id),
            "state": hold.state, "expires_at": hold.expires_at.isoformat(),
            "server_time": now().isoformat(), "currency": hold.currency,
            "quote": {"subtotal_minor": hold.subtotal_minor, "fee_minor": hold.fee_minor,
                      "tax_minor": hold.tax_minor, "discount_minor": hold.discount_minor,
                      "total_minor": hold.total_minor},
            "items": [{"ticket_type_id": str(i.ticket_type_id),
                       "seat_id": str(i.seat_id) if i.seat_id else None,
                       "quantity": i.quantity, "unit_price_minor": i.unit_price_minor,
                       "label": _item_label(db, i)} for i in items]}


def _idem_lookup(db, user, operation, key, request_hash):
    if not key:
        return None
    rec = db.get(m.IdempotencyRecord, (user.id, operation, key))
    if rec is None:
        return None
    if rec.request_hash != request_hash:
        raise err(409, "IDEMPOTENCY_CONFLICT",
                  "Idempotency-Key was already used with a different request.")
    return rec


def create_hold(db: Session, user: m.User, occurrence_id, seat_ids: list,
                ga_items: list[dict], promo_code: str | None,
                idempotency_key: str | None) -> dict:
    """ga_items: [{ticket_type_id, quantity}]. Commits + publishes on success."""
    settings = get_settings()
    seat_ids = [uuid.UUID(str(s)) for s in seat_ids]
    if len(set(seat_ids)) != len(seat_ids):
        raise err(422, "DUPLICATE_SEAT", "Seat list contains duplicates.")
    total_tickets = len(seat_ids) + sum(int(g["quantity"]) for g in ga_items)
    if total_tickets < 1:
        raise err(422, "EMPTY_HOLD", "Select at least one ticket.")
    if total_tickets > settings.max_tickets_per_hold:
        raise err(422, "TOO_MANY_TICKETS",
                  f"Maximum {settings.max_tickets_per_hold} tickets per hold.")
    payload = {"occurrence_id": str(occurrence_id), "seat_ids": sorted(map(str, seat_ids)),
               "ga": sorted((str(g["ticket_type_id"]), int(g["quantity"])) for g in ga_items),
               "promo": (promo_code or "").upper() or None}
    request_hash = _hash(payload)

    for attempt in range(3):  # bounded deadlock/serialization retry
        try:
            return _create_hold_txn(db, user, occurrence_id, seat_ids, ga_items,
                                    promo_code, idempotency_key, request_hash)
        except OperationalError:
            db.rollback()
            if attempt == 2:
                raise err(409, "INVENTORY_CONFLICT", "Inventory changed; please retry.")
            time.sleep(0.05 * (attempt + 1))
        except IntegrityError:
            db.rollback()
            rec = _idem_lookup(db, user, "create_hold", idempotency_key, request_hash)
            if rec is not None and rec.response_body_redacted:
                hold = db.get(m.Hold, uuid.UUID(rec.response_body_redacted["hold_id"]))
                if hold is not None:
                    return hold_out(db, hold)
            raise err(409, "INVENTORY_CONFLICT", "Inventory changed; please retry.")


def _create_hold_txn(db, user, occurrence_id, seat_ids, ga_items, promo_code,
                     idempotency_key, request_hash) -> dict:
    settings = get_settings()
    # 1) Occurrence lock FIRST.
    occ = db.scalar(select(m.EventOccurrence).where(
        m.EventOccurrence.id == occurrence_id).with_for_update())
    if occ is None:
        db.rollback()
        raise err(404, "NOT_FOUND", "Occurrence not found.")
    rec = _idem_lookup(db, user, "create_hold", idempotency_key, request_hash)
    if rec is not None and rec.response_body_redacted:
        hold = db.get(m.Hold, uuid.UUID(rec.response_body_redacted["hold_id"]))
        db.rollback()
        return hold_out(db, hold)

    event = db.get(m.Event, occ.event_id)
    t = now()
    if event is None or event.state != "PUBLISHED" or occ.status != "SCHEDULED":
        db.rollback()
        raise err(409, "NOT_ON_SALE", "This occurrence is not on sale.")
    if t < occ.sales_open_at or t > occ.sales_close_at:
        db.rollback()
        raise err(409, "NOT_ON_SALE", "Sales window is not open.")

    changed = reconcile_expired(db, occ)

    # 2) Deterministic row locks: seats by seat_id, then types by id, then promo.
    inv_rows = {}
    if seat_ids:
        rows = db.scalars(select(m.EventSeatInventory).where(
            m.EventSeatInventory.occurrence_id == occ.id,
            m.EventSeatInventory.seat_id.in_(seat_ids))
            .order_by(m.EventSeatInventory.seat_id).with_for_update()).all()
        inv_rows = {r.seat_id: r for r in rows}
        missing = [str(s) for s in seat_ids if s not in inv_rows]
        if missing:
            db.rollback()
            raise err(422, "UNKNOWN_SEAT", "Seat does not belong to this occurrence.",
                      {"seat_ids": missing})
        conflicts = [str(r.seat_id) for r in rows if r.state != "AVAILABLE"]
        if conflicts:
            db.rollback()
            raise err(409, "SEAT_UNAVAILABLE", "Some seats are no longer available.",
                      {"seat_ids": conflicts})
    ga_types = {}
    for g in sorted(ga_items, key=lambda x: str(x["ticket_type_id"])):
        type_id = uuid.UUID(str(g["ticket_type_id"]))
        qty = int(g["quantity"])
        if qty < 1:
            db.rollback()
            raise err(422, "INVALID_QUANTITY", "Quantity must be positive.")
        tt = db.scalar(select(m.TicketType).where(
            m.TicketType.id == type_id, m.TicketType.occurrence_id == occ.id)
            .with_for_update())
        if tt is None or tt.kind != "GENERAL_ADMISSION":
            db.rollback()
            raise err(422, "UNKNOWN_TICKET_TYPE", "GA ticket type not found for occurrence.")
        if tt.held_quantity + tt.sold_quantity + qty > (tt.capacity or 0):
            db.rollback()
            raise err(409, "SOLD_OUT", "Not enough GA capacity remaining.",
                      {"ticket_type_id": str(type_id),
                       "available": max(0, (tt.capacity or 0) - tt.held_quantity - tt.sold_quantity)})
        ga_types[type_id] = (tt, qty)

    reserved_types = {}
    for r in inv_rows.values():
        if r.ticket_type_id not in reserved_types:
            reserved_types[r.ticket_type_id] = db.get(m.TicketType, r.ticket_type_id)

    promo = None
    if promo_code:
        promo = db.scalar(select(m.PromoCode).where(
            m.PromoCode.occurrence_id == occ.id,
            func.upper(m.PromoCode.code) == promo_code.upper()).with_for_update())
        if promo is None:
            db.rollback()
            raise err(422, "PROMO_INVALID", "Promo code is not valid.")
        try:
            find_valid_promo(db, occ.id, promo_code)
        except ApiError:
            db.rollback()
            raise
        if promo.max_redemptions is not None:
            used = db.scalar(select(func.count()).select_from(m.PromoRedemption).where(
                m.PromoRedemption.promo_code_id == promo.id,
                m.PromoRedemption.state.in_(["HELD", "CONSUMED"])))
            if used >= promo.max_redemptions:
                db.rollback()
                raise err(422, "PROMO_EXHAUSTED", "Promo code has no redemptions left.")

    subtotal = sum(reserved_types[r.ticket_type_id].price_minor for r in inv_rows.values()) \
        + sum(tt.price_minor * qty for tt, qty in ga_types.values())
    discount = promo_discount(promo, subtotal) if promo else 0
    fee = (subtotal - discount) * settings.fee_bps // 10000
    tax = (subtotal - discount) * settings.tax_bps // 10000
    total = subtotal + fee + tax - discount

    hold = m.Hold(id=uuid.uuid4(), occurrence_id=occ.id, user_id=user.id, state="ACTIVE",
                  currency=occ.currency, subtotal_minor=subtotal, fee_minor=fee,
                  tax_minor=tax, discount_minor=discount, total_minor=total,
                  expires_at=t + timedelta(minutes=settings.hold_minutes))
    db.add(hold)
    db.flush()
    for seat_id in sorted(inv_rows, key=str):
        row = inv_rows[seat_id]
        row.state, row.hold_id = "HELD", hold.id
        db.add(m.HoldItem(id=uuid.uuid4(), hold_id=hold.id, occurrence_id=occ.id,
                          ticket_type_id=row.ticket_type_id, seat_id=seat_id, quantity=1,
                          unit_price_minor=reserved_types[row.ticket_type_id].price_minor))
        changed.append({"seat_id": str(seat_id), "state": "HELD"})
    for tt, qty in ga_types.values():
        tt.held_quantity += qty
        db.add(m.HoldItem(id=uuid.uuid4(), hold_id=hold.id, occurrence_id=occ.id,
                          ticket_type_id=tt.id, seat_id=None, quantity=qty,
                          unit_price_minor=tt.price_minor))
    if promo:
        db.add(m.PromoRedemption(promo_code_id=promo.id, hold_id=hold.id, state="HELD"))
    occ.inventory_version += 1
    _outbox(db, "hold.created", hold.id, {"hold_id": str(hold.id),
                                          "occurrence_id": str(occ.id),
                                          "version": occ.inventory_version})
    if idempotency_key:
        db.add(m.IdempotencyRecord(
            actor_id=user.id, operation="create_hold", key=idempotency_key,
            request_hash=request_hash, response_status=201,
            response_body_redacted={"hold_id": str(hold.id)},
            expires_at=t + timedelta(days=1)))
    db.flush()
    result = hold_out(db, hold)
    delta = _delta(occ, changed, _ga_state(db, occ))
    db.commit()  # publish only after commit
    publish_inventory(occ.id, delta)
    return result


def get_hold(db: Session, user, hold_id) -> dict:
    hold = db.get(m.Hold, hold_id)
    if hold is None or hold.user_id != user.id:
        raise err(404, "NOT_FOUND", "Hold not found.")
    occ = db.scalar(select(m.EventOccurrence).where(
        m.EventOccurrence.id == hold.occurrence_id).with_for_update())
    changed = reconcile_expired(db, occ)
    db.commit()
    if changed:
        publish_inventory(occ.id, _delta(occ, changed, _ga_state(db, occ)))
    db.refresh(hold)
    return hold_out(db, hold)


def release_hold(db: Session, user, hold_id) -> dict:
    hold = db.get(m.Hold, hold_id)
    if hold is None or hold.user_id != user.id:
        raise err(404, "NOT_FOUND", "Hold not found.")
    occ = db.scalar(select(m.EventOccurrence).where(
        m.EventOccurrence.id == hold.occurrence_id).with_for_update())
    changed = reconcile_expired(db, occ)
    db.flush()
    db.refresh(hold)
    if hold.state == "CONSUMED":
        db.rollback()
        raise err(409, "HOLD_CONSUMED", "A consumed hold cannot be released.")
    if hold.state in {"ACTIVE", "PAYMENT_PENDING"}:
        locked = db.scalar(select(m.Hold).where(m.Hold.id == hold.id).with_for_update())
        changed += _release_inventory(db, locked)
        locked.state = "RELEASED"
        occ.inventory_version += 1
        _outbox(db, "hold.released", hold.id, {"hold_id": str(hold.id),
                                               "occurrence_id": str(occ.id)})
        hold = locked
    db.flush()
    result = hold_out(db, hold)
    delta = _delta(occ, changed, _ga_state(db, occ)) if changed else None
    db.commit()
    if delta:
        publish_inventory(occ.id, delta)
    return result


def order_out(db: Session, order: m.Order) -> dict:
    items = db.scalars(select(m.OrderItem).where(m.OrderItem.order_id == order.id)).all()
    return {"id": str(order.id), "hold_id": str(order.hold_id),
            "occurrence_id": str(order.occurrence_id), "status": order.status,
            "booking_reference": order.booking_reference, "currency": order.currency,
            "quote": {"subtotal_minor": order.subtotal_minor, "fee_minor": order.fee_minor,
                      "tax_minor": order.tax_minor, "discount_minor": order.discount_minor,
                      "total_minor": order.total_minor},
            "contact_name": order.contact_name, "contact_email": order.contact_email,
            "created_at": order.created_at.isoformat() if order.created_at else None,
            "paid_at": order.paid_at.isoformat() if order.paid_at else None,
            "items": [{"ticket_type_id": str(i.ticket_type_id),
                       "seat_id": str(i.seat_id) if i.seat_id else None,
                       "quantity": i.quantity, "unit_price_minor": i.unit_price_minor,
                       "label": i.label_snapshot} for i in items]}


def create_order(db: Session, user, hold_id, contact_name=None, contact_email=None,
                 idempotency_key: str | None = None) -> dict:
    """One order per hold, reusing the immutable server quote. No payment yet."""
    payload = {"hold_id": str(hold_id)}
    request_hash = _hash(payload)
    hold = db.get(m.Hold, hold_id)
    if hold is None or hold.user_id != user.id:
        raise err(404, "NOT_FOUND", "Hold not found.")
    occ = db.scalar(select(m.EventOccurrence).where(
        m.EventOccurrence.id == hold.occurrence_id).with_for_update())
    rec = _idem_lookup(db, user, "create_order", idempotency_key, request_hash)
    if rec is not None and rec.response_body_redacted:
        order = db.get(m.Order, uuid.UUID(rec.response_body_redacted["order_id"]))
        db.rollback()
        return order_out(db, order)
    changed = reconcile_expired(db, occ)
    db.flush()
    db.refresh(hold)
    existing = db.scalar(select(m.Order).where(m.Order.hold_id == hold.id))
    if existing is not None:
        result = order_out(db, existing)
        db.commit()
        if changed:
            publish_inventory(occ.id, _delta(occ, changed, _ga_state(db, occ)))
        return result
    if hold.state not in {"ACTIVE", "PAYMENT_PENDING"}:
        db.rollback()
        raise err(409, "HOLD_NOT_ACTIVE", f"Hold is {hold.state}; order cannot be created.")
    order = m.Order(id=uuid.uuid4(), hold_id=hold.id, occurrence_id=occ.id, user_id=user.id,
                    status="PENDING", currency=hold.currency,
                    booking_reference=f"VNT-{secrets.token_hex(4).upper()}",
                    subtotal_minor=hold.subtotal_minor, fee_minor=hold.fee_minor,
                    tax_minor=hold.tax_minor, discount_minor=hold.discount_minor,
                    total_minor=hold.total_minor,
                    contact_name=contact_name, contact_email=contact_email)
    db.add(order)
    db.flush()
    for item in db.scalars(select(m.HoldItem).where(m.HoldItem.hold_id == hold.id)):
        tt = db.get(m.TicketType, item.ticket_type_id)
        label = tt.name if tt else "Ticket"
        if item.seat_id:
            seat = db.get(m.Seat, item.seat_id)
            if seat:
                label = f"{label} · Row {seat.row_label} Seat {seat.seat_label}"
        db.add(m.OrderItem(id=uuid.uuid4(), order_id=order.id, hold_id=hold.id,
                           occurrence_id=occ.id, hold_item_id=item.id,
                           ticket_type_id=item.ticket_type_id, seat_id=item.seat_id,
                           quantity=item.quantity, unit_price_minor=item.unit_price_minor,
                           label_snapshot=label))
    _outbox(db, "order.created", order.id, {"order_id": str(order.id),
                                            "occurrence_id": str(occ.id)})
    if idempotency_key:
        db.add(m.IdempotencyRecord(
            actor_id=user.id, operation="create_order", key=idempotency_key,
            request_hash=request_hash, response_status=201,
            response_body_redacted={"order_id": str(order.id)},
            expires_at=now() + timedelta(days=1)))
    db.flush()
    result = order_out(db, order)
    db.commit()
    if changed:
        publish_inventory(occ.id, _delta(occ, changed, _ga_state(db, occ)))
    return result


def sweep_expired(db: Session) -> int:
    """Worker sweep; same lock ordering as live requests."""
    occ_ids = db.scalars(select(m.Hold.occurrence_id).where(
        m.Hold.state.in_(["ACTIVE", "PAYMENT_PENDING"]),
        m.Hold.expires_at <= now()).distinct()).all()
    db.rollback()
    total = 0
    for occ_id in occ_ids:
        occ = db.scalar(select(m.EventOccurrence).where(
            m.EventOccurrence.id == occ_id).with_for_update())
        if occ is None:
            db.rollback()
            continue
        changed = reconcile_expired(db, occ)
        total += len(changed)
        delta = _delta(occ, changed, _ga_state(db, occ)) if changed else None
        db.commit()
        if delta:
            publish_inventory(occ.id, delta)
    return total
