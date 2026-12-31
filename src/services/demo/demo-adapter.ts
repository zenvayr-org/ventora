import type {
  CatalogService,
  Event,
  EventCard,
  EventDetail,
  ResolvedOccurrence,
} from "@/services/contracts";
import { nextOccurrence, occurrenceFromPrice } from "@/lib/catalog";
import {
  demoCategories,
  demoEvents,
  demoOccurrences,
  demoOrganizers,
  demoVenues,
} from "@/services/demo/catalog-fixture";

/**
 * Demo adapter: implements the service contracts against the canonical
 * fixture. This is the ONLY place fixture data enters the app. Swap this
 * module for an HTTP adapter in the backend phase; components and pages
 * do not change. Nothing here is real inventory, pricing, or availability.
 */
function resolveOccurrences(event: Event): ResolvedOccurrence[] {
  return demoOccurrences
    .filter((occurrence) => occurrence.eventId === event.id)
    .map((occurrence) => {
      const venue = demoVenues.find((v) => v.id === occurrence.venueId);
      if (!venue) {
        throw new Error(`Fixture integrity error: occurrence ${occurrence.id} venue`);
      }
      return { ...occurrence, venue };
    });
}

function resolveCard(event: Event): EventCard {
  const organizer = demoOrganizers.find((o) => o.id === event.organizerId);
  const category = demoCategories.find((c) => c.id === event.categoryId);
  if (!organizer || !category) {
    throw new Error(`Fixture integrity error for event ${event.id}`);
  }
  const next = nextOccurrence(resolveOccurrences(event));
  return {
    ...event,
    categoryLabel: category.label,
    organizer,
    nextOccurrence: next,
    minPrice: occurrenceFromPrice(next),
  };
}

export const demoCatalogService: CatalogService = {
  async listCategories() {
    return demoCategories;
  },
  async listEvents() {
    return demoEvents.map(resolveCard);
  },
  async listVenues() {
    return demoVenues;
  },
  async getEventBySlug(slug): Promise<EventDetail | null> {
    const event = demoEvents.find((e) => e.slug === slug);
    if (!event) return null;
    return { ...resolveCard(event), occurrences: resolveOccurrences(event) };
  },
  async getVenueBySlug(slug) {
    const venue = demoVenues.find((v) => v.slug === slug);
    if (!venue) return null;
    const events = demoEvents
      .map(resolveCard)
      .filter((card) =>
        demoOccurrences.some((o) => o.eventId === card.id && o.venueId === venue.id),
      );
    return { ...venue, events };
  },
  async getOrganizerBySlug(slug) {
    const organizer = demoOrganizers.find((o) => o.slug === slug);
    if (!organizer) return null;
    const events = demoEvents.filter((e) => e.organizerId === organizer.id).map(resolveCard);
    return { ...organizer, events };
  },
  async listFavoriteEventIds() {
    try {
      const raw = window.localStorage.getItem("ventora-saved-events");
      const parsed = raw ? JSON.parse(raw) as { state?: { savedIds?: string[] } } : null;
      return parsed?.state?.savedIds ?? [];
    } catch { return []; }
  },
  async setFavorite() { /* demo saved state lives in the saved-events store */ },
  async listRecommendations(eventSlug) {
    const base = demoEvents.find((e) => e.slug === eventSlug);
    return demoEvents
      .filter((e) => e.slug !== eventSlug)
      .map((event) => ({
        event: resolveCard(event),
        reasons: [
          ...(base && event.categoryId === base.categoryId ? ["same_category"] : []),
          "upcoming",
        ],
        score: base && event.categoryId === base.categoryId ? 1 : 0,
      }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map(({ event, reasons }) => ({ event, reasons }));
  },
};
