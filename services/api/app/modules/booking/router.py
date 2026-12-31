"""5.4 booking routes + WebSocket inventory stream (snapshot/deltas)."""
import asyncio
import json
import uuid

from fastapi import APIRouter, Depends, Header, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.core import db as dbmod
from app.core.db import get_db
from app.modules.booking import service
from app.modules.booking.realtime import async_redis, channel
from app.modules.identity.deps import Principal, require_csrf

router = APIRouter(tags=["Booking"])


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class GAItem(Strict):
    ticket_type_id: uuid.UUID
    quantity: int = Field(ge=1, le=100)


class HoldIn(Strict):
    occurrence_id: uuid.UUID
    seat_ids: list[uuid.UUID] = Field(default_factory=list, max_length=100)
    ga_items: list[GAItem] = Field(default_factory=list, max_length=20)
    promo_code: str | None = Field(default=None, max_length=40)


class OrderIn(Strict):
    hold_id: uuid.UUID
    contact_name: str | None = Field(default=None, max_length=200)
    contact_email: str | None = Field(default=None, max_length=320)


@router.get("/occurrences/{occurrence_id}/inventory", operation_id="inventorySnapshot")
def inventory(occurrence_id: uuid.UUID, db: Session = Depends(get_db)):
    return service.snapshot(db, occurrence_id)


@router.post("/holds", status_code=201, operation_id="createHold")
def create_hold(body: HoldIn, db: Session = Depends(get_db),
                principal: Principal = Depends(require_csrf),
                idempotency_key: str | None = Header(default=None, max_length=200)):
    return service.create_hold(
        db, principal.user, body.occurrence_id, body.seat_ids,
        [g.model_dump() for g in body.ga_items], body.promo_code, idempotency_key)


@router.get("/holds/{hold_id}", operation_id="getHold")
def get_hold(hold_id: uuid.UUID, db: Session = Depends(get_db),
             principal: Principal = Depends(require_csrf)):
    return service.get_hold(db, principal.user, hold_id)


@router.post("/holds/{hold_id}/release", operation_id="releaseHold")
def release_hold(hold_id: uuid.UUID, db: Session = Depends(get_db),
                 principal: Principal = Depends(require_csrf)):
    return service.release_hold(db, principal.user, hold_id)


@router.post("/orders", status_code=201, operation_id="createOrder")
def create_order(body: OrderIn, db: Session = Depends(get_db),
                 principal: Principal = Depends(require_csrf),
                 idempotency_key: str | None = Header(default=None, max_length=200)):
    return service.create_order(db, principal.user, body.hold_id, body.contact_name,
                                body.contact_email, idempotency_key)


@router.websocket("/ws/occurrences/{occurrence_id}/inventory")
async def inventory_ws(websocket: WebSocket, occurrence_id: uuid.UUID):
    """Snapshot on connect, versioned deltas after commit; {"type":"resync"}
    returns a fresh snapshot (gap/reconnect handling). No buyer identity."""
    await websocket.accept()
    db = dbmod.SessionLocal()
    try:
        snap = service.snapshot(db, occurrence_id)
    except Exception:
        await websocket.close(code=4404)
        return
    finally:
        db.close()
    await websocket.send_json({"type": "inventory.snapshot", **snap})
    last_version = snap["version"]
    client = async_redis()
    pubsub = None
    if client is not None:
        try:
            pubsub = client.pubsub()
            await pubsub.subscribe(channel(occurrence_id))
        except Exception:
            pubsub = None  # degraded: snapshot + resync only

    async def sender():
        nonlocal last_version
        while True:
            if pubsub is None:
                await asyncio.sleep(3600)
                continue
            msg = await pubsub.get_message(ignore_subscribe_messages=True, timeout=5)
            if msg and msg.get("type") == "message":
                data = msg["data"]
                payload = json.loads(data.decode() if isinstance(data, bytes) else data)
                if payload.get("version", 0) <= last_version:
                    continue
                last_version = payload["version"]
                await websocket.send_json(payload)

    async def receiver():
        nonlocal last_version
        while True:
            raw = await websocket.receive_text()
            try:
                req = json.loads(raw)
            except ValueError:
                continue
            if req.get("type") == "resync":
                db2 = dbmod.SessionLocal()
                try:
                    snap2 = service.snapshot(db2, occurrence_id)
                finally:
                    db2.close()
                last_version = snap2["version"]
                await websocket.send_json({"type": "inventory.snapshot", **snap2})
            elif req.get("type") == "ping":
                await websocket.send_json({"type": "pong"})

    tasks = [asyncio.create_task(sender()), asyncio.create_task(receiver())]
    try:
        await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
    except WebSocketDisconnect:
        pass
    finally:
        for t in tasks:
            t.cancel()
        if pubsub is not None:
            try:
                await pubsub.unsubscribe(channel(occurrence_id))
                await pubsub.close()
            except Exception:
                pass
