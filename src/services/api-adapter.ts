import {
  BookingError,
  type AccountService,
  type AdminService,
  type BookingService,
  type CatalogService,
  type Category,
  type Event,
  type EventCard,
  type EventDetail,
  type EventLifecycle,
  type Hold,
  type IdentityService,
  type InventorySnapshot,
  type LineItem,
  type AccountNotification,
  type NotificationPreferences,
  type Occurrence,
  type Order,
  type PaymentAttemptInfo,
  type Organization,
  type RefundRequest,
  type ResolvedOccurrence,
  type SeatState,
  type StudioService,
  type TicketPass,
  type TicketType,
  type UserProfile,
  type Venue,
} from "./contracts.ts";

/**
 * API adapter (5.8) — real FastAPI backend, no demo fallback.
 *
 * Browser calls go same-origin through the Next.js BFF proxy
 * (/api/ventora/* -> VENTORA_API_URL/api/v1/*) so the HttpOnly session
 * cookie and CSRF double-submit cookie work. Server components call the
 * backend directly via VENTORA_API_URL. Any failure throws an explicit
 * API_UNAVAILABLE / mapped backend error; demo data is never substituted.
 * Payments use the isolated payment provider;
 * a genuine provider remains unverified. Mail/push are local capture only.
 */

function apiBase(): string {
  if (typeof window === "undefined") {
    return `${(process.env.VENTORA_API_URL ?? "http://localhost:8000").replace(/\/$/, "")}/api/v1`;
  }
  return "/api/ventora";
}

function csrfToken(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|;\s*)ventora_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

const ERROR_CODE_MAP: Record<string, BookingError["code"]> = {
  SEAT_UNAVAILABLE: "CONFLICT",
  INSUFFICIENT_INVENTORY: "CONFLICT",
  HOLD_EXPIRED: "EXPIRED",
  NOT_FOUND: "NOT_FOUND",
  VALIDATION: "VALIDATION",
  VALIDATION_FAILED: "VALIDATION",
  UNAUTHORIZED: "UNAUTHORIZED",
  INVALID_SESSION: "UNAUTHORIZED",
  MAX_TICKETS_EXCEEDED: "VALIDATION",
};

async function request<T>(
  path: string,
  init: { method?: string; body?: unknown; idempotencyKey?: string; publicCatalog?: boolean } = {},
): Promise<T> {
  const method = init.method ?? "GET";
  const headers: Record<string, string> = { accept: "application/json" };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  // Backend require_csrf guards authenticated reads too; always send the
  // double-submit header when the cookie exists.
  const csrf = csrfToken();
  if (csrf) headers["x-csrf-token"] = csrf;
  if (init.idempotencyKey) headers["idempotency-key"] = init.idempotencyKey;
  let response: Response;
  try {
    response = await fetch(`${apiBase()}${path}`, {
      method,
      headers,
      credentials: "same-origin",
      // Public catalog GETs are cached 60s server-side (ISR data cache);
      // auth/holds/orders/inventory always bypass cache.
      ...(init.publicCatalog && typeof window === "undefined"
        ? { next: { revalidate: 60 } }
        : { cache: "no-store" as const }),
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new BookingError(
      "API_UNAVAILABLE",
      "VENTORA API could not be reached (API_UNAVAILABLE). never falls back to data.",
    );
  }
  const text = await response.text();
  const payload = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  if (!response.ok) {
    const code = typeof payload.code === "string" ? payload.code : "API_ERROR";
    const message = typeof payload.message === "string" ? payload.message : "VENTORA API request failed.";
    if (code === "API_UNAVAILABLE" || response.status >= 502) {
      throw new BookingError("API_UNAVAILABLE", `${message} (API_UNAVAILABLE)`);
    }
    if (response.status === 401) throw new BookingError("UNAUTHORIZED", message);
    throw new BookingError(ERROR_CODE_MAP[code] ?? "INVALID_STATE", message);
  }
  return payload as T;
}

function idempotencyKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `key-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

// ---- wire shapes (aligned with generated OpenAPI; see api-types.ts) ----
interface WireTicketType {
  id: string; name: string; kind: "RESERVED" | "GENERAL_ADMISSION";
  price_minor: number; currency: string; capacity: number | null;
  available_quantity: number | null;
}
interface WireOccurrence {
  id: string; event_id: string; venue_id: string;
  venue: { id: string; slug: string; name: string; city: string; address: string } | null;
  layout_id: string | null;
  starts_at: string; ends_at: string; timezone: string;
  sales_open_at: string; sales_close_at: string; currency: string;
  status: string; sales_status: string; ticket_types: WireTicketType[];
  min_price_minor: number | null;
}
interface WireEvent {
  id: string; slug: string; title: string; description: string;
  category: { slug: string; name: string };
  organization: { id: string; slug: string; name: string };
  cover_url: string | null; policy_text: string | null;
  state: string; next_occurrence: WireOccurrence | null; occurrences?: WireOccurrence[];
}
interface WireVenue {
  id: string; slug: string; name: string; address: string; city: string;
  country_code: string; timezone: string; capacity: number | null;
  description: string | null; media_url?: string | null; organization_id: string;
}
interface WireOrg { id: string; slug: string; name: string; status: string }
interface WireLine {
  ticket_type_id: string; label: string; seat_id: string | null;
  quantity?: number; unit_price_minor: number; currency: string;
}
interface WireQuote {
  subtotal_minor: number; fee_minor: number; tax_minor: number;
  discount_minor: number; total_minor: number;
}
interface WireHold {
  id: string; occurrence_id: string; state: string; expires_at: string;
  server_time: string; items: WireLine[]; quote: WireQuote; currency: string;
}
interface WireOrder {
  id: string; hold_id: string; occurrence_id: string; booking_reference: string;
  status: string; items: WireLine[]; quote: WireQuote; currency: string;
  contact_name: string | null; contact_email: string | null;
  created_at: string; paid_at: string | null;
}
interface WireUser {
  id: string; email: string; display_name: string; city: string | null;
  roles: string[]; organizations: { id: string; name: string; role: string }[];
}

const VENUE_IMAGE_FALLBACK: Record<string, string> = {
  "rivermere-concert-hall": "/images/ventora/venues/rivermere-concert-hall.webp",
  "grand-city-arena": "/images/ventora/venues/grand-city-arena.webp",
  "the-lantern-house": "/images/ventora/venues/the-lantern-house.webp",
  "summit-convention-center": "/images/ventora/venues/summit-convention-center.webp",
  "the-velvet-room": "/images/ventora/venues/venue-alternate.webp",
  "aurora-gallery": "/images/ventora/venues/aurora-gallery.webp",
  "the-blue-note-theater": "/images/ventora/venues/the-blue-note-theater.webp",
};

function imageFor(event: { slug: string; cover_url: string | null }): Event["image"] {
  return {
    src: event.cover_url ?? `/images/ventora/events/${event.slug}.webp`,
    alt: "",
    focalPoint: "50% 35%",
  };
}

function mapVenue(wire: WireVenue): Venue {
  return {
    id: wire.id, slug: wire.slug, name: wire.name, city: wire.city,
    address: wire.address, countryCode: wire.country_code, timeZone: wire.timezone,
    description: wire.description ?? "",
    capacityLabel: wire.capacity ? `${wire.capacity} capacity` : "Capacity not published",
    accessibilityNotes: [],
    image: (wire.media_url ?? VENUE_IMAGE_FALLBACK[wire.slug])
      ? { src: wire.media_url ?? VENUE_IMAGE_FALLBACK[wire.slug], alt: `${wire.name} exterior` }
      : undefined,
  };
}

function venueStub(occ: WireOccurrence): Venue {
  return {
    id: occ.venue?.id ?? occ.venue_id, slug: occ.venue?.slug ?? "",
    name: occ.venue?.name ?? "Venue", city: occ.venue?.city ?? "",
    address: occ.venue?.address ?? "", countryCode: "", timeZone: occ.timezone, description: "",
    capacityLabel: "Capacity not published", accessibilityNotes: [],
  };
}

function mapTicketType(wire: WireTicketType): TicketType {
  return {
    id: wire.id, name: wire.name, kind: wire.kind,
    unitPrice: { amountMinor: wire.price_minor, currency: wire.currency },
    availableQuantity: wire.available_quantity,
  };
}

function mapOccurrence(wire: WireOccurrence, venue?: Venue): ResolvedOccurrence {
  return {
    id: wire.id, eventId: wire.event_id, venueId: wire.venue_id,
    layoutVersionId: wire.layout_id,
    startsAtUtc: wire.starts_at, endsAtUtc: wire.ends_at,
    timeZone: wire.timezone,
    currency: wire.currency,
    salesStatus: wire.sales_status as ResolvedOccurrence["salesStatus"],
    availability: availabilityOf(wire),
    ticketTypes: wire.ticket_types.map(mapTicketType),
    venue: venue ?? venueStub(wire),
  };
}

function availabilityOf(occ: WireOccurrence): ResolvedOccurrence["availability"] {
  if (occ.sales_status === "SOLD_OUT") return "sold-out";
  if (occ.sales_status !== "ON_SALE") return "not-on-sale";
  const available = occ.ticket_types
    .map((t) => t.available_quantity)
    .filter((n): n is number => n !== null);
  if (available.length && Math.min(...available) <= 20) return "low";
  return "available";
}

function mapCard(wire: WireEvent, rank: number): EventCard | null {
  if (!wire.next_occurrence) return null;
  const occ = wire.next_occurrence;
  return {
    id: wire.id, slug: wire.slug, title: wire.title,
    categoryId: wire.category.slug as EventCard["categoryId"],
    categoryLabel: wire.category.name,
    organizerId: wire.organization.id,
    organizer: mapOrg({ ...wire.organization, status: "ACTIVE" }),
    description: wire.description,
    image: imageFor(wire),
    policies: policiesFor(wire),
    nextOccurrence: mapOccurrence(occ),
    minPrice: {
      amountMinor: occ.min_price_minor ?? Math.min(...occ.ticket_types.map((t) => t.price_minor), 0),
      currency: occ.currency,
    },
    trendingRank: rank + 1,
  };
}

function policiesFor(wire: WireEvent): Event["policies"] {
  return {
    refund: wire.policy_text ?? "See the organizer policy at checkout.",
    transfer: "Tickets are issued to the buyer account.",
    entry: "Present your ticket QR at entry; staff check-in is exactly once.",
  };
}

function mapOrg(wire: WireOrg): Organization {
  return {
    id: wire.id, slug: wire.slug, name: wire.name,
    status: (["ACTIVE", "PENDING", "SUSPENDED"].includes(wire.status)
      ? wire.status : "PENDING") as Organization["status"],
    description: "", contactEmail: "", city: "",
  };
}

function groupLines(lines: WireLine[]): LineItem[] {
  const result: LineItem[] = [];
  const gaByType = new Map<string, LineItem>();
  for (const line of lines) {
    if (line.seat_id) {
      result.push({
        ticketTypeId: line.ticket_type_id, seatId: line.seat_id,
        label: line.label, quantity: 1, unitPriceMinor: line.unit_price_minor,
      });
    } else {
      const existing = gaByType.get(line.ticket_type_id);
      if (existing) existing.quantity += line.quantity ?? 1;
      else {
        const item: LineItem = {
          ticketTypeId: line.ticket_type_id, seatId: null, label: line.label,
          quantity: line.quantity ?? 1, unitPriceMinor: line.unit_price_minor,
        };
        gaByType.set(line.ticket_type_id, item);
        result.push(item);
      }
    }
  }
  return result;
}

function mapHold(wire: WireHold): Hold {
  return {
    id: wire.id, occurrenceId: wire.occurrence_id,
    state: wire.state as Hold["state"],
    items: groupLines(wire.items),
    quote: {
      subtotalMinor: wire.quote.subtotal_minor, feeMinor: wire.quote.fee_minor,
      taxMinor: wire.quote.tax_minor, discountMinor: wire.quote.discount_minor,
      totalMinor: wire.quote.total_minor, currency: wire.currency,
    },
    expiresAt: wire.expires_at, serverTime: wire.server_time,
    simulated: false,
  };
}

const ORDER_STATUS_MAP: Record<string, Order["status"]> = {
  PENDING_PAYMENT: "PAYMENT_PENDING",
  PAID: "PAID", FAILED: "FAILED", EXPIRED: "EXPIRED", CANCELLED: "CANCELLED",
  PAYMENT_REVIEW: "PAYMENT_REVIEW", REFUND_PENDING: "REFUND_PENDING",
  PARTIALLY_REFUNDED: "PARTIALLY_REFUNDED", REFUNDED: "REFUNDED",
};

function mapOrder(wire: WireOrder): Order {
  return {
    id: wire.id, holdId: wire.hold_id, occurrenceId: wire.occurrence_id,
    bookingReference: wire.booking_reference,
    status: ORDER_STATUS_MAP[wire.status] ?? "PAYMENT_PENDING",
    items: groupLines(wire.items),
    quote: {
      subtotalMinor: wire.quote.subtotal_minor, feeMinor: wire.quote.fee_minor,
      taxMinor: wire.quote.tax_minor, discountMinor: wire.quote.discount_minor,
      totalMinor: wire.quote.total_minor, currency: wire.currency,
    },
    ticketCount: wire.items.reduce((sum, item) => sum + (item.quantity ?? 1), 0),
    contactName: wire.contact_name ?? "", contactEmail: wire.contact_email ?? "",
    createdAt: wire.created_at, simulated: false,
  };
}

// ---- catalog ----
export const apiCatalogService: CatalogService = {
  async listCategories(): Promise<Category[]> {
    const rows = await request<{ slug: string; name: string }[]>("/categories", { publicCatalog: true });
    return rows.map((row) => ({ id: row.slug as Category["id"], slug: row.slug as Category["slug"], label: row.name }));
  },
  async listEvents(): Promise<EventCard[]> {
    const page = await request<{ items: WireEvent[] }>("/events?limit=100", { publicCatalog: true });
    return page.items
      .map((event, index) => mapCard(event, index))
      .filter((card): card is EventCard => card !== null);
  },
  async listVenues(): Promise<Venue[]> {
    const rows = await request<WireVenue[]>("/venues", { publicCatalog: true });
    return rows.map(mapVenue);
  },
  async getEventBySlug(slug): Promise<EventDetail | null> {
    let wire: WireEvent;
    try {
      wire = await request<WireEvent>(`/events/${encodeURIComponent(slug)}`, { publicCatalog: true });
    } catch (err) {
      if (err instanceof BookingError && err.code === "NOT_FOUND") return null;
      throw err;
    }
    const occurrences = (wire.occurrences ?? []).map((occ) => mapOccurrence(occ));
    const card = mapCard(
      { ...wire, next_occurrence: wire.next_occurrence ?? wire.occurrences?.[0] ?? null }, 0,
    );
    if (!card) return null;
    return { ...card, occurrences };
  },
  async getVenueBySlug(slug) {
    let wire: WireVenue & { events: WireEvent[] };
    try {
      wire = await request(`/venues/${encodeURIComponent(slug)}`, { publicCatalog: true });
    } catch (err) {
      if (err instanceof BookingError && err.code === "NOT_FOUND") return null;
      throw err;
    }
    return {
      ...mapVenue(wire),
      events: wire.events
        .map((event, index) => mapCard(event, index))
        .filter((card): card is EventCard => card !== null),
    };
  },
  async getOrganizerBySlug(slug) {
    let wire: WireOrg & { events: WireEvent[] };
    try {
      wire = await request(`/organizations/${encodeURIComponent(slug)}/profile`, { publicCatalog: true });
    } catch (err) {
      if (err instanceof BookingError && err.code === "NOT_FOUND") return null;
      throw err;
    }
    return {
      ...mapOrg(wire),
      events: wire.events
        .map((event, index) => mapCard(event, index))
        .filter((card): card is EventCard => card !== null),
    };
  },
  async listFavoriteEventIds() {
    const rows = await request<WireEvent[]>("/favorites");
    return rows.map((row) => row.id);
  },
  async setFavorite(eventId, favorite) {
    await request(`/favorites/${eventId}`, { method: favorite ? "PUT" : "DELETE" });
  },
  async listRecommendations(eventSlug) {
    const query = eventSlug ? `?event_slug=${encodeURIComponent(eventSlug)}&limit=6` : "?limit=6";
    const result = await request<{
      items: { event: WireEvent; reasons: string[] }[];
    }>(`/recommendations${query}`, { publicCatalog: true });
    return result.items
      .map((item, index) => {
        const card = mapCard(item.event, index);
        return card ? { event: card, reasons: item.reasons } : null;
      })
      .filter((row): row is { event: EventCard; reasons: string[] } => row !== null);
  },
};

// ---- booking ----
interface WireSnapshot {
  occurrence_id: string; version: number; server_time: string;
  occurrence: WireOccurrence;
  event: { id: string; slug: string; title: string; cover_url: string | null };
  seats: {
    seat_id: string; row_label: string; seat_label: string;
    x: number; y: number; accessible: boolean;
    ticket_type_id: string | null; state: string;
  }[];
  ga: { ticket_type_id: string; available: number }[];
}

interface WirePaymentAttempt {
  attempt: { id: string; order_id: string; status: string; amount_minor: number; currency: string };
  order: WireOrder;
}
function mapPaymentAttempt(w: WirePaymentAttempt): PaymentAttemptInfo {
  return {
    attemptId: w.attempt.id, orderId: w.order.id, holdId: w.order.hold_id,
    bookingReference: w.order.booking_reference,
    amountMinor: w.attempt.amount_minor, currency: w.attempt.currency,
    status: w.attempt.status, orderStatus: w.order.status,
  };
}

export const apiBookingService: BookingService = {
  mode: "api",
  async getInventory(occurrenceId): Promise<InventorySnapshot> {
    const wire = await request<WireSnapshot>(`/occurrences/${occurrenceId}/inventory`);
    const gaRemaining: Record<string, number> = {};
    for (const ga of wire.ga) gaRemaining[ga.ticket_type_id] = ga.available;
    return {
      occurrence: mapOccurrence(wire.occurrence),
      event: {
        id: wire.event.id, slug: wire.event.slug, title: wire.event.title,
        image: imageFor(wire.event),
      },
      seats: wire.seats.map((seat) => ({
        id: seat.seat_id, sectionId: seat.ticket_type_id ?? "",
        rowLabel: seat.row_label, seatLabel: seat.seat_label,
        x: seat.x, y: seat.y, accessible: seat.accessible,
        ticketTypeId: seat.ticket_type_id ?? "",
        state: (seat.state === "AVAILABLE" ? "AVAILABLE" : seat.state === "SOLD" ? "SOLD" : "HELD") as SeatState,
      })),
      gaRemaining,
      version: wire.version,
      serverTime: wire.server_time,
      simulated: false,
    };
  },
  async createHold(occurrenceId, selection, key) {
    const wire = await request<WireHold>("/holds", {
      method: "POST",
      idempotencyKey: key || idempotencyKey(),
      body: {
        occurrence_id: occurrenceId,
        seat_ids: selection.seatIds ?? [],
        ga_items: Object.entries(selection.quantities ?? {})
          .filter(([, quantity]) => quantity > 0)
          .map(([ticketTypeId, quantity]) => ({ ticket_type_id: ticketTypeId, quantity })),
      },
    });
    try {
      window.localStorage.setItem(`ventora-api-hold-${occurrenceId}`, wire.id);
    } catch { /* private mode */ }
    return mapHold(wire);
  },
  async getHold(holdId) {
    return mapHold(await request<WireHold>(`/holds/${holdId}`));
  },
  async findActiveHold(occurrenceId) {
    // The API has no list-holds endpoint; the hold id is kept on this device
    // so refresh/back navigation can resume the same server hold.
    let holdId: string | null = null;
    try { holdId = window.localStorage.getItem(`ventora-api-hold-${occurrenceId}`); } catch { /* ignore */ }
    if (!holdId) return null;
    try {
      const hold = await apiBookingService.getHold(holdId);
      return hold.state === "ACTIVE" ? hold : null;
    } catch {
      return null;
    }
  },
  async releaseHold(holdId) {
    return mapHold(await request<WireHold>(`/holds/${holdId}/release`, { method: "POST" }));
  },
  async createOrder(holdId, contact) {
    const wire = await request<WireOrder>("/orders", {
      method: "POST",
      idempotencyKey: idempotencyKey(),
      body: { hold_id: holdId, contact_name: contact.name, contact_email: contact.email },
    });
    return mapOrder(wire);
  },
  async simulatePayment() {
    throw new BookingError(
      "INVALID_STATE",
      "never simulates payment in the browser; use hosted checkout and the verified webhook result.",
    );
  },
  async checkout(orderId) {
    const result = await request<{
      order: WireOrder; hosted_checkout_url: string | null;
      test_mode: boolean; free_order: boolean;
    }>(`/orders/${orderId}/checkout`, {
      method: "POST", idempotencyKey: idempotencyKey(), body: {},
    });
    return {
      order: mapOrder(result.order),
      hostedCheckoutUrl: result.hosted_checkout_url,
      testMode: result.test_mode,
      freeOrder: result.free_order,
    };
  },
  async getOrder(orderId) {
    return mapOrder(await request<WireOrder>(`/orders/${orderId}`));
  },
  async getPaymentAttempt(attemptId) {
    return mapPaymentAttempt(await request<WirePaymentAttempt>(`/payments/attempts/${attemptId}`));
  },
  async confirmPayment(attemptId) {
    return mapPaymentAttempt(await request<WirePaymentAttempt>(
      `/payments/attempts/${attemptId}/confirm`, { method: "POST" }));
  },
  async getOccurrenceSummary(occurrenceId) {
    return apiBookingService.getInventory(occurrenceId);
  },
};

// ---- identity + account ----
function mapUser(wire: WireUser): UserProfile {
  return {
    id: wire.id, displayName: wire.display_name, email: wire.email,
    city: wire.city ?? "", simulated: false,
    roles: wire.roles, organizations: wire.organizations,
  };
}

export const apiIdentityService: IdentityService = {
  mode: "api",
  async signInDemo() {
    throw new Error("sign-in does not exist in; use your account email and password.");
  },
  async registerDemo() {
    throw new Error("registration does not exist in; create a real account.");
  },
  async requestPasswordReset(email) {
    await request("/auth/forgot-password", { method: "POST", body: { email } });
    return {
      simulated: false,
      message: "If that email has an account, a reset token was queued. Local dev captures it instead of sending real email.",
    };
  },
  async resetPasswordDemo() {
    throw new Error("Use the reset token from your email.");
  },
  async verifyEmailDemo() {
    throw new Error("Use the verification token from your email.");
  },
  async signIn(email, password) {
    const wire = await request<{ user: WireUser }>("/auth/sign-in", {
      method: "POST", body: { email, password, client: "WEB" },
    });
    return mapUser(wire.user);
  },
  async register(name, email, password) {
    const wire = await request<{ message: string; auto_verified?: boolean }>("/auth/register", {
      method: "POST", body: { display_name: name, email, password },
    });
    return {
      simulated: false,
      autoVerified: wire.auto_verified === true,
      message: wire.auto_verified ? "Account verified — sign in now." : "Account created. Verify your email with the token we queued.",
    };
  },
  async verifyEmail(token) {
    await request("/auth/verify-email", { method: "POST", body: { token } });
    return { simulated: false, message: "Email verified. You can sign in now." };
  },
  async resetPassword(token, password) {
    await request("/auth/reset-password", {
      method: "POST", body: { token, password },
    });
    return { simulated: false, message: "Password updated. Sign in with the new password." };
  },
  async signOut() {
    await request("/auth/sign-out", { method: "POST" });
  },
  async me() {
    try {
      return mapUser(await request<WireUser>("/users/me"));
    } catch (err) {
      if (err instanceof BookingError && (err.code === "UNAUTHORIZED" || err.code === "NOT_FOUND")) return null;
      throw err;
    }
  },
  async createOrganization(name, slug) {
    const wire = await request<WireOrg>("/organizations", {
      method: "POST", body: { name, slug },
    });
    return mapOrg(wire);
  },
};

interface WireTicket {
  id: string; order_id: string; booking_reference: string; occurrence_id: string;
  event_title: string; event_slug: string; cover_url: string | null;
  starts_at: string; timezone: string; venue_name: string; venue_city: string;
  label: string; state: string;
}

export const apiAccountService: AccountService = {
  mode: "api",
  async getProfile() {
    return mapUser(await request<WireUser>("/users/me"));
  },
  async updateProfile(next) {
    const wire = await request<WireUser>("/users/me", {
      method: "PATCH", body: { display_name: next.displayName, city: next.city },
    });
    return mapUser(wire);
  },
  async listOrders() {
    const rows = await request<WireOrder[]>("/orders");
    return rows.map(mapOrder);
  },
  async getOrder(orderId) {
    try {
      return mapOrder(await request<WireOrder>(`/orders/${orderId}`));
    } catch {
      return null;
    }
  },
  async listTickets(): Promise<TicketPass[]> {
    const rows = await request<WireTicket[]>("/tickets");
    return rows.map((row) => ({
      id: row.id, orderId: row.order_id, bookingReference: row.booking_reference,
      occurrenceId: row.occurrence_id, eventTitle: row.event_title,
      eventSlug: row.event_slug,
      image: imageFor({ slug: row.event_slug, cover_url: row.cover_url }),
      startsAtUtc: row.starts_at, timeZone: row.timezone,
      venueName: row.venue_name, venueCity: row.venue_city,
      ticketTypeName: row.label.split(" · ")[0] ?? row.label,
      seatLabel: row.label.includes(" · ") ? row.label.split(" · ").slice(1).join(" · ") : null,
      status: row.state === "REVOKED" ? "REFUNDED" : "PAID",
      simulated: false,
    }));
  },
  async listNotifications(): Promise<AccountNotification[]> {
    const rows = await request<{
      id: string; kind: string; title: string; body: string;
      read: boolean; created_at: string;
    }[]>("/notifications");
    return rows.map((row) => ({
      id: row.id, title: row.title, body: row.body, createdAt: row.created_at,
      read: row.read,
      simulated: false,
    }));
  },
  async markNotificationRead(id) {
    await request(`/notifications/${id}/read`, { method: "POST" });
    return apiAccountService.listNotifications();
  },
  async getPreferences(): Promise<NotificationPreferences> {
    const wire = await request<{
      booking_updates: boolean; event_reminders: boolean;
      saved_event_alerts: boolean; organizer_news: boolean;
    }>("/notifications/preferences");
    return {
      bookingUpdates: wire.booking_updates, eventReminders: wire.event_reminders,
      savedEventAlerts: wire.saved_event_alerts, organizerNews: wire.organizer_news,
    };
  },
  async updatePreferences(prefs) {
    await request("/notifications/preferences", {
      method: "PUT",
      body: {
        booking_updates: prefs.bookingUpdates, event_reminders: prefs.eventReminders,
        saved_event_alerts: prefs.savedEventAlerts, organizer_news: prefs.organizerNews,
      },
    });
    return prefs;
  },
  async listRefundRequests(): Promise<RefundRequest[]> {
    const rows = await request<{
      id: string; order_id: string; booking_reference: string; reason: string;
      status: string; created_at: string;
    }[]>("/refund-requests");
    return rows.map((row) => ({
      id: row.id, orderId: row.order_id, bookingReference: row.booking_reference,
      reason: row.reason, status: row.status, createdAt: row.created_at,
      simulated: false,
    }));
  },
  async requestRefund(orderId, reason) {
    const row = await request<{
      id: string; order_id: string; booking_reference: string; reason: string;
      status: string; created_at: string;
    }>(`/orders/${orderId}/refund-requests`, { method: "POST", body: { reason } });
    return {
      id: row.id, orderId: row.order_id, bookingReference: row.booking_reference,
      reason: row.reason, status: row.status, createdAt: row.created_at,
      simulated: false,
    };
  },
};

// ---- studio ----
interface WireOrgEvent {
  id: string; slug: string; title: string; description: string;
  category: { slug: string; name: string };
  organization: { id: string; slug: string; name: string };
  cover_url: string | null; state: string;
  next_occurrence: WireOccurrence | null;
  occurrences?: WireOccurrence[];
}
interface WireSalesBucket {
  currency: string; gross_minor: number; refunded_minor: number; net_minor: number;
  orders: number; tickets_sold: number;
  sales_by_day: { date: string; revenue_minor: number; tickets: number }[];
  by_ticket_type: { name: string; tickets: number; revenue_minor: number }[];
  by_event: { event_id: string; title: string; tickets: number; revenue_minor: number; refunded_minor: number }[];
}
interface WireSalesReport {
  currencies: Record<string, WireSalesBucket>;
  attendance: { tickets_issued: number; checked_in: number; revoked: number };
}

async function orgEventDetails(organizationId: string): Promise<WireOrgEvent[]> {
  const events = await request<WireOrgEvent[]>(`/organizations/${organizationId}/events`);
  return Promise.all(
    events.map((event) => request<WireOrgEvent>(`/studio/events/${event.id}`)),
  );
}

async function myOrganizations(): Promise<Organization[]> {
  const me = await apiIdentityService.me();
  if (!me?.organizations?.length) return [];
  return me.organizations.map((org) => ({
    id: org.id, slug: "", name: org.name, status: "ACTIVE" as const,
    description: "", contactEmail: "", city: "",
  }));
}

export const apiStudioService: StudioService = {
  mode: "api",
  async listOrganizations() {
    return myOrganizations();
  },
  async listEvents(organizationId) {
    if (!organizationId) return [];
    const [events, report] = await Promise.all([
      orgEventDetails(organizationId),
      request<WireSalesReport>(`/organizations/${organizationId}/reports/sales`),
    ]);
    const byEvent = new Map<string, { tickets: number; gross: number; currency: string }>();
    for (const bucket of Object.values(report.currencies)) {
      for (const row of bucket.by_event) {
        byEvent.set(row.event_id, { tickets: row.tickets, gross: row.revenue_minor, currency: bucket.currency });
      }
    }
    return events.map((event) => {
      const occurrences = (event.occurrences ?? []).map((occ) => mapOccurrence(occ));
      const future = occurrences
        .filter((occ) => new Date(occ.startsAtUtc).getTime() >= Date.now())
        .sort((a, b) => a.startsAtUtc.localeCompare(b.startsAtUtc));
      const sales = byEvent.get(event.id);
      return {
        id: event.id, slug: event.slug, title: event.title,
        categoryId: event.category.slug as Event["categoryId"],
        categoryLabel: event.category.name, organizationId,
        lifecycle: event.state as EventLifecycle,
        image: imageFor(event),
        nextOccurrence: future[0] ?? occurrences[0] ?? null,
        ticketsSold: sales?.tickets ?? 0,
        revenueMinor: sales?.gross ?? 0,
        currency: sales?.currency ?? event.occurrences?.[0]?.currency ?? "USD",
        simulated: false,
      };
    });
  },
  async getMetrics(organizationId, scope) {
    if (!organizationId) return { currency: "USD", grossRevenueMinor: 0, refundedMinor: 0, netRevenueMinor: 0, ticketsSold: 0, orders: 0, activeEvents: 0, checkIns: 0, salesByDay: [], byTicketType: [], byEvent: [], simulated: false };
    const params = new URLSearchParams();
    if (scope?.from) params.set("from", scope.from);
    if (scope?.to) params.set("to", scope.to);
    if (scope?.eventId) params.set("event_id", scope.eventId);
    const [report, dashboard] = await Promise.all([
      request<WireSalesReport>(`/organizations/${organizationId}/reports/sales?${params}`),
      request<{ active_events: number }>(`/organizations/${organizationId}/dashboard`),
    ]);
    // Studio UI shows one currency at a time; amounts are never summed
    // across currencies. USD bucket preferred, else the first bucket.
    const buckets = Object.values(report.currencies);
    const bucket = buckets.find((c) => c.currency === "USD") ?? buckets[0];
    return {
      currency: bucket?.currency ?? "USD",
      grossRevenueMinor: bucket?.gross_minor ?? 0,
      refundedMinor: bucket?.refunded_minor ?? 0,
      netRevenueMinor: bucket?.net_minor ?? 0,
      ticketsSold: bucket?.tickets_sold ?? 0,
      orders: bucket?.orders ?? 0,
      activeEvents: dashboard.active_events,
      checkIns: report.attendance.checked_in,
      salesByDay: (bucket?.sales_by_day ?? []).map((row) => ({
        date: row.date, revenueMinor: row.revenue_minor, tickets: row.tickets,
      })),
      byTicketType: (bucket?.by_ticket_type ?? []).map((row) => ({
        name: row.name, tickets: row.tickets, revenueMinor: row.revenue_minor,
      })),
      byEvent: (bucket?.by_event ?? []).map((row) => ({
        eventId: row.event_id, title: row.title, tickets: row.tickets,
        revenueMinor: row.revenue_minor, refundedMinor: row.refunded_minor,
      })),
      simulated: false,
    };
  },
  async listAttendees(occurrenceId, organizationId) {
    const orgId = organizationId ?? (await myOrganizations())[0]?.id;
    if (!orgId) return [];
    const page = await request<{
      items: {
        ticket_id: string; order_id: string; booking_reference: string;
        attendee_name: string; attendee_email: string; occurrence_id: string;
        event_title: string; label: string; ticket_state: string;
        order_status: string; checked_in_at: string | null; purchased_at: string | null;
        amount_minor: number; currency: string;
      }[];
    }>(`/organizations/${orgId}/attendees?occurrence_id=${occurrenceId}&limit=100`);
    return page.items.map((row) => ({
      ticketId: row.ticket_id, orderId: row.order_id,
      bookingReference: row.booking_reference,
      attendeeName: row.attendee_name, attendeeEmail: row.attendee_email,
      occurrenceId: row.occurrence_id, eventTitle: row.event_title,
      ticketTypeName: row.label.split(" · ")[0] ?? row.label,
      seatLabel: row.label.includes(" · ") ? row.label.split(" · ").slice(1).join(" · ") : null,
      orderStatus: ORDER_STATUS_MAP[row.order_status] ?? "PAID",
      checkInStatus: row.ticket_state === "REVOKED" ? "REFUNDED"
        : row.checked_in_at ? "CHECKED_IN" : "NOT_CHECKED_IN",
      purchasedAt: row.purchased_at ?? "", amountMinor: row.amount_minor,
      currency: row.currency, simulated: false,
    }));
  },
  async listOccurrences(organizationId) {
    if (!organizationId) return [];
    const events = await orgEventDetails(organizationId);
    return events
      .flatMap((event) =>
        (event.occurrences ?? []).map((occ) => ({
          occurrence: mapOccurrence(occ), eventTitle: event.title, eventId: event.id,
        })),
      )
      .sort((a, b) => a.occurrence.startsAtUtc.localeCompare(b.occurrence.startsAtUtc));
  },
  async createEventFromDraft(organizationId, draft) {
    const event = await request<WireOrgEvent>(`/organizations/${organizationId}/events`, {
      method: "POST",
      body: {
        title: draft.title, slug: draft.slug, category_slug: draft.categoryId,
        description: draft.description,
      },
    });
    const occurrence = await request<WireOccurrence>(`/studio/events/${event.id}/occurrences`, {
      method: "POST",
      body: {
        venue_id: draft.venueId,
        layout_id: draft.layoutVersionId || null,
        starts_at: new Date(draft.startsAtLocal).toISOString(),
        ends_at: new Date(draft.endsAtLocal).toISOString(),
        timezone: draft.timeZone,
        sales_open_at: new Date(draft.salesStartLocal).toISOString(),
        sales_close_at: new Date(draft.salesEndLocal).toISOString(),
        currency: "USD",
      },
    });
    const ticketTypes: { id: string; name: string; kind: string }[] = [];
    for (const tier of draft.ticketTypes) {
      const created = await request<{ id: string; name: string; kind: string }>(
        `/occurrences/${occurrence.id}/ticket-types`,
        {
          method: "POST",
          body: {
            name: tier.name, kind: tier.kind,
            price_minor: Math.round(Number(tier.priceDollars || "0") * 100),
            capacity: tier.kind === "GENERAL_ADMISSION" ? Number(tier.quantity || "0") : null,
          },
        },
      );
      ticketTypes.push(created);
    }
    if (draft.layoutVersionId) {
      // Reserved mapping: assign layout seats to RESERVED ticket types by
      // section name match, else the first reserved type. The server
      // validates every seat belongs to the published layout version.
      const layouts = await request<{
        id: string; sections: { name: string; seats: { id: string }[] }[];
      }[]>(`/venues/${draft.venueId}/layouts`);
      const layout = layouts.find((l) => l.id === draft.layoutVersionId);
      const reserved = ticketTypes.filter((t) => t.kind === "RESERVED");
      const byType = new Map<string, string[]>();
      for (const section of layout?.sections ?? []) {
        const match =
          reserved.find((t) => t.name.toLowerCase() === section.name.toLowerCase()) ?? reserved[0];
        if (!match) continue;
        byType.set(match.id, [...(byType.get(match.id) ?? []), ...section.seats.map((seat) => seat.id)]);
      }
      const assignments = [...byType.entries()].map(([ticket_type_id, seat_ids]) => ({
        ticket_type_id, seat_ids,
      }));
      if (assignments.length) {
        await request(`/occurrences/${occurrence.id}/inventory-mapping`, {
          method: "PUT", body: { assignments },
        });
      }
    }
    return { eventId: event.id, lifecycle: event.state as EventLifecycle };
  },
  async eventAction(eventId, action) {
    const result = await request<{ id: string; state: string }>(
      `/studio/events/${eventId}/actions/${action}`, { method: "POST", body: {} },
    );
    return result.state as EventLifecycle;
  },
  async listMembers(organizationId) {
    if (!organizationId) return [];
    const rows = await request<{
      user_id: string; email: string; display_name: string; role: string; status: string;
    }[]>(`/organizations/${organizationId}/members`);
    return rows.map((row) => ({
      userId: row.user_id, email: row.email, displayName: row.display_name,
      role: row.role, status: row.status, simulated: false,
    }));
  },
  async inviteMember(organizationId, email, role) {
    const result = await request<{ delivery: string }>(
      `/organizations/${organizationId}/invitations`,
      { method: "POST", body: { email, role } },
    );
    return { delivery: result.delivery };
  },
  async updateOrganization(organizationId, name) {
    return mapOrg(await request<WireOrg>(`/organizations/${organizationId}`, {
      method: "PATCH", body: { name },
    }));
  },
  async listOrgVenues(organizationId) {
    if (!organizationId) return [];
    const rows = await request<WireVenue[]>(`/organizations/${organizationId}/venues`);
    return rows.map(mapVenue);
  },
  async createVenue(organizationId, input) {
    const wire = await request<WireVenue>(`/organizations/${organizationId}/venues`, {
      method: "POST",
      body: {
        name: input.name, slug: input.slug, address: input.address, city: input.city,
        country_code: input.countryCode, timezone: input.timeZone,
      },
    });
    return mapVenue(wire);
  },
  async saveLayoutDraft(venueId, sections, publish) {
    const layout = await request<{ id: string; version: number; state: string }>(
      `/venues/${venueId}/layouts`,
      {
        method: "POST",
        body: {
          sections: sections.map((section) => ({
            name: section.name,
            seats: section.seats.map((seat) => ({
              row_label: seat.rowLabel, seat_label: seat.seatLabel,
              x: seat.x, y: seat.y, accessible: seat.accessible,
            })),
          })),
        },
      },
    );
    if (publish) {
      const published = await request<{ id: string; version: number; state: string }>(
        `/layouts/${layout.id}/publish`, { method: "POST", body: {} },
      );
      return { layoutId: published.id, version: published.version, state: published.state };
    }
    return { layoutId: layout.id, version: layout.version, state: layout.state };
  },
  async listLayouts(venueId) {
    const rows = await request<{ id: string; version: number; state: string; seat_count: number }[]>(
      `/venues/${venueId}/layouts`,
    );
    return rows.map((row) => ({
      id: row.id, version: row.version, state: row.state, seatCount: row.seat_count,
    }));
  },
};

// ---- admin ----
export const apiAdminService: AdminService = {
  mode: "api",
  async getOverview() {
    const wire = await request<{
      published_events: number; pending_reviews: number; active_organizations: number;
      pending_refunds: number;
      currencies: Record<string, {
        currency: string; gross_minor: number; refunded_minor: number; paid_orders: number;
      }>;
      health: {
        database: string; redis: string;
        payment_provider: string; payment_provider_verified: boolean;
        mail_adapter: string; mail_verified: boolean;
        outbox: Record<string, number>; hold_minutes?: number;
      };
    }>("/admin/overview");
    const buckets = Object.values(wire.currencies);
    const bucket = buckets.find((c) => c.currency === "USD") ?? buckets[0];
    return {
      publishedEvents: wire.published_events, pendingReviews: wire.pending_reviews,
      activeOrganizations: wire.active_organizations,
      confirmedBookings: buckets.reduce((sum, c) => sum + c.paid_orders, 0),
      grossMinor: bucket?.gross_minor ?? 0, refundedMinor: bucket?.refunded_minor ?? 0,
      pendingRefunds: wire.pending_refunds, currency: bucket?.currency ?? "USD",
      simulated: false,
      health: {
        database: wire.health.database, redis: wire.health.redis,
        paymentProvider: wire.health.payment_provider,
        paymentProviderVerified: wire.health.payment_provider_verified,
        mailAdapter: wire.health.mail_adapter, mailVerified: wire.health.mail_verified,
        outbox: wire.health.outbox, holdMinutes: wire.health.hold_minutes,
      },
    };
  },
  async listModeration() {
    type Row = {
      id: string; title: string; slug: string; state: string;
      organization_id: string; organization_name: string; category: string;
      cover_url: string | null; policy_text: string | null;
      submitted_at: string | null; description: string;
      next_occurrence: { starts_at: string; venue_name: string } | null;
      latest_decision: { outcome: string; reason: string | null } | null;
    };
    const states = ["PENDING_REVIEW", "PUBLISHED", "APPROVED", "REJECTED", "ARCHIVED"];
    const pages = await Promise.all(
      states.map((state) => request<Row[]>(`/admin/moderation?state=${state}`)),
    );
    const rows = pages.flat();
    return rows.map((row) => ({
      id: row.id, title: row.title, organizationId: row.organization_id,
      organizationName: row.organization_name,
      categoryLabel: row.category,
      lifecycle: row.state as EventLifecycle,
      submittedAt: row.submitted_at ?? "",
      description: row.latest_decision?.reason
        ? `${row.description}

Latest review note: ${row.latest_decision.reason}`
        : row.description,
      venueName: row.next_occurrence?.venue_name ?? "—",
      occurrenceLabel: row.next_occurrence
        ? new Date(row.next_occurrence.starts_at).toLocaleString()
        : "No upcoming occurrence",
      policies: {
        refund: row.policy_text ?? "No policy text supplied.",
        transfer: "Tickets are issued to the buyer account.",
        entry: "Signed QR check-in, exactly once.",
      },
      image: imageFor({ slug: row.slug, cover_url: row.cover_url }),
      simulated: false,
    }));
  },
  async moderate(eventId, decision, reason) {
    await request(`/admin/moderation/${eventId}/decision`, {
      method: "POST",
      body: {
        decision: decision === "APPROVE" ? "approve" : decision === "REJECT" ? "reject" : "unpublish",
        reason: reason || null,
      },
    });
    return apiAdminService.listModeration();
  },
  async listOrganizers() {
    const rows = await request<(WireOrg & { members: number; events: number })[]>(
      "/admin/organizations",
    );
    return rows.map(mapOrg);
  },
  async listUsers() {
    const rows = await request<{
      id: string; display_name: string; masked_email: string; roles: string[];
      status: string; orders: number; tickets: number; created_at: string;
    }[]>("/admin/users");
    return rows.map((row) => ({
      id: row.id, displayName: row.display_name, maskedEmail: row.masked_email,
      role: row.roles.includes("PLATFORM_ADMIN") ? "admin" as const
        : row.roles.includes("SUPPORT") ? "support" as const : "customer" as const,
      status: row.status as "ACTIVE" | "SUSPENDED",
      orders: row.orders, tickets: row.tickets, firstSeenAt: row.created_at,
      simulated: false,
    }));
  },
  async listTransactions() {
    const page = await request<{
      items: {
        order_id: string; booking_reference: string; event_title: string;
        organization_name: string; buyer_name: string; status: string;
        currency: string; total_minor: number; ticket_count: number;
        created_at: string; provider_ref_redacted: string | null;
      }[];
    }>("/admin/transactions?limit=100");
    return page.items.map((row) => ({
      orderId: row.order_id, bookingReference: row.booking_reference,
      eventTitle: row.event_title, organizationName: row.organization_name,
      buyerName: row.buyer_name,
      status: ORDER_STATUS_MAP[row.status] ?? "PAYMENT_PENDING",
      currency: row.currency, totalMinor: row.total_minor,
      ticketCount: row.ticket_count, createdAt: row.created_at,
      providerRefRedacted: row.provider_ref_redacted ?? "—", simulated: false,
    }));
  },
  async listRefunds() {
    const [rows, transactions] = await Promise.all([
      request<{
        id: string; order_id: string; amount_minor: number; currency: string;
        reason: string | null; status: string; created_at: string;
      }[]>("/admin/refunds"),
      apiAdminService.listTransactions(),
    ]);
    const byOrder = new Map(transactions.map((t) => [t.orderId, t]));
    return rows.map((row) => ({
      id: row.id, orderId: row.order_id,
      bookingReference: byOrder.get(row.order_id)?.bookingReference ?? "—",
      eventTitle: byOrder.get(row.order_id)?.eventTitle ?? "—",
      amountMinor: row.amount_minor, currency: row.currency,
      reason: row.reason ?? "", status: row.status,
      createdAt: row.created_at, simulated: false,
    }));
  },
  async decideRefund(refundId, decision, reason) {
    void reason;
    await request(`/admin/refunds/${refundId}/${decision === "APPROVE" ? "approve" : "reject"}`, {
      method: "POST",
    });
    return apiAdminService.listRefunds();
  },
  async listAudit() {
    const page = await request<{
      items: {
        id: string; action: string; actor: string;
        organization_id: string | null; resource_type: string;
        resource_id: string | null; created_at: string;
      }[];
    }>("/admin/audit?limit=100");
    return page.items.map((row) => ({
      id: row.id, action: row.action, actor: row.actor,
      scope: row.organization_id ? `Organization ${row.organization_id}` : "Platform",
      outcome: `${row.resource_type}${row.resource_id ? ` ${row.resource_id}` : ""}`,
      createdAt: row.created_at, simulated: false,
    }));
  },
  async setOrganizationStatus(organizationId, status, reason) {
    await request(`/admin/organizations/${organizationId}/status`, {
      method: "POST", body: { status, reason: reason || null },
    });
  },
  async setUserStatus(userId, status, reason) {
    await request(`/admin/users/${userId}/status`, {
      method: "POST", body: { status, reason: reason || null },
    });
  },
};

export type { Occurrence };
