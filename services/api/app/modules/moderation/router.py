"""5.7 admin routes: overview, moderation, orgs/users, transactions,
audit, health, outbox review. No impersonation endpoint exists."""
import uuid

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app import models as m
from app.core.db import get_db
from app.modules.identity.deps import Principal, current_principal, require_csrf
from app.modules.moderation import service
from app.modules.notifications import service as notifications
from app.modules.organizations import service as authz

router = APIRouter(tags=["Admin"])


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class DecisionIn(Strict):
    decision: str = Field(pattern="^(approve|reject|unpublish)$")
    reason: str | None = Field(default=None, max_length=1000)


class StatusIn(Strict):
    status: str = Field(max_length=20)
    reason: str | None = Field(default=None, max_length=1000)


@router.get("/admin/overview", operation_id="adminOverview")
def overview(db: Session = Depends(get_db),
             principal: Principal = Depends(current_principal)):
    return service.overview(db, principal.user)


@router.get("/admin/health", operation_id="adminHealth")
def health(db: Session = Depends(get_db),
           principal: Principal = Depends(current_principal)):
    service.require_admin(db, principal.user)
    return service.health(db)


@router.get("/admin/moderation", operation_id="moderationQueue")
def moderation_queue(state: str = "PENDING_REVIEW", db: Session = Depends(get_db),
                     principal: Principal = Depends(current_principal)):
    return service.moderation_queue(db, principal.user, state)


@router.post("/admin/moderation/{event_id}/decision", operation_id="moderationDecision")
def moderation_decision(event_id: uuid.UUID, body: DecisionIn,
                        db: Session = Depends(get_db),
                        principal: Principal = Depends(require_csrf)):
    return service.moderate(db, principal, event_id, body.decision, body.reason)


@router.get("/admin/organizations", operation_id="adminListOrganizations")
def list_organizations(q: str | None = None, status: str | None = None,
                       db: Session = Depends(get_db),
                       principal: Principal = Depends(current_principal)):
    return service.list_organizations(db, principal.user, q, status)


@router.post("/admin/organizations/{organization_id}/status",
             operation_id="adminSetOrganizationStatus")
def set_organization_status(organization_id: uuid.UUID, body: StatusIn,
                            db: Session = Depends(get_db),
                            principal: Principal = Depends(require_csrf)):
    return service.set_organization_status(db, principal.user, organization_id,
                                           body.status, body.reason)


@router.get("/admin/users", operation_id="adminListUsers")
def list_users(q: str | None = None, status: str | None = None,
               db: Session = Depends(get_db),
               principal: Principal = Depends(current_principal)):
    return service.list_users(db, principal.user, q, status)


@router.post("/admin/users/{user_id}/status", operation_id="adminSetUserStatus")
def set_user_status(user_id: uuid.UUID, body: StatusIn, db: Session = Depends(get_db),
                    principal: Principal = Depends(require_csrf)):
    return service.set_user_status(db, principal.user, user_id, body.status, body.reason)


@router.get("/admin/transactions", operation_id="adminTransactions")
def transactions(q: str | None = None, status: str | None = None,
                 currency: str | None = None,
                 limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0),
                 db: Session = Depends(get_db),
                 principal: Principal = Depends(current_principal)):
    return service.list_transactions(db, principal.user, q=q, status=status,
                                     currency=currency, limit=limit, offset=offset)


@router.get("/admin/audit", operation_id="adminAudit")
def audit(action: str | None = None, organization_id: uuid.UUID | None = None,
          limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0),
          db: Session = Depends(get_db),
          principal: Principal = Depends(current_principal)):
    return service.list_audit(db, principal.user, action=action,
                              organization_id=organization_id, limit=limit, offset=offset)


@router.get("/admin/outbox", operation_id="adminOutbox")
def outbox(status: str | None = None, limit: int = Query(50, ge=1, le=200),
           db: Session = Depends(get_db),
           principal: Principal = Depends(current_principal)):
    service.require_admin(db, principal.user)
    stmt = select(m.Outbox).order_by(m.Outbox.created_at.desc())
    if status:
        stmt = stmt.where(m.Outbox.status == status)
    return [notifications.outbox_out(r) for r in db.scalars(stmt.limit(limit))]


@router.post("/admin/outbox/{outbox_id}/retry", operation_id="adminRetryOutbox")
def retry_outbox(outbox_id: uuid.UUID, db: Session = Depends(get_db),
                 principal: Principal = Depends(require_csrf)):
    service.require_admin(db, principal.user, write=True)
    result = notifications.retry_dead_letter(db, outbox_id)
    authz.audit(db, principal.user, None, "admin.outbox_retry", "outbox", outbox_id)
    return result


@router.post("/admin/outbox/process", operation_id="adminProcessOutbox")
def process_outbox(db: Session = Depends(get_db),
                   principal: Principal = Depends(require_csrf)):
    service.require_admin(db, principal.user, write=True)
    return notifications.process_outbox(db)
