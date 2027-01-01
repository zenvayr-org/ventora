"""5.3 catalog/organizer tests against real embedded PostgreSQL."""
import uuid
from datetime import timedelta

from sqlalchemy import select

from app import models as m
from app.seed import seed, uid
from tests.helpers import future, headers, make_org, make_user


def seeded(client, db):
    seed(db); db.commit()


def test_public_catalog_visibility_and_filters(client, db):
    seeded(client, db)
    r = client.get("/api/v1/events")
    assert r.status_code == 200
    slugs = {i["slug"] for i in r.json()["items"]}
    assert "after-hours-live" in slugs and len(slugs) == 25
    for cat in ("music","sports","comedy","arts","conferences"):
        items = client.get("/api/v1/events", params={"category": cat, "limit": 100}).json()["items"]
        assert len(items) == 5, cat
        assert all(i["cover_url"] and i["cover_url"].startswith("/images/ventora/events/") for i in items)
    assert client.get("/api/v1/events", params={"category": "music"}).json()["items"]
    assert all(i["category"]["slug"] == "music" for i in
               client.get("/api/v1/events", params={"category": "music"}).json()["items"])
    assert client.get("/api/v1/events", params={"q": "jazz"}).json()["items"][0]["slug"] == "midnight-jazz"
    cheap = client.get("/api/v1/events", params={"max_price_minor": 3000}).json()["items"]
    assert {"the-comedy-room", "aurora-art-week", "modern-forms-exhibition", "heritage-makers-fair", "punchline-lab"} <= {i["slug"] for i in cheap}
    assert client.get("/api/v1/events", params={"city": "Northgate"}).json()["items"]
    assert client.get("/api/v1/events", params={"currency": "EUR"}).json()["items"] == []
    detail = client.get("/api/v1/events/after-hours-live").json()
    assert detail["next_occurrence"]["min_price_minor"] == 6000
    assert detail["next_occurrence"]["currency"] == "USD"
    assert len(detail["occurrences"]) == 2
    assert client.get("/api/v1/venues/rivermere-concert-hall").status_code == 200
    assert client.get("/api/v1/organizations/after-hours-touring/profile").status_code == 200
    assert len(client.get("/api/v1/categories").json()) == 5


def test_cursor_pagination(client, db):
    seeded(client, db)
    p1 = client.get("/api/v1/events", params={"limit": 2}).json()
    assert len(p1["items"]) == 2 and p1["next_cursor"]
    p2 = client.get("/api/v1/events", params={"limit": 2, "cursor": p1["next_cursor"]}).json()
    assert {i["slug"] for i in p1["items"]}.isdisjoint({i["slug"] for i in p2["items"]})
    assert client.get("/api/v1/events", params={"cursor": "bogus!!"}).status_code == 422


def _venue_layout(client, db, user, org):
    h = headers(user)
    v = client.post(f"/api/v1/organizations/{org.id}/venues", headers=h, json={
        "name": "Test Hall", "slug": f"hall-{uuid.uuid4().hex[:8]}", "address": "1 Way",
        "city": "Lakeview", "country_code": "US", "timezone": "America/Los_Angeles",
        "status": "ACTIVE"})
    assert v.status_code == 201, v.text
    seats = [{"row_label": r, "seat_label": str(n), "x": n, "y": i}
             for i, r in enumerate("AB") for n in range(1, 6)]
    layout = client.post(f"/api/v1/venues/{v.json()['id']}/layouts", headers=h,
                         json={"sections": [{"name": "Main", "seats": seats}]})
    assert layout.status_code == 201, layout.text
    return v.json(), layout.json()


def test_layout_validation_and_immutability(client, db):
    user = make_user(db, "owner@example.com"); org = make_org(db, user); db.commit()
    h = headers(user)
    venue, layout = _venue_layout(client, db, user, org)
    dup = client.post(f"/api/v1/venues/{venue['id']}/layouts", headers=h, json={"sections": [
        {"name": "S", "seats": [{"row_label": "A", "seat_label": "1", "x": 1, "y": 1},
                                {"row_label": "A", "seat_label": "1", "x": 2, "y": 1}]}]})
    assert dup.status_code == 422
    overlap = client.post(f"/api/v1/venues/{venue['id']}/layouts", headers=h, json={"sections": [
        {"name": "S", "seats": [{"row_label": "A", "seat_label": "1", "x": 1, "y": 1},
                                {"row_label": "A", "seat_label": "2", "x": 1, "y": 1}]}]})
    assert overlap.status_code == 422
    pub = client.post(f"/api/v1/layouts/{layout['id']}/publish", headers=h)
    assert pub.status_code == 200 and pub.json()["state"] == "PUBLISHED"
    edit = client.put(f"/api/v1/layouts/{layout['id']}", headers=h, json={"sections": [
        {"name": "S", "seats": [{"row_label": "A", "seat_label": "1", "x": 1, "y": 1}]}]})
    assert edit.status_code == 409  # published immutable
    # cross-org access denied (404, no leak)
    other = make_user(db, "other@example.com"); db.commit()
    assert client.get(f"/api/v1/venues/{venue['id']}/layouts",
                      headers=headers(other)).status_code == 404


def test_event_lifecycle_end_to_end(client, db):
    seed(db)
    owner = make_user(db, "owner@example.com"); org = make_org(db, owner)
    admin = make_user(db, "admin@example.com", admin=True); db.commit()
    h, ha = headers(owner), headers(admin)
    venue, layout = _venue_layout(client, db, owner, org)
    client.post(f"/api/v1/layouts/{layout['id']}/publish", headers=h)
    ev = client.post(f"/api/v1/organizations/{org.id}/events", headers=h, json={
        "category_slug": "music", "slug": "my-show", "title": "My Show",
        "description": "A show."})
    assert ev.status_code == 201, ev.text
    eid = ev.json()["id"]
    # draft never leaks publicly
    assert client.get("/api/v1/events/my-show").status_code == 404
    assert "my-show" not in {i["slug"] for i in client.get("/api/v1/events").json()["items"]}
    # cannot submit without inventory; cannot publish before approval
    assert client.post(f"/api/v1/studio/events/{eid}/actions/submit", headers=h, json={}).status_code == 422
    assert client.post(f"/api/v1/studio/events/{eid}/actions/publish", headers=h, json={}).status_code == 409
    start = future(30)
    occ = client.post(f"/api/v1/studio/events/{eid}/occurrences", headers=h, json={
        "venue_id": venue["id"], "layout_id": layout["id"],
        "starts_at": start.isoformat(), "ends_at": (start + timedelta(hours=2)).isoformat(),
        "timezone": "America/Los_Angeles", "currency": "USD",
        "sales_open_at": (start - timedelta(days=10)).isoformat(),
        "sales_close_at": start.isoformat()})
    assert occ.status_code == 201, occ.text
    oid = occ.json()["id"]
    tt = client.post(f"/api/v1/occurrences/{oid}/ticket-types", headers=h, json={
        "name": "Standard", "kind": "RESERVED", "price_minor": 5000})
    assert tt.status_code == 201
    seat_ids = [s["id"] for sec in layout["sections"] for s in sec["seats"]]
    partial = client.put(f"/api/v1/occurrences/{oid}/inventory-mapping", headers=h, json={
        "assignments": [{"ticket_type_id": tt.json()["id"], "seat_ids": seat_ids[:5]}]})
    assert partial.status_code == 422  # every seat exactly once
    full = client.put(f"/api/v1/occurrences/{oid}/inventory-mapping", headers=h, json={
        "assignments": [{"ticket_type_id": tt.json()["id"], "seat_ids": seat_ids}]})
    assert full.status_code == 200 and full.json()["mapped_seats"] == 10
    assert client.post(f"/api/v1/studio/events/{eid}/actions/submit", headers=h, json={}).json()["state"] == "PENDING_REVIEW"
    # organizer cannot self-approve
    assert client.post(f"/api/v1/studio/events/{eid}/actions/approve", headers=h, json={}).status_code == 403
    assert client.post(f"/api/v1/studio/events/{eid}/actions/reject", headers=ha, json={}).status_code == 422
    assert client.post(f"/api/v1/studio/events/{eid}/actions/approve", headers=ha, json={}).json()["state"] == "APPROVED"
    assert client.post(f"/api/v1/studio/events/{eid}/actions/publish", headers=h, json={}).json()["state"] == "PUBLISHED"
    assert client.get("/api/v1/events/my-show").status_code == 200
    assert db.scalar(select(m.ModerationDecision)) is not None


def test_favorites_promo_media(client, db, tmp_path, monkeypatch):
    seeded(client, db)
    user = make_user(db, "fan@example.com"); db.commit()
    h = headers(user)
    event_id = str(uid("event:after-hours-live"))
    assert client.put(f"/api/v1/favorites/{event_id}", headers=h).status_code == 200
    assert client.put(f"/api/v1/favorites/{event_id}", headers=h).status_code == 200  # idempotent
    assert len(client.get("/api/v1/favorites", headers=h).json()) == 1
    assert client.delete(f"/api/v1/favorites/{event_id}", headers=h).status_code == 200
    assert client.get("/api/v1/favorites", headers=h).json() == []

    owner = make_user(db, "promo@example.com"); org = make_org(db, owner, slug="promo-org")
    # give owner control of seeded occurrence's org instead: use seeded org membership
    db.add(m.Membership(organization_id=uid("org:after-hours-touring"), user_id=owner.id,
                        role="OWNER", status="ACTIVE"))
    db.commit()
    occ_id = str(uid("occ-after-hours-live"))
    p = client.post(f"/api/v1/occurrences/{occ_id}/promo-codes", headers=headers(owner), json={
        "code": "early10", "discount_kind": "PERCENT_BPS", "value": 1000, "max_redemptions": 5})
    assert p.status_code == 201 and p.json()["code"] == "EARLY10"
    ok = client.post(f"/api/v1/occurrences/{occ_id}/promo-codes/validate",
                     headers=h, json={"code": "early10"})
    assert ok.status_code == 200 and ok.json()["valid"] is True
    bad = client.post(f"/api/v1/occurrences/{occ_id}/promo-codes/validate",
                      headers=h, json={"code": "nope"})
    assert bad.status_code == 422

    from app.core.config import get_settings
    monkeypatch.setattr(get_settings(), "media_dir", str(tmp_path))
    png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
    up = client.post("/api/v1/media/upload", headers={**h, "Content-Type": "image/png"}, content=png)
    assert up.status_code == 201 and up.json()["adapter"] == "local"
    assert client.get(up.json()["url"]).status_code == 200
    fake = client.post("/api/v1/media/upload", headers=h, content=b"not an image")
    assert fake.status_code == 422
    assert client.get("/api/v1/media/../../etc").status_code in (404, 422)
