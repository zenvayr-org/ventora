import uuid
from datetime import datetime, timedelta, timezone

from app import models as m
from app.core.security import make_access_token
from app.seed import seed, uid

def make_user(db, email, admin=False):
    u = m.User(id=uuid.uuid4(), email=email, display_name=email.split("@")[0],
               password_hash="x", status="ACTIVE")
    db.add(u); db.flush()
    db.add(m.PlatformRole(user_id=u.id, role="PLATFORM_ADMIN" if admin else "CUSTOMER"))
    db.flush()
    return u

def headers(user):
    return {"Authorization": f"Bearer {make_access_token(user.id)}"}

def make_org(db, user, slug="org-one", role="OWNER", status="ACTIVE"):
    org = m.Organization(id=uuid.uuid4(), name=slug.title(), slug=slug, status=status)
    db.add(org); db.flush()
    db.add(m.Membership(organization_id=org.id, user_id=user.id, role=role, status="ACTIVE"))
    db.flush()
    return org

def future(days=30):
    return datetime.now(timezone.utc) + timedelta(days=days)
