"""5.4 booking tests: real PostgreSQL, independent connections for concurrency."""
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

from app import models as m
from app.core.errors import ApiError
from app.modules.booking import service
from app.seed import seed, uid
from tests.helpers import headers, make_user

AHL = uid("occ-after-hours-live")
GA_OCC = uid("occ-the-comedy-room")  # GA 180 / front row 40


def setup_sale(db):
    seed(db)
    for occ in db.scalars(select(m.EventOccurrence)):
        occ.sales_open_at = datetime.now(timezone.utc) - timedelta(days=1)
    db.commit()


def seat_id(row, n):
    return uid(f"layout-rivermere-v1:seat:{row}{n}")


def test_snapshot_and_hold_quote_order_release(client, db):
    setup_sale(db)
    user = make_user(db, "buyer@example.com"); db.commit()
    h = headers(user)
    snap = client.get(f"/api/v1/occurrences/{AHL}/inventory").json()
    assert snap["version"] == 0 and len(snap["seats"]) == 160 and snap["server_time"]
    assert not any("user" in str(s) or "hold_id" in s for s in snap["seats"])
    r = client.post("/api/v1/holds", headers={**h, "Idempotency-Key": "k1"}, json={
        "occurrence_id": str(AHL), "seat_ids": [str(seat_id("C", 5)), str(seat_id("C", 6))]})
    assert r.status_code == 201, r.text
    hold = r.json()
    assert hold["quote"]["total_minor"] == 12000 and hold["currency"] == "USD"  # C5+C6 $120
    # idempotent replay returns same hold; different request conflicts
    replay = client.post("/api/v1/holds", headers={**h, "Idempotency-Key": "k1"}, json={
        "occurrence_id": str(AHL), "seat_ids": [str(seat_id("C", 5)), str(seat_id("C", 6))]})
    assert replay.json()["id"] == hold["id"]
    conflict = client.post("/api/v1/holds", headers={**h, "Idempotency-Key": "k1"}, json={
        "occurrence_id": str(AHL), "seat_ids": [str(seat_id("C", 7))]})
    assert conflict.status_code == 409
    # conflict seat, all-or-nothing
    other = make_user(db, "other@example.com"); db.commit()
    clash = client.post("/api/v1/holds", headers=headers(other), json={
        "occurrence_id": str(AHL), "seat_ids": [str(seat_id("C", 5)), str(seat_id("C", 8))]})
    assert clash.status_code == 409 and clash.json()["code"] == "SEAT_UNAVAILABLE"
    snap2 = client.get(f"/api/v1/occurrences/{AHL}/inventory").json()
    states = {s["seat_id"]: s["state"] for s in snap2["seats"]}
    assert states[str(seat_id("C", 8))] == "AVAILABLE"  # rolled back
    assert snap2["version"] > snap["version"]
    # order create/reuse
    o1 = client.post("/api/v1/orders", headers=h, json={"hold_id": hold["id"]})
    o2 = client.post("/api/v1/orders", headers=h, json={"hold_id": hold["id"]})
    assert o1.status_code == 201 and o1.json()["id"] == o2.json()["id"]
    assert o1.json()["quote"]["total_minor"] == 12000 and o1.json()["status"] == "PENDING"
    assert len(o1.json()["items"]) == 2
    # release idempotent, frees seats
    rel = client.post(f"/api/v1/holds/{hold['id']}/release", headers=h)
    assert rel.json()["state"] == "RELEASED"
    assert client.post(f"/api/v1/holds/{hold['id']}/release", headers=h).json()["state"] == "RELEASED"
    states = {s["seat_id"]: s["state"] for s in
              client.get(f"/api/v1/occurrences/{AHL}/inventory").json()["seats"]}
    assert states[str(seat_id("C", 5))] == "AVAILABLE"
    # other user cannot read hold
    assert client.get(f"/api/v1/holds/{hold['id']}", headers=headers(other)).status_code == 404


def test_ga_hold_and_promo(client, db):
    setup_sale(db)
    user = make_user(db, "ga@example.com")
    db.add(m.PromoCode(id=uuid.uuid4(), occurrence_id=GA_OCC, code="TEN",
                       discount_kind="PERCENT_BPS", value=1000, max_redemptions=1))
    db.commit()
    ga_type = db.scalar(select(m.TicketType).where(
        m.TicketType.occurrence_id == GA_OCC, m.TicketType.name == "General admission"))
    r = client.post("/api/v1/holds", headers=headers(user), json={
        "occurrence_id": str(GA_OCC),
        "ga_items": [{"ticket_type_id": str(ga_type.id), "quantity": 2}],
        "promo_code": "ten"})
    assert r.status_code == 201, r.text
    assert r.json()["quote"] == {"subtotal_minor": 5800, "fee_minor": 0, "tax_minor": 0,
                                 "discount_minor": 580, "total_minor": 5220}
    snap = client.get(f"/api/v1/occurrences/{GA_OCC}/inventory").json()
    avail = {g["ticket_type_id"]: g["available"] for g in snap["ga"]}
    assert avail[str(ga_type.id)] == 178


def _concurrent(engine, fn, n):
    Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    barrier = threading.Barrier(n)

    def run(i):
        session = Session()
        try:
            barrier.wait(timeout=10)
            return ("ok", fn(session, i))
        except ApiError as e:
            session.rollback()
            return ("err", e.code)
        finally:
            session.close()

    with ThreadPoolExecutor(max_workers=n) as pool:
        return list(pool.map(run, range(n)))


def test_concurrent_same_seat_exactly_one_wins(client, db, engine):
    setup_sale(db)
    users = [make_user(db, f"racer{i}@example.com") for i in range(8)]
    db.commit()
    results = _concurrent(engine, lambda s, i: service.create_hold(
        s, users[i], AHL, [seat_id("D", 5)], [], None, f"race-{i}"), 8)
    oks = [r for r in results if r[0] == "ok"]
    errs = [r for r in results if r[0] == "err"]
    assert len(oks) == 1 and len(errs) == 7
    assert all(code == "SEAT_UNAVAILABLE" for _, code in errs)
    held = db.scalars(select(m.EventSeatInventory).where(
        m.EventSeatInventory.occurrence_id == AHL,
        m.EventSeatInventory.state == "HELD")).all()
    assert len(held) == 1


def test_concurrent_ga_no_oversell(client, db, engine):
    setup_sale(db)
    ga_type = db.scalar(select(m.TicketType).where(
        m.TicketType.occurrence_id == GA_OCC, m.TicketType.name == "Front row"))
    ga_type.capacity = 5
    users = [make_user(db, f"ga{i}@example.com") for i in range(10)]
    db.commit()
    results = _concurrent(engine, lambda s, i: service.create_hold(
        s, users[i], GA_OCC, [], [{"ticket_type_id": ga_type.id, "quantity": 1}],
        None, f"ga-{i}"), 10)
    assert sum(1 for r in results if r[0] == "ok") == 5
    db.refresh(ga_type)
    assert ga_type.held_quantity == 5 and ga_type.held_quantity + ga_type.sold_quantity <= 5


def test_concurrent_promo_limit_and_idempotency_race(client, db, engine):
    setup_sale(db)
    db.add(m.PromoCode(id=uuid.uuid4(), occurrence_id=AHL, code="ONE",
                       discount_kind="FIXED_MINOR", value=500, max_redemptions=1))
    users = [make_user(db, f"promo{i}@example.com") for i in range(6)]
    db.commit()
    results = _concurrent(engine, lambda s, i: service.create_hold(
        s, users[i], AHL, [seat_id("E", i + 1)], [], "ONE", f"promo-{i}"), 6)
    assert sum(1 for r in results if r[0] == "ok") == 1
    # same user+key+request racing: one hold, both get it
    user = make_user(db, "idem@example.com"); db.commit()
    results = _concurrent(engine, lambda s, i: service.create_hold(
        s, user, AHL, [seat_id("F", 5)], [], None, "same-key"), 4)
    ids = {r[1]["id"] for r in results if r[0] == "ok"}
    assert len(ids) == 1 and db.scalar(select(m.Hold).where(
        m.Hold.user_id == user.id)) is not None
    assert len(db.scalars(select(m.Hold).where(m.Hold.user_id == user.id)).all()) == 1


def test_expiry_reconcile_and_rereserve(client, db):
    setup_sale(db)
    user = make_user(db, "exp@example.com"); db.commit()
    hold = service.create_hold(db, user, AHL, [seat_id("G", 5)], [], None, "exp-1")
    row = db.get(m.Hold, uuid.UUID(hold["id"]))
    row.created_at = datetime.now(timezone.utc) - timedelta(minutes=10)
    row.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
    db.commit()
    # snapshot reconciles expiry; seat available again, hold EXPIRED
    snap = service.snapshot(db, AHL)
    states = {s["seat_id"]: s["state"] for s in snap["seats"]}
    assert states[str(seat_id("G", 5))] == "AVAILABLE"
    assert service.get_hold(db, user, row.id)["state"] == "EXPIRED"
    again = service.create_hold(db, user, AHL, [seat_id("G", 5)], [], None, "exp-2")
    assert again["state"] == "ACTIVE"
    # order on expired hold rejected
    row2 = db.get(m.Hold, uuid.UUID(again["id"]))
    row2.created_at = datetime.now(timezone.utc) - timedelta(minutes=10)
    row2.expires_at = datetime.now(timezone.utc) - timedelta(minutes=1)
    db.commit()
    with pytest.raises(ApiError) as exc:
        service.create_order(db, user, row2.id)
    assert exc.value.code == "HOLD_NOT_ACTIVE"


def test_websocket_snapshot_delta_resync(client, db):
    setup_sale(db)
    user = make_user(db, "ws@example.com"); db.commit()
    with client.websocket_connect(f"/api/v1/ws/occurrences/{AHL}/inventory") as ws:
        snap = ws.receive_json()
        assert snap["type"] == "inventory.snapshot" and len(snap["seats"]) == 160
        service.create_hold(db, user, AHL, [seat_id("C", 9)], [], None, "ws-1")
        delta = ws.receive_json()
        assert delta["type"] == "inventory.updated"
        assert delta["version"] > snap["version"]
        assert {"seat_id": str(seat_id("C", 9)), "state": "HELD"} in delta["seats"]
        ws.send_json({"type": "resync"})
        snap2 = ws.receive_json()
        assert snap2["type"] == "inventory.snapshot" and snap2["version"] == delta["version"]


def test_redis_outage_degrades_never_blocks(client, db, monkeypatch):
    setup_sale(db)
    user = make_user(db, "redis@example.com"); db.commit()
    from app.modules.booking import realtime

    class Broken:
        def publish(self, *a):
            raise ConnectionError("down")

    monkeypatch.setattr(realtime, "sync_redis", lambda: Broken())
    hold = service.create_hold(db, user, AHL, [seat_id("C", 10)], [], None, "redis-1")
    assert hold["state"] == "ACTIVE"  # DB authoritative; publish failure ignored
    # outbox still recorded for later delivery
    assert db.scalar(select(m.Outbox).where(m.Outbox.topic == "hold.created")) is not None
