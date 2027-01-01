"""5.6 ticket/check-in tests. Tickets only from 5.5 fulfillment."""
import io
import threading
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import pytest
from PIL import Image
from sqlalchemy import select
from sqlalchemy.orm import sessionmaker

from app import models as m
from app.core.errors import ApiError
from app.modules.payments import service as pay
from app.modules.ticketing import service as tick
from app.seed import uid
from tests.helpers import headers, make_user
from tests.test_booking import setup_sale
from tests.test_payments import _paid_order, provider, tickets

AHL = uid("occ-after-hours-live")
AHL2 = uid("occ-after-hours-live-2")


def make_staff(db, email="staff@example.com", occurrence_id=AHL):
    staff = make_user(db, email)
    db.add(m.StaffAssignment(occurrence_id=occurrence_id, user_id=staff.id,
                             role="CHECKIN"))
    db.commit()
    return staff


def open_checkin_window(db, occurrence_id=AHL):
    occ = db.get(m.EventOccurrence, occurrence_id)
    occ.starts_at = datetime.now(timezone.utc) + timedelta(hours=1)
    occ.ends_at = occ.starts_at + timedelta(hours=3)
    occ.sales_close_at = occ.starts_at
    db.commit()
    return occ


def paid_tickets(db, user, prov=None):
    prov = prov or provider()
    order = _paid_order(db, user, prov)
    return order, tickets(db, order)


def test_ownership_credential_no_pii_rotation_qr_pdf(client, db):
    setup_sale(db)
    user = make_user(db, "owner@example.com")
    other = make_user(db, "stranger@example.com"); db.commit()
    order, tix = paid_tickets(db, user)
    assert len(tix) == 2
    mine = tick.list_tickets(db, user)
    assert len(mine) == 2 and all(t["test_mode"] for t in mine)
    assert tick.list_tickets(db, other) == []
    with pytest.raises(ApiError):
        tick.get_ticket(db, other, tix[0].id)
    cred = tick.get_credential(db, user, tix[0].id)["credential"]
    assert "owner@example.com" not in cred and user.display_name not in cred
    assert cred.startswith("v1.k1.")
    # QR is a real, decodable QR carrying exactly the credential
    png = tick.qr_png(db, user, tix[0].id)
    import zxingcpp
    decoded = [r.text for r in zxingcpp.read_barcodes(Image.open(io.BytesIO(png)))]
    assert decoded == [cred]
    pdf = tick.ticket_pdf(db, user, tix[0].id)
    assert pdf.startswith(b"%PDF") and b"VENTORA TICKET" in pdf and b"SANDBOX" not in pdf
    # rotation invalidates the old credential
    rotated = tick.rotate_credential(db, user, tix[0].id)["credential"]
    assert rotated != cred
    assert tick.verify_credential(db, cred) is None
    assert tick.verify_credential(db, rotated).id == tix[0].id
    # tamper invalid
    assert tick.verify_credential(db, rotated[:-2] + "00") is None
    # HTTP: no-store on credential, ownership enforced
    h = headers(user)
    r = client.get(f"/api/v1/tickets/{tix[0].id}/credential", headers=h)
    assert r.status_code == 200 and r.headers["cache-control"] == "no-store"
    assert client.get(f"/api/v1/tickets/{tix[0].id}/qr.png",
                      headers=headers(other)).status_code == 404
    r = client.get(f"/api/v1/tickets/{tix[0].id}/pdf", headers=h)
    assert r.status_code == 200 and r.content.startswith(b"%PDF")
    # Browser <img> QR request: session cookie only, no CSRF header possible.
    from app.core.security import token_digest
    db.add(m.SessionRow(id=uuid.uuid4(), user_id=user.id,
                        refresh_token_hash=token_digest("qr-cookie-token"),
                        expires_at=datetime.now(timezone.utc) + timedelta(days=1)))
    db.commit()
    client.cookies.set("ventora_session", "qr-cookie-token")
    r = client.get(f"/api/v1/tickets/{tix[0].id}/qr.png")
    assert r.status_code == 200 and r.headers["content-type"] == "image/png"
    assert r.content.startswith(b"\x89PNG")


def test_checkin_outcomes_and_idempotency(client, db):
    setup_sale(db)
    user = make_user(db, "guest@example.com"); db.commit()
    staff = make_staff(db)
    order, tix = paid_tickets(db, user)
    cred = tick.get_credential(db, user, tix[0].id)["credential"]
    # not yet valid: occurrence is in 2027, window opens 4h before
    out = tick.check_in(db, staff, AHL, cred, "scan-early")
    assert out["outcome"] == "NOT_YET_VALID"
    open_checkin_window(db)
    out = tick.check_in(db, staff, AHL, cred, "scan-1")
    assert out["outcome"] == "ACCEPTED" and out["replayed"] is False
    # same key replays the same outcome (lost response), different key: already used
    replay = tick.check_in(db, staff, AHL, cred, "scan-1")
    assert replay["outcome"] == "ACCEPTED" and replay["replayed"] is True
    assert tick.check_in(db, staff, AHL, cred, "scan-2")["outcome"] == "ALREADY_USED"
    assert len(db.scalars(select(m.Checkin)).all()) == 1  # exactly one accepted record
    # wrong event: staff assigned to AHL2 scanning an AHL ticket there
    staff2 = make_staff(db, "staff2@example.com", AHL2)
    cred2 = tick.get_credential(db, user, tix[1].id)["credential"]
    assert tick.check_in(db, staff2, AHL2, cred2)["outcome"] == "WRONG_EVENT"
    # tampered / garbage credential
    assert tick.check_in(db, staff, AHL, cred2[:-2] + "ff")["outcome"] == "INVALID"
    assert tick.check_in(db, staff, AHL, "not-a-credential")["outcome"] == "INVALID"
    # wrong role: customer without staff assignment is forbidden, no info leaked
    with pytest.raises(ApiError) as exc:
        tick.check_in(db, user, AHL, cred2)
    assert exc.value.status == 403
    # revoked ticket
    tix[1].state = "REVOKED"; db.commit()
    assert tick.check_in(db, staff, AHL, cred2)["outcome"] == "REVOKED"


def test_refunded_and_refund_pending_tickets_cannot_check_in(client, db):
    setup_sale(db)
    user = make_user(db, "refunded@example.com")
    admin = make_user(db, "tadmin@example.com", admin=True); db.commit()
    staff = make_staff(db)
    open_checkin_window(db)
    prov = provider()
    order, tix = paid_tickets(db, user, prov)
    cred = tick.get_credential(db, user, tix[0].id)["credential"]
    refund = pay.request_refund(db, user, uuid.UUID(order["id"]),
                                ticket_ids=[tix[0].id])
    # refund-pending block policy
    assert tick.check_in(db, staff, AHL, cred)["outcome"] == "REVOKED"
    pay.decide_refund(db, admin, uuid.UUID(refund["id"]), approve=True, provider=prov)
    row = db.get(m.Refund, uuid.UUID(refund["id"]))
    raw, sig = prov.make_event("refund.succeeded", {
        "provider_refund_id": row.provider_refund_id, "amount_minor": 6000,
        "currency": "USD"})
    pay.handle_webhook(db, prov.name, raw, sig, provider=prov)
    db.refresh(tix[0])
    assert tix[0].state == "REVOKED"
    assert tick.check_in(db, staff, AHL, cred)["outcome"] == "REVOKED"
    # the other ticket still checks in
    cred2 = tick.get_credential(db, user, tix[1].id)["credential"]
    assert tick.check_in(db, staff, AHL, cred2)["outcome"] == "ACCEPTED"


def test_concurrent_scans_exactly_one_accepted(client, db, engine):
    setup_sale(db)
    user = make_user(db, "race@example.com"); db.commit()
    staff = make_staff(db)
    open_checkin_window(db)
    order, tix = paid_tickets(db, user)
    cred = tick.get_credential(db, user, tix[0].id)["credential"]
    Session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    barrier = threading.Barrier(8)

    def scan(i):
        session = Session()
        try:
            barrier.wait(timeout=10)
            return tick.check_in(session, staff, AHL, cred, f"race-{i}")["outcome"]
        finally:
            session.close()

    with ThreadPoolExecutor(max_workers=8) as pool:
        outcomes = list(pool.map(scan, range(8)))
    assert outcomes.count("ACCEPTED") == 1
    assert outcomes.count("ALREADY_USED") == 7
    assert len(db.scalars(select(m.Checkin)).all()) == 1


def test_attendee_and_staff_apis_scoped(client, db):
    setup_sale(db)
    user = make_user(db, "att@example.com")
    stranger = make_user(db, "att2@example.com"); db.commit()
    staff = make_staff(db)
    open_checkin_window(db)
    order, tix = paid_tickets(db, user)
    cred = tick.get_credential(db, user, tix[0].id)["credential"]
    tick.check_in(db, staff, AHL, cred, "att-1")
    mine = tick.staff_occurrences(db, staff)
    assert len(mine) == 1 and mine[0]["occurrence_id"] == str(AHL)
    attendees = tick.attendees(db, staff, AHL)
    assert len(attendees) == 2
    assert all("email" not in a and "credential" not in a for a in attendees)
    assert sum(1 for a in attendees if a["checked_in_at"]) == 1
    assert len(tick.checkins(db, staff, AHL)) == 1
    with pytest.raises(ApiError):
        tick.attendees(db, stranger, AHL)
    with pytest.raises(ApiError):
        tick.checkins(db, stranger, AHL)
    # HTTP check-in roundtrip
    h = headers(staff)
    cred2 = tick.get_credential(db, user, tix[1].id)["credential"]
    r = client.post("/api/v1/check-ins", headers={**h, "Idempotency-Key": "http-1"},
                    json={"occurrence_id": str(AHL), "credential": cred2})
    assert r.status_code == 200 and r.json()["outcome"] == "ACCEPTED"
    r = client.post("/api/v1/check-ins", headers={**h, "Idempotency-Key": "http-1"},
                    json={"occurrence_id": str(AHL), "credential": cred2})
    assert r.json()["outcome"] == "ACCEPTED" and r.json()["replayed"] is True
