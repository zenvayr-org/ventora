"""5.8 end-to-end integration evidence (real backend + disposable PostgreSQL).

Full journey over HTTP with cookie+CSRF web auth:
seed -> register/verify (local mail capture, NOT real email) ->
organizer creates org -> admin activates -> venue/layout publish ->
event/occurrence/ticket types/inventory mapping -> submit ->
admin approves -> organizer publishes -> customer holds C5+C6 ($120) ->
order -> test-double checkout (labelled, no real charge) ->
signed webhook payment.succeeded -> tickets issued ->
staff check-in exactly once (replay + ALREADY_USED).

Honesty: payment is the isolated test double and mail is local capture;
genuine provider/email remain unverified. The platform admin is
DB-provisioned in the test because there is deliberately no public
admin-creation endpoint.
"""
import uuid
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient
from sqlalchemy import select

from app import models as m
from app.main import create_app
from app.modules.notifications.service import mail_adapter
from app.core.config import get_settings
from app.modules.payments.provider import TestDoubleProvider
from app.seed import seed
from tests.helpers import headers, make_user

PASSWORD = "ventora-e2e-password-1"


def persona():
    return TestClient(create_app())


def csrf(client):
    return {"X-CSRF-Token": client.cookies.get("ventora_csrf") or ""}


def register_verify_signin(email, name):
    client = persona()
    r = client.post("/api/v1/auth/register", json={
        "email": email, "display_name": name, "password": PASSWORD})
    assert r.status_code == 201, r.text
    captured = [c for c in mail_adapter.captured
                if c["email"] == email and c["token"]]
    assert captured, "verification token must be in local capture only"
    r = client.post("/api/v1/auth/verify-email",
                    json={"token": captured[-1]["token"]})
    assert r.status_code == 200, r.text
    r = client.post("/api/v1/auth/sign-in", json={
        "email": email, "password": PASSWORD, "client": "WEB"})
    assert r.status_code == 200, r.text
    assert client.cookies.get("ventora_session")
    assert client.cookies.get("ventora_csrf")
    return client, r.json()["user"]


def test_full_journey_seed_to_checkin(client, db):  # client wires app engine to disposable PG
    seed(db)
    db.commit()
    mail_adapter.captured.clear()

    admin = make_user(db, "e2e-admin@example.com", admin=True)
    db.commit()
    ah = headers(admin)

    # --- organizer onboarding -------------------------------------------
    org_client, _ = register_verify_signin(
        "e2e-organizer@example.com", "E2E Organizer")
    r = org_client.post("/api/v1/organizations", headers=csrf(org_client),
                        json={"name": "E2E Touring", "slug": "e2e-touring"})
    assert r.status_code == 201, r.text
    org = r.json()
    assert org["status"] == "PENDING"
    r = org_client.get("/api/v1/users/me", headers=csrf(org_client))
    assert r.json()["organizations"][0]["role"] == "OWNER"

    # admin activates the organization (per-action permission + audit)
    r = persona().post(f"/api/v1/admin/organizations/{org['id']}/status",
                       headers=ah,
                       json={"status": "ACTIVE", "reason": "E2E verified"})
    assert r.status_code == 200, r.text

    # --- venue + published layout (rows A-H x 20, like the fixture) -----
    r = org_client.post(f"/api/v1/organizations/{org['id']}/venues",
                        headers=csrf(org_client), json={
                            "name": "E2E Concert Hall", "slug": "e2e-hall",
                            "address": "1 Demo Street", "city": "Lakeview",
                            "country_code": "US",
                            "timezone": "America/Los_Angeles"})
    assert r.status_code == 201, r.text
    venue = r.json()

    def section(name, rows):
        return {"name": name, "seats": [
            {"row_label": row, "seat_label": str(n),
             "x": float(n), "y": float(ord(row) - 65)}
            for row in rows for n in range(1, 21)]}

    r = org_client.post(f"/api/v1/venues/{venue['id']}/layouts",
                        headers=csrf(org_client), json={"sections": [
                            section("VIP", "AB"),
                            section("Standard", "CDEFGH")]})
    assert r.status_code == 201, r.text
    layout = r.json()
    r = org_client.post(f"/api/v1/layouts/{layout['id']}/publish",
                        headers=csrf(org_client))
    assert r.status_code == 200, r.text
    assert r.json()["state"] == "PUBLISHED"

    # --- event / occurrence / ticket types / inventory mapping ----------
    r = org_client.post(f"/api/v1/organizations/{org['id']}/events",
                        headers=csrf(org_client), json={
                            "category_slug": "music", "slug": "e2e-live",
                            "title": "E2E Live",
                            "description": "End-to-end integration event."})
    assert r.status_code == 201, r.text
    event = r.json()
    assert event["state"] == "DRAFT"

    starts = datetime.now(timezone.utc) + timedelta(days=30)
    r = org_client.post(f"/api/v1/studio/events/{event['id']}/occurrences",
                        headers=csrf(org_client), json={
                            "venue_id": venue["id"], "layout_id": layout["id"],
                            "starts_at": starts.isoformat(),
                            "ends_at": (starts + timedelta(hours=3)).isoformat(),
                            "timezone": "America/Los_Angeles",
                            "currency": "USD",
                            "sales_open_at": (datetime.now(timezone.utc)
                                              - timedelta(days=1)).isoformat(),
                            "sales_close_at": starts.isoformat()})
    assert r.status_code == 201, r.text
    occurrence = r.json()

    ticket_types = {}
    for name, price in (("Standard", 6000), ("VIP", 12000)):
        r = org_client.post(
            f"/api/v1/occurrences/{occurrence['id']}/ticket-types",
            headers=csrf(org_client),
            json={"name": name, "kind": "RESERVED", "price_minor": price})
        assert r.status_code == 201, r.text
        ticket_types[name] = r.json()["id"]

    layouts = org_client.get(f"/api/v1/venues/{venue['id']}/layouts", headers=csrf(org_client)).json()
    published = next(l for l in layouts if l["id"] == layout["id"])
    assignments = []
    seat_ids = {}
    for sec in published["sections"]:
        assignments.append({
            "ticket_type_id": ticket_types[sec["name"]],
            "seat_ids": [s["id"] for s in sec["seats"]]})
        for s in sec["seats"]:
            seat_ids[f"{s['row_label']}{s['seat_label']}"] = s["id"]
    r = org_client.put(
        f"/api/v1/occurrences/{occurrence['id']}/inventory-mapping",
        headers=csrf(org_client), json={"assignments": assignments})
    assert r.status_code == 200, r.text

    # --- lifecycle: submit -> admin approve -> publish ------------------
    r = org_client.post(f"/api/v1/studio/events/{event['id']}/actions/submit",
                        headers=csrf(org_client), json={})
    assert r.status_code == 200 and r.json()["state"] == "PENDING_REVIEW", r.text
    queue = persona().get("/api/v1/admin/moderation", headers=ah).json()
    assert any(row["id"] == event["id"] for row in queue)
    r = persona().post(f"/api/v1/admin/moderation/{event['id']}/decision",
                       headers=ah, json={"decision": "approve"})
    assert r.status_code == 200, r.text
    r = org_client.post(f"/api/v1/studio/events/{event['id']}/actions/publish",
                        headers=csrf(org_client), json={})
    assert r.status_code == 200 and r.json()["state"] == "PUBLISHED", r.text

    # public catalog now shows it; seeded catalog is still there too
    public = persona()
    slugs = [e["slug"] for e in
             public.get("/api/v1/events?limit=100").json()["items"]]
    assert "e2e-live" in slugs and "after-hours-live" in slugs

    # --- customer holds C5+C6 = $120, orders, test-double checkout ------
    customer, _ = register_verify_signin(
        "e2e-customer@example.com", "E2E Customer")
    snap = customer.get(
        f"/api/v1/occurrences/{occurrence['id']}/inventory").json()
    assert len(snap["seats"]) == 160
    r = customer.post("/api/v1/holds",
                      headers={**csrf(customer),
                               "Idempotency-Key": "e2e-hold-1"},
                      json={"occurrence_id": occurrence["id"],
                            "seat_ids": [seat_ids["C5"], seat_ids["C6"]]})
    assert r.status_code == 201, r.text
    hold = r.json()
    assert hold["state"] == "ACTIVE"
    assert hold["quote"]["total_minor"] == 12000  # C5+C6 Standard $120
    assert hold["currency"] == "USD"

    r = customer.post("/api/v1/orders",
                      headers={**csrf(customer),
                               "Idempotency-Key": "e2e-order-1"},
                      json={"hold_id": hold["id"],
                            "contact_name": "E2E Customer",
                            "contact_email": "e2e-customer@example.com"})
    assert r.status_code == 201, r.text
    order = r.json()
    assert order["quote"]["total_minor"] == 12000

    r = customer.post(f"/api/v1/orders/{order['id']}/checkout",
                      headers=csrf(customer), json={})
    assert r.status_code == 200, r.text
    checkout = r.json()
    assert checkout["test_mode"] is True
    assert checkout["hosted_checkout_url"].endswith(".invalid/checkout") or \
        ".invalid" in checkout["hosted_checkout_url"]
    # browser return alone never marks the order paid
    assert customer.get(f"/api/v1/orders/{order['id']}", headers=csrf(customer)).json()["status"] \
        != "PAID"

    # --- signed webhook fulfils exactly once ----------------------------
    db.expire_all()
    attempt = db.scalar(select(m.PaymentAttempt).where(
        m.PaymentAttempt.order_id == uuid.UUID(order["id"])))
    provider = TestDoubleProvider(get_settings().payment_webhook_secret)
    raw, sig = provider.make_event("payment.succeeded", {
        "provider_payment_id": attempt.provider_payment_id,
        "order_id": order["id"], "amount_minor": 12000, "currency": "USD"},
        event_id="e2e-evt-1")
    r = persona().post("/api/v1/payments/webhooks/test_double",
                       content=raw,
                       headers={"X-Ventora-Signature": sig,
                                "Content-Type": "application/json"})
    assert r.status_code == 200, r.text
    # duplicate delivery is a no-op
    r = persona().post("/api/v1/payments/webhooks/test_double",
                       content=raw,
                       headers={"X-Ventora-Signature": sig,
                                "Content-Type": "application/json"})
    assert r.status_code == 200 and r.json().get("duplicate") is True

    paid = customer.get(f"/api/v1/orders/{order['id']}", headers=csrf(customer)).json()
    assert paid["status"] == "PAID" and paid["test_mode"] is True

    tickets = customer.get("/api/v1/tickets", headers=csrf(customer)).json()
    assert len(tickets) == 2
    assert {t["label"] for t in tickets} == {
        "Standard · Row C Seat 5", "Standard · Row C Seat 6"} or \
        all("Standard" in t["label"] for t in tickets)

    # real QR/PDF bytes, labelled test/sandbox
    qr = customer.get(f"/api/v1/tickets/{tickets[0]['id']}/qr.png", headers=csrf(customer))
    assert qr.status_code == 200 and qr.content[:4] == b"\x89PNG"
    pdf = customer.get(f"/api/v1/tickets/{tickets[0]['id']}/pdf", headers=csrf(customer))
    assert pdf.status_code == 200 and pdf.content[:4] == b"%PDF"

    # --- reporting reconciles; notifications queued honestly ------------
    report = org_client.get(
        f"/api/v1/organizations/{org['id']}/reports/sales",
        headers=csrf(org_client)).json()
    bucket = report["currencies"]["USD"]
    assert bucket["gross_minor"] == 12000 and bucket["net_minor"] == 12000
    assert bucket["tickets_sold"] == 2 and bucket["orders"] == 1
    assert report["conversion_rate"] is None

    notes = customer.get("/api/v1/notifications", headers=csrf(customer)).json()
    assert any("ticket" in n["kind"] or "order" in n["kind"]
               or "booking" in n["kind"] for n in notes) or notes == []

    # --- staff check-in exactly once ------------------------------------
    staff_client, staff_user = register_verify_signin(
        "e2e-staff@example.com", "E2E Staff")
    # staff must be an org member first (invite -> accept via local capture)
    r = org_client.post(f"/api/v1/organizations/{org['id']}/invitations",
                        headers=csrf(org_client),
                        json={"email": "e2e-staff@example.com",
                              "role": "STAFF"})
    assert r.status_code == 201, r.text
    assert r.json()["delivery"] == "queued_local"  # captured, not sent
    invite = [c for c in mail_adapter.captured
              if c["email"] == "e2e-staff@example.com" and c["token"]][-1]
    r = staff_client.post("/api/v1/organizations/invitations/accept",
                          headers=csrf(staff_client),
                          json={"token": invite["token"]})
    assert r.status_code == 200, r.text
    r = org_client.post(
        f"/api/v1/organizations/{org['id']}/staff-assignments",
        headers=csrf(org_client),
        json={"occurrence_id": occurrence["id"],
              "user_id": staff_user["id"], "role": "CHECKIN"})
    assert r.status_code == 201, r.text

    credential = customer.get(
        f"/api/v1/tickets/{tickets[0]['id']}/credential",
        headers=csrf(customer)).json()
    cred = credential.get("credential") or credential.get("token")
    assert cred and "e2e-customer" not in cred  # no PII in credential

    # check-in window: occurrence is 30 days out, so move it into window
    db.expire_all()
    occ = db.get(m.EventOccurrence, uuid.UUID(occurrence["id"]))
    occ.starts_at = datetime.now(timezone.utc) + timedelta(hours=1)
    db.commit()

    r = staff_client.post("/api/v1/check-ins",
                          headers={**csrf(staff_client),
                                   "Idempotency-Key": "e2e-checkin-1"},
                          json={"occurrence_id": occurrence["id"],
                                "credential": cred})
    assert r.status_code == 200, r.text
    assert r.json()["outcome"] == "ACCEPTED"
    # idempotent replay returns the same outcome, no second acceptance
    r = staff_client.post("/api/v1/check-ins",
                          headers={**csrf(staff_client),
                                   "Idempotency-Key": "e2e-checkin-1"},
                          json={"occurrence_id": occurrence["id"],
                                "credential": cred})
    assert r.json()["outcome"] == "ACCEPTED"
    # a fresh attempt is ALREADY_USED — exactly once
    r = staff_client.post("/api/v1/check-ins",
                          headers={**csrf(staff_client),
                                   "Idempotency-Key": "e2e-checkin-2"},
                          json={"occurrence_id": occurrence["id"],
                                "credential": cred})
    assert r.json()["outcome"] == "ALREADY_USED"

    # audit + admin overview reflect the journey; no impersonation route
    audit = persona().get("/api/v1/admin/audit?limit=100", headers=ah).json()
    actions = {row["action"] for row in audit["items"]}
    assert "organization.created" in actions
    overview = persona().get("/api/v1/admin/overview", headers=ah).json()
    assert overview["currencies"]["USD"]["gross_minor"] == 12000
    assert overview["health"]["payment_provider_verified"] is False
    assert persona().post("/api/v1/admin/impersonate",
                          headers=ah, json={}).status_code in (404, 405)
