import pytest
from sqlalchemy import select

from app import models as m
from app.core.ratelimit import reset_rate_limits
from app.modules.notifications.service import mail_adapter
from app.seed import seed, uid

PW = "correct-horse-battery-1"


@pytest.fixture(autouse=True)
def _clean():
    reset_rate_limits()
    mail_adapter.captured.clear()
    yield


def register_and_verify(client, email="ada@example.com", name="Ada"):
    r = client.post("/api/v1/auth/register", json={"email": email, "display_name": name, "password": PW})
    assert r.status_code == 201
    token = mail_adapter.captured[-1]["token"]
    r = client.post("/api/v1/auth/verify-email", json={"token": token})
    assert r.status_code == 200
    return token


def sign_in_web(client, email="ada@example.com"):
    r = client.post("/api/v1/auth/sign-in", json={"email": email, "password": PW, "client": "WEB"})
    assert r.status_code == 200, r.text
    return r


def csrf(client):
    return {"X-CSRF-Token": client.cookies.get("ventora_csrf")}


def test_register_verify_signin_me(client, db):
    register_and_verify(client)
    r = sign_in_web(client)
    assert r.json()["user"]["email"] == "ada@example.com"
    assert "access_token" not in r.json() or r.json()["access_token"] is None
    assert client.cookies.get("ventora_session")
    me = client.get("/api/v1/users/me")
    assert me.status_code == 200 and me.json()["roles"] == ["CUSTOMER"]
    # password stored only as argon2 hash
    user = db.scalar(select(m.User))
    assert user.password_hash.startswith("$argon2id$") and PW not in user.password_hash


def test_enumeration_generic_responses(client):
    register_and_verify(client)
    a = client.post("/api/v1/auth/register",
                    json={"email": "ada@example.com", "display_name": "X", "password": PW})
    b = client.post("/api/v1/auth/register",
                    json={"email": "new@example.com", "display_name": "Y", "password": PW})
    assert a.status_code == b.status_code == 201 and a.json() == b.json()
    f1 = client.post("/api/v1/auth/forgot-password", json={"email": "ada@example.com"})
    f2 = client.post("/api/v1/auth/forgot-password", json={"email": "ghost@example.com"})
    assert f1.json() == f2.json()


def test_wrong_password_and_unverified(client):
    client.post("/api/v1/auth/register",
                json={"email": "ada@example.com", "display_name": "Ada", "password": PW})
    r = client.post("/api/v1/auth/sign-in",
                    json={"email": "ada@example.com", "password": PW, "client": "WEB"})
    assert r.status_code == 401  # not verified yet
    register_and_verify(client, "bob@example.com", "Bob")
    r = client.post("/api/v1/auth/sign-in",
                    json={"email": "bob@example.com", "password": "wrong-password-123", "client": "WEB"})
    assert r.status_code == 401 and r.json()["code"] == "INVALID_CREDENTIALS"


def test_verify_token_single_use_and_expired(client, db):
    token = register_and_verify(client)
    r = client.post("/api/v1/auth/verify-email", json={"token": token})
    assert r.status_code == 400  # replay
    client.post("/api/v1/auth/register",
                json={"email": "eve@example.com", "display_name": "Eve", "password": PW})
    token2 = mail_adapter.captured[-1]["token"]
    from datetime import datetime, timedelta, timezone
    row = db.scalars(select(m.AuthToken).where(m.AuthToken.used_at.is_(None))).all()[-1]
    row.expires_at = datetime.now(timezone.utc) - timedelta(hours=1)
    db.commit()
    assert client.post("/api/v1/auth/verify-email", json={"token": token2}).status_code == 400


def test_csrf_required_for_cookie_mutations(client):
    register_and_verify(client)
    sign_in_web(client)
    r = client.patch("/api/v1/users/me", json={"display_name": "Ada L"})
    assert r.status_code == 403 and r.json()["code"] == "CSRF_FAILED"
    r = client.patch("/api/v1/users/me", json={"display_name": "Ada L"}, headers=csrf(client))
    assert r.status_code == 200 and r.json()["display_name"] == "Ada L"
    r = client.patch("/api/v1/users/me", json={"display_name": "Ada L"},
                     headers={**csrf(client), "Origin": "https://evil.example.com"})
    assert r.status_code == 403


def test_sign_out_revokes_session(client):
    register_and_verify(client)
    sign_in_web(client)
    old_cookie = client.cookies.get("ventora_session")
    r = client.post("/api/v1/auth/sign-out", headers=csrf(client))
    assert r.status_code == 204
    client.cookies.set("ventora_session", old_cookie)
    assert client.get("/api/v1/users/me").status_code == 401


def test_native_refresh_rotation_and_replay_revokes_family(client):
    register_and_verify(client)
    r = client.post("/api/v1/auth/sign-in",
                    json={"email": "ada@example.com", "password": PW, "client": "NATIVE"})
    assert r.status_code == 200
    refresh1 = r.json()["refresh_token"]
    assert r.json()["access_token"]
    me = client.get("/api/v1/users/me", headers={"Authorization": f"Bearer {r.json()['access_token']}"})
    assert me.status_code == 200
    r2 = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh1})
    assert r2.status_code == 200
    refresh2 = r2.json()["refresh_token"]
    assert refresh2 != refresh1
    replay = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh1})
    assert replay.status_code == 401
    # family revoked: the legitimately rotated token is dead too
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": refresh2}).status_code == 401


def test_password_reset_revokes_sessions(client):
    register_and_verify(client)
    sign_in_web(client)
    client.post("/api/v1/auth/forgot-password", json={"email": "ada@example.com"})
    token = mail_adapter.captured[-1]["token"]
    r = client.post("/api/v1/auth/reset-password",
                    json={"token": token, "password": "brand-new-password-2"})
    assert r.status_code == 200
    assert client.get("/api/v1/users/me").status_code == 401
    assert client.post("/api/v1/auth/reset-password",
                       json={"token": token, "password": "brand-new-password-3"}).status_code == 400
    r = client.post("/api/v1/auth/sign-in",
                    json={"email": "ada@example.com", "password": "brand-new-password-2", "client": "WEB"})
    assert r.status_code == 200


def test_rate_limit(client):
    register_and_verify(client)
    codes = [client.post("/api/v1/auth/sign-in",
                         json={"email": "ada@example.com", "password": "wrong-password-123",
                               "client": "WEB"}).status_code for _ in range(12)]
    assert 429 in codes


def _make_org(client, slug="ada-events"):
    r = client.post("/api/v1/organizations", json={"name": "Ada Events", "slug": slug}, headers=csrf(client))
    assert r.status_code == 201, r.text
    return r.json()


def test_org_onboarding_invite_accept_and_cross_org(client, db):
    register_and_verify(client)
    sign_in_web(client)
    org = _make_org(client)
    assert org["status"] == "PENDING"
    # invite bob as MANAGER; OWNER invite is rejected by schema
    bad = client.post(f"/api/v1/organizations/{org['id']}/invitations",
                      json={"email": "bob@example.com", "role": "OWNER"}, headers=csrf(client))
    assert bad.status_code == 422
    r = client.post(f"/api/v1/organizations/{org['id']}/invitations",
                    json={"email": "bob@example.com", "role": "MANAGER"}, headers=csrf(client))
    assert r.status_code == 201 and r.json()["delivery"] == "queued_local"
    invite_token = mail_adapter.captured[-1]["token"]
    # outbox payload must not contain the raw token
    outbox = db.scalars(select(m.Outbox)).all()
    assert all(invite_token not in str(o.payload) for o in outbox)
    client.post("/api/v1/auth/sign-out", headers=csrf(client))
    register_and_verify(client, "bob@example.com", "Bob")
    sign_in_web(client, "bob@example.com")
    # cross-org: bob is not a member yet
    assert client.get(f"/api/v1/organizations/{org['id']}").status_code == 404
    r = client.post("/api/v1/organizations/invitations/accept",
                    json={"token": invite_token}, headers=csrf(client))
    assert r.status_code == 200 and r.json()["role"] == "MANAGER"
    assert client.get(f"/api/v1/organizations/{org['id']}").status_code == 200
    # replay fails
    assert client.post("/api/v1/organizations/invitations/accept",
                       json={"token": invite_token}, headers=csrf(client)).status_code == 400
    # bob (manager) cannot read another org he is not in
    assert client.get(f"/api/v1/organizations/{uid('org:after-hours-touring')}").status_code == 404


def test_invite_wrong_email_and_self_elevation(client):
    register_and_verify(client)
    sign_in_web(client)
    org = _make_org(client)
    client.post(f"/api/v1/organizations/{org['id']}/invitations",
                json={"email": "bob@example.com", "role": "STAFF"}, headers=csrf(client))
    token = mail_adapter.captured[-1]["token"]
    client.post("/api/v1/auth/sign-out", headers=csrf(client))
    register_and_verify(client, "mallory@example.com", "Mallory")
    sign_in_web(client, "mallory@example.com")
    r = client.post("/api/v1/organizations/invitations/accept",
                    json={"token": token}, headers=csrf(client))
    assert r.status_code == 403
    # cannot self-assign platform role via register/me payloads
    r = client.patch("/api/v1/users/me", json={"display_name": "M", "roles": ["PLATFORM_ADMIN"]},
                     headers=csrf(client))
    assert r.status_code == 422
    assert client.get("/api/v1/users/me").json()["roles"] == ["CUSTOMER"]


def test_staff_assignment_and_admin_boundary(client, db):
    seed(db)
    db.commit()
    register_and_verify(client)
    sign_in_web(client)
    org = _make_org(client)
    me = client.get("/api/v1/users/me").json()
    occ_id = str(uid("occ-after-hours-live"))
    # occurrence belongs to seeded org, not ada's -> 404
    r = client.post(f"/api/v1/organizations/{org['id']}/staff-assignments",
                    json={"occurrence_id": occ_id, "user_id": me["id"], "role": "CHECKIN"},
                    headers=csrf(client))
    assert r.status_code == 404
    # platform admin (created directly in DB, never via API) can read org
    admin = m.User(email="admin@example.com", display_name="Admin", status="ACTIVE")
    from app.core.security import hash_password
    admin.password_hash = hash_password(PW)
    db.add(admin)
    db.flush()
    db.add(m.PlatformRole(user_id=admin.id, role="PLATFORM_ADMIN"))
    db.commit()
    client.post("/api/v1/auth/sign-out", headers=csrf(client))
    sign_in_web(client, "admin@example.com")
    assert client.get(f"/api/v1/organizations/{org['id']}").status_code == 200
    # but admin cannot invite into an org they are not a member of
    r = client.post(f"/api/v1/organizations/{org['id']}/invitations",
                    json={"email": "x@example.com", "role": "STAFF"}, headers=csrf(client))
    assert r.status_code == 404


def test_demo_auto_verify(client, db, monkeypatch):
    from app.core.config import Settings
    from app.modules.identity import service as identity_service
    # Non-demo first: pending, cannot sign in.
    client.post("/api/v1/auth/register",
                json={"email": "stuck@example.com", "display_name": "Stuck", "password": PW})
    assert client.post("/api/v1/auth/sign-in", json={
        "email": "stuck@example.com", "password": PW, "client": "WEB"}).status_code == 401
    monkeypatch.setattr(identity_service, "get_settings",
                        lambda: Settings(environment="demo"))
    # Re-register in demo activates the stuck account; new account auto-verifies.
    r = client.post("/api/v1/auth/register",
                    json={"email": "stuck@example.com", "display_name": "Stuck", "password": PW})
    assert r.status_code == 201 and r.json()["auto_verified"] is True
    r = client.post("/api/v1/auth/register",
                    json={"email": "fresh@example.com", "display_name": "Fresh", "password": PW})
    assert r.json()["auto_verified"] is True
    assert len(mail_adapter.captured) == 1  # only pre-demo token; none issued in demo
    for email in ("stuck@example.com", "fresh@example.com"):
        user = db.scalar(select(m.User).where(m.User.email == email))
        assert user.status == "ACTIVE" and user.verified_at is not None
        assert client.post("/api/v1/auth/sign-in", json={
            "email": email, "password": PW, "client": "WEB"}).status_code == 200


def test_native_sign_out_revokes_refresh_family(client):
    register_and_verify(client)
    r = client.post("/api/v1/auth/sign-in",
                    json={"email": "ada@example.com", "password": PW, "client": "NATIVE"})
    assert r.status_code == 200
    access, refresh = r.json()["access_token"], r.json()["refresh_token"]
    h = {"Authorization": f"Bearer {access}"}
    assert client.get("/api/v1/users/me", headers=h).status_code == 200
    assert client.post("/api/v1/auth/sign-out", headers=h).status_code == 204
    # Refresh family revoked and the access token itself no longer works.
    assert client.post("/api/v1/auth/refresh",
                       json={"refresh_token": refresh}).status_code == 401
    assert client.get("/api/v1/users/me", headers=h).status_code == 401
