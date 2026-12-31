"""5.6 ticket + check-in routes. Credential/QR/PDF responses are no-store."""
import uuid

from fastapi import APIRouter, Depends, Header, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.modules.identity.deps import Principal, require_csrf
from app.modules.ticketing import service

router = APIRouter(tags=["Tickets"])
NO_STORE = {"Cache-Control": "no-store"}


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class CheckinIn(Strict):
    occurrence_id: uuid.UUID
    credential: str = Field(min_length=10, max_length=500)


@router.get("/tickets", operation_id="listTickets")
def list_tickets(db: Session = Depends(get_db),
                 principal: Principal = Depends(require_csrf)):
    return service.list_tickets(db, principal.user)


@router.get("/tickets/{ticket_id}", operation_id="getTicket")
def get_ticket(ticket_id: uuid.UUID, db: Session = Depends(get_db),
               principal: Principal = Depends(require_csrf)):
    return service.get_ticket(db, principal.user, ticket_id)


@router.get("/tickets/{ticket_id}/credential", operation_id="getTicketCredential")
def get_credential(ticket_id: uuid.UUID, response: Response,
                   db: Session = Depends(get_db),
                   principal: Principal = Depends(require_csrf)):
    response.headers.update(NO_STORE)
    return service.get_credential(db, principal.user, ticket_id)


@router.post("/tickets/{ticket_id}/credential/rotate", operation_id="rotateTicketCredential")
def rotate_credential(ticket_id: uuid.UUID, response: Response,
                      db: Session = Depends(get_db),
                      principal: Principal = Depends(require_csrf)):
    response.headers.update(NO_STORE)
    return service.rotate_credential(db, principal.user, ticket_id)


@router.get("/tickets/{ticket_id}/qr.png", operation_id="getTicketQr")
def get_qr(ticket_id: uuid.UUID, db: Session = Depends(get_db),
           principal: Principal = Depends(require_csrf)):
    return Response(content=service.qr_png(db, principal.user, ticket_id),
                    media_type="image/png", headers=NO_STORE)


@router.get("/tickets/{ticket_id}/pdf", operation_id="getTicketPdf")
def get_pdf(ticket_id: uuid.UUID, db: Session = Depends(get_db),
            principal: Principal = Depends(require_csrf)):
    return Response(content=service.ticket_pdf(db, principal.user, ticket_id),
                    media_type="application/pdf",
                    headers={**NO_STORE,
                             "Content-Disposition": "attachment; filename=ventora-test-ticket.pdf"})


@router.post("/check-ins", operation_id="createCheckin")
def create_checkin(body: CheckinIn, db: Session = Depends(get_db),
                   principal: Principal = Depends(require_csrf),
                   idempotency_key: str | None = Header(default=None, max_length=200)):
    return service.check_in(db, principal.user, body.occurrence_id, body.credential,
                            idempotency_key)


@router.get("/staff/occurrences", operation_id="listStaffOccurrences")
def staff_occurrences(db: Session = Depends(get_db),
                      principal: Principal = Depends(require_csrf)):
    return service.staff_occurrences(db, principal.user)


@router.get("/occurrences/{occurrence_id}/attendees", operation_id="listAttendees")
def attendees(occurrence_id: uuid.UUID, db: Session = Depends(get_db),
              principal: Principal = Depends(require_csrf)):
    return service.attendees(db, principal.user, occurrence_id)


@router.get("/occurrences/{occurrence_id}/check-ins", operation_id="listCheckins")
def checkins(occurrence_id: uuid.UUID, db: Session = Depends(get_db),
             principal: Principal = Depends(require_csrf)):
    return service.checkins(db, principal.user, occurrence_id)
