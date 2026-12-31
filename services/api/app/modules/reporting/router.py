"""5.7 reporting routes: organizer dashboard/reports/attendees + recommendations."""
import uuid
from datetime import datetime

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.modules.identity.deps import Principal, current_principal
from app.modules.reporting import service

router = APIRouter(tags=["Reporting"])


@router.get("/organizations/{organization_id}/dashboard", operation_id="organizerDashboard")
def dashboard(organization_id: uuid.UUID, db: Session = Depends(get_db),
              principal: Principal = Depends(current_principal)):
    return service.dashboard(db, principal.user, organization_id)


@router.get("/organizations/{organization_id}/reports/sales", operation_id="salesReport")
def sales_report(organization_id: uuid.UUID,
                 date_from: datetime | None = Query(default=None, alias="from"),
                 date_to: datetime | None = Query(default=None, alias="to"),
                 event_id: uuid.UUID | None = None,
                 occurrence_id: uuid.UUID | None = None,
                 currency: str | None = None,
                 db: Session = Depends(get_db),
                 principal: Principal = Depends(current_principal)):
    return service.sales_report(db, principal.user, organization_id,
                                date_from=date_from, date_to=date_to,
                                event_id=event_id, occurrence_id=occurrence_id,
                                currency=currency)


@router.get("/organizations/{organization_id}/attendees", operation_id="organizerAttendees")
def attendees(organization_id: uuid.UUID, q: str | None = None,
              event_id: uuid.UUID | None = None,
              occurrence_id: uuid.UUID | None = None, state: str | None = None,
              checked_in: bool | None = None,
              limit: int = Query(50, ge=1, le=200), offset: int = Query(0, ge=0),
              db: Session = Depends(get_db),
              principal: Principal = Depends(current_principal)):
    return service.list_attendees(db, principal.user, organization_id, q=q,
                                  event_id=event_id, occurrence_id=occurrence_id,
                                  state=state, checked_in=checked_in,
                                  limit=limit, offset=offset)


@router.get("/organizations/{organization_id}/attendees.csv",
            operation_id="organizerAttendeesCsv")
def attendees_csv(organization_id: uuid.UUID, q: str | None = None,
                  event_id: uuid.UUID | None = None,
                  occurrence_id: uuid.UUID | None = None, state: str | None = None,
                  checked_in: bool | None = None,
                  db: Session = Depends(get_db),
                  principal: Principal = Depends(current_principal)):
    text = service.attendees_csv(db, principal.user, organization_id, q=q,
                                 event_id=event_id, occurrence_id=occurrence_id,
                                 state=state, checked_in=checked_in)
    return Response(content=text, media_type="text/csv",
                    headers={"Content-Disposition":
                             "attachment; filename=ventora-attendees.csv"})


@router.get("/recommendations", operation_id="recommendations")
def recommendations(event_slug: str | None = None,
                    limit: int = Query(6, ge=1, le=24),
                    db: Session = Depends(get_db)):
    return service.recommendations(db, event_slug=event_slug, limit=limit)
