import re
import uuid
from datetime import timedelta

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import models as m
from app.core.config import get_settings
from app.core.db import get_db
from app.core.errors import ApiError
from app.core.security import new_token, token_digest
from app.modules.identity.deps import Principal, current_principal, require_csrf
from app.modules.identity.service import normalize_email, now
from app.modules.notifications.service import mail_adapter
from app.modules.organizations import service as authz

router = APIRouter(tags=["Studio"])


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class OrgIn(Strict):
    name: str = Field(min_length=1, max_length=160)
    slug: str = Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", max_length=80)


class OrgOut(BaseModel):
    id: uuid.UUID
    name: str
    slug: str
    status: str


class InviteIn(Strict):
    email: EmailStr
    role: str = Field(pattern="^(MANAGER|STAFF)$")  # OWNER can never be invited


class AcceptInviteIn(Strict):
    token: str


class StaffAssignIn(Strict):
    occurrence_id: uuid.UUID
    user_id: uuid.UUID
    role: str = Field(pattern="^(CHECKIN|EVENT_MANAGER)$")


def _org_out(o: m.Organization) -> dict:
    return {"id": o.id, "name": o.name, "slug": o.slug, "status": o.status}


@router.get("/organizations", response_model=list[OrgOut], operation_id="listMyOrganizations")
def list_mine(db: Session = Depends(get_db), principal: Principal = Depends(current_principal)):
    orgs = db.scalars(
        select(m.Organization).join(m.Membership, m.Membership.organization_id == m.Organization.id)
        .where(m.Membership.user_id == principal.user.id, m.Membership.status == "ACTIVE")).all()
    return [_org_out(o) for o in orgs]


@router.post("/organizations", status_code=201, response_model=OrgOut, operation_id="createOrganization")
def create_org(body: OrgIn, db: Session = Depends(get_db), principal: Principal = Depends(require_csrf)):
    if db.scalar(select(m.Organization).where(m.Organization.slug == body.slug)):
        raise ApiError(409, "SLUG_TAKEN", "That organization slug is already in use.")
    org = m.Organization(id=uuid.uuid4(), name=body.name.strip(), slug=body.slug, status="PENDING")
    db.add(org)
    db.flush()
    db.add(m.Membership(organization_id=org.id, user_id=principal.user.id, role="OWNER", status="ACTIVE"))
    authz.audit(db, principal.user, org.id, "organization.created", "organization", org.id)
    return _org_out(org)


@router.get("/organizations/{organization_id}", response_model=OrgOut, operation_id="getOrganization")
def get_org(organization_id: uuid.UUID, db: Session = Depends(get_db),
            principal: Principal = Depends(current_principal)):
    authz.require_org_role(db, principal.user, organization_id, {"OWNER", "MANAGER", "STAFF"},
                           allow_admin_read=True)
    org = db.get(m.Organization, organization_id)
    if org is None:
        raise ApiError(404, "NOT_FOUND", "Organization not found.")
    return _org_out(org)


class OrgPatchIn(Strict):
    name: str = Field(min_length=1, max_length=160)


@router.patch("/organizations/{organization_id}", response_model=OrgOut,
              operation_id="updateOrganization")
def update_org(organization_id: uuid.UUID, body: OrgPatchIn,
               db: Session = Depends(get_db),
               principal: Principal = Depends(require_csrf)):
    authz.require_org_role(db, principal.user, organization_id, {"OWNER"})
    org = db.get(m.Organization, organization_id)
    if org is None:
        raise ApiError(404, "NOT_FOUND", "Organization not found.")
    org.name = body.name.strip()
    authz.audit(db, principal.user, org.id, "organization.updated", "organization", org.id)
    db.flush()
    return _org_out(org)


@router.get("/organizations/{organization_id}/members", operation_id="listOrganizationMembers")
def list_members(organization_id: uuid.UUID, db: Session = Depends(get_db),
                 principal: Principal = Depends(current_principal)):
    authz.require_org_role(db, principal.user, organization_id, {"OWNER", "MANAGER"},
                           allow_admin_read=True)
    rows = db.execute(
        select(m.User, m.Membership).join(m.Membership, m.Membership.user_id == m.User.id)
        .where(m.Membership.organization_id == organization_id)).all()
    return [{"user_id": u.id, "email": u.email, "display_name": u.display_name,
             "role": mem.role, "status": mem.status} for u, mem in rows]


@router.post("/organizations/{organization_id}/invitations", status_code=201, operation_id="inviteMember")
def invite(organization_id: uuid.UUID, body: InviteIn, db: Session = Depends(get_db),
           principal: Principal = Depends(require_csrf)):
    authz.require_org_role(db, principal.user, organization_id, {"OWNER", "MANAGER"})
    org = db.get(m.Organization, organization_id)
    if org is None or org.status == "SUSPENDED":
        raise ApiError(403, "FORBIDDEN", "Organization cannot invite members.")
    email = normalize_email(body.email)
    existing = db.scalar(select(m.User).where(m.User.email == email))
    if existing is not None and authz.membership(db, existing, organization_id) is not None:
        raise ApiError(409, "ALREADY_MEMBER", "That user is already a member.")
    token = new_token()
    inv = m.OrganizationInvitation(
        id=uuid.uuid4(), organization_id=organization_id, email=email, role=body.role,
        token_digest=token_digest(token), invited_by=principal.user.id,
        expires_at=now() + timedelta(days=get_settings().invitation_days))
    db.add(inv)
    db.flush()
    mail_adapter.queue(db, topic="organization.invitation", user_id=principal.user.id,
                       email=email, token=token)
    authz.audit(db, principal.user, organization_id, "organization.invitation_created",
                "organization_invitation", inv.id)
    return {"id": inv.id, "email": email, "role": body.role, "delivery": "queued_local"}


@router.post("/organizations/invitations/accept", operation_id="acceptInvitation")
def accept_invite(body: AcceptInviteIn, db: Session = Depends(get_db),
                  principal: Principal = Depends(require_csrf)):
    inv = db.scalar(select(m.OrganizationInvitation).where(
        m.OrganizationInvitation.token_digest == token_digest(body.token)))
    if inv is None or inv.accepted_at is not None or inv.revoked_at is not None or inv.expires_at <= now():
        raise ApiError(400, "INVALID_TOKEN", "This invitation is invalid or has expired.")
    if inv.email != principal.user.email:
        raise ApiError(403, "FORBIDDEN", "This invitation was issued to a different email.")
    existing = db.get(m.Membership, (inv.organization_id, principal.user.id))
    if existing is None:
        db.add(m.Membership(organization_id=inv.organization_id, user_id=principal.user.id,
                            role=inv.role, status="ACTIVE"))
    else:
        existing.role, existing.status = inv.role, "ACTIVE"
    inv.accepted_at = now()
    authz.audit(db, principal.user, inv.organization_id, "organization.invitation_accepted",
                "organization_invitation", inv.id)
    return {"organization_id": inv.organization_id, "role": inv.role}


@router.post("/organizations/{organization_id}/staff-assignments", status_code=201,
             operation_id="assignStaff")
def assign_staff(organization_id: uuid.UUID, body: StaffAssignIn, db: Session = Depends(get_db),
                 principal: Principal = Depends(require_csrf)):
    authz.require_org_role(db, principal.user, organization_id, {"OWNER", "MANAGER"})
    occ = db.get(m.EventOccurrence, body.occurrence_id)
    event = db.get(m.Event, occ.event_id) if occ else None
    if occ is None or event is None or event.organization_id != organization_id:
        raise ApiError(404, "NOT_FOUND", "Occurrence not found in this organization.")
    target = db.get(m.User, body.user_id)
    if target is None or target.status != "ACTIVE":
        raise ApiError(404, "NOT_FOUND", "User not found.")
    if authz.membership(db, target, organization_id) is None:
        raise ApiError(403, "FORBIDDEN", "Staff must be organization members.")
    if db.get(m.StaffAssignment, (body.occurrence_id, body.user_id, body.role)) is None:
        db.add(m.StaffAssignment(occurrence_id=body.occurrence_id, user_id=body.user_id, role=body.role))
    authz.audit(db, principal.user, organization_id, "staff.assigned", "event_occurrence", body.occurrence_id)
    return {"occurrence_id": body.occurrence_id, "user_id": body.user_id, "role": body.role}
