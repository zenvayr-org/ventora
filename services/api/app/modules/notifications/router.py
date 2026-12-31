"""5.7 user notification routes (in-app records + preferences)."""
import uuid

from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.modules.identity.deps import Principal, current_principal, require_csrf
from app.modules.notifications import service

router = APIRouter(tags=["Notifications"])


class PreferencesIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    booking_updates: bool | None = None
    event_reminders: bool | None = None
    saved_event_alerts: bool | None = None
    organizer_news: bool | None = None


@router.get("/notifications", operation_id="listNotifications")
def list_notifications(db: Session = Depends(get_db),
                       principal: Principal = Depends(current_principal)):
    return service.list_notifications(db, principal.user)


@router.post("/notifications/{notification_id}/read", operation_id="markNotificationRead")
def mark_read(notification_id: uuid.UUID, db: Session = Depends(get_db),
              principal: Principal = Depends(require_csrf)):
    return service.mark_read(db, principal.user, notification_id)


@router.get("/notifications/preferences", operation_id="getNotificationPreferences")
def get_preferences(db: Session = Depends(get_db),
                    principal: Principal = Depends(current_principal)):
    return service.get_preferences(db, principal.user)


@router.put("/notifications/preferences", operation_id="updateNotificationPreferences")
def update_preferences(body: PreferencesIn, db: Session = Depends(get_db),
                       principal: Principal = Depends(require_csrf)):
    return service.update_preferences(db, principal.user, body.model_dump())
