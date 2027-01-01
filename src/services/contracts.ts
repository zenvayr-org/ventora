/**
 * Typed service contracts for the VENTORA web frontend.
 *
 * Shapes mirror the approved OpenAPI draft
 * (architecture-package/.../03_OPENAPI_DRAFT.json) in camelCase:
 * Price, Category, Venue, Organization, TicketType, Occurrence,
 * EventCard and EventDetail. The HTTP adapter in the backend phase maps
 * snake_case wire fields (amount_minor, starts_at, next_occurrence, …)
 * onto these types; components never see wire format or fixtures.
 *
 * Domain rule from 01_ARCHITECTURE.md: an Event is the descriptive
 * listing; an Occurrence is one date/time at one venue-layout version in
 * one currency, and inventory/ticket types belong to the occurrence.
 * Date, venue and prices therefore live on Occurrence, never on Event.
 */

/** OpenAPI `Price`: integer minor units + ISO currency. Never floats. */
export interface Price {
  amountMinor: number;
  currency: string;
}

export type EventCategoryId = "music" | "sports" | "comedy" | "arts" | "conferences";

/** OpenAPI `Category` (id/slug/name; `label` is the display name). */
export interface Category {
  id: EventCategoryId;
  slug: EventCategoryId;
  label: string;
}

/** Backwards-compatible alias used by existing components. */
export type EventCategory = Category;

/** OpenAPI `Venue`. */
export interface Venue {
  id: string;
  slug: string;
  name: string;
  city: string;
  /** Fictional demo address in the demo fixture. */
  address: string;
  countryCode: string;
  timeZone: string;
  description: string;
  /** Human capacity note for the demo layout, e.g. "160 seats (layout)". */
  capacityLabel: string;
  accessibilityNotes: string[];
  image?: { src: string; alt: string };
}

/** OpenAPI `Organization` (the organizer of an event listing). */
export interface Organization {
  id: string;
  slug: string;
  name: string;
  status: "PENDING" | "ACTIVE" | "SUSPENDED";
  description: string;
  /** Fictional demo contact — always example.com in fixtures. */
  contactEmail: string;
  city: string;
}

export type Organizer = Organization;

/** OpenAPI `TicketType`: scoped to one occurrence. */
export interface TicketType {
  id: string;
  name: string;
  kind: "RESERVED" | "GENERAL_ADMISSION";
  unitPrice: Price;
  /**
   * Remaining quantity when the server knows it; `null` when unknown.
   * The demo fixture uses `null` — it must not fabricate inventory counts.
   */
  availableQuantity: number | null;
}

export type SalesStatus = "NOT_OPEN" | "ON_SALE" | "SOLD_OUT" | "CLOSED" | "CANCELLED";

/** UI availability hint derived from sales status / inventory by the server. */
export type Availability = "available" | "low" | "sold-out" | "not-on-sale";

/** OpenAPI `Occurrence`, extended with its ticket types for the catalog UI. */
export interface Occurrence {
  id: string;
  eventId: string;
  venueId: string;
  /**
   * Immutable published venue-layout version this occurrence sells against
   * (reserved seating); `null` for general-admission occurrences.
   */
  layoutVersionId: string | null;
  /** ISO 8601 UTC instant; display in `timeZone`. */
  startsAtUtc: string;
  endsAtUtc: string;
  timeZone: string;
  currency: string;
  salesStatus: SalesStatus;
  availability: Availability;
  ticketTypes: TicketType[];
}

export interface EventPolicies {
  refund: string;
  transfer: string;
  entry: string;
}

/** Event listing only — no date, venue or prices (those are occurrence data). */
export interface Event {
  id: string;
  slug: string;
  title: string;
  categoryId: EventCategoryId;
  organizerId: string;
  image: { src: string; alt: string; focalPoint: string };
  description: string;
  policies: EventPolicies;
  /** Lower = more prominent on the homepage. Editorial ordering, not sales data. */
  trendingRank: number;
}

/** Occurrence with its venue resolved, as the UI consumes it. */
export interface ResolvedOccurrence extends Occurrence {
  venue: Venue;
}

/**
 * OpenAPI `EventCard` as consumed by the UI: listing + category label +
 * organizer + next occurrence (with venue) + derived minimum price.
 * `minPrice` is always derived from the next occurrence's ticket types,
 * never stored or hardcoded.
 */
export interface EventCard extends Event {
  categoryLabel: string;
  organizer: Organization;
  nextOccurrence: ResolvedOccurrence;
  minPrice: Price;
}

/** OpenAPI `EventDetail`: card fields plus every occurrence. */
export interface EventDetail extends EventCard {
  occurrences: ResolvedOccurrence[];
}

/** Alias kept for readability in catalog helpers. */
export type CatalogEvent = EventCard;

/**
 * The single switch point between demo data and the future API.
 * Implemented today by the demo adapter (src/services/demo/); the backend
 * phase adds an HTTP adapter implementing this same interface.
 */
export interface VenueDetail extends Venue {
  events: EventCard[];
}

export interface OrganizerDetail extends Organization {
  events: EventCard[];
}

export interface CatalogService {
  listCategories(): Promise<Category[]>;
  listEvents(): Promise<EventCard[]>;
  listVenues(): Promise<Venue[]>;
  getEventBySlug(slug: string): Promise<EventDetail | null>;
  getVenueBySlug(slug: string): Promise<VenueDetail | null>;
  getOrganizerBySlug(slug: string): Promise<OrganizerDetail | null>;
  /** API mode: server favorites. Demo mode: local saved ids. */
  listFavoriteEventIds(): Promise<string[]>;
  setFavorite(eventId: string, favorite: boolean): Promise<void>;
  /** Deterministic rules-based recommendations — explicitly not AI. */
  listRecommendations(eventSlug?: string): Promise<{ event: EventCard; reasons: string[] }[]>;
}

/* ---------------- Booking (OpenAPI Hold/Order/Inventory) ---------------- */

export type SeatState = "AVAILABLE" | "HELD" | "HELD_BY_YOU" | "SOLD" | "BLOCKED";

/** OpenAPI `Seat`. */
export interface Seat {
  id: string;
  sectionId: string;
  rowLabel: string;
  seatLabel: string;
  x: number;
  y: number;
  accessible: boolean;
  ticketTypeId: string;
  state: SeatState;
}

/** OpenAPI `LineItem`. */
export interface LineItem {
  ticketTypeId: string;
  seatId: string | null;
  label: string;
  quantity: number;
  unitPriceMinor: number;
}

/** OpenAPI `Quote` — server-derived in production, fixture-derived in demo. */
export interface Quote {
  currency: string;
  subtotalMinor: number;
  feeMinor: number;
  taxMinor: number;
  discountMinor: number;
  totalMinor: number;
}

export type HoldState = "ACTIVE" | "PAYMENT_PENDING" | "CONSUMED" | "RELEASED" | "EXPIRED";

/** OpenAPI `Hold` plus the occurrence summary the checkout UI needs. */
export interface Hold {
  id: string;
  occurrenceId: string;
  state: HoldState;
  expiresAt: string;
  serverTime: string;
  items: LineItem[];
  quote: Quote;
  /** True only for the local simulated hold — never a real reservation. */
  simulated: boolean;
}

export type OrderStatus =
  | "PENDING" | "PAYMENT_PENDING" | "PAID" | "FAILED" | "EXPIRED" | "CANCELLED"
  | "PAYMENT_REVIEW" | "REFUND_PENDING" | "PARTIALLY_REFUNDED" | "REFUNDED";

/** OpenAPI `Order` plus demo labelling. */
export interface Order {
  id: string;
  holdId: string;
  occurrenceId: string;
  bookingReference: string;
  status: OrderStatus;
  items: LineItem[];
  quote: Quote;
  ticketCount: number;
  contactName: string;
  contactEmail: string;
  createdAt: string;
  simulated: boolean;
}

export interface InventorySnapshot {
  occurrence: ResolvedOccurrence;
  event: { id: string; slug: string; title: string; image: Event["image"] };
  version: number;
  serverTime: string;
  /** Empty for general-admission occurrences. */
  seats: Seat[];
  /** GA remaining capacity per ticket type id (demo-labelled in demo mode). */
  gaRemaining: Record<string, number>;
  simulated: boolean;
}

export type BookingErrorCode =
  | "NOT_FOUND" | "UNAUTHORIZED" | "CONFLICT" | "EXPIRED" | "VALIDATION" | "API_UNAVAILABLE" | "INVALID_STATE";

export class BookingError extends Error {
  code: BookingErrorCode;
  constructor(code: BookingErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

export interface PaymentAttemptInfo {
  attemptId: string; orderId: string; holdId: string;
  bookingReference: string; amountMinor: number; currency: string;
  status: string; orderStatus: string;
}

export type PaymentOutcome = "success" | "failure" | "pending";

/**
 * Booking service boundary. Demo adapter simulates locally and labels every
 * result simulated; API adapter must call the real contract and report
 * explicit errors — never silently fall back to demo data.
 */
export interface BookingService {
  readonly mode: "" | "api";
  getInventory(occurrenceId: string): Promise<InventorySnapshot>;
  createHold(
    occurrenceId: string,
    selection: { seatIds?: string[]; quantities?: Record<string, number> },
    idempotencyKey: string,
  ): Promise<Hold>;
  getHold(holdId: string): Promise<Hold>;
  releaseHold(holdId: string): Promise<Hold>;
  findActiveHold(occurrenceId: string): Promise<Hold | null>;
  createOrder(holdId: string, contact: { name: string; email: string }): Promise<Order>;
  /** Demo-only simulated provider result; API mode uses hosted checkout + webhooks. */
  simulatePayment(orderId: string, outcome: PaymentOutcome): Promise<Order>;
  /**
   * API mode: create/reuse the durable payment attempt and return the
   * hosted-checkout handoff. With the test-double provider this is
   * labelled checkout; the order is paid only after a verified webhook.
   * Demo mode rejects explicitly (use simulatePayment there).
   */
  checkout(orderId: string): Promise<{
    order: Order; hostedCheckoutUrl: string | null; testMode: boolean; freeOrder: boolean;
  }>;
  getOrder(orderId: string): Promise<Order>;
  getPaymentAttempt(attemptId: string): Promise<PaymentAttemptInfo>;
  confirmPayment(attemptId: string): Promise<PaymentAttemptInfo>;
  getOccurrenceSummary(occurrenceId: string): Promise<InventorySnapshot>;
}

/* ------------- Identity / account (OpenAPI User/Ticket/Notification) ------------- */

export type DemoRolePreview = "guest" | "customer" | "organizer" | "admin";

export interface UserProfile {
  id: string;
  displayName: string;
  email: string;
  city: string;
  /** Demo identity is a local preview only — never a server session. */
  simulated: boolean;
  /** API mode only: server platform roles + organization memberships. */
  roles?: string[];
  organizations?: { id: string; name: string; role: string }[];
}

export interface AccountNotification {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  href?: string;
  simulated: boolean;
}

/** One issued ticket pass, derived from an order line item (quantity expands). */
export interface TicketPass {
  id: string;
  orderId: string;
  bookingReference: string;
  occurrenceId: string;
  eventTitle: string;
  eventSlug: string;
  image: Event["image"];
  startsAtUtc: string;
  timeZone: string;
  venueName: string;
  venueCity: string;
  ticketTypeName: string;
  seatLabel: string | null;
  status: OrderStatus;
  simulated: boolean;
}

export interface RefundRequest {
  id: string;
  orderId: string;
  bookingReference: string;
  reason: string;
  /** Demo: REQUESTED_DEMO. API: server refund status (REQUESTED, PROCESSING, …). */
  status: string;
  createdAt: string;
  simulated: boolean;
}

export interface NotificationPreferences {
  bookingUpdates: boolean;
  eventReminders: boolean;
  savedEventAlerts: boolean;
  organizerNews: boolean;
}

/**
 * Identity boundary. Demo implementation switches an explicit local preview
 * identity and never processes/stores passwords; API implementation must use
 * the reviewed session contract and fails explicitly until backend exists.
 */
export interface IdentityService {
  readonly mode: "" | "api";
  signInDemo(email: string): Promise<UserProfile>;
  registerDemo(name: string, email: string): Promise<UserProfile>;
  requestPasswordReset(email: string): Promise<{ simulated: boolean; message: string }>;
  resetPasswordDemo(): Promise<{ simulated: boolean; message: string }>;
  verifyEmailDemo(code: string): Promise<{ simulated: boolean; message: string }>;
  /** Real session contract (API mode). Demo mode simulates and labels it. */
  signIn(email: string, password: string): Promise<UserProfile>;
  register(name: string, email: string, password: string): Promise<{ simulated: boolean; message: string; autoVerified?: boolean }>;
  verifyEmail(token: string): Promise<{ simulated: boolean; message: string }>;
  resetPassword(token: string, password: string): Promise<{ simulated: boolean; message: string }>;
  signOut(): Promise<void>;
  /** Current server session profile, or null when signed out (API mode). */
  me(): Promise<UserProfile | null>;
  /** Organizer onboarding: create an organization (API mode; PENDING review). */
  createOrganization(name: string, slug: string): Promise<Organization>;
}

export interface AccountService {
  readonly mode: "" | "api";
  getProfile(): Promise<UserProfile>;
  updateProfile(profile: Pick<UserProfile, "displayName" | "city">): Promise<UserProfile>;
  listOrders(): Promise<Order[]>;
  getOrder(orderId: string): Promise<Order | null>;
  listTickets(): Promise<TicketPass[]>;
  listNotifications(): Promise<AccountNotification[]>;
  markNotificationRead(id: string): Promise<AccountNotification[]>;
  getPreferences(): Promise<NotificationPreferences>;
  updatePreferences(prefs: NotificationPreferences): Promise<NotificationPreferences>;
  listRefundRequests(): Promise<RefundRequest[]>;
  requestRefund(orderId: string, reason: string): Promise<RefundRequest>;
}

/* ---------------- Studio (OpenAPI StudioEvent/Attendee/Report/Layout) ---------------- */

export type EventLifecycle =
  | "DRAFT" | "PENDING_REVIEW" | "APPROVED" | "PUBLISHED" | "REJECTED" | "CANCELLED" | "ARCHIVED";

export interface StudioEventSummary {
  id: string;
  slug: string;
  title: string;
  categoryId: EventCategoryId;
  categoryLabel: string;
  organizationId: string;
  lifecycle: EventLifecycle;
  image: Event["image"];
  nextOccurrence: ResolvedOccurrence | null;
  ticketsSold: number;
  revenueMinor: number;
  currency: string;
  simulated: boolean;
}

export interface Attendee {
  ticketId: string;
  orderId: string;
  bookingReference: string;
  attendeeName: string;
  attendeeEmail: string;
  occurrenceId: string;
  eventTitle: string;
  ticketTypeName: string;
  seatLabel: string | null;
  orderStatus: OrderStatus;
  checkInStatus: "NOT_CHECKED_IN" | "CHECKED_IN" | "REFUNDED" | "UNKNOWN";
  purchasedAt: string;
  amountMinor: number;
  currency: string;
  simulated: boolean;
}

export interface StudioMetrics {
  currency: string;
  grossRevenueMinor: number;
  refundedMinor: number;
  netRevenueMinor: number;
  ticketsSold: number;
  orders: number;
  activeEvents: number;
  checkIns: number | null;
  salesByDay: { date: string; revenueMinor: number; tickets: number }[];
  byTicketType: { name: string; tickets: number; revenueMinor: number }[];
  byEvent: { eventId: string; title: string; tickets: number; revenueMinor: number; refundedMinor: number }[];
  simulated: boolean;
}

export interface StudioMember {
  userId: string;
  email: string;
  displayName: string;
  role: string;
  status: string;
  simulated: boolean;
}

export interface StudioEventDraftInput {
  title: string;
  slug: string;
  categoryId: string;
  description: string;
  venueId: string;
  layoutVersionId: string;
  startsAtLocal: string;
  endsAtLocal: string;
  timeZone: string;
  salesStartLocal: string;
  salesEndLocal: string;
  ticketTypes: { name: string; kind: "RESERVED" | "GENERAL_ADMISSION"; priceDollars: string; quantity: string }[];
}

export interface StudioService {
  readonly mode: "" | "api";
  listOrganizations(): Promise<Organization[]>;
  listEvents(organizationId: string): Promise<StudioEventSummary[]>;
  getMetrics(organizationId: string, scope?: { eventId?: string; from?: string; to?: string }): Promise<StudioMetrics>;
  listAttendees(occurrenceId: string, organizationId?: string): Promise<Attendee[]>;
  listOccurrences(organizationId: string): Promise<{ occurrence: ResolvedOccurrence; eventTitle: string; eventId: string }[]>;
  /** API mode lifecycle + team + venue/layout writes. Demo simulates locally. */
  createEventFromDraft(organizationId: string, draft: StudioEventDraftInput): Promise<{ eventId: string; lifecycle: EventLifecycle }>;
  eventAction(eventId: string, action: "submit" | "publish" | "cancel" | "archive"): Promise<EventLifecycle>;
  listMembers(organizationId: string): Promise<StudioMember[]>;
  inviteMember(organizationId: string, email: string, role: "MANAGER" | "STAFF"): Promise<{ delivery: string }>;
  updateOrganization(organizationId: string, name: string): Promise<Organization>;
  listOrgVenues(organizationId: string): Promise<Venue[]>;
  createVenue(organizationId: string, input: {
    name: string; slug: string; address: string; city: string; countryCode: string; timeZone: string;
  }): Promise<Venue>;
  saveLayoutDraft(venueId: string, sections: {
    name: string;
    seats: { rowLabel: string; seatLabel: string; x: number; y: number; accessible: boolean }[];
  }[], publish: boolean): Promise<{ layoutId: string; version: number; state: string }>;
  listLayouts(venueId: string): Promise<{ id: string; version: number; state: string; seatCount: number }[]>;
}

/* ---------------- Admin (OpenAPI admin moderation/audit) ---------------- */

export type ModerationDecision = "APPROVE" | "REJECT" | "UNPUBLISH";

export interface AdminEventReview {
  id: string;
  title: string;
  categoryLabel: string;
  organizationId: string;
  organizationName: string;
  lifecycle: EventLifecycle;
  submittedAt: string;
  description: string;
  venueName: string;
  occurrenceLabel: string;
  policies: EventPolicies;
  image: Event["image"];
  simulated: boolean;
}

export interface AdminUser {
  id: string;
  displayName: string;
  maskedEmail: string;
  role: "customer" | "organizer" | "admin" | "support";
  status: "ACTIVE" | "SUSPENDED";
  orders: number;
  tickets: number;
  firstSeenAt: string | null;
  simulated: boolean;
}

export interface AdminTransaction {
  orderId: string;
  bookingReference: string;
  eventTitle: string;
  organizationName: string;
  buyerName: string;
  status: OrderStatus;
  currency: string;
  totalMinor: number;
  ticketCount: number;
  createdAt: string;
  /** Redacted demo provider reference — never a real payment identifier. */
  providerRefRedacted: string;
  simulated: boolean;
}

export type AdminRefundStatus = string; // demo: *_DEMO; API: REQUESTED/PROCESSING/SUCCEEDED/…

export interface AdminRefund {
  id: string;
  orderId: string;
  bookingReference: string;
  eventTitle: string;
  amountMinor: number;
  currency: string;
  reason: string;
  status: AdminRefundStatus;
  createdAt: string;
  simulated: boolean;
}

export interface AuditEntry {
  id: string;
  action: string;
  actor: string;
  scope: string;
  outcome: string;
  createdAt: string;
  simulated: boolean;
}

export interface AdminOverview {
  publishedEvents: number;
  pendingReviews: number;
  activeOrganizations: number;
  confirmedBookings: number;
  grossMinor: number;
  refundedMinor: number;
  pendingRefunds: number;
  currency: string;
  simulated: boolean;
  /** API mode only: actual health checks (unknown stays unknown). */
  health?: {
    database: string; redis: string; paymentProvider: string;
    paymentProviderVerified: boolean; mailAdapter: string; mailVerified: boolean;
    outbox: Record<string, number>; holdMinutes?: number;
  };
}

export interface AdminService {
  readonly mode: "" | "api";
  getOverview(): Promise<AdminOverview>;
  listModeration(): Promise<AdminEventReview[]>;
  moderate(eventId: string, decision: ModerationDecision, reason: string): Promise<AdminEventReview[]>;
  listOrganizers(): Promise<Organization[]>;
  listUsers(): Promise<AdminUser[]>;
  listTransactions(): Promise<AdminTransaction[]>;
  listRefunds(): Promise<AdminRefund[]>;
  decideRefund(refundId: string, decision: "APPROVE" | "REJECT", reason: string): Promise<AdminRefund[]>;
  listAudit(): Promise<AuditEntry[]>;
  setOrganizationStatus(organizationId: string, status: string, reason?: string): Promise<void>;
  setUserStatus(userId: string, status: string, reason?: string): Promise<void>;
}
