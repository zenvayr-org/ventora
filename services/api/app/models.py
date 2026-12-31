"""SQLAlchemy models for the full drafted VENTORA schema.

Source: architecture-package 02_SCHEMA_DRAFT.sql (33 tables), reviewed.
Documented additions beyond the draft:
- auth_tokens: single-use verification/reset token *digests* (never raw).
- organization_invitations: scoped team invitations (digest, expiry, role).
- sessions.family_id/client/last_used_at: refresh rotation + replay revocation.
- users.updated_at; venues.slug/capacity/accessibility (frontend contract);
  events cover/policy already drafted; orders contact snapshot columns.
- event_occurrences.layout_id is NULLABLE (draft: NOT NULL) so general-
  admission occurrences without a seat layout are representable, matching
  the frontend contract. Composite FK still applies when a layout is set.
Money is integer minor units everywhere; timestamps are timestamptz (UTC).
"""
import uuid
from datetime import datetime

from sqlalchemy import (
    BigInteger, Boolean, CHAR, CheckConstraint, DateTime, ForeignKey,
    ForeignKeyConstraint, Index, Integer, Numeric, String, Text,
    UniqueConstraint, func, text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


def pk():
    return mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)


def fk(table, nullable=False):
    return mapped_column(UUID(as_uuid=True), ForeignKey(f"{table}.id"), nullable=nullable)


def ts(nullable=False, default_now=True):
    return mapped_column(DateTime(timezone=True), nullable=nullable,
                         server_default=func.now() if default_now else None)


def check(name, expr):
    return CheckConstraint(expr, name=name)


class User(Base):
    __tablename__ = "users"
    id = pk()
    email: Mapped[str] = mapped_column(Text, unique=True, nullable=False)  # normalized lower-case
    display_name: Mapped[str] = mapped_column(Text, nullable=False)
    city = mapped_column(Text)  # 5.7 addition (frontend profile contract)
    password_hash: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(Text, nullable=False, default="PENDING_VERIFICATION")
    verified_at = ts(nullable=True, default_now=False)
    created_at = ts()
    updated_at = ts()
    __table_args__ = (check("ck_users_status", "status IN ('ACTIVE','SUSPENDED','PENDING_VERIFICATION')"),)


class SessionRow(Base):
    __tablename__ = "sessions"
    id = pk()
    user_id = fk("users")
    # SHA-256 digest of the opaque web-session / native refresh token.
    refresh_token_hash: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    family_id = mapped_column(UUID(as_uuid=True), nullable=False, default=uuid.uuid4, index=True)
    client: Mapped[str] = mapped_column(Text, nullable=False, default="WEB")
    expires_at = ts(default_now=False)
    revoked_at = ts(nullable=True, default_now=False)
    last_used_at = ts(nullable=True, default_now=False)
    created_at = ts()
    __table_args__ = (check("ck_sessions_client", "client IN ('WEB','NATIVE')"),)


class AuthToken(Base):
    """Addition: verification/reset single-use token digests."""
    __tablename__ = "auth_tokens"
    id = pk()
    user_id = fk("users")
    purpose: Mapped[str] = mapped_column(Text, nullable=False)
    token_digest: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    expires_at = ts(default_now=False)
    used_at = ts(nullable=True, default_now=False)
    created_at = ts()
    __table_args__ = (check("ck_auth_tokens_purpose", "purpose IN ('VERIFY_EMAIL','RESET_PASSWORD')"),
                      Index("auth_tokens_user_idx", "user_id", "purpose"))


class PlatformRole(Base):
    __tablename__ = "platform_roles"
    user_id = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), primary_key=True)
    role: Mapped[str] = mapped_column(Text, primary_key=True)
    __table_args__ = (check("ck_platform_roles_role", "role IN ('CUSTOMER','PLATFORM_ADMIN','SUPPORT')"),)


class Organization(Base):
    __tablename__ = "organizations"
    id = pk()
    name: Mapped[str] = mapped_column(Text, nullable=False)
    slug: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False, default="PENDING")
    created_at = ts()
    __table_args__ = (check("ck_org_status", "status IN ('PENDING','ACTIVE','SUSPENDED')"),)


class Membership(Base):
    __tablename__ = "memberships"
    organization_id = mapped_column(UUID(as_uuid=True), ForeignKey("organizations.id"), primary_key=True)
    user_id = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), primary_key=True)
    role: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False, default="ACTIVE")
    created_at = ts()
    __table_args__ = (check("ck_membership_role", "role IN ('OWNER','MANAGER','STAFF')"),
                      check("ck_membership_status", "status IN ('ACTIVE','REVOKED')"))


class OrganizationInvitation(Base):
    """Addition: scoped team invitations (digest only, expiring, single-use)."""
    __tablename__ = "organization_invitations"
    id = pk()
    organization_id = fk("organizations")
    email: Mapped[str] = mapped_column(Text, nullable=False)
    role: Mapped[str] = mapped_column(Text, nullable=False)
    token_digest: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    invited_by = fk("users")
    expires_at = ts(default_now=False)
    accepted_at = ts(nullable=True, default_now=False)
    revoked_at = ts(nullable=True, default_now=False)
    created_at = ts()
    __table_args__ = (check("ck_invite_role", "role IN ('MANAGER','STAFF')"),
                      Index("invitations_org_idx", "organization_id", "email"))


class Category(Base):
    __tablename__ = "categories"
    id = pk()
    slug: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    name: Mapped[str] = mapped_column(Text, nullable=False)


class Venue(Base):
    __tablename__ = "venues"
    id = pk()
    organization_id = fk("organizations")
    name: Mapped[str] = mapped_column(Text, nullable=False)
    slug: Mapped[str] = mapped_column(Text, unique=True, nullable=False)  # addition (frontend)
    address: Mapped[str] = mapped_column(Text, nullable=False)
    city: Mapped[str] = mapped_column(Text, nullable=False)
    country_code = mapped_column(CHAR(2), nullable=False)
    timezone: Mapped[str] = mapped_column(Text, nullable=False)
    capacity = mapped_column(Integer)
    description = mapped_column(Text)
    media_url = mapped_column(Text)
    status: Mapped[str] = mapped_column(Text, nullable=False, default="DRAFT")
    __table_args__ = (check("ck_venue_status", "status IN ('DRAFT','ACTIVE','ARCHIVED')"),
                      check("ck_venue_capacity", "capacity IS NULL OR capacity > 0"))


class VenueLayout(Base):
    __tablename__ = "venue_layouts"
    id = pk()
    venue_id = fk("venues")
    version: Mapped[int] = mapped_column(Integer, nullable=False)
    state: Mapped[str] = mapped_column(Text, nullable=False, default="DRAFT")
    __table_args__ = (UniqueConstraint("venue_id", "version"), UniqueConstraint("id", "venue_id"),
                      check("ck_layout_version", "version > 0"),
                      check("ck_layout_state", "state IN ('DRAFT','PUBLISHED','ARCHIVED')"))


class Section(Base):
    __tablename__ = "sections"
    id = pk()
    layout_id = fk("venue_layouts")
    name: Mapped[str] = mapped_column(Text, nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    __table_args__ = (UniqueConstraint("id", "layout_id"), UniqueConstraint("layout_id", "name"))


class Seat(Base):
    __tablename__ = "seats"
    id = pk()
    layout_id = mapped_column(UUID(as_uuid=True), nullable=False)
    section_id = mapped_column(UUID(as_uuid=True), nullable=False)
    row_label: Mapped[str] = mapped_column(Text, nullable=False)
    seat_label: Mapped[str] = mapped_column(Text, nullable=False)
    x = mapped_column(Numeric, nullable=False)
    y = mapped_column(Numeric, nullable=False)
    accessible: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    __table_args__ = (
        ForeignKeyConstraint(["section_id", "layout_id"], ["sections.id", "sections.layout_id"]),
        UniqueConstraint("section_id", "row_label", "seat_label"),
        UniqueConstraint("id", "layout_id"),
    )


class Event(Base):
    __tablename__ = "events"
    id = pk()
    organization_id = fk("organizations")
    category_id = fk("categories")
    slug: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    title: Mapped[str] = mapped_column(Text, nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    state: Mapped[str] = mapped_column(Text, nullable=False, default="DRAFT")
    cover_url = mapped_column(Text)
    policy_text = mapped_column(Text)
    created_at = ts()
    updated_at = ts()
    __table_args__ = (
        UniqueConstraint("id", "organization_id"),
        check("ck_event_state", "state IN ('DRAFT','PENDING_REVIEW','APPROVED','PUBLISHED','REJECTED','CANCELLED','ARCHIVED')"),
        Index("events_public_idx", "state", "category_id", "created_at"),
        Index("event_org_idx", "organization_id", "state"),
    )


class EventOccurrence(Base):
    __tablename__ = "event_occurrences"
    id = pk()
    event_id = fk("events")
    venue_id = fk("venues")
    layout_id = mapped_column(UUID(as_uuid=True))  # nullable: GA occurrences
    starts_at = ts(default_now=False)
    ends_at = ts(default_now=False)
    timezone: Mapped[str] = mapped_column(Text, nullable=False)
    currency = mapped_column(CHAR(3), nullable=False)
    sales_open_at = ts(default_now=False)
    sales_close_at = ts(default_now=False)
    status: Mapped[str] = mapped_column(Text, nullable=False, default="SCHEDULED")
    inventory_version: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    __table_args__ = (
        ForeignKeyConstraint(["layout_id", "venue_id"], ["venue_layouts.id", "venue_layouts.venue_id"]),
        UniqueConstraint("id", "layout_id"), UniqueConstraint("id", "currency"),
        check("ck_occ_times", "starts_at < ends_at AND sales_open_at < sales_close_at AND sales_close_at <= ends_at"),
        check("ck_occ_status", "status IN ('SCHEDULED','CANCELLED','COMPLETED')"),
        check("ck_occ_version", "inventory_version >= 0"),
        Index("occurrences_search_idx", "starts_at", "status"),
        Index("occurrences_event_idx", "event_id", "starts_at"),
    )


class StaffAssignment(Base):
    __tablename__ = "staff_assignments"
    occurrence_id = mapped_column(UUID(as_uuid=True), ForeignKey("event_occurrences.id"), primary_key=True)
    user_id = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), primary_key=True)
    role: Mapped[str] = mapped_column(Text, primary_key=True)
    __table_args__ = (check("ck_staff_role", "role IN ('CHECKIN','EVENT_MANAGER')"),)


class TicketType(Base):
    __tablename__ = "ticket_types"
    id = pk()
    occurrence_id = fk("event_occurrences")
    name: Mapped[str] = mapped_column(Text, nullable=False)
    kind: Mapped[str] = mapped_column(Text, nullable=False)
    price_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    capacity = mapped_column(Integer)
    held_quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    sold_quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    sales_open_at = ts(nullable=True, default_now=False)
    sales_close_at = ts(nullable=True, default_now=False)
    __table_args__ = (
        UniqueConstraint("id", "occurrence_id"), UniqueConstraint("occurrence_id", "name"),
        check("ck_tt_kind", "kind IN ('RESERVED','GENERAL_ADMISSION')"),
        check("ck_tt_price", "price_minor >= 0"),
        check("ck_tt_ga_capacity",
              "(kind='GENERAL_ADMISSION' AND capacity IS NOT NULL AND capacity>=0 "
              "AND held_quantity>=0 AND sold_quantity>=0 AND held_quantity+sold_quantity<=capacity) "
              "OR (kind='RESERVED' AND capacity IS NULL AND held_quantity=0 AND sold_quantity=0)"),
        check("ck_tt_sales", "sales_open_at IS NULL OR sales_close_at IS NULL OR sales_open_at < sales_close_at"),
    )


class PromoCode(Base):
    __tablename__ = "promo_codes"
    id = pk()
    occurrence_id = fk("event_occurrences")
    code: Mapped[str] = mapped_column(Text, nullable=False)
    discount_kind: Mapped[str] = mapped_column(Text, nullable=False)
    value: Mapped[int] = mapped_column(Integer, nullable=False)
    max_redemptions = mapped_column(Integer)
    starts_at = ts(nullable=True, default_now=False)
    expires_at = ts(nullable=True, default_now=False)
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    __table_args__ = (UniqueConstraint("occurrence_id", "code"),
                      check("ck_promo_kind", "discount_kind IN ('FIXED_MINOR','PERCENT_BPS')"),
                      check("ck_promo_value", "value > 0 AND (discount_kind <> 'PERCENT_BPS' OR value <= 10000)"),
                      check("ck_promo_max", "max_redemptions IS NULL OR max_redemptions > 0"))


class Hold(Base):
    __tablename__ = "holds"
    id = pk()
    occurrence_id = mapped_column(UUID(as_uuid=True), nullable=False)
    user_id = fk("users")
    state: Mapped[str] = mapped_column(Text, nullable=False, default="ACTIVE")
    created_at = ts()
    expires_at = ts(default_now=False)
    payment_deadline = ts(nullable=True, default_now=False)
    currency = mapped_column(CHAR(3), nullable=False)
    subtotal_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    fee_minor: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    tax_minor: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    discount_minor: Mapped[int] = mapped_column(BigInteger, nullable=False, default=0)
    total_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    __table_args__ = (
        ForeignKeyConstraint(["occurrence_id", "currency"], ["event_occurrences.id", "event_occurrences.currency"]),
        UniqueConstraint("id", "occurrence_id"),
        UniqueConstraint("id", "occurrence_id", "user_id", "currency"),
        check("ck_hold_state", "state IN ('ACTIVE','PAYMENT_PENDING','CONSUMED','RELEASED','EXPIRED')"),
        check("ck_hold_money", "subtotal_minor>=0 AND fee_minor>=0 AND tax_minor>=0 AND discount_minor>=0 AND total_minor>=0"),
        check("ck_hold_total", "total_minor = subtotal_minor + fee_minor + tax_minor - discount_minor"),
        check("ck_hold_expiry", "expires_at > created_at AND (payment_deadline IS NULL OR payment_deadline >= expires_at)"),
        Index("holds_expiry_idx", "occurrence_id", "state", "expires_at"),
    )


class EventSeatInventory(Base):
    __tablename__ = "event_seat_inventory"
    occurrence_id = mapped_column(UUID(as_uuid=True), primary_key=True)
    seat_id = mapped_column(UUID(as_uuid=True), primary_key=True)
    layout_id = mapped_column(UUID(as_uuid=True), nullable=False)
    ticket_type_id = mapped_column(UUID(as_uuid=True), nullable=False)
    state: Mapped[str] = mapped_column(Text, nullable=False, default="AVAILABLE")
    hold_id = mapped_column(UUID(as_uuid=True))
    __table_args__ = (
        ForeignKeyConstraint(["occurrence_id", "layout_id"], ["event_occurrences.id", "event_occurrences.layout_id"]),
        ForeignKeyConstraint(["seat_id", "layout_id"], ["seats.id", "seats.layout_id"]),
        ForeignKeyConstraint(["ticket_type_id", "occurrence_id"], ["ticket_types.id", "ticket_types.occurrence_id"]),
        ForeignKeyConstraint(["hold_id", "occurrence_id"], ["holds.id", "holds.occurrence_id"]),
        UniqueConstraint("occurrence_id", "seat_id", "ticket_type_id"),
        check("ck_inv_state", "state IN ('AVAILABLE','HELD','SOLD','BLOCKED')"),
        check("ck_inv_hold", "(state='HELD' AND hold_id IS NOT NULL) OR (state<>'HELD' AND hold_id IS NULL)"),
        Index("inventory_state_idx", "occurrence_id", "state"),
    )


class HoldItem(Base):
    __tablename__ = "hold_items"
    id = pk()
    hold_id = mapped_column(UUID(as_uuid=True), nullable=False)
    occurrence_id = mapped_column(UUID(as_uuid=True), nullable=False)
    ticket_type_id = mapped_column(UUID(as_uuid=True), nullable=False)
    seat_id = mapped_column(UUID(as_uuid=True))
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_price_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    __table_args__ = (
        ForeignKeyConstraint(["hold_id", "occurrence_id"], ["holds.id", "holds.occurrence_id"]),
        ForeignKeyConstraint(["ticket_type_id", "occurrence_id"], ["ticket_types.id", "ticket_types.occurrence_id"]),
        ForeignKeyConstraint(["occurrence_id", "seat_id", "ticket_type_id"],
                             ["event_seat_inventory.occurrence_id", "event_seat_inventory.seat_id",
                              "event_seat_inventory.ticket_type_id"]),
        UniqueConstraint("hold_id", "seat_id"), UniqueConstraint("id", "hold_id", "occurrence_id"),
        Index("hold_ga_type_unique", "hold_id", "ticket_type_id", unique=True,
              postgresql_where=text("seat_id IS NULL")),
        check("ck_hold_item_qty", "quantity > 0 AND (seat_id IS NULL OR quantity = 1)"),
        check("ck_hold_item_price", "unit_price_minor >= 0"),
    )


class Order(Base):
    __tablename__ = "orders"
    id = pk()
    hold_id = mapped_column(UUID(as_uuid=True), unique=True, nullable=False)
    occurrence_id = mapped_column(UUID(as_uuid=True), nullable=False)
    user_id = mapped_column(UUID(as_uuid=True), nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False, default="PENDING")
    booking_reference: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    currency = mapped_column(CHAR(3), nullable=False)
    subtotal_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    fee_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    tax_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    discount_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    total_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    contact_name = mapped_column(Text)   # addition: contact snapshot
    contact_email = mapped_column(Text)  # addition: contact snapshot
    created_at = ts()
    paid_at = ts(nullable=True, default_now=False)
    __table_args__ = (
        ForeignKeyConstraint(["hold_id", "occurrence_id", "user_id", "currency"],
                             ["holds.id", "holds.occurrence_id", "holds.user_id", "holds.currency"]),
        UniqueConstraint("id", "hold_id", "occurrence_id"), UniqueConstraint("id", "currency"),
        check("ck_order_status", "status IN ('PENDING','PAYMENT_PENDING','PAID','FAILED','EXPIRED','CANCELLED',"
                                 "'PAYMENT_REVIEW','REFUND_PENDING','PARTIALLY_REFUNDED','REFUNDED')"),
        check("ck_order_money", "subtotal_minor>=0 AND fee_minor>=0 AND tax_minor>=0 AND discount_minor>=0 AND total_minor>=0"),
        check("ck_order_total", "total_minor = subtotal_minor + fee_minor + tax_minor - discount_minor"),
        Index("orders_user_idx", "user_id", text("created_at DESC")),
    )


class OrderItem(Base):
    __tablename__ = "order_items"
    id = pk()
    order_id = mapped_column(UUID(as_uuid=True), nullable=False)
    hold_id = mapped_column(UUID(as_uuid=True), nullable=False)
    occurrence_id = mapped_column(UUID(as_uuid=True), nullable=False)
    hold_item_id = mapped_column(UUID(as_uuid=True), unique=True, nullable=False)
    ticket_type_id = mapped_column(UUID(as_uuid=True), nullable=False)
    seat_id = mapped_column(UUID(as_uuid=True))
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    unit_price_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    label_snapshot: Mapped[str] = mapped_column(Text, nullable=False)
    __table_args__ = (
        ForeignKeyConstraint(["order_id", "hold_id", "occurrence_id"],
                             ["orders.id", "orders.hold_id", "orders.occurrence_id"]),
        ForeignKeyConstraint(["hold_item_id", "hold_id", "occurrence_id"],
                             ["hold_items.id", "hold_items.hold_id", "hold_items.occurrence_id"]),
        ForeignKeyConstraint(["ticket_type_id", "occurrence_id"], ["ticket_types.id", "ticket_types.occurrence_id"]),
        ForeignKeyConstraint(["occurrence_id", "seat_id", "ticket_type_id"],
                             ["event_seat_inventory.occurrence_id", "event_seat_inventory.seat_id",
                              "event_seat_inventory.ticket_type_id"]),
        UniqueConstraint("id", "occurrence_id"),
        check("ck_order_item_qty", "quantity > 0 AND (seat_id IS NULL OR quantity = 1)"),
        check("ck_order_item_price", "unit_price_minor >= 0"),
    )


class PaymentAttempt(Base):
    __tablename__ = "payment_attempts"
    id = pk()
    order_id = mapped_column(UUID(as_uuid=True), nullable=False)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    provider_payment_id = mapped_column(Text)
    provider_idempotency_key: Mapped[str] = mapped_column(Text, nullable=False)
    currency = mapped_column(CHAR(3), nullable=False)
    amount_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False, default="CREATING")
    hosted_checkout_url = mapped_column(Text)  # 5.5 addition
    failure_reason = mapped_column(Text)  # 5.5 addition (redacted provider code)
    created_at = ts()
    updated_at = ts()
    __table_args__ = (
        ForeignKeyConstraint(["order_id", "currency"], ["orders.id", "orders.currency"]),
        UniqueConstraint("provider", "provider_payment_id"),
        UniqueConstraint("provider", "provider_idempotency_key"),
        UniqueConstraint("id", "order_id", "currency"),
        check("ck_attempt_status", "status IN ('CREATING','PENDING','SUCCEEDED','FAILED','CANCELLED','REVIEW')"),
        check("ck_attempt_amount", "amount_minor >= 0"),
    )


class PaymentEvent(Base):
    __tablename__ = "payment_events"
    id = pk()
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    provider_event_id: Mapped[str] = mapped_column(Text, nullable=False)
    payment_attempt_id = fk("payment_attempts", nullable=True)
    received_at = ts()
    processing_state: Mapped[str] = mapped_column(Text, nullable=False, default="RECEIVED")
    event_type: Mapped[str] = mapped_column(Text, nullable=False)
    payload_redacted = mapped_column(JSONB)
    __table_args__ = (UniqueConstraint("provider", "provider_event_id"),
                      check("ck_pe_state", "processing_state IN ('RECEIVED','PROCESSED','RETRY','REVIEW')"))


class Ticket(Base):
    __tablename__ = "tickets"
    id = pk()
    order_item_id = mapped_column(UUID(as_uuid=True), nullable=False)
    occurrence_id = mapped_column(UUID(as_uuid=True), nullable=False)
    ordinal: Mapped[int] = mapped_column(Integer, nullable=False)
    state: Mapped[str] = mapped_column(Text, nullable=False, default="VALID")
    credential_version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    checkin_blocked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)  # 5.5 refund policy
    issued_at = ts()
    __table_args__ = (
        ForeignKeyConstraint(["order_item_id", "occurrence_id"], ["order_items.id", "order_items.occurrence_id"]),
        UniqueConstraint("order_item_id", "ordinal"), UniqueConstraint("id", "occurrence_id"),
        check("ck_ticket_state", "state IN ('VALID','USED','REVOKED')"),
        check("ck_ticket_ordinal", "ordinal > 0 AND credential_version > 0"),
        Index("tickets_occurrence_idx", "occurrence_id", "state"),
    )


class Checkin(Base):
    __tablename__ = "checkins"
    id = pk()
    ticket_id = mapped_column(UUID(as_uuid=True), unique=True, nullable=False)
    occurrence_id = mapped_column(UUID(as_uuid=True), nullable=False)
    staff_user_id = fk("users")
    checked_in_at = ts()
    __table_args__ = (ForeignKeyConstraint(["ticket_id", "occurrence_id"], ["tickets.id", "tickets.occurrence_id"]),)


class Refund(Base):
    __tablename__ = "refunds"
    id = pk()
    order_id = mapped_column(UUID(as_uuid=True), nullable=False)
    payment_attempt_id = mapped_column(UUID(as_uuid=True), nullable=False)
    currency = mapped_column(CHAR(3), nullable=False)
    amount_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False, default="REQUESTED")
    provider_refund_id = mapped_column(Text)
    provider: Mapped[str] = mapped_column(Text, nullable=False)
    reason = mapped_column(Text)
    requested_by = fk("users", nullable=True)  # 5.5 additions
    decided_by = fk("users", nullable=True)
    decided_at = ts(nullable=True, default_now=False)
    provider_idempotency_key = mapped_column(Text, unique=True)
    created_at = ts()
    updated_at = ts()
    __table_args__ = (
        ForeignKeyConstraint(["payment_attempt_id", "order_id", "currency"],
                             ["payment_attempts.id", "payment_attempts.order_id", "payment_attempts.currency"]),
        UniqueConstraint("provider", "provider_refund_id"),
        check("ck_refund_status", "status IN ('REQUESTED','APPROVED','PROCESSING','SUCCEEDED','FAILED','REJECTED')"),
        check("ck_refund_amount", "amount_minor > 0"),
    )


class RefundTicket(Base):
    __tablename__ = "refund_tickets"
    refund_id = mapped_column(UUID(as_uuid=True), ForeignKey("refunds.id"), primary_key=True)
    ticket_id = mapped_column(UUID(as_uuid=True), ForeignKey("tickets.id"), primary_key=True)
    amount_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    __table_args__ = (check("ck_refund_ticket_amount", "amount_minor >= 0"),)


class PromoRedemption(Base):
    __tablename__ = "promo_redemptions"
    promo_code_id = mapped_column(UUID(as_uuid=True), ForeignKey("promo_codes.id"), primary_key=True)
    hold_id = mapped_column(UUID(as_uuid=True), ForeignKey("holds.id"), unique=True, primary_key=True)
    state: Mapped[str] = mapped_column(Text, nullable=False)
    __table_args__ = (check("ck_promo_red_state", "state IN ('HELD','CONSUMED','RELEASED')"),)


class Favorite(Base):
    __tablename__ = "favorites"
    user_id = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), primary_key=True)
    event_id = mapped_column(UUID(as_uuid=True), ForeignKey("events.id"), primary_key=True)
    created_at = ts()


class Notification(Base):
    __tablename__ = "notifications"
    id = pk()
    user_id = fk("users")
    kind: Mapped[str] = mapped_column(Text, nullable=False)
    payload = mapped_column(JSONB, nullable=False)
    created_at = ts()
    read_at = ts(nullable=True, default_now=False)
    __table_args__ = (Index("notifications_user_idx", "user_id", text("created_at DESC")),)


class ModerationDecision(Base):
    __tablename__ = "moderation_decisions"
    id = pk()
    event_id = fk("events")
    actor_id = fk("users")
    outcome: Mapped[str] = mapped_column(Text, nullable=False)
    reason = mapped_column(Text)
    created_at = ts()
    __table_args__ = (check("ck_mod_outcome", "outcome IN ('APPROVED','REJECTED','UNPUBLISHED')"),)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = pk()
    actor_id = fk("users", nullable=True)
    organization_id = fk("organizations", nullable=True)
    action: Mapped[str] = mapped_column(Text, nullable=False)
    resource_type: Mapped[str] = mapped_column(Text, nullable=False)
    resource_id = mapped_column(UUID(as_uuid=True))
    metadata_redacted = mapped_column(JSONB)
    created_at = ts()
    __table_args__ = (Index("audit_org_idx", "organization_id", text("created_at DESC")),)


class IdempotencyRecord(Base):
    __tablename__ = "idempotency_records"
    actor_id = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), primary_key=True)
    operation: Mapped[str] = mapped_column(Text, primary_key=True)
    key: Mapped[str] = mapped_column(Text, primary_key=True)
    request_hash: Mapped[str] = mapped_column(Text, nullable=False)
    response_status = mapped_column(Integer)
    response_body_redacted = mapped_column(JSONB)
    created_at = ts()
    expires_at = ts(default_now=False)


class Outbox(Base):
    __tablename__ = "outbox"
    id = pk()
    topic: Mapped[str] = mapped_column(Text, nullable=False)
    aggregate_id = mapped_column(UUID(as_uuid=True), nullable=False)
    payload = mapped_column(JSONB, nullable=False)
    created_at = ts()
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    next_attempt_at = ts()
    delivered_at = ts(nullable=True, default_now=False)
    last_error_redacted = mapped_column(Text)
    status: Mapped[str] = mapped_column(Text, nullable=False, default="PENDING")  # 5.7
    __table_args__ = (check("ck_outbox_attempts", "attempts >= 0"),
                      check("ck_outbox_status", "status IN ('PENDING','DELIVERED','DEAD_LETTER')"),
                      Index("outbox_pending_idx", "next_attempt_at", postgresql_where=text("delivered_at IS NULL")))


class PaymentReview(Base):
    """5.5 addition: manual reconciliation queue (late/duplicate/mismatch)."""
    __tablename__ = "payment_reviews"
    id = pk()
    order_id = fk("orders", nullable=True)
    payment_attempt_id = fk("payment_attempts", nullable=True)
    reason: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(Text, nullable=False, default="OPEN")
    amount_minor = mapped_column(BigInteger)
    currency = mapped_column(CHAR(3))
    created_at = ts()
    resolved_at = ts(nullable=True, default_now=False)
    __table_args__ = (check("ck_review_status", "status IN ('OPEN','RESOLVED')"),
                      Index("payment_reviews_open_idx", "status", "created_at"))


class Receipt(Base):
    """5.5 addition: immutable receipt issued once at fulfillment."""
    __tablename__ = "receipts"
    id = pk()
    order_id = mapped_column(UUID(as_uuid=True), ForeignKey("orders.id"), unique=True, nullable=False)
    payment_attempt_id = fk("payment_attempts", nullable=True)
    reference: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    amount_minor: Mapped[int] = mapped_column(BigInteger, nullable=False)
    currency = mapped_column(CHAR(3), nullable=False)
    issued_at = ts()


class CheckinAttempt(Base):
    """5.6 addition: idempotency replay record for check-in outcomes."""
    __tablename__ = "checkin_attempts"
    id = pk()
    actor_id = fk("users")
    idempotency_key: Mapped[str] = mapped_column(Text, nullable=False)
    request_hash: Mapped[str] = mapped_column(Text, nullable=False)
    outcome: Mapped[str] = mapped_column(Text, nullable=False)
    ticket_id = fk("tickets", nullable=True)
    occurrence_id = fk("event_occurrences", nullable=True)
    created_at = ts()
    __table_args__ = (UniqueConstraint("actor_id", "idempotency_key"),)


class NotificationPreference(Base):
    """5.7 addition: per-user notification preferences (draft contract gap)."""
    __tablename__ = "notification_preferences"
    user_id = mapped_column(UUID(as_uuid=True), ForeignKey("users.id"), primary_key=True)
    booking_updates: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    event_reminders: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    saved_event_alerts: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    organizer_news: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    updated_at = ts()
