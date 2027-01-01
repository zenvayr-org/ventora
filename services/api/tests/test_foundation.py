import pytest
from alembic import command
from sqlalchemy import inspect, select, text
from sqlalchemy.exc import IntegrityError

from app import models as m
from app.seed import seed, uid
from tests.conftest import alembic_cfg


def test_migration_from_scratch_and_downgrade(pg_url, engine):
    tables = set(inspect(engine).get_table_names())
    assert len(tables - {"alembic_version"}) == 39  # 33 drafted + auth_tokens + invitations + payment_reviews + receipts + checkin_attempts + notification_preferences
    command.downgrade(alembic_cfg(pg_url), "base")
    assert set(inspect(engine).get_table_names()) <= {"alembic_version"}
    command.upgrade(alembic_cfg(pg_url), "head")
    assert "event_occurrences" in inspect(engine).get_table_names()


def test_health_and_readiness(client):
    r = client.get("/api/v1/health")
    assert r.status_code == 200 and r.json() == {"status": "ok"}
    assert r.headers.get("x-request-id")
    r = client.get("/api/v1/readiness")
    assert r.status_code == 200
    assert r.json()["checks"] == {"database": "ok", "redis": "not_configured"}


def test_openapi_generated(client):
    spec = client.get("/api/v1/openapi.json").json()
    assert "/api/v1/health" in spec["paths"]


def test_error_envelope(client):
    r = client.get("/api/v1/nope")
    assert r.status_code == 404
    body = r.json()
    assert body["code"] == "NOT_FOUND" and body["request_id"]


def test_seed_canonical_catalog(db):
    counts = seed(db)
    db.commit()
    assert counts == {"categories": 5, "organizations": 5, "venues": 7, "events": 25, "occurrences": 26, "demo_users": 1}
    occ = db.get(m.EventOccurrence, uid("occ-after-hours-live"))
    assert occ.starts_at.isoformat() == "2027-02-21T04:00:00+00:00"  # 20 Feb 8pm PT
    tiers = {t.name: t.price_minor for t in db.scalars(
        select(m.TicketType).where(m.TicketType.occurrence_id == occ.id))}
    assert tiers == {"Standard": 6000, "VIP": 12000}
    inv = db.scalars(select(m.EventSeatInventory).where(
        m.EventSeatInventory.occurrence_id == occ.id)).all()
    assert len(inv) == 160  # A-H x 20
    assert sum(1 for i in inv if i.state == "BLOCKED") == 2
    seats = db.scalars(select(m.Seat).where(m.Seat.layout_id == occ.layout_id)).all()
    c5 = next(s for s in seats if s.row_label == "C" and s.seat_label == "5")
    assert c5 is not None
    # idempotent re-seed
    seed(db)
    db.commit()
    assert len(db.scalars(select(m.Event)).all()) == 25
    # exactly one verified demo customer seeded; no orders
    users = db.scalars(select(m.User)).all()
    assert len(users) == 1
    assert users[0].email == "demo@ventora.example.com"
    assert users[0].status == "ACTIVE" and users[0].verified_at is not None
    assert users[0].password_hash and "VentoraDemo2027!" not in users[0].password_hash
    assert db.scalars(select(m.Order)).all() == []


def test_ga_capacity_constraint(db):
    seed(db)
    db.commit()
    ga = db.scalar(select(m.TicketType).where(m.TicketType.kind == "GENERAL_ADMISSION"))
    ga.held_quantity = ga.capacity + 1
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()


def test_money_and_state_constraints(db):
    seed(db)
    db.commit()
    occ = db.get(m.EventOccurrence, uid("occ-after-hours-live"))
    user = m.User(email="a@example.com", display_name="A", status="ACTIVE")
    db.add(user)
    db.flush()
    bad = m.Hold(occurrence_id=occ.id, user_id=user.id, currency="USD",
                 expires_at=occ.starts_at, subtotal_minor=6000, total_minor=9999)
    db.add(bad)
    with pytest.raises(IntegrityError):
        db.commit()
    db.rollback()
    with pytest.raises(IntegrityError):
        db.execute(text("INSERT INTO users (id,email,display_name,status) "
                        "VALUES (gen_random_uuid(),'b@example.com','B','BOGUS')"))
        db.commit()
    db.rollback()
