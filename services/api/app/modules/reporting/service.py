"""5.7 organizer reporting + attendees + rules-based recommendations.

Definitions (documented contract):
- Every figure derives from scoped occurrence/order/refund/check-in
  records of ONE organization. Cross-organization access is denied (404).
- Money is integer minor units, grouped PER CURRENCY. Amounts in
  different currencies are never added together (no conversion policy).
- gross_minor: sum of order totals with paid_at set (paid, partially or
  fully refunded orders all count at their original total).
- refunded_minor: sum of SUCCEEDED refunds. net = gross - refunded.
- Date filters apply to order paid_at (gross/units) and refund
  updated_at (refunded). Inventory/attendance are current snapshots.
- Unknown metrics (conversion rate — no page-view data exists) are
  returned as null with an explicit ``unavailable`` list, never invented.
- Recommendations are deterministic rules (same category, upcoming),
  labelled ``basis: rules_based, ai: false`` — not AI.
"""
import csv
import io
import uuid
from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import models as m
from app.core.errors import ApiError
from app.modules.organizations import service as authz

READ = {"OWNER", "MANAGER", "STAFF"}


def _org_events(db, organization_id):
    return select(m.Event.id).where(m.Event.organization_id == organization_id)


def _scoped_occurrences(db, organization_id, event_id=None, occurrence_id=None):
    stmt = select(m.EventOccurrence).join(
        m.Event, m.Event.id == m.EventOccurrence.event_id).where(
        m.Event.organization_id == organization_id)
    if event_id:
        stmt = stmt.where(m.EventOccurrence.event_id == event_id)
    if occurrence_id:
        stmt = stmt.where(m.EventOccurrence.id == occurrence_id)
    return db.scalars(stmt).all()


def sales_report(db: Session, user, organization_id, *, date_from=None, date_to=None,
                 event_id=None, occurrence_id=None, currency=None) -> dict:
    authz.require_org_role(db, user, organization_id, READ)
    occs = _scoped_occurrences(db, organization_id, event_id, occurrence_id)
    occ_ids = [o.id for o in occs]
    currencies: dict[str, dict] = {}

    def bucket(cur: str) -> dict:
        return currencies.setdefault(cur, {
            "currency": cur, "gross_minor": 0, "refunded_minor": 0,
            "net_minor": 0, "orders": 0, "tickets_sold": 0,
            "sales_by_day": {}, "by_ticket_type": {}, "by_event": {}})

    if occ_ids:
        order_stmt = select(m.Order).where(
            m.Order.occurrence_id.in_(occ_ids), m.Order.paid_at.is_not(None))
        if date_from:
            order_stmt = order_stmt.where(m.Order.paid_at >= date_from)
        if date_to:
            order_stmt = order_stmt.where(m.Order.paid_at <= date_to)
        if currency:
            order_stmt = order_stmt.where(m.Order.currency == currency.upper())
        orders = db.scalars(order_stmt).all()
        event_titles = {e.id: e.title for e in db.scalars(select(m.Event).where(
            m.Event.organization_id == organization_id))}
        occ_event = {o.id: o.event_id for o in occs}
        items_by_order: dict = {}
        if orders:
            for item in db.scalars(select(m.OrderItem).where(
                    m.OrderItem.order_id.in_([o.id for o in orders]))):
                items_by_order.setdefault(item.order_id, []).append(item)
        type_names = {t.id: t.name for t in db.scalars(select(m.TicketType).where(
            m.TicketType.occurrence_id.in_(occ_ids)))} if occ_ids else {}
        for order in orders:
            b = bucket(order.currency)
            b["gross_minor"] += order.total_minor
            b["orders"] += 1
            day = order.paid_at.date().isoformat()
            d = b["sales_by_day"].setdefault(day, {"date": day, "revenue_minor": 0, "tickets": 0})
            d["revenue_minor"] += order.total_minor
            ev_id = occ_event.get(order.occurrence_id)
            ev = b["by_event"].setdefault(str(ev_id), {
                "event_id": str(ev_id), "title": event_titles.get(ev_id),
                "tickets": 0, "revenue_minor": 0, "refunded_minor": 0})
            ev["revenue_minor"] += order.total_minor
            for item in items_by_order.get(order.id, []):
                b["tickets_sold"] += item.quantity
                d["tickets"] += item.quantity
                ev["tickets"] += item.quantity
                name = type_names.get(item.ticket_type_id, "Ticket")
                tt = b["by_ticket_type"].setdefault(name, {
                    "name": name, "tickets": 0, "revenue_minor": 0})
                tt["tickets"] += item.quantity
                # Line revenue before order-level discount/fee/tax allocation.
                tt["revenue_minor"] += item.quantity * item.unit_price_minor

        refund_stmt = select(m.Refund, m.Order).join(
            m.Order, m.Order.id == m.Refund.order_id).where(
            m.Order.occurrence_id.in_(occ_ids), m.Refund.status == "SUCCEEDED")
        if date_from:
            refund_stmt = refund_stmt.where(m.Refund.updated_at >= date_from)
        if date_to:
            refund_stmt = refund_stmt.where(m.Refund.updated_at <= date_to)
        if currency:
            refund_stmt = refund_stmt.where(m.Refund.currency == currency.upper())
        for refund, order in db.execute(refund_stmt).all():
            b = bucket(refund.currency)
            b["refunded_minor"] += refund.amount_minor
            ev_id = occ_event.get(order.occurrence_id)
            ev = b["by_event"].setdefault(str(ev_id), {
                "event_id": str(ev_id), "title": event_titles.get(ev_id),
                "tickets": 0, "revenue_minor": 0, "refunded_minor": 0})
            ev["refunded_minor"] += refund.amount_minor

    for b in currencies.values():
        b["net_minor"] = b["gross_minor"] - b["refunded_minor"]
        b["sales_by_day"] = [b["sales_by_day"][k] for k in sorted(b["sales_by_day"])]
        b["by_ticket_type"] = sorted(b["by_ticket_type"].values(),
                                     key=lambda x: -x["revenue_minor"])
        b["by_event"] = sorted(b["by_event"].values(), key=lambda x: -x["revenue_minor"])

    # Attendance + inventory: current scoped snapshot (not date-filtered).
    attendance = {"checked_in": 0, "tickets_issued": 0, "revoked": 0}
    inventory = {"reserved": {}, "general_admission": []}
    if occ_ids:
        attendance["checked_in"] = db.scalar(select(func.count()).select_from(m.Checkin)
                                            .where(m.Checkin.occurrence_id.in_(occ_ids))) or 0
        for state, count in db.execute(
                select(m.Ticket.state, func.count()).where(
                    m.Ticket.occurrence_id.in_(occ_ids)).group_by(m.Ticket.state)).all():
            attendance["tickets_issued"] += count
            if state == "REVOKED":
                attendance["revoked"] = count
        for state, count in db.execute(
                select(m.EventSeatInventory.state, func.count()).where(
                    m.EventSeatInventory.occurrence_id.in_(occ_ids))
                .group_by(m.EventSeatInventory.state)).all():
            inventory["reserved"][state] = count
        for t in db.scalars(select(m.TicketType).where(
                m.TicketType.occurrence_id.in_(occ_ids),
                m.TicketType.kind == "GENERAL_ADMISSION")):
            inventory["general_admission"].append({
                "ticket_type_id": str(t.id), "name": t.name,
                "capacity": t.capacity, "held": t.held_quantity,
                "sold": t.sold_quantity,
                "available": (t.capacity or 0) - t.held_quantity - t.sold_quantity})

    return {
        "organization_id": str(organization_id),
        "currencies": currencies,  # per-currency; never summed across currencies
        "attendance": attendance,
        "inventory": inventory,
        "conversion_rate": None,
        "unavailable": ["conversion_rate (no page-view data is collected)"],
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }


def dashboard(db: Session, user, organization_id) -> dict:
    authz.require_org_role(db, user, organization_id, READ)
    report = sales_report(db, user, organization_id)
    states = dict(db.execute(
        select(m.Event.state, func.count()).where(
            m.Event.organization_id == organization_id).group_by(m.Event.state)).all())
    upcoming = db.scalars(
        select(m.EventOccurrence).join(m.Event, m.Event.id == m.EventOccurrence.event_id)
        .where(m.Event.organization_id == organization_id,
               m.EventOccurrence.status == "SCHEDULED",
               m.EventOccurrence.starts_at >= datetime.now(timezone.utc))
        .order_by(m.EventOccurrence.starts_at).limit(10)).all()
    titles = {e.id: e.title for e in db.scalars(select(m.Event).where(
        m.Event.organization_id == organization_id))}
    return {
        **report,
        "events_by_state": states,
        "active_events": states.get("PUBLISHED", 0),
        "upcoming_occurrences": [
            {"occurrence_id": str(o.id), "event_id": str(o.event_id),
             "event_title": titles.get(o.event_id),
             "starts_at": o.starts_at.isoformat(), "timezone": o.timezone,
             "currency": o.currency} for o in upcoming],
    }


# ------------------------------------------------------------------ attendees
def _attendee_rows(db, organization_id, *, q=None, event_id=None, occurrence_id=None,
                   state=None, checked_in=None):
    stmt = (select(m.Ticket, m.OrderItem, m.Order, m.EventOccurrence, m.Event,
                   m.User, m.Checkin)
            .join(m.OrderItem, m.OrderItem.id == m.Ticket.order_item_id)
            .join(m.Order, m.Order.id == m.OrderItem.order_id)
            .join(m.EventOccurrence, m.EventOccurrence.id == m.Ticket.occurrence_id)
            .join(m.Event, m.Event.id == m.EventOccurrence.event_id)
            .join(m.User, m.User.id == m.Order.user_id)
            .outerjoin(m.Checkin, m.Checkin.ticket_id == m.Ticket.id)
            .where(m.Event.organization_id == organization_id))
    if event_id:
        stmt = stmt.where(m.Event.id == event_id)
    if occurrence_id:
        stmt = stmt.where(m.Ticket.occurrence_id == occurrence_id)
    if state:
        stmt = stmt.where(m.Ticket.state == state)
    if checked_in is True:
        stmt = stmt.where(m.Checkin.id.is_not(None))
    elif checked_in is False:
        stmt = stmt.where(m.Checkin.id.is_(None))
    if q:
        like = f"%{q.lower()}%"
        stmt = stmt.where(
            func.lower(m.User.display_name).like(like)
            | func.lower(m.User.email).like(like)
            | func.lower(m.Order.booking_reference).like(like)
            | func.lower(m.OrderItem.label_snapshot).like(like))
    return stmt.order_by(m.Order.created_at, m.Ticket.ordinal)


def _attendee_out(row) -> dict:
    ticket, item, order, occ, event, buyer, checkin = row
    return {
        "ticket_id": str(ticket.id), "order_id": str(order.id),
        "booking_reference": order.booking_reference,
        "attendee_name": order.contact_name or buyer.display_name,
        "attendee_email": order.contact_email or buyer.email,
        "occurrence_id": str(occ.id), "event_id": str(event.id),
        "event_title": event.title, "label": item.label_snapshot,
        "ticket_state": ticket.state, "order_status": order.status,
        "checked_in_at": checkin.checked_in_at.isoformat() if checkin else None,
        "purchased_at": order.paid_at.isoformat() if order.paid_at else None,
        "amount_minor": item.unit_price_minor, "currency": order.currency,
    }


def list_attendees(db: Session, user, organization_id, *, q=None, event_id=None,
                   occurrence_id=None, state=None, checked_in=None,
                   limit=50, offset=0) -> dict:
    authz.require_org_role(db, user, organization_id, READ)
    stmt = _attendee_rows(db, organization_id, q=q, event_id=event_id,
                          occurrence_id=occurrence_id, state=state,
                          checked_in=checked_in)
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.execute(stmt.limit(limit).offset(offset)).all()
    return {"items": [_attendee_out(r) for r in rows], "total": total,
            "limit": limit, "offset": offset}


def _csv_safe(value) -> str:
    """Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)."""
    text = "" if value is None else str(value)
    if text[:1] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + text
    return text


CSV_FIELDS = ["ticket_id", "booking_reference", "attendee_name", "attendee_email",
              "event_title", "label", "ticket_state", "order_status",
              "checked_in_at", "purchased_at", "amount_minor", "currency"]


def attendees_csv(db: Session, user, organization_id, *, q=None, event_id=None,
                  occurrence_id=None, state=None, checked_in=None) -> str:
    authz.require_org_role(db, user, organization_id, READ)
    stmt = _attendee_rows(db, organization_id, q=q, event_id=event_id,
                          occurrence_id=occurrence_id, state=state,
                          checked_in=checked_in)
    rows = db.execute(stmt.limit(10000)).all()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(CSV_FIELDS)  # minimal fields; never credentials
    for row in rows:
        out = _attendee_out(row)
        writer.writerow([_csv_safe(out[f]) for f in CSV_FIELDS])
    return buf.getvalue()


# ------------------------------------------------------------- recommendations
def recommendations(db: Session, *, event_slug: str | None = None, limit: int = 6) -> dict:
    """Deterministic rules only: same category first, then soonest upcoming
    published events. Explicitly labelled not AI."""
    now = datetime.now(timezone.utc)
    base = None
    if event_slug:
        base = db.scalar(select(m.Event).where(m.Event.slug == event_slug,
                                               m.Event.state == "PUBLISHED"))
        if base is None:
            raise ApiError(404, "NOT_FOUND", "Event not found.")
    stmt = (select(m.Event, func.min(m.EventOccurrence.starts_at).label("next_start"))
            .join(m.EventOccurrence, m.EventOccurrence.event_id == m.Event.id)
            .where(m.Event.state == "PUBLISHED",
                   m.EventOccurrence.status == "SCHEDULED",
                   m.EventOccurrence.starts_at >= now)
            .group_by(m.Event.id))
    if base is not None:
        stmt = stmt.where(m.Event.id != base.id)
    rows = db.execute(stmt).all()
    scored = []
    for event, next_start in rows:
        reasons = []
        score = 0
        if base is not None and event.category_id == base.category_id:
            score += 2
            reasons.append("same_category")
        if base is not None and event.organization_id == base.organization_id:
            score += 1
            reasons.append("same_organizer")
        reasons.append("upcoming")
        scored.append((-score, next_start, event, reasons))
    scored.sort(key=lambda x: (x[0], x[1]))
    from app.modules.catalog.router import event_out
    return {
        "basis": "rules_based", "ai": False,
        "items": [{"event": event_out(db, event), "reasons": reasons}
                  for _, _, event, reasons in scored[:limit]],
    }
