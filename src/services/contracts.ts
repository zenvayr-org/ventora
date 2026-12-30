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
  image?: { src: string; alt: string };
}

/** OpenAPI `Organization` (the organizer of an event listing). */
export interface Organization {
  id: string;
  slug: string;
  name: string;
  status: "PENDING" | "ACTIVE" | "SUSPENDED";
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

/** Event listing only — no date, venue or prices (those are occurrence data). */
export interface Event {
  id: string;
  slug: string;
  title: string;
  categoryId: EventCategoryId;
  organizerId: string;
  image: { src: string; alt: string; focalPoint: string };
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
export interface CatalogService {
  listCategories(): Promise<Category[]>;
  listEvents(): Promise<EventCard[]>;
  listVenues(): Promise<Venue[]>;
  getEventBySlug(slug: string): Promise<EventDetail | null>;
}
