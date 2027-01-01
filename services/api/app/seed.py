"""Deterministic fictional demo seed. Local/demo/test environments only.

Mirrors the frontend demo fixture (canonical After Hours Live: 20 Feb 2027
8:00 PM America/Los_Angeles, Rivermere Concert Hall, Standard $60 / VIP $120,
rows A-H x 20, centre aisle after seat 10, A/B VIP, C-H Standard).
One verified demo customer is seeded (demo@ventora.example.com, password
published in the sign-in hint, test mode only) so the booking flow is
completable while email verification is local-capture. No orders/payments,
no admin credentials are seeded.
GA capacities are fictional demo capacities (frontend leaves them unknown).
"""
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app import models as m
from app.core.config import get_settings
from app.core.security import hash_password

DEMO_CUSTOMER_EMAIL = "demo@ventora.example.com"
DEMO_CUSTOMER_PASSWORD = "VentoraDemo2027!"  # demo-only, shown in sign-in hint

NS = uuid.UUID("7c9e6679-7425-40de-944b-e07fc1f90ae7")
TZ = "America/Los_Angeles"


def uid(key: str) -> uuid.UUID:
    return uuid.uuid5(NS, f"ventora:{key}")


def dt(s: str) -> datetime:
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


CATEGORIES = [("music", "Music"), ("sports", "Sports"), ("comedy", "Comedy"),
              ("arts", "Arts & culture"), ("conferences", "Conferences")]
ORGS = [("after-hours-touring", "After Hours Touring"), ("city-sports-group", "City Sports Group"),
        ("lantern-presents", "Lantern Presents"), ("design-forward-collective", "Design Forward Collective"),
        ("aurora-arts-trust", "Aurora Arts Trust")]
# slug, name, city, address, owning org slug
VENUES = [
    ("rivermere-concert-hall", "Rivermere Concert Hall", "Lakeview", "245 Rivermere Ave, Lakeview", "after-hours-touring"),
    ("grand-city-arena", "Grand City Arena", "Lakeview", "1 Arena Way, Lakeview", "city-sports-group"),
    ("the-lantern-house", "The Lantern House", "Lakeview", "88 Lantern Lane, Lakeview", "lantern-presents"),
    ("summit-convention-center", "Summit Convention Center", "Northgate", "400 Summit Blvd, Northgate", "design-forward-collective"),
    ("the-velvet-room", "The Velvet Room", "Lakeview", "12 Velvet Court, Lakeview", "lantern-presents"),
    ("aurora-gallery", "Aurora Gallery", "Northgate", "7 Aurora Square, Northgate", "aurora-arts-trust"),
]
# slug, title, category, org
EVENTS = [
    ("after-hours-live", "After Hours Live", "music", "after-hours-touring"),
    ("city-arena-finals", "City Arena Finals", "sports", "city-sports-group"),
    ("the-comedy-room", "The Comedy Room", "comedy", "lantern-presents"),
    ("design-forward", "Design Forward", "conferences", "design-forward-collective"),
    ("midnight-jazz", "Midnight Jazz", "music", "lantern-presents"),
    ("aurora-art-week", "Aurora Art Week", "arts", "aurora-arts-trust"),
]
# key, event slug, venue slug, layout key|None, start, end, [(name,kind,minor,capacity)]
OCCURRENCES = [
    ("occ-after-hours-live", "after-hours-live", "rivermere-concert-hall", "layout-rivermere-v1",
     "2027-02-21T04:00:00Z", "2027-02-21T06:30:00Z",
     [("Standard", "RESERVED", 6000, None), ("VIP", "RESERVED", 12000, None)]),
    ("occ-after-hours-live-2", "after-hours-live", "rivermere-concert-hall", "layout-rivermere-v1",
     "2027-02-22T03:00:00Z", "2027-02-22T05:30:00Z",
     [("Standard", "RESERVED", 6000, None), ("VIP", "RESERVED", 12000, None)]),
    ("occ-city-arena-finals", "city-arena-finals", "grand-city-arena", None,
     "2027-02-22T02:00:00Z", "2027-02-22T05:00:00Z",
     [("General admission", "GENERAL_ADMISSION", 6900, 5000), ("Premium", "GENERAL_ADMISSION", 12900, 1000)]),
    ("occ-the-comedy-room", "the-comedy-room", "the-lantern-house", None,
     "2027-02-27T04:30:00Z", "2027-02-27T06:00:00Z",
     [("General admission", "GENERAL_ADMISSION", 2900, 180), ("Front row", "GENERAL_ADMISSION", 4900, 40)]),
    ("occ-design-forward", "design-forward", "summit-convention-center", None,
     "2027-03-04T17:00:00Z", "2027-03-05T01:00:00Z",
     [("Standard pass", "GENERAL_ADMISSION", 14900, 800), ("Pro pass", "GENERAL_ADMISSION", 24900, 200)]),
    ("occ-midnight-jazz", "midnight-jazz", "the-velvet-room", "layout-velvet-room-v1",
     "2027-02-28T05:00:00Z", "2027-02-28T07:00:00Z",
     [("Standard", "RESERVED", 4500, None), ("VIP table", "RESERVED", 8500, None)]),
    ("occ-aurora-art-week", "aurora-art-week", "aurora-gallery", None,
     "2027-03-06T18:00:00Z", "2027-03-07T02:00:00Z",
     [("Day pass", "GENERAL_ADMISSION", 2500, 600), ("Week pass", "GENERAL_ADMISSION", 4000, 300)]),
]


def _layout(db: Session, key: str, venue_slug: str, rows: list[str], per_row: int,
            vip_rows: set[str]) -> m.VenueLayout:
    layout = db.get(m.VenueLayout, uid(key))
    if layout:
        return layout
    layout = m.VenueLayout(id=uid(key), venue_id=uid(f"venue:{venue_slug}"), version=1, state="PUBLISHED")
    db.add(layout)
    db.flush()
    vip = m.Section(id=uid(f"{key}:vip"), layout_id=layout.id, name="VIP", sort_order=0)
    std = m.Section(id=uid(f"{key}:standard"), layout_id=layout.id, name="Standard", sort_order=1)
    db.add_all([vip, std])
    db.flush()
    for r, row in enumerate(rows):
        section = vip if row in vip_rows else std
        for n in range(1, per_row + 1):
            aisle = 1 if n > per_row // 2 else 0  # centre aisle after seat 10 (of 20)
            db.add(m.Seat(id=uid(f"{key}:seat:{row}{n}"), layout_id=layout.id, section_id=section.id,
                          row_label=row, seat_label=str(n), x=n + aisle, y=r,
                          accessible=(row == rows[-1] and n in (1, per_row))))
    db.flush()
    return layout


def seed(db: Session) -> dict:
    if not get_settings().seed_allowed:
        raise RuntimeError("Seed is only permitted in local/demo/test environments.")
    for slug, name in CATEGORIES:
        if not db.get(m.Category, uid(f"category:{slug}")):
            db.add(m.Category(id=uid(f"category:{slug}"), slug=slug, name=name))
    for slug, name in ORGS:
        if not db.get(m.Organization, uid(f"org:{slug}")):
            db.add(m.Organization(id=uid(f"org:{slug}"), slug=slug, name=name, status="ACTIVE"))
    db.flush()
    for slug, name, city, address, org in VENUES:
        venue = db.get(m.Venue, uid(f"venue:{slug}"))
        description = f"{name} — live events, reserved seating and general admission."
        if venue is None:
            db.add(m.Venue(id=uid(f"venue:{slug}"), organization_id=uid(f"org:{org}"), name=name,
                           slug=slug, address=address, city=city, country_code="US", timezone=TZ,
                           description=description, status="ACTIVE"))
        elif "fictional" in (venue.description or "").lower() or "demo" in (venue.description or "").lower():
            venue.description = description
    db.flush()
    _layout(db, "layout-rivermere-v1", "rivermere-concert-hall", list("ABCDEFGH"), 20, {"A", "B"})
    _layout(db, "layout-velvet-room-v1", "the-velvet-room", list("ABCD"), 10, {"A"})
    for slug, title, cat, org in EVENTS:
        event = db.get(m.Event, uid(f"event:{slug}"))
        description = f"{title} live on VENTORA. Book your tickets in minutes."
        policy = "Tickets are issued to your account after payment. Present your signed QR at entry."
        if event is None:
            db.add(m.Event(id=uid(f"event:{slug}"), organization_id=uid(f"org:{org}"),
                           category_id=uid(f"category:{cat}"), slug=slug, title=title,
                           description=description,
                           state="PUBLISHED", cover_url=f"/images/events/{slug}.webp",
                           policy_text=policy))
        else:
            if "fictional" in (event.description or "").lower() or "demo" in (event.description or "").lower():
                event.description = description
            if "demo" in (event.policy_text or "").lower() or "test" in (event.policy_text or "").lower():
                event.policy_text = policy
    db.flush()
    # Demo sales already open (past date) so booking flows are testable now.
    sales_open = datetime(2026, 12, 1, tzinfo=timezone.utc)
    for key, event_slug, venue_slug, layout_key, start, end, tiers in OCCURRENCES:
        occ = db.get(m.EventOccurrence, uid(key))
        if occ is not None and occ.sales_open_at > sales_open:
            occ.sales_open_at = sales_open
        if occ is None:
            occ = m.EventOccurrence(
                id=uid(key), event_id=uid(f"event:{event_slug}"), venue_id=uid(f"venue:{venue_slug}"),
                layout_id=uid(layout_key) if layout_key else None,
                starts_at=dt(start), ends_at=dt(end), timezone=TZ, currency="USD",
                sales_open_at=sales_open, sales_close_at=dt(start), status="SCHEDULED")
            db.add(occ)
            db.flush()
            tier_by_name = {}
            for name, kind, minor, capacity in tiers:
                t = m.TicketType(id=uid(f"{key}:tier:{name}"), occurrence_id=occ.id, name=name,
                                 kind=kind, price_minor=minor, capacity=capacity)
                db.add(t)
                tier_by_name[name] = t
            db.flush()
            if layout_key:
                seats = db.scalars(select(m.Seat).where(m.Seat.layout_id == occ.layout_id)).all()
                vip_name = next(n for n, k, *_ in tiers if "VIP" in n)
                std_name = next(n for n, k, *_ in tiers if "VIP" not in n)
                # Velvet Room demo geometry: row A is VIP; Rivermere: rows A/B VIP.
                vip_rows = {"A", "B"} if "rivermere" in layout_key else {"A"}
                for seat in seats:
                    tier = tier_by_name[vip_name if seat.row_label in vip_rows else std_name]
                    blocked = (layout_key == "layout-rivermere-v1" and seat.row_label == "H"
                               and seat.seat_label in ("1", "20"))
                    db.add(m.EventSeatInventory(occurrence_id=occ.id, seat_id=seat.id,
                                                layout_id=occ.layout_id, ticket_type_id=tier.id,
                                                state="BLOCKED" if blocked else "AVAILABLE"))
    db.flush()
    # Verified demo customer (idempotent upsert): Argon2id hash at seed time,
    # plaintext never stored. Seed guard above restricts to local/demo/test.
    demo_user = db.scalar(select(m.User).where(m.User.email == DEMO_CUSTOMER_EMAIL))
    if demo_user is None:
        demo_user = m.User(id=uid("user:demo-customer"), email=DEMO_CUSTOMER_EMAIL,
                           display_name="Guest Customer",
                           password_hash=hash_password(DEMO_CUSTOMER_PASSWORD),
                           status="ACTIVE", verified_at=datetime.now(timezone.utc))
        db.add(demo_user)
    else:
        demo_user.display_name = "Guest Customer"
        demo_user.password_hash = hash_password(DEMO_CUSTOMER_PASSWORD)
        demo_user.status = "ACTIVE"
        if demo_user.verified_at is None:
            demo_user.verified_at = datetime.now(timezone.utc)
    db.flush()
    return {"categories": len(CATEGORIES), "organizations": len(ORGS), "venues": len(VENUES),
            "events": len(EVENTS), "occurrences": len(OCCURRENCES), "demo_users": 1}


if __name__ == "__main__":
    from app.core.db import SessionLocal

    with SessionLocal() as session:
        print(seed(session))
        session.commit()
