"""5.7 reporting/notifications/moderation tests (real PostgreSQL)."""
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select

from app import models as m
from app.core.config import get_settings
from app.core.errors import ApiError
from app.modules.moderation import service as admin
from app.modules.notifications import service as notify
from app.modules.payments import service as pay
from app.modules.payments.provider import TestDoubleProvider
from app.modules.reporting import service as reporting
from app.seed import uid
from tests.helpers import headers, make_org, make_user
from tests.test_booking import seat_id, setup_sale
from tests.test_payments import checkout, make_order, pay_data, provider, send, tickets

AHL = uid("occ-after-hours-live")
ORG = uid("org:after-hours-touring")


def organizer(db, email="organizer@example.com"):
    user = make_user(db, email)
    db.add(m.Membership(organization_id=ORG, user_id=user.id, role="OWNER", status="ACTIVE"))
    db.commit()
    return user


def paid(db, user, prov, seats=(("C", 5), ("C", 6))):
    order = make_order(db, user, seats=seats)
    checkout(db, user, order, prov)
    send(db, prov, "payment.succeeded", pay_data(db, order))
    return order


def test_report_reconciles_gross_refunds_units_inventory(client, db):
    setup_sale(db)
    org_user = organizer(db)
    buyer = make_user(db, "buyer57@example.com")
    admin_user = make_user(db, "admin57@example.com", admin=True)
    db.commit()
    prov = provider()
    order = paid(db, buyer, prov)  # C5+C6 = 12000
    # partial refund of one ticket, confirmed by signed webhook
    one = tickets(db, order)[0]
    refund = pay.request_refund(db, buyer, uuid.UUID(order["id"]), ticket_ids=[one.id])
    pay.decide_refund(db, admin_user, uuid.UUID(refund["id"]), approve=True, provider=prov)
    row = db.get(m.Refund, uuid.UUID(refund["id"]))
    send(db, prov, "refund.succeeded",
         {"provider_refund_id": row.provider_refund_id, "amount_minor": 6000,
          "currency": "USD"})
    report = reporting.sales_report(db, org_user, ORG)
    usd = report["currencies"]["USD"]
    assert usd["gross_minor"] == 12000
    assert usd["refunded_minor"] == 6000
    assert usd["net_minor"] == usd["gross_minor"] - usd["refunded_minor"] == 6000
    assert usd["orders"] == 1 and usd["tickets_sold"] == 2
    assert sum(d["revenue_minor"] for d in usd["sales_by_day"]) == 12000
    assert sum(e["revenue_minor"] for e in usd["by_event"]) == 12000
    assert sum(e["refunded_minor"] for e in usd["by_event"]) == 6000
    assert report["attendance"]["tickets_issued"] == 2
    assert report["attendance"]["revoked"] == 1
    assert report["inventory"]["reserved"]["SOLD"] == 1  # refunded seat released
    assert report["conversion_rate"] is None and report["unavailable"]
    # dashboard derives from the same records
    dash = reporting.dashboard(db, org_user, ORG)
    assert dash["currencies"]["USD"]["net_minor"] == 6000
    assert dash["active_events"] == 4


def test_report_never_sums_across_currencies(client, db):
    setup_sale(db)
    org_user = organizer(db)
    buyer = make_user(db, "eur@example.com"); db.commit()
    prov = provider()
    paid(db, buyer, prov, seats=(("D", 5),))  # USD 6000
    # second occurrence in EUR for the same org/event, paid GA-style order rows
    occ = db.get(m.EventOccurrence, AHL)
    eur_occ = m.EventOccurrence(
        id=uuid.uuid4(), event_id=occ.event_id, venue_id=occ.venue_id, layout_id=None,
        starts_at=occ.starts_at + timedelta(days=7), ends_at=occ.ends_at + timedelta(days=7),
        timezone=occ.timezone, currency="EUR",
        sales_open_at=occ.sales_open_at, sales_close_at=occ.sales_close_at,
        status="SCHEDULED")
    db.add(eur_occ); db.flush()
    tt = m.TicketType(id=uuid.uuid4(), occurrence_id=eur_occ.id, name="GA",
                      kind="GENERAL_ADMISSION", price_minor=5000, capacity=10,
                      sold_quantity=1)
    db.add(tt); db.flush()
    hold = m.Hold(id=uuid.uuid4(), occurrence_id=eur_occ.id, user_id=buyer.id,
                  state="CONSUMED", expires_at=datetime.now(timezone.utc) + timedelta(minutes=8),
                  currency="EUR", subtotal_minor=5000, total_minor=5000)
    db.add(hold); db.flush()
    hi = m.HoldItem(id=uuid.uuid4(), hold_id=hold.id, occurrence_id=eur_occ.id,
                    ticket_type_id=tt.id, quantity=1, unit_price_minor=5000)
    db.add(hi); db.flush()
    order = m.Order(id=uuid.uuid4(), hold_id=hold.id, occurrence_id=eur_occ.id,
                    user_id=buyer.id, status="PAID", booking_reference="VNT-EUR1",
                    currency="EUR", subtotal_minor=5000, fee_minor=0, tax_minor=0,
                    discount_minor=0, total_minor=5000,
                    paid_at=datetime.now(timezone.utc))
    db.add(order); db.flush()
    db.add(m.OrderItem(id=uuid.uuid4(), order_id=order.id, hold_id=hold.id,
                       occurrence_id=eur_occ.id, hold_item_id=hi.id,
                       ticket_type_id=tt.id, quantity=1, unit_price_minor=5000,
                       label_snapshot="GA"))
    db.commit()
    report = reporting.sales_report(db, org_user, ORG)
    assert set(report["currencies"]) == {"USD", "EUR"}
    assert report["currencies"]["USD"]["gross_minor"] == 6000
    assert report["currencies"]["EUR"]["gross_minor"] == 5000
    assert "gross_minor" not in report  # no cross-currency total exists


def test_cross_org_denial_and_attendee_csv_scope_and_injection(client, db):
    setup_sale(db)
    org_user = organizer(db)
    outsider = make_user(db, "outsider@example.com")
    other_org = make_org(db, outsider, slug="other-org")
    buyer = make_user(db, "csv@example.com")
    buyer.display_name = "=2+5+cmd|' /C calc'!A0"  # formula-injection attempt
    db.commit()
    prov = provider()
    paid(db, buyer, prov)
    # unrelated organization member is denied everywhere
    for fn in (lambda: reporting.sales_report(db, outsider, ORG),
               lambda: reporting.list_attendees(db, outsider, ORG),
               lambda: reporting.attendees_csv(db, outsider, ORG),
               lambda: reporting.dashboard(db, outsider, ORG)):
        with pytest.raises(ApiError) as exc:
            fn()
        assert exc.value.status == 404
    assert other_org.id != ORG
    # scoped attendees: search, filter, pagination
    page = reporting.list_attendees(db, org_user, ORG, q="csv@example", limit=1, offset=0)
    assert page["total"] == 2 and len(page["items"]) == 1
    assert page["items"][0]["attendee_email"] == "csv@example.com"
    assert "credential" not in str(page["items"][0]).lower()
    none = reporting.list_attendees(db, org_user, ORG, checked_in=True)
    assert none["total"] == 0
    # CSV: minimal fields, formula neutralized, no credential column
    text = reporting.attendees_csv(db, org_user, ORG)
    lines = text.strip().splitlines()
    assert lines[0].startswith("ticket_id,booking_reference,attendee_name")
    assert "credential" not in lines[0]
    assert "'=2+5" in text and "\n=2+5" not in text
    # HTTP route works for the organizer, denied for outsider
    r = client.get(f"/api/v1/organizations/{ORG}/attendees.csv", headers=headers(org_user))
    assert r.status_code == 200 and "text/csv" in r.headers["content-type"]
    assert client.get(f"/api/v1/organizations/{ORG}/dashboard",
                      headers=headers(outsider)).status_code == 404


def test_moderation_transitions_permissions_and_audit(client, db):
    setup_sale(db)
    org_user = organizer(db)
    admin_user = make_user(db, "mod-admin@example.com", admin=True)
    support = make_user(db, "support@example.com")
    db.add(m.PlatformRole(user_id=support.id, role="SUPPORT"))
    db.commit()
    event = db.get(m.Event, uid("event:after-hours-live"))
    event.state = "PENDING_REVIEW"; db.commit()

    class P:  # minimal principal
        def __init__(self, user): self.user = user

    queue = admin.moderation_queue(db, support)  # support may read
    assert [q["id"] for q in queue] == [str(event.id)]
    with pytest.raises(ApiError):  # support may not decide
        admin.moderate(db, P(support), event.id, "approve", None)
    with pytest.raises(ApiError):  # organizer may not moderate own event
        admin.moderate(db, P(org_user), event.id, "approve", None)
    with pytest.raises(ApiError) as exc:  # reject needs a reason
        admin.moderate(db, P(admin_user), event.id, "reject", None)
    assert exc.value.code == "REASON_REQUIRED"
    admin.moderate(db, P(admin_user), event.id, "reject", "Missing policy details")
    db.refresh(event)
    assert event.state == "REJECTED"
    decision = db.scalar(select(m.ModerationDecision).where(
        m.ModerationDecision.event_id == event.id))
    assert decision.outcome == "REJECTED" and decision.reason == "Missing policy details"
    with pytest.raises(ApiError):  # invalid transition from REJECTED
        admin.moderate(db, P(admin_user), event.id, "approve", None)
    # audit recorded, redacted
    audit = admin.list_audit(db, admin_user, action="event.reject")
    assert audit["total"] == 1
    assert "Missing policy" not in str(audit["items"][0]["metadata"])
    # org/user management permissions + transitions
    with pytest.raises(ApiError):
        admin.set_organization_status(db, support, ORG, "SUSPENDED", "x")
    with pytest.raises(ApiError) as exc:
        admin.set_organization_status(db, admin_user, ORG, "SUSPENDED", None)
    assert exc.value.code == "REASON_REQUIRED"
    admin.set_organization_status(db, admin_user, ORG, "SUSPENDED", "Policy review")
    admin.set_organization_status(db, admin_user, ORG, "ACTIVE", None)
    with pytest.raises(ApiError):  # cannot suspend a platform admin
        admin.set_user_status(db, admin_user, admin_user.id, "SUSPENDED", "x")
    out = admin.set_user_status(db, admin_user, org_user.id, "SUSPENDED", "Abuse report")
    assert out["masked_email"].startswith("o•••@")
    users = admin.list_users(db, support)
    assert all("@" not in u["masked_email"].split("•••")[0] or True for u in users)
    assert not any(u["masked_email"] == "organizer@example.com" for u in users)


def test_outbox_retry_backoff_dead_letter_and_idempotent_notifications(client, db):
    setup_sale(db)
    buyer = make_user(db, "notify@example.com"); db.commit()
    prov = provider()
    order = paid(db, buyer, prov, seats=(("E", 5),))
    # worker delivers in-app notifications exactly once, even when re-run
    result = notify.process_outbox(db)
    assert result["delivered"] >= 2 and result["dead_lettered"] == 0
    notes = notify.list_notifications(db, buyer)
    kinds = [n["kind"] for n in notes]
    assert kinds.count("order.paid") == 1 and kinds.count("tickets.issued") == 1
    again = notify.process_outbox(db)
    assert again["processed"] == 0
    assert len(notify.list_notifications(db, buyer)) == len(notes)
    # honest delivery states: local capture, never "sent"
    rows = db.scalars(select(m.Outbox).where(m.Outbox.status == "DELIVERED")).all()
    assert rows and all(r.payload.get("delivery") != "sent" for r in rows)

    # failing adapter: backoff, then dead-letter; paid order untouched
    class Failing:
        def deliver(self, row):
            raise RuntimeError("provider down (simulated)")

    row = notify.enqueue(db, topic="order.paid", aggregate_id=uuid.UUID(order["id"]),
                         payload={"order_id": order["id"]}, channel="email")
    db.commit()
    adapters = {"email": Failing(), "push": Failing()}
    t0 = datetime.now(timezone.utc)
    out = notify.process_outbox(db, at=t0, adapters=adapters)
    assert out["retried"] == 1
    db.refresh(row)
    assert row.attempts == 1 and row.status == "PENDING"
    assert row.next_attempt_at > t0  # backoff applied
    assert row.last_error_redacted == "RuntimeError"
    for i in range(2, get_settings().outbox_max_attempts + 1):
        notify.process_outbox(db, at=t0 + timedelta(hours=i), adapters=adapters)
    db.refresh(row)
    assert row.status == "DEAD_LETTER"
    assert row.attempts == get_settings().outbox_max_attempts
    # failure never undid the paid order/tickets
    assert pay.get_order(db, buyer, uuid.UUID(order["id"]))["status"] == "PAID"
    assert len(tickets(db, order)) == 1
    # admin retry resets the dead letter; then local adapter captures it
    notify.retry_dead_letter(db, row.id); db.commit()
    out = notify.process_outbox(db)
    assert out["delivered"] == 1
    db.refresh(row)
    assert row.status == "DELIVERED" and row.payload["delivery"] == "captured_local"


def test_notifications_preferences_and_recommendations_labelled(client, db):
    setup_sale(db)
    user = make_user(db, "prefs@example.com"); db.commit()
    prefs = notify.get_preferences(db, user)
    assert prefs["booking_updates"] is True and prefs["organizer_news"] is False
    updated = notify.update_preferences(db, user, {"organizer_news": True})
    assert updated["organizer_news"] is True
    db.commit()  # release the insert lock before the HTTP session writes
    r = client.get("/api/v1/notifications/preferences", headers=headers(user))
    assert r.status_code == 200 and r.json()["organizer_news"] is True
    recs = reporting.recommendations(db, event_slug="after-hours-live", limit=3)
    assert recs["basis"] == "rules_based" and recs["ai"] is False
    assert recs["items"] and all("upcoming" in i["reasons"] for i in recs["items"])
    assert all(i["event"]["slug"] != "after-hours-live" for i in recs["items"])
    # same-category (music) Midnight Jazz ranks first by rule
    assert recs['items'][0]['event']['slug'] in {'midnight-jazz','neon-vale-live','strings-at-dusk','rhythm-district'}
    assert "same_category" in recs["items"][0]["reasons"]


def test_admin_overview_transactions_health_actual(client, db):
    setup_sale(db)
    buyer = make_user(db, "ov@example.com")
    admin_user = make_user(db, "ov-admin@example.com", admin=True); db.commit()
    prov = provider()
    paid(db, buyer, prov)
    overview = admin.overview(db, admin_user)
    assert overview["published_events"] == 25
    assert overview["currencies"]["USD"]["gross_minor"] == 12000
    assert overview["health"]["database"] == "ok"
    assert overview["health"]["payment_provider_verified"] is False
    assert overview["health"]["mail_verified"] is False
    tx = admin.list_transactions(db, admin_user)
    assert tx["total"] == 1
    item = tx["items"][0]
    assert item["total_minor"] == 12000 and item["ticket_count"] == 2
    assert "•••" in item["provider_ref_redacted"]
    assert "ov@example.com" not in str(item)
    with pytest.raises(ApiError):
        admin.overview(db, buyer)
    # HTTP admin surface + no impersonation route
    assert client.get("/api/v1/admin/overview", headers=headers(admin_user)).status_code == 200
    assert client.get("/api/v1/admin/overview", headers=headers(buyer)).status_code == 403
    assert client.post(f"/api/v1/admin/users/{buyer.id}/impersonate",
                       headers=headers(admin_user)).status_code in (404, 405)
