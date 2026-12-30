import type { Money } from "@/lib/format";

export type EventCategoryId = "music" | "sports" | "comedy" | "arts" | "conferences";

export interface EventCategory {
  id: EventCategoryId;
  label: string;
}

export interface Venue {
  id: string;
  slug: string;
  name: string;
  city: string;
  /** Fictional demo address. */
  address: string;
  image?: { src: string; alt: string };
}

export interface Organizer {
  id: string;
  slug: string;
  name: string;
}

export interface TicketTier {
  id: string;
  name: string;
  price: Money;
  kind: "reserved" | "general-admission";
}

export interface EventSummary {
  id: string;
  slug: string;
  title: string;
  categoryId: EventCategoryId;
  /** ISO 8601 UTC instant; display in `timeZone`. */
  startsAtUtc: string;
  timeZone: string;
  venueId: string;
  organizerId: string;
  image: { src: string; alt: string; focalPoint: string };
  tiers: TicketTier[];
  /** Lower = more prominent on the homepage. Derived ordering, not a real sales figure. */
  trendingRank: number;
  availability: "available" | "low" | "sold-out" | "not-on-sale";
}

/** Catalog as the UI consumes it: venue/organizer already resolved. */
export interface CatalogEvent extends EventSummary {
  venue: Venue;
  organizer: Organizer;
  categoryLabel: string;
}

export interface CatalogService {
  listCategories(): Promise<EventCategory[]>;
  listEvents(): Promise<CatalogEvent[]>;
  listVenues(): Promise<Venue[]>;
  getEventBySlug(slug: string): Promise<CatalogEvent | null>;
}
