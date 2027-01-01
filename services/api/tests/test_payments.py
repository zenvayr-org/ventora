"""5.5 payment tests: test-double provider only (no genuine provider exists)."""
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select

from app import models as m
from app.core.config import get_settings
from app.core.errors import ApiError
from app.modules.booking import service as booking
from app.modules.payments import service as pay
from app.modules.payments.provider import TestDoubleProvider
from app.seed import seed, uid
from tests.helpers import headers, make_user
from tests.test_booking import seat_id, setup_sale

AHL = uid("occ-after-hours-live")
GA_OCC = uid("occ-the-comedy-room")


def provider():
    return TestDoubleProvider(get_settings().payment_webhook_secret)


def make_order(db, user, seats=(("C", 5), ("C", 6)), key=None):
    hold = booking.create_hold(db, user, AHL, [seat_id(r, n) for r, n in seats],
                               [], None, key or f"h-{uuid.uuid4()}")
    return booking.create_order(db, user, uuid.UUID(hold["id"]))


def checkout(db, user, order, prov=None):
    return pay.create_checkout(db, user, uuid.UUID(order["id"]), provider=prov or provider())


def send(db, prov, event_type, data, event_id=None):
    raw, sig = prov.make_event(event_type, data, event_id=event_id)
    return pay.handle_webhook(db, prov.name, raw, sig, provider=prov)


def pay_data(db, order, amount=None, currency=None):
    attempt = db.scalar(select(m.PaymentAttempt).where(
        m.PaymentAttempt.order_id == uuid.UUID(order["id"]))
        .order_by(m.PaymentAttempt.created_at.desc()))
    return {"provider_payment_id": attempt.provider_payment_id,
            "order_id": order["id"],
            "amount_minor": attempt.amount_minor if amount is None else amount,
            "currency": attempt.currency if currency is None else currency}


def tickets(db, order):
    items = db.scalars(select(m.OrderItem).where(
        m.OrderItem.order_id == uuid.UUID(order["id"]))).all()
    return db.scalars(select(m.Ticket).where(
        m.Ticket.order_item_id.in_([i.id for i in items]))).all()


def test_checkout_reuse_allowlist_and_success_fulfillment(client, db):
    setup_sale(db)
    user = make_user(db, "pay@example.com"); db.commit()
    order = make_order(db, user)
    prov = provider()
    with pytest.raises(ApiError) as exc:
        pay.create_checkout(db, user, uuid.UUID(order["id"]),
                            return_url="https://evil.example.com/x", provider=prov)
    assert exc.value.code == "RETURN_URL_NOT_ALLOWED"
    out = checkout(db, user, order, prov)
    assert "/checkout/pay/" in out["hosted_checkout_url"] and ".invalid" not in out["hosted_checkout_url"]
    assert out["test_mode"] is True and out["attempt"]["amount_minor"] == 12000
    again = checkout(db, user, order, prov)  # one payable attempt reused
    assert again["attempt"]["id"] == out["attempt"]["id"]
    # browser redirect alone proves nothing: still unpaid, no tickets
    assert pay.get_order(db, user, uuid.UUID(order["id"]))["status"] == "PAYMENT_PENDING"
    assert tickets(db, order) == []
    res = send(db, prov, "payment.succeeded", pay_data(db, order))
    assert res == {"received": True, "duplicate": False,
                   "processing_state": "PROCESSED", "order_status": "PAID"}
    assert len(tickets(db, order)) == 2
    assert {t.ordinal for t in tickets(db, order)} == {1}
    states = {r.seat_id: r.state for r in db.scalars(select(m.EventSeatInventory).where(
        m.EventSeatInventory.occurrence_id == AHL))}
    assert states[seat_id("C", 5)] == states[seat_id("C", 6)] == "SOLD"
    receipt = pay.get_receipt(db, user, uuid.UUID(order["id"]))
    assert receipt["amount_minor"] == 12000 and receipt["currency"] == "USD"
    # replayed webhook (same event id) + out-of-order failure: no change
    raw, sig = prov.make_event("payment.succeeded", pay_data(db, order), event_id="evt-1")
    assert pay.handle_webhook(db, prov.name, raw, sig, provider=prov)["duplicate"] is False
    assert pay.handle_webhook(db, prov.name, raw, sig, provider=prov)["duplicate"] is True
    send(db, prov, "payment.failed", pay_data(db, order))
    assert pay.get_order(db, user, uuid.UUID(order["id"]))["status"] == "PAID"
    assert len(tickets(db, order)) == 2  # no duplicate fulfillment


def test_failure_then_retry_and_wrong_amount_signature_currency(client, db):
    setup_sale(db)
    user = make_user(db, "fail@example.com"); db.commit()
    order = make_order(db, user, seats=(("D", 5),))
    prov = provider()
    checkout(db, user, order, prov)
    # bad signature rejected, nothing persisted as processed
    raw, _ = prov.make_event("payment.succeeded", pay_data(db, order))
    with pytest.raises(ApiError) as exc:
        pay.handle_webhook(db, prov.name, raw, "deadbeef", provider=prov)
    assert exc.value.code == "WEBHOOK_SIGNATURE_INVALID"
    # wrong amount -> review, no tickets, order not paid
    res = send(db, prov, "payment.succeeded", pay_data(db, order, amount=1))
    assert res["processing_state"] == "REVIEW" and tickets(db, order) == []
    # wrong currency -> review
    res = send(db, prov, "payment.succeeded", pay_data(db, order, currency="EUR"))
    assert res["processing_state"] == "REVIEW" and tickets(db, order) == []
    # failure returns order to PENDING; retry creates a new attempt and succeeds
    send(db, prov, "payment.failed", pay_data(db, order))
    assert pay.get_order(db, user, uuid.UUID(order["id"]))["status"] == "PENDING"
    out = checkout(db, user, order, prov)
    assert out["attempt"]["status"] == "PENDING"
    send(db, prov, "payment.succeeded", pay_data(db, order))
    assert pay.get_order(db, user, uuid.UUID(order["id"]))["status"] == "PAID"
    assert len(tickets(db, order)) == 1


def test_provider_timeout_unknown_outcome_goes_to_review(client, db):
    setup_sale(db)
    user = make_user(db, "timeout@example.com"); db.commit()
    order = make_order(db, user, seats=(("D", 6),))
    with pytest.raises(ApiError) as exc:
        checkout(db, user, order, TestDoubleProvider(
            get_settings().payment_webhook_secret, mode="timeout"))
    assert exc.value.code == "PAYMENT_PROVIDER_UNAVAILABLE"
    attempt = db.scalar(select(m.PaymentAttempt).where(
        m.PaymentAttempt.order_id == uuid.UUID(order["id"])))
    assert attempt.status == "REVIEW"  # durable, unknown outcome, not fake success
    assert db.scalar(select(m.PaymentReview).where(
        m.PaymentReview.reason == "provider_timeout_unknown_outcome")) is not None
    assert tickets(db, order) == []


def test_late_payment_after_release_never_steals_inventory(client, db):
    setup_sale(db)
    user = make_user(db, "late@example.com")
    other = make_user(db, "late2@example.com"); db.commit()
    order = make_order(db, user, seats=(("E", 5),))
    prov = provider()
    checkout(db, user, order, prov)
    booking.release_hold(db, user, uuid.UUID(order["hold_id"]))
    # seat reallocated to someone else
    hold2 = booking.create_hold(db, other, AHL, [seat_id("E", 5)], [], None, "late-2")
    res = send(db, prov, "payment.succeeded", pay_data(db, order))
    assert res["processing_state"] == "REVIEW" and res["order_status"] == "REFUND_PENDING"
    assert tickets(db, order) == []  # no ticket issued
    row = db.scalar(select(m.EventSeatInventory).where(
        m.EventSeatInventory.occurrence_id == AHL,
        m.EventSeatInventory.seat_id == seat_id("E", 5)))
    assert row.state == "HELD" and str(row.hold_id) == hold2["id"]  # not stolen
    refund = db.scalar(select(m.Refund).where(
        m.Refund.order_id == uuid.UUID(order["id"])))
    assert refund is not None and refund.status == "REQUESTED"
    assert refund.amount_minor == 6000


def test_duplicate_successful_payment_goes_to_review(client, db):
    setup_sale(db)
    user = make_user(db, "dup@example.com"); db.commit()
    order = make_order(db, user, seats=(("E", 6),))
    prov = provider()
    checkout(db, user, order, prov)
    send(db, prov, "payment.succeeded", pay_data(db, order))
    assert len(tickets(db, order)) == 1
    # a second, distinct successful payment for the same order
    attempt2 = m.PaymentAttempt(
        id=uuid.uuid4(), order_id=uuid.UUID(order["id"]), provider=prov.name,
        provider_payment_id="td_pay_duplicate", provider_idempotency_key="dup-2",
        currency="USD", amount_minor=6000, status="PENDING")
    db.add(attempt2); db.commit()
    prov.payments["td_pay_duplicate"] = {"status": "PENDING"}
    res = send(db, prov, "payment.succeeded",
               {"provider_payment_id": "td_pay_duplicate", "order_id": order["id"],
                "amount_minor": 6000, "currency": "USD"})
    assert res["processing_state"] == "REVIEW"
    assert db.scalar(select(m.PaymentReview).where(
        m.PaymentReview.reason == "duplicate_successful_payment")) is not None
    assert len(tickets(db, order)) == 1


def test_free_order_policy_and_ga_fulfillment(client, db):
    setup_sale(db)
    user = make_user(db, "free@example.com")
    db.add(m.PromoCode(id=uuid.uuid4(), occurrence_id=AHL, code="FREE100",
                       discount_kind="PERCENT_BPS", value=10000, max_redemptions=1))
    db.commit()
    hold = booking.create_hold(db, user, AHL, [seat_id("F", 5)], [], "FREE100", "free-1")
    assert hold["quote"]["total_minor"] == 0
    order = booking.create_order(db, user, uuid.UUID(hold["id"]))
    out = checkout(db, user, order)
    assert out["free_order"] is True and out["attempt"] is None  # no fake charge
    assert out["order"]["status"] == "PAID" and len(tickets(db, order)) == 1
    # GA paid fulfillment moves held -> sold counters
    ga_type = db.scalar(select(m.TicketType).where(
        m.TicketType.occurrence_id == GA_OCC, m.TicketType.name == "General admission"))
    hold = booking.create_hold(db, user, GA_OCC, [],
                               [{"ticket_type_id": ga_type.id, "quantity": 3}], None, "ga-1")
    order = booking.create_order(db, user, uuid.UUID(hold["id"]))
    prov = provider()
    checkout(db, user, order, prov)
    send(db, prov, "payment.succeeded", pay_data(db, order))
    db.refresh(ga_type)
    assert ga_type.held_quantity == 0 and ga_type.sold_quantity == 3
    ga_tickets = tickets(db, order)
    assert len(ga_tickets) == 3 and {t.ordinal for t in ga_tickets} == {1, 2, 3}


def _paid_order(db, user, prov, seats=(("C", 5), ("C", 6))):
    order = make_order(db, user, seats=seats)
    checkout(db, user, order, prov)
    send(db, prov, "payment.succeeded", pay_data(db, order))
    return order


def test_refund_flow_replay_over_refund_and_inventory_release(client, db):
    setup_sale(db)
    user = make_user(db, "refund@example.com")
    admin = make_user(db, "admin@example.com", admin=True); db.commit()
    prov = provider()
    order = _paid_order(db, user, prov)
    # non-admin cannot decide
    refund = pay.request_refund(db, user, uuid.UUID(order["id"]), idempotency_key="r1")
    assert refund["amount_minor"] == 12000 and refund["status"] == "REQUESTED"
    replay = pay.request_refund(db, user, uuid.UUID(order["id"]), idempotency_key="r1")
    assert replay["id"] == refund["id"]  # idempotent
    with pytest.raises(ApiError):
        pay.decide_refund(db, user, uuid.UUID(refund["id"]), approve=True, provider=prov)
    # second refund request while pending: blocked (tickets blocked / over-refund)
    with pytest.raises(ApiError):
        pay.request_refund(db, user, uuid.UUID(order["id"]))
    decided = pay.decide_refund(db, admin, uuid.UUID(refund["id"]), approve=True,
                                provider=prov)
    assert decided["status"] == "PROCESSING"
    # tickets blocked, not yet revoked, order not yet refunded
    assert all(t.checkin_blocked and t.state == "VALID" for t in tickets(db, order))
    row = db.get(m.Refund, uuid.UUID(refund["id"]))
    data = {"provider_refund_id": row.provider_refund_id, "amount_minor": 12000,
            "currency": "USD"}
    res = send(db, prov, "refund.succeeded", data, event_id="ref-evt-1")
    assert res["order_status"] == "REFUNDED"
    assert all(t.state == "REVOKED" for t in tickets(db, order))
    states = {r.seat_id: r.state for r in db.scalars(select(m.EventSeatInventory).where(
        m.EventSeatInventory.occurrence_id == AHL))}
    assert states[seat_id("C", 5)] == "AVAILABLE"  # released on confirmed refund
    # refund webhook replay is safe
    raw, sig = prov.make_event("refund.succeeded", data, event_id="ref-evt-1")
    assert pay.handle_webhook(db, prov.name, raw, sig, provider=prov)["duplicate"] is True
    send(db, prov, "refund.failed", data)  # out-of-order failure ignored
    assert pay.get_order(db, user, uuid.UUID(order["id"]))["status"] == "REFUNDED"
    # receipt remains immutable
    assert pay.get_receipt(db, user, uuid.UUID(order["id"]))["amount_minor"] == 12000


def test_partial_refund_reject_and_used_ticket_block(client, db):
    setup_sale(db)
    user = make_user(db, "partial@example.com")
    admin = make_user(db, "admin2@example.com", admin=True); db.commit()
    prov = provider()
    order = _paid_order(db, user, prov, seats=(("G", 5), ("G", 6)))
    one = tickets(db, order)[0]
    refund = pay.request_refund(db, user, uuid.UUID(order["id"]),
                                ticket_ids=[one.id])
    assert refund["amount_minor"] == 6000
    rejected = pay.decide_refund(db, admin, uuid.UUID(refund["id"]), approve=False,
                                 provider=prov)
    assert rejected["status"] == "REJECTED"
    db.refresh(one)
    assert one.checkin_blocked is False and one.state == "VALID"
    assert pay.get_order(db, user, uuid.UUID(order["id"]))["status"] == "PAID"
    # used ticket cannot be refunded (check-in/refund race guard)
    one.state = "USED"; db.commit()
    with pytest.raises(ApiError) as exc:
        pay.request_refund(db, user, uuid.UUID(order["id"]), ticket_ids=[one.id])
    assert exc.value.code == "TICKET_NOT_REFUNDABLE"


def test_reconciliation_and_review_queue(client, db):
    setup_sale(db)
    user = make_user(db, "recon@example.com")
    admin = make_user(db, "admin3@example.com", admin=True); db.commit()
    prov = provider()
    order = make_order(db, user, seats=(("H", 5),))
    checkout(db, user, order, prov)
    # provider knows it succeeded but webhook was lost
    attempt = db.scalar(select(m.PaymentAttempt).where(
        m.PaymentAttempt.order_id == uuid.UUID(order["id"])))
    prov.payments[attempt.provider_payment_id]["status"] = "SUCCEEDED"
    out = pay.reconcile(db, admin, provider=prov)
    assert out["resolved"] == 1
    assert pay.get_order(db, user, uuid.UUID(order["id"]))["status"] == "PAID"
    assert len(tickets(db, order)) == 1
    # review queue is admin-only and resolvable
    send(db, prov, "payment.succeeded",
         {"provider_payment_id": "td_pay_unknown", "order_id": order["id"],
          "amount_minor": 1, "currency": "USD"})
    queue = pay.list_reviews(db, admin)
    assert any(r["reason"] == "webhook_unknown_payment" for r in queue)
    with pytest.raises(ApiError):
        pay.list_reviews(db, user)
    assert pay.resolve_review(db, admin, uuid.UUID(queue[0]["id"]))["status"] == "RESOLVED"


def test_http_checkout_webhook_roundtrip(client, db):
    setup_sale(db)
    user = make_user(db, "http@example.com"); db.commit()
    h = headers(user)
    hold = client.post("/api/v1/holds", headers=h, json={
        "occurrence_id": str(AHL), "seat_ids": [str(seat_id("C", 7))]}).json()
    order = client.post("/api/v1/orders", headers=h, json={"hold_id": hold["id"]}).json()
    r = client.post(f"/api/v1/orders/{order['id']}/checkout", headers=h, json={})
    assert r.status_code == 200, r.text
    assert r.json()["test_mode"] is True
    attempt = db.scalar(select(m.PaymentAttempt).where(
        m.PaymentAttempt.order_id == uuid.UUID(order["id"])))
    prov = TestDoubleProvider(get_settings().payment_webhook_secret)
    raw, sig = prov.make_event("payment.succeeded", {
        "provider_payment_id": attempt.provider_payment_id, "order_id": order["id"],
        "amount_minor": attempt.amount_minor, "currency": "USD"})
    r = client.post("/api/v1/payments/webhooks/test_double", content=raw,
                    headers={"X-Ventora-Signature": sig,
                             "Content-Type": "application/json"})
    assert r.status_code == 200 and r.json()["order_status"] == "PAID"
    r = client.get(f"/api/v1/orders/{order['id']}", headers=h)
    assert r.json()["status"] == "PAID"
    # other user cannot read the order
    other = make_user(db, "http2@example.com"); db.commit()
    assert client.get(f"/api/v1/orders/{order['id']}",
                      headers=headers(other)).status_code == 404


def test_internal_confirm_pays_idempotently_and_checks_ownership(client, db):
    setup_sale(db)
    user = make_user(db, "confirm@example.com"); db.commit()
    other = make_user(db, "confirm-other@example.com"); db.commit()
    order = make_order(db, user, seats=(("E", 5), ("E", 6)))
    prov = provider()
    out = checkout(db, user, order, prov)
    attempt_id = uuid.UUID(out["attempt"]["id"])
    assert out["hosted_checkout_url"].endswith(f"/checkout/pay/{attempt_id}")
    with pytest.raises(ApiError) as exc:
        pay.confirm_payment(db, other, attempt_id, provider=prov)
    assert exc.value.status == 404
    result = pay.confirm_payment(db, user, attempt_id, provider=prov)
    assert result["order"]["status"] == "PAID"
    assert len(tickets(db, order)) == 2
    again = pay.confirm_payment(db, user, attempt_id, provider=prov)
    assert again["order"]["status"] == "PAID"
    assert len(tickets(db, order)) == 2  # idempotent, no duplicate tickets
