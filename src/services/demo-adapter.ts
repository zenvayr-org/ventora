import type { CatalogEvent, CatalogService } from "@/services/contracts";
import {
  demoCategories,
  demoEvents,
  demoOrganizers,
  demoVenues,
} from "@/services/fixtures/catalog";

/**
 * Demo adapter: implements the service contracts against the canonical fixture.
 * This is the ONLY place fixture data enters the app. Swap this module for an
 * HTTP adapter in the backend phase; components and pages do not change.
 * Nothing here is real inventory, pricing, or availability.
 */
function resolve(event: (typeof demoEvents)[number]): CatalogEvent {
  const venue = demoVenues.find((v) => v.id === event.venueId);
  const organizer = demoOrganizers.find((o) => o.id === event.organizerId);
  const category = demoCategories.find((c) => c.id === event.categoryId);
  if (!venue || !organizer || !category) {
    throw new Error(`Fixture integrity error for event ${event.id}`);
  }
  return { ...event, venue, organizer, categoryLabel: category.label };
}

export const demoCatalogService: CatalogService = {
  async listCategories() {
    return demoCategories;
  },
  async listEvents() {
    return demoEvents.map(resolve);
  },
  async listVenues() {
    return demoVenues;
  },
  async getEventBySlug(slug) {
    const event = demoEvents.find((e) => e.slug === slug);
    return event ? resolve(event) : null;
  },
};
