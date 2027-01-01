"""5.3 Catalog, organizer event/venue/layout management, media, favorites, promos.

Public reads expose only PUBLISHED events / ACTIVE venues+orgs. Organizer
writes are organization-scoped (OWNER/MANAGER); platform admins approve/reject.
Published layouts are immutable; a new draft version is the edit path.
"""
import base64
import hashlib
import json
import os
import copy
import re
import time
import uuid
from datetime import datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app import models as m
from app.core.config import get_settings
from app.core.db import get_db
from app.core.errors import ApiError
from app.modules.identity.deps import Principal, current_principal, require_csrf
from app.modules.organizations import service as authz

router = APIRouter(tags=["Catalog"])
SLUG = r"^[a-z0-9]+(?:-[a-z0-9]+)*$"


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


def now() -> datetime:
    return datetime.now(timezone.utc)


def err(status, code, msg, details=None):
    return ApiError(status, code, msg, details)


# ---------- serializers ----------
# Batched: a page of events must cost a handful of queries, not ~9 per
# event (the old N+1 made every catalog page take seconds over a remote DB).
def _seat_availability(db, type_ids) -> dict:
    if not type_ids:
        return {}
    rows = db.execute(
        select(m.EventSeatInventory.ticket_type_id, func.count())
        .where(m.EventSeatInventory.ticket_type_id.in_(type_ids),
               m.EventSeatInventory.state == "AVAILABLE")
        .group_by(m.EventSeatInventory.ticket_type_id)).all()
    return {tid: count for tid, count in rows}


def _type_available(t, seat_avail) -> int:
    if t.kind == "GENERAL_ADMISSION":
        return max(0, (t.capacity or 0) - t.held_quantity - t.sold_quantity)
    return seat_avail.get(t.id, 0)


def _sales_status(o, types, seat_avail) -> str:
    if o.status == "CANCELLED":
        return "CANCELLED"
    t = now()
    if t < o.sales_open_at:
        return "NOT_OPEN"
    if t > o.sales_close_at:
        return "CLOSED"
    if types and all(_type_available(x, seat_avail) <= 0 for x in types):
        return "SOLD_OUT"
    return "ON_SALE"


def _occ_dict(o, types, venue, seat_avail) -> dict:
    return {
        "id": str(o.id), "event_id": str(o.event_id), "venue_id": str(o.venue_id),
        "layout_id": str(o.layout_id) if o.layout_id else None,
        "starts_at": o.starts_at.isoformat(), "ends_at": o.ends_at.isoformat(),
        "timezone": o.timezone, "currency": o.currency,
        "sales_open_at": o.sales_open_at.isoformat(), "sales_close_at": o.sales_close_at.isoformat(),
        "status": o.status, "inventory_version": o.inventory_version,
        "venue": {"id": str(venue.id), "name": venue.name, "slug": venue.slug,
                  "city": venue.city, "address": venue.address} if venue else None,
        "ticket_types": [{"id": str(t.id), "name": t.name, "kind": t.kind,
                          "price_minor": t.price_minor, "currency": o.currency,
                          "capacity": t.capacity,
                          "available_quantity": _type_available(t, seat_avail)} for t in types],
        "min_price_minor": min((t.price_minor for t in types), default=None),
        "sales_status": _sales_status(o, types, seat_avail),
    }


def occ_out(db, o: m.EventOccurrence) -> dict:
    types = db.scalars(select(m.TicketType).where(m.TicketType.occurrence_id == o.id)
                       .order_by(m.TicketType.price_minor)).all()
    venue = db.get(m.Venue, o.venue_id)
    seat_avail = _seat_availability(db, [t.id for t in types if t.kind != "GENERAL_ADMISSION"])
    return _occ_dict(o, types, venue, seat_avail)


def sales_status(db, o, types=None) -> str:
    types = types if types is not None else db.scalars(
        select(m.TicketType).where(m.TicketType.occurrence_id == o.id)).all()
    seat_avail = _seat_availability(db, [t.id for t in types if t.kind != "GENERAL_ADMISSION"])
    return _sales_status(o, types, seat_avail)


def event_out_many(db, events, detail=False) -> list[dict]:
    events = list(events)
    if not events:
        return []
    cats = {c.id: c for c in db.scalars(select(m.Category).where(
        m.Category.id.in_({e.category_id for e in events})))}
    orgs = {o.id: o for o in db.scalars(select(m.Organization).where(
        m.Organization.id.in_({e.organization_id for e in events})))}
    occs_by_event: dict = {}
    occs = db.scalars(select(m.EventOccurrence).where(
        m.EventOccurrence.event_id.in_([e.id for e in events]),
        m.EventOccurrence.status == "SCHEDULED")
        .order_by(m.EventOccurrence.starts_at)).all()
    for o in occs:
        occs_by_event.setdefault(o.event_id, []).append(o)
    shown = occs if detail else [v[0] for v in occs_by_event.values()]
    types_by_occ: dict = {}
    if shown:
        for t in db.scalars(select(m.TicketType).where(
                m.TicketType.occurrence_id.in_([o.id for o in shown]))
                .order_by(m.TicketType.price_minor)):
            types_by_occ.setdefault(t.occurrence_id, []).append(t)
    venues = {v.id: v for v in db.scalars(select(m.Venue).where(
        m.Venue.id.in_({o.venue_id for o in shown})))} if shown else {}
    seat_avail = _seat_availability(db, [t.id for ts in types_by_occ.values() for t in ts
                                         if t.kind != "GENERAL_ADMISSION"])
    out = []
    for e in events:
        cat, org = cats.get(e.category_id), orgs.get(e.organization_id)
        e_occs = occs_by_event.get(e.id, [])
        def occ_dict(o):
            return _occ_dict(o, types_by_occ.get(o.id, []), venues.get(o.venue_id), seat_avail)
        item = {"id": str(e.id), "slug": e.slug, "title": e.title, "description": e.description,
                "state": e.state, "cover_url": e.cover_url, "policy_text": e.policy_text,
                "category": {"id": str(cat.id), "slug": cat.slug, "name": cat.name} if cat else None,
                "organization": {"id": str(org.id), "slug": org.slug, "name": org.name} if org else None,
                "next_occurrence": occ_dict(e_occs[0]) if e_occs else None}
        if detail:
            item["occurrences"] = [occ_dict(o) for o in e_occs]
        out.append(item)
    return out


def event_out(db, e: m.Event, detail=False) -> dict:
    return event_out_many(db, [e], detail=detail)[0]



# Public catalog TTL cache (45s): catalog pages are read-heavy and the DB is
# remote; auth/holds/orders/inventory are never cached. Disabled in
# local/test so writes are visible immediately there.
_CATALOG_CACHE: dict = {}
_CATALOG_TTL = 45.0


def _cache_get(key):
    if get_settings().environment in {"local", "test"}:
        return None
    hit = _CATALOG_CACHE.get(key)
    if hit and hit[0] > time.monotonic():
        return copy.deepcopy(hit[1])
    return None


def _cache_put(key, value):
    if get_settings().environment not in {"local", "test"}:
        _CATALOG_CACHE[key] = (time.monotonic() + _CATALOG_TTL, copy.deepcopy(value))
    return value


def catalog_cache_clear():
    _CATALOG_CACHE.clear()

# ---------- public catalog ----------
@router.get("/categories", operation_id="listCategories")
def categories(db: Session = Depends(get_db)):
    hit = _cache_get("categories")
    if hit is not None:
        return hit
    return _cache_put("categories", [{"id": str(c.id), "slug": c.slug, "name": c.name}
            for c in db.scalars(select(m.Category).order_by(m.Category.name))])


def _cursor_encode(v) -> str:
    return base64.urlsafe_b64encode(json.dumps(v).encode()).decode()


def _cursor_decode(c: str):
    try:
        return json.loads(base64.urlsafe_b64decode(c.encode()))
    except Exception:
        raise err(422, "INVALID_CURSOR", "Cursor is invalid.")


@router.get("/events", operation_id="listPublishedEvents")
def list_events(q: str | None = None, category: str | None = None, city: str | None = None,
                currency: str | None = None, max_price_minor: int | None = None,
                starts_after: datetime | None = None, starts_before: datetime | None = None,
                sort: str = Query("starts_at", pattern="^(starts_at|price_asc|price_desc|title)$"),
                cursor: str | None = None, limit: int = Query(50, ge=1, le=100),
                db: Session = Depends(get_db)):
    key = ("events", q, category, city, currency, max_price_minor,
           starts_after, starts_before, sort, cursor, limit)
    hit = _cache_get(key)
    if hit is not None:
        return hit
    # One row per event via its earliest matching scheduled occurrence.
    occ = select(m.EventOccurrence.event_id,
                 func.min(m.EventOccurrence.starts_at).label("next_start"),
                 func.min(m.TicketType.price_minor).label("min_price")) \
        .join(m.TicketType, m.TicketType.occurrence_id == m.EventOccurrence.id, isouter=True) \
        .where(m.EventOccurrence.status == "SCHEDULED", m.EventOccurrence.starts_at >= now())
    if city:
        occ = occ.join(m.Venue, m.Venue.id == m.EventOccurrence.venue_id) \
                 .where(func.lower(m.Venue.city) == city.lower())
    if currency:
        occ = occ.where(m.EventOccurrence.currency == currency.upper())
    if starts_after:
        occ = occ.where(m.EventOccurrence.starts_at >= starts_after)
    if starts_before:
        occ = occ.where(m.EventOccurrence.starts_at <= starts_before)
    occ = occ.group_by(m.EventOccurrence.event_id).subquery()

    stmt = select(m.Event, occ.c.next_start, occ.c.min_price).join(occ, occ.c.event_id == m.Event.id) \
        .where(m.Event.state == "PUBLISHED")
    if q:
        stmt = stmt.where(func.lower(m.Event.title).contains(q.lower()))
    if category:
        stmt = stmt.join(m.Category, m.Category.id == m.Event.category_id) \
                   .where(m.Category.slug == category)
    if max_price_minor is not None:
        stmt = stmt.where(occ.c.min_price <= max_price_minor)
    order = {"starts_at": (occ.c.next_start, m.Event.id),
             "price_asc": (occ.c.min_price, m.Event.id),
             "price_desc": (occ.c.min_price.desc(), m.Event.id),
             "title": (func.lower(m.Event.title), m.Event.id)}[sort]
    offset = _cursor_decode(cursor)["o"] if cursor else 0
    if not isinstance(offset, int) or offset < 0:
        raise err(422, "INVALID_CURSOR", "Cursor is invalid.")
    rows = db.execute(stmt.order_by(*order).offset(offset).limit(limit + 1)).all()
    items = event_out_many(db, [e for e, _, _ in rows[:limit]])
    nxt = _cursor_encode({"o": offset + limit}) if len(rows) > limit else None
    return _cache_put(key, {"items": items, "next_cursor": nxt})


@router.get("/events/{slug}", operation_id="getPublishedEvent")
def get_event(slug: str, db: Session = Depends(get_db)):
    hit = _cache_get(("event", slug))
    if hit is not None:
        return hit
    e = db.scalar(select(m.Event).where(m.Event.slug == slug, m.Event.state == "PUBLISHED"))
    if e is None:
        raise err(404, "NOT_FOUND", "Event not found.")
    return _cache_put(("event", slug), event_out(db, e, detail=True))


def venue_out(v: m.Venue) -> dict:
    return {"id": str(v.id), "organization_id": str(v.organization_id), "name": v.name,
            "slug": v.slug, "address": v.address, "city": v.city, "country_code": v.country_code,
            "timezone": v.timezone, "capacity": v.capacity, "description": v.description,
            "media_url": v.media_url, "status": v.status}


@router.get("/venues", operation_id="listVenues")
def list_venues(city: str | None = None, db: Session = Depends(get_db)):
    hit = _cache_get(("venues", city))
    if hit is not None:
        return hit
    stmt = select(m.Venue).where(m.Venue.status == "ACTIVE").order_by(m.Venue.name)
    if city:
        stmt = stmt.where(func.lower(m.Venue.city) == city.lower())
    return _cache_put(("venues", city), [venue_out(v) for v in db.scalars(stmt)])


@router.get("/venues/{slug}", operation_id="getVenue")
def get_venue(slug: str, db: Session = Depends(get_db)):
    hit = _cache_get(("venue", slug))
    if hit is not None:
        return hit
    v = db.scalar(select(m.Venue).where(m.Venue.slug == slug, m.Venue.status == "ACTIVE"))
    if v is None:
        raise err(404, "NOT_FOUND", "Venue not found.")
    out = venue_out(v)
    out["events"] = event_out_many(db, db.scalars(
        select(m.Event).join(m.EventOccurrence, m.EventOccurrence.event_id == m.Event.id)
        .where(m.EventOccurrence.venue_id == v.id, m.Event.state == "PUBLISHED")
        .distinct()).all())
    return _cache_put(("venue", slug), out)


@router.get("/organizations/{slug}/profile", operation_id="getOrganizationProfile")
def org_profile(slug: str, db: Session = Depends(get_db)):
    hit = _cache_get(("org", slug))
    if hit is not None:
        return hit
    org = db.scalar(select(m.Organization).where(
        m.Organization.slug == slug, m.Organization.status == "ACTIVE"))
    if org is None:
        raise err(404, "NOT_FOUND", "Organization not found.")
    events = db.scalars(select(m.Event).where(
        m.Event.organization_id == org.id, m.Event.state == "PUBLISHED")).all()
    return _cache_put(("org", slug), {"id": str(org.id), "slug": org.slug, "name": org.name,
            "status": org.status, "events": event_out_many(db, events)})


# ---------- organizer scope helpers ----------
WRITE = {"OWNER", "MANAGER"}
READ = {"OWNER", "MANAGER", "STAFF"}


def org_event(db, principal, event_id, roles=WRITE) -> m.Event:
    e = db.get(m.Event, event_id)
    if e is None:
        raise err(404, "NOT_FOUND", "Event not found.")
    authz.require_org_role(db, principal.user, e.organization_id, roles)
    return e


def org_venue(db, principal, venue_id, roles=WRITE) -> m.Venue:
    v = db.get(m.Venue, venue_id)
    if v is None:
        raise err(404, "NOT_FOUND", "Venue not found.")
    authz.require_org_role(db, principal.user, v.organization_id, roles)
    return v


def org_occurrence(db, principal, occurrence_id, roles=WRITE) -> m.EventOccurrence:
    o = db.get(m.EventOccurrence, occurrence_id)
    if o is None:
        raise err(404, "NOT_FOUND", "Occurrence not found.")
    e = db.get(m.Event, o.event_id)
    authz.require_org_role(db, principal.user, e.organization_id, roles)
    return o


def valid_tz(tz: str):
    try:
        ZoneInfo(tz)
    except (ZoneInfoNotFoundError, ValueError):
        raise err(422, "INVALID_TIMEZONE", "Timezone must be a valid IANA name.")


# ---------- venues & layouts ----------
class VenueIn(Strict):
    name: str = Field(min_length=1, max_length=200)
    slug: str = Field(pattern=SLUG, max_length=100)
    address: str = Field(min_length=1, max_length=300)
    city: str = Field(min_length=1, max_length=100)
    country_code: str = Field(pattern=r"^[A-Z]{2}$")
    timezone: str = Field(max_length=64)
    capacity: int | None = Field(default=None, gt=0)
    description: str | None = Field(default=None, max_length=2000)
    status: str = Field(default="DRAFT", pattern="^(DRAFT|ACTIVE|ARCHIVED)$")


@router.post("/organizations/{organization_id}/venues", status_code=201, operation_id="createVenue")
def create_venue(organization_id: uuid.UUID, body: VenueIn, db: Session = Depends(get_db),
                 principal: Principal = Depends(require_csrf)):
    authz.require_org_role(db, principal.user, organization_id, WRITE)
    valid_tz(body.timezone)
    if db.scalar(select(m.Venue).where(m.Venue.slug == body.slug)):
        raise err(409, "SLUG_TAKEN", "Venue slug is already used.")
    v = m.Venue(id=uuid.uuid4(), organization_id=organization_id, **body.model_dump())
    db.add(v); db.flush()
    return venue_out(v)


@router.get("/organizations/{organization_id}/venues", operation_id="listOrgVenues")
def list_org_venues(organization_id: uuid.UUID, db: Session = Depends(get_db),
                    principal: Principal = Depends(current_principal)):
    authz.require_org_role(db, principal.user, organization_id, READ)
    return [venue_out(v) for v in db.scalars(select(m.Venue).where(
        m.Venue.organization_id == organization_id).order_by(m.Venue.name))]


@router.patch("/venues/{venue_id}", operation_id="updateVenue")
def update_venue(venue_id: uuid.UUID, body: VenueIn, db: Session = Depends(get_db),
                 principal: Principal = Depends(require_csrf)):
    v = org_venue(db, principal, venue_id)
    valid_tz(body.timezone)
    clash = db.scalar(select(m.Venue).where(m.Venue.slug == body.slug, m.Venue.id != v.id))
    if clash:
        raise err(409, "SLUG_TAKEN", "Venue slug is already used.")
    for k, val in body.model_dump().items():
        setattr(v, k, val)
    db.flush()
    catalog_cache_clear()
    return venue_out(v)


class SeatIn(Strict):
    row_label: str = Field(min_length=1, max_length=10)
    seat_label: str = Field(min_length=1, max_length=10)
    x: float
    y: float
    accessible: bool = False


class SectionIn(Strict):
    name: str = Field(min_length=1, max_length=100)
    seats: list[SeatIn] = Field(min_length=1, max_length=5000)


class LayoutIn(Strict):
    sections: list[SectionIn] = Field(min_length=1, max_length=50)


def validate_geometry(body: LayoutIn):
    names = [s.name.lower() for s in body.sections]
    if len(set(names)) != len(names):
        raise err(422, "INVALID_LAYOUT", "Section names must be unique.")
    labels, positions = set(), set()
    for s in body.sections:
        for seat in s.seats:
            key = (s.name.lower(), seat.row_label.upper(), seat.seat_label)
            if key in labels:
                raise err(422, "INVALID_LAYOUT", f"Duplicate seat {seat.row_label}{seat.seat_label}.")
            labels.add(key)
            pos = (round(seat.x, 3), round(seat.y, 3))
            if pos in positions:
                raise err(422, "INVALID_LAYOUT", "Seat positions overlap.")
            positions.add(pos)


def layout_out(db, layout: m.VenueLayout) -> dict:
    sections = db.scalars(select(m.Section).where(m.Section.layout_id == layout.id)
                          .order_by(m.Section.sort_order)).all()
    out_sections = []
    for s in sections:
        seats = db.scalars(select(m.Seat).where(m.Seat.section_id == s.id)
                           .order_by(m.Seat.y, m.Seat.x)).all()
        out_sections.append({"id": str(s.id), "name": s.name, "seats": [
            {"id": str(x.id), "row_label": x.row_label, "seat_label": x.seat_label,
             "x": float(x.x), "y": float(x.y), "accessible": x.accessible} for x in seats]})
    return {"id": str(layout.id), "venue_id": str(layout.venue_id), "version": layout.version,
            "state": layout.state, "sections": out_sections,
            "seat_count": sum(len(s["seats"]) for s in out_sections)}


def _fill_layout(db, layout, body: LayoutIn):
    for i, s in enumerate(body.sections):
        sec = m.Section(id=uuid.uuid4(), layout_id=layout.id, name=s.name, sort_order=i)
        db.add(sec); db.flush()
        for seat in s.seats:
            db.add(m.Seat(id=uuid.uuid4(), layout_id=layout.id, section_id=sec.id,
                          row_label=seat.row_label, seat_label=seat.seat_label,
                          x=seat.x, y=seat.y, accessible=seat.accessible))
    db.flush()
    catalog_cache_clear()


@router.post("/venues/{venue_id}/layouts", status_code=201, operation_id="createLayoutDraft")
def create_layout(venue_id: uuid.UUID, body: LayoutIn, db: Session = Depends(get_db),
                  principal: Principal = Depends(require_csrf)):
    v = org_venue(db, principal, venue_id)
    validate_geometry(body)
    version = (db.scalar(select(func.max(m.VenueLayout.version)).where(
        m.VenueLayout.venue_id == v.id)) or 0) + 1
    layout = m.VenueLayout(id=uuid.uuid4(), venue_id=v.id, version=version, state="DRAFT")
    db.add(layout); db.flush()
    _fill_layout(db, layout, body)
    return layout_out(db, layout)


@router.get("/venues/{venue_id}/layouts", operation_id="listLayouts")
def list_layouts(venue_id: uuid.UUID, db: Session = Depends(get_db),
                 principal: Principal = Depends(current_principal)):
    v = org_venue(db, principal, venue_id, READ)
    return [layout_out(db, l) for l in db.scalars(select(m.VenueLayout).where(
        m.VenueLayout.venue_id == v.id).order_by(m.VenueLayout.version))]


@router.put("/layouts/{layout_id}", operation_id="replaceLayoutDraft")
def replace_layout(layout_id: uuid.UUID, body: LayoutIn, db: Session = Depends(get_db),
                   principal: Principal = Depends(require_csrf)):
    layout = db.get(m.VenueLayout, layout_id)
    if layout is None:
        raise err(404, "NOT_FOUND", "Layout not found.")
    org_venue(db, principal, layout.venue_id)
    if layout.state != "DRAFT":
        raise err(409, "LAYOUT_IMMUTABLE", "Published layouts cannot be modified; create a new version.")
    validate_geometry(body)
    for sec in db.scalars(select(m.Section).where(m.Section.layout_id == layout.id)):
        db.query(m.Seat).filter(m.Seat.section_id == sec.id).delete()
        db.delete(sec)
    db.flush()
    catalog_cache_clear()
    _fill_layout(db, layout, body)
    return layout_out(db, layout)


@router.post("/layouts/{layout_id}/publish", operation_id="publishLayout")
def publish_layout(layout_id: uuid.UUID, db: Session = Depends(get_db),
                   principal: Principal = Depends(require_csrf)):
    layout = db.get(m.VenueLayout, layout_id)
    if layout is None:
        raise err(404, "NOT_FOUND", "Layout not found.")
    org_venue(db, principal, layout.venue_id)
    if layout.state == "PUBLISHED":
        return layout_out(db, layout)
    if layout.state != "DRAFT":
        raise err(409, "LAYOUT_IMMUTABLE", "Archived layouts cannot be published.")
    count = db.scalar(select(func.count()).select_from(m.Seat).where(m.Seat.layout_id == layout.id))
    if not count:
        raise err(422, "INVALID_LAYOUT", "Layout has no seats.")
    layout.state = "PUBLISHED"
    db.flush()
    catalog_cache_clear()
    return layout_out(db, layout)


# ---------- organizer events & lifecycle ----------
class EventIn(Strict):
    category_slug: str = Field(pattern=SLUG)
    slug: str = Field(pattern=SLUG, max_length=100)
    title: str = Field(min_length=1, max_length=200)
    description: str = Field(min_length=1, max_length=5000)
    cover_url: str | None = Field(default=None, max_length=500)
    policy_text: str | None = Field(default=None, max_length=5000)


def _category(db, slug):
    cat = db.scalar(select(m.Category).where(m.Category.slug == slug))
    if cat is None:
        raise err(422, "UNKNOWN_CATEGORY", "Category does not exist.")
    return cat


@router.post("/organizations/{organization_id}/events", status_code=201, operation_id="createEvent")
def create_event(organization_id: uuid.UUID, body: EventIn, db: Session = Depends(get_db),
                 principal: Principal = Depends(require_csrf)):
    authz.require_org_role(db, principal.user, organization_id, WRITE)
    if db.scalar(select(m.Event).where(m.Event.slug == body.slug)):
        raise err(409, "SLUG_TAKEN", "Event slug is already used.")
    e = m.Event(id=uuid.uuid4(), organization_id=organization_id,
                category_id=_category(db, body.category_slug).id, state="DRAFT",
                **body.model_dump(exclude={"category_slug"}))
    db.add(e); db.flush()
    return event_out(db, e, detail=True)


@router.get("/organizations/{organization_id}/events", operation_id="listOrgEvents")
def list_org_events(organization_id: uuid.UUID, state: str | None = None,
                    db: Session = Depends(get_db),
                    principal: Principal = Depends(current_principal)):
    authz.require_org_role(db, principal.user, organization_id, READ)
    stmt = select(m.Event).where(m.Event.organization_id == organization_id)
    if state:
        stmt = stmt.where(m.Event.state == state)
    return event_out_many(db, db.scalars(stmt.order_by(m.Event.created_at.desc())).all())


@router.get("/studio/events/{event_id}", operation_id="getStudioEvent")
def get_studio_event(event_id: uuid.UUID, db: Session = Depends(get_db),
                     principal: Principal = Depends(current_principal)):
    return event_out(db, org_event(db, principal, event_id, READ), detail=True)


@router.patch("/studio/events/{event_id}", operation_id="updateEvent")
def update_event(event_id: uuid.UUID, body: EventIn, db: Session = Depends(get_db),
                 principal: Principal = Depends(require_csrf)):
    e = org_event(db, principal, event_id)
    if e.state in {"PUBLISHED", "CANCELLED", "ARCHIVED"}:
        raise err(409, "EVENT_LOCKED", "Published/cancelled/archived events cannot be edited.")
    clash = db.scalar(select(m.Event).where(m.Event.slug == body.slug, m.Event.id != e.id))
    if clash:
        raise err(409, "SLUG_TAKEN", "Event slug is already used.")
    e.category_id = _category(db, body.category_slug).id
    for k, v in body.model_dump(exclude={"category_slug"}).items():
        setattr(e, k, v)
    e.updated_at = now()
    db.flush()
    catalog_cache_clear()
    return event_out(db, e, detail=True)


def _inventory_complete(db, e: m.Event) -> list[str]:
    problems = []
    occs = db.scalars(select(m.EventOccurrence).where(
        m.EventOccurrence.event_id == e.id, m.EventOccurrence.status == "SCHEDULED")).all()
    if not occs:
        return ["no occurrence"]
    for o in occs:
        types = db.scalars(select(m.TicketType).where(m.TicketType.occurrence_id == o.id)).all()
        if not types:
            problems.append(f"occurrence {o.id} has no ticket types")
            continue
        if o.layout_id:
            seats = db.scalar(select(func.count()).select_from(m.Seat)
                              .where(m.Seat.layout_id == o.layout_id))
            mapped = db.scalar(select(func.count()).select_from(m.EventSeatInventory)
                               .where(m.EventSeatInventory.occurrence_id == o.id))
            if mapped != seats:
                problems.append(f"occurrence {o.id} maps {mapped}/{seats} seats")
    return problems


TRANSITIONS = {
    "submit": ({"DRAFT", "REJECTED"}, "PENDING_REVIEW", "org"),
    "approve": ({"PENDING_REVIEW"}, "APPROVED", "admin"),
    "reject": ({"PENDING_REVIEW"}, "REJECTED", "admin"),
    "publish": ({"APPROVED"}, "PUBLISHED", "org"),
    "cancel": ({"DRAFT", "PENDING_REVIEW", "APPROVED", "PUBLISHED"}, "CANCELLED", "org"),
    "archive": ({"DRAFT", "REJECTED", "CANCELLED"}, "ARCHIVED", "org"),
    "unpublish": ({"PUBLISHED"}, "APPROVED", "admin"),
}


class TransitionIn(Strict):
    reason: str | None = Field(default=None, max_length=1000)


@router.post("/studio/events/{event_id}/actions/{action}", operation_id="eventLifecycle")
def lifecycle(event_id: uuid.UUID, action: str, body: TransitionIn,
              db: Session = Depends(get_db), principal: Principal = Depends(require_csrf)):
    if action not in TRANSITIONS:
        raise err(404, "NOT_FOUND", "Unknown action.")
    allowed, target, who = TRANSITIONS[action]
    e = db.get(m.Event, event_id)
    if e is None:
        raise err(404, "NOT_FOUND", "Event not found.")
    if who == "admin":
        if not authz.is_platform_admin(db, principal.user):
            raise err(403, "FORBIDDEN", "Platform admin permission required.")
    else:
        authz.require_org_role(db, principal.user, e.organization_id, WRITE)
    if e.state not in allowed:
        raise err(409, "INVALID_TRANSITION", f"Cannot {action} an event in state {e.state}.")
    if action in {"reject", "unpublish"} and not (body.reason or "").strip():
        raise err(422, "REASON_REQUIRED", "A reason is required.")
    if action in {"submit", "publish"}:
        problems = _inventory_complete(db, e)
        if problems:
            raise err(422, "INCOMPLETE_INVENTORY", "Event inventory is incomplete.",
                      {"problems": problems})
    e.state = target
    e.updated_at = now()
    if action in {"approve", "reject", "unpublish"}:
        db.add(m.ModerationDecision(id=uuid.uuid4(), event_id=e.id, actor_id=principal.user.id,
                                    outcome={"approve": "APPROVED", "reject": "REJECTED",
                                             "unpublish": "UNPUBLISHED"}[action],
                                    reason=body.reason))
    if action == "cancel":
        for o in db.scalars(select(m.EventOccurrence).where(m.EventOccurrence.event_id == e.id)):
            o.status = "CANCELLED"
    authz.audit(db, principal.user, e.organization_id, f"event.{action}", "event", e.id)
    db.flush()
    catalog_cache_clear()
    return event_out(db, e, detail=True)


# ---------- occurrences, ticket types, inventory mapping ----------
class OccurrenceIn(Strict):
    venue_id: uuid.UUID
    layout_id: uuid.UUID | None = None
    starts_at: datetime
    ends_at: datetime
    timezone: str = Field(max_length=64)
    currency: str = Field(pattern=r"^[A-Z]{3}$")
    sales_open_at: datetime
    sales_close_at: datetime


@router.post("/studio/events/{event_id}/occurrences", status_code=201, operation_id="createOccurrence")
def create_occurrence(event_id: uuid.UUID, body: OccurrenceIn, db: Session = Depends(get_db),
                      principal: Principal = Depends(require_csrf)):
    e = org_event(db, principal, event_id)
    if e.state in {"PUBLISHED", "CANCELLED", "ARCHIVED"}:
        raise err(409, "EVENT_LOCKED", "Occurrences cannot be added in this state.")
    venue = db.get(m.Venue, body.venue_id)
    if venue is None or venue.organization_id != e.organization_id:
        raise err(422, "VENUE_SCOPE", "Venue must belong to the event organization.")
    valid_tz(body.timezone)
    if body.layout_id:
        layout = db.get(m.VenueLayout, body.layout_id)
        if layout is None or layout.venue_id != venue.id:
            raise err(422, "LAYOUT_SCOPE", "Layout does not belong to this venue.")
        if layout.state != "PUBLISHED":
            raise err(422, "LAYOUT_NOT_PUBLISHED", "Only published layouts can host occurrences.")
    if not (body.starts_at < body.ends_at and body.sales_open_at < body.sales_close_at
            and body.sales_close_at <= body.ends_at):
        raise err(422, "INVALID_TIMES", "Occurrence/sales times are inconsistent.")
    o = m.EventOccurrence(id=uuid.uuid4(), event_id=e.id, status="SCHEDULED", **body.model_dump())
    db.add(o); db.flush()
    return occ_out(db, o)


class TicketTypeIn(Strict):
    name: str = Field(min_length=1, max_length=100)
    kind: str = Field(pattern="^(RESERVED|GENERAL_ADMISSION)$")
    price_minor: int = Field(ge=0)
    capacity: int | None = Field(default=None, ge=0)


@router.post("/occurrences/{occurrence_id}/ticket-types", status_code=201, operation_id="createTicketType")
def create_ticket_type(occurrence_id: uuid.UUID, body: TicketTypeIn, db: Session = Depends(get_db),
                       principal: Principal = Depends(require_csrf)):
    o = org_occurrence(db, principal, occurrence_id)
    if body.kind == "GENERAL_ADMISSION" and body.capacity is None:
        raise err(422, "CAPACITY_REQUIRED", "GA ticket types require capacity.")
    if body.kind == "RESERVED" and body.capacity is not None:
        raise err(422, "CAPACITY_FORBIDDEN", "Reserved capacity comes from mapped seats.")
    if body.kind == "RESERVED" and not o.layout_id:
        raise err(422, "NO_LAYOUT", "Reserved types need a layout occurrence.")
    if db.scalar(select(m.TicketType).where(m.TicketType.occurrence_id == o.id,
                                            m.TicketType.name == body.name)):
        raise err(409, "NAME_TAKEN", "Ticket type name already exists for this occurrence.")
    t = m.TicketType(id=uuid.uuid4(), occurrence_id=o.id, **body.model_dump())
    db.add(t); db.flush()
    return {"id": str(t.id), "occurrence_id": str(o.id), "name": t.name, "kind": t.kind,
            "price_minor": t.price_minor, "currency": o.currency, "capacity": t.capacity}


class MappingIn(Strict):
    assignments: list[dict]  # [{ticket_type_id, seat_ids:[...]}]


@router.put("/occurrences/{occurrence_id}/inventory-mapping", operation_id="mapInventory")
def map_inventory(occurrence_id: uuid.UUID, body: MappingIn, db: Session = Depends(get_db),
                  principal: Principal = Depends(require_csrf)):
    o = org_occurrence(db, principal, occurrence_id)
    if not o.layout_id:
        raise err(422, "NO_LAYOUT", "GA occurrences have no seat mapping.")
    existing = db.scalars(select(m.EventSeatInventory).where(
        m.EventSeatInventory.occurrence_id == o.id)).all()
    if any(x.state in {"HELD", "SOLD"} for x in existing):
        raise err(409, "INVENTORY_IN_USE", "Held/sold inventory cannot be remapped.")
    layout_seats = {str(s.id) for s in db.scalars(select(m.Seat).where(m.Seat.layout_id == o.layout_id))}
    seen: dict[str, uuid.UUID] = {}
    for a in body.assignments:
        try:
            type_id = uuid.UUID(str(a["ticket_type_id"]))
            seat_ids = [str(uuid.UUID(str(s))) for s in a["seat_ids"]]
        except Exception:
            raise err(422, "INVALID_MAPPING", "Assignments need ticket_type_id and seat_ids.")
        t = db.get(m.TicketType, type_id)
        if t is None or t.occurrence_id != o.id or t.kind != "RESERVED":
            raise err(422, "INVALID_MAPPING", "Ticket type is not a reserved type of this occurrence.")
        for sid in seat_ids:
            if sid not in layout_seats:
                raise err(422, "INVALID_MAPPING", "Seat does not belong to the occurrence layout.")
            if sid in seen:
                raise err(422, "INVALID_MAPPING", "Each seat maps to exactly one ticket type.")
            seen[sid] = type_id
    if set(seen) != layout_seats:
        raise err(422, "INCOMPLETE_MAPPING",
                  f"Mapping covers {len(seen)}/{len(layout_seats)} seats; every seat must be mapped.")
    blocked = {str(x.seat_id) for x in existing if x.state == "BLOCKED"}
    db.query(m.EventSeatInventory).filter(m.EventSeatInventory.occurrence_id == o.id).delete()
    db.flush()
    catalog_cache_clear()
    for sid, type_id in seen.items():
        db.add(m.EventSeatInventory(occurrence_id=o.id, seat_id=uuid.UUID(sid), layout_id=o.layout_id,
                                    ticket_type_id=type_id,
                                    state="BLOCKED" if sid in blocked else "AVAILABLE"))
    o.inventory_version += 1
    db.flush()
    catalog_cache_clear()
    return {"occurrence_id": str(o.id), "mapped_seats": len(seen),
            "inventory_version": o.inventory_version}


# ---------- promos ----------
class PromoIn(Strict):
    code: str = Field(min_length=3, max_length=40, pattern=r"^[A-Za-z0-9_-]+$")
    discount_kind: str = Field(pattern="^(FIXED_MINOR|PERCENT_BPS)$")
    value: int = Field(gt=0)
    max_redemptions: int | None = Field(default=None, gt=0)
    starts_at: datetime | None = None
    expires_at: datetime | None = None
    active: bool = True


def promo_out(p: m.PromoCode) -> dict:
    return {"id": str(p.id), "occurrence_id": str(p.occurrence_id), "code": p.code,
            "discount_kind": p.discount_kind, "value": p.value,
            "max_redemptions": p.max_redemptions, "active": p.active,
            "starts_at": p.starts_at.isoformat() if p.starts_at else None,
            "expires_at": p.expires_at.isoformat() if p.expires_at else None}


@router.post("/occurrences/{occurrence_id}/promo-codes", status_code=201, operation_id="createPromo")
def create_promo(occurrence_id: uuid.UUID, body: PromoIn, db: Session = Depends(get_db),
                 principal: Principal = Depends(require_csrf)):
    o = org_occurrence(db, principal, occurrence_id)
    if body.discount_kind == "PERCENT_BPS" and body.value > 10000:
        raise err(422, "INVALID_PROMO", "Percent discount cannot exceed 100%.")
    if body.starts_at and body.expires_at and body.starts_at >= body.expires_at:
        raise err(422, "INVALID_PROMO", "Promo window is inconsistent.")
    code = body.code.upper()
    if db.scalar(select(m.PromoCode).where(m.PromoCode.occurrence_id == o.id,
                                           func.upper(m.PromoCode.code) == code)):
        raise err(409, "CODE_TAKEN", "Promo code already exists for this occurrence.")
    p = m.PromoCode(id=uuid.uuid4(), occurrence_id=o.id, **{**body.model_dump(), "code": code})
    db.add(p); db.flush()
    return promo_out(p)


@router.get("/occurrences/{occurrence_id}/promo-codes", operation_id="listPromos")
def list_promos(occurrence_id: uuid.UUID, db: Session = Depends(get_db),
                principal: Principal = Depends(current_principal)):
    o = org_occurrence(db, principal, occurrence_id, READ)
    return [promo_out(p) for p in db.scalars(select(m.PromoCode).where(
        m.PromoCode.occurrence_id == o.id))]


def promo_discount(p: m.PromoCode, subtotal: int) -> int:
    if p.discount_kind == "PERCENT_BPS":
        return subtotal * p.value // 10000
    return min(p.value, subtotal)


def find_valid_promo(db, occurrence_id, code: str) -> m.PromoCode:
    p = db.scalar(select(m.PromoCode).where(
        m.PromoCode.occurrence_id == occurrence_id, func.upper(m.PromoCode.code) == code.upper()))
    if p is None or not p.active:
        raise err(422, "PROMO_INVALID", "Promo code is not valid.")
    t = now()
    if (p.starts_at and t < p.starts_at) or (p.expires_at and t > p.expires_at):
        raise err(422, "PROMO_INVALID", "Promo code is outside its validity window.")
    return p


class PromoValidateIn(Strict):
    code: str = Field(min_length=1, max_length=40)


@router.post("/occurrences/{occurrence_id}/promo-codes/validate", operation_id="validatePromo")
def validate_promo(occurrence_id: uuid.UUID, body: PromoValidateIn, db: Session = Depends(get_db),
                   principal: Principal = Depends(current_principal)):
    o = db.get(m.EventOccurrence, occurrence_id)
    if o is None:
        raise err(404, "NOT_FOUND", "Occurrence not found.")
    p = find_valid_promo(db, o.id, body.code)
    used = db.scalar(select(func.count()).select_from(m.PromoRedemption).where(
        m.PromoRedemption.promo_code_id == p.id, m.PromoRedemption.state.in_(["HELD", "CONSUMED"])))
    if p.max_redemptions is not None and used >= p.max_redemptions:
        raise err(422, "PROMO_EXHAUSTED", "Promo code has no redemptions left.")
    return {"valid": True, "code": p.code, "discount_kind": p.discount_kind,
            "value": p.value, "currency": o.currency}


# ---------- favorites ----------
@router.put("/favorites/{event_id}", operation_id="addFavorite")
def add_favorite(event_id: uuid.UUID, db: Session = Depends(get_db),
                 principal: Principal = Depends(require_csrf)):
    e = db.get(m.Event, event_id)
    if e is None or e.state != "PUBLISHED":
        raise err(404, "NOT_FOUND", "Event not found.")
    if db.get(m.Favorite, (principal.user.id, event_id)) is None:
        db.add(m.Favorite(user_id=principal.user.id, event_id=event_id))
        db.flush()
        catalog_cache_clear()
    return {"event_id": str(event_id), "favorite": True}


@router.delete("/favorites/{event_id}", operation_id="removeFavorite")
def remove_favorite(event_id: uuid.UUID, db: Session = Depends(get_db),
                    principal: Principal = Depends(require_csrf)):
    row = db.get(m.Favorite, (principal.user.id, event_id))
    if row is not None:
        db.delete(row); db.flush()
    return {"event_id": str(event_id), "favorite": False}


@router.get("/favorites", operation_id="listFavorites")
def list_favorites(db: Session = Depends(get_db),
                   principal: Principal = Depends(current_principal)):
    events = db.scalars(select(m.Event).join(m.Favorite, m.Favorite.event_id == m.Event.id)
                        .where(m.Favorite.user_id == principal.user.id,
                               m.Event.state == "PUBLISHED")).all()
    return event_out_many(db, events)


# ---------- local media adapter (no external credential) ----------
MAGIC = [(b"\xff\xd8\xff", "jpg", "image/jpeg"), (b"\x89PNG\r\n\x1a\n", "png", "image/png")]


def sniff(data: bytes):
    for magic, ext, mime in MAGIC:
        if data.startswith(magic):
            return ext, mime
    if len(data) > 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp", "image/webp"
    return None


@router.post("/media/upload", status_code=201, operation_id="uploadMedia")
async def upload_media(request: Request, db: Session = Depends(get_db),
                       principal: Principal = Depends(require_csrf)):
    settings = get_settings()
    data = await request.body()
    if not data or len(data) > settings.media_max_bytes:
        raise err(422, "INVALID_MEDIA", f"Upload must be 1..{settings.media_max_bytes} bytes.")
    kind = sniff(data)
    if kind is None:
        raise err(422, "INVALID_MEDIA", "Only JPEG/PNG/WebP images are accepted (checked by content).")
    ext, mime = kind
    name = f"{hashlib.sha256(data).hexdigest()[:32]}.{ext}"
    os.makedirs(settings.media_dir, exist_ok=True)
    path = os.path.join(settings.media_dir, name)
    if not os.path.exists(path):
        with open(path, "wb") as f:
            f.write(data)
    return {"url": f"/api/v1/media/{name}", "content_type": mime, "size_bytes": len(data),
            "adapter": "local"}


@router.get("/media/{name}", operation_id="getMedia")
def get_media(name: str):
    if not re.fullmatch(r"[a-f0-9]{32}\.(jpg|png|webp)", name):
        raise err(404, "NOT_FOUND", "Media not found.")
    path = os.path.join(get_settings().media_dir, name)
    if not os.path.isfile(path):
        raise err(404, "NOT_FOUND", "Media not found.")
    return FileResponse(path)
