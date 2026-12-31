import type {
  EventLifecycle,
  Order,
  ResolvedOccurrence,
  StudioEventSummary,
  StudioService,
} from "../contracts.ts";
import { attendeesFromOrders, computeMetrics, ordersForOrganization } from "../../lib/studio.ts";
import { nextOccurrence } from "../../lib/catalog.ts";
import {
  demoCategories, demoEvents, demoOccurrences, demoOrganizers, demoVenues,
} from "./catalog-fixture.ts";
import { demoSeedOrders } from "./demo-transactions.ts";
import type { DemoStorage } from "./demo-booking.ts";

/**
 * Demo Studio adapter — SIMULATED ONLY.
 * Metrics/attendees derive from seeded demo transactions plus this device's
 * demo booking orders. Lifecycle extras (draft/pending/rejected/cancelled)
 * are fixture rows so every state is previewable. No organizer action here
 * touches a server or real customers.
 */

const BOOKING_KEY = "ventora-demo-booking-v1";
const catalog = { events: demoEvents, occurrences: demoOccurrences };

export const demoStudioExtraEvents: {
  id: string; title: string; organizationId: string; lifecycle: EventLifecycle; categoryId: string;
}[] = [
  { id: "evt-studio-draft", title: "Neon Coast Tour (draft)", organizationId: "org-after-hours-touring", lifecycle: "DRAFT", categoryId: "music" },
  { id: "evt-studio-pending", title: "After Hours: Encore Night", organizationId: "org-after-hours-touring", lifecycle: "PENDING_REVIEW", categoryId: "music" },
  { id: "evt-studio-rejected", title: "Rooftop Sessions", organizationId: "org-lantern-presents", lifecycle: "REJECTED", categoryId: "music" },
  { id: "evt-studio-cancelled", title: "Winter Comedy Special", organizationId: "org-lantern-presents", lifecycle: "CANCELLED", categoryId: "comedy" },
];

function browserStorage(): DemoStorage {
  if (typeof window === "undefined") {
    const memory = new Map<string, string>();
    return { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => void memory.set(k, v) };
  }
  return window.localStorage;
}

export function createDemoStudioService(options?: { storage?: DemoStorage }): StudioService {
  const storage = options?.storage ?? browserStorage();
  function allOrders(): Order[] {
    let local: Order[] = [];
    try {
      const raw = storage.getItem(BOOKING_KEY);
      if (raw) local = (JSON.parse(raw) as { orders?: Order[] }).orders ?? [];
    } catch { /* ignore */ }
    const byId = new Map<string, Order>();
    for (const order of [...demoSeedOrders, ...local]) byId.set(order.id, order);
    return [...byId.values()];
  }
  function resolve(occurrenceId: string): ResolvedOccurrence | null {
    const occurrence = demoOccurrences.find((o) => o.id === occurrenceId);
    const venue = occurrence ? demoVenues.find((v) => v.id === occurrence.venueId) : undefined;
    return occurrence && venue ? { ...occurrence, venue } : null;
  }

  return {
    mode: "demo",
    async listOrganizations() { return demoOrganizers; },
    async listEvents(organizationId) {
      const orders = allOrders();
      const published: StudioEventSummary[] = demoEvents
        .filter((event) => event.organizerId === organizationId)
        .map((event) => {
          const occurrences = demoOccurrences
            .filter((o) => o.eventId === event.id)
            .map((o) => resolve(o.id))
            .filter((o): o is ResolvedOccurrence => Boolean(o));
          const metrics = computeMetrics(orders, catalog, { eventId: event.id });
          return {
            id: event.id, slug: event.slug, title: event.title,
            categoryId: event.categoryId,
            categoryLabel: demoCategories.find((c) => c.id === event.categoryId)?.label ?? event.categoryId,
            organizationId, lifecycle: "PUBLISHED" as const, image: event.image,
            nextOccurrence: occurrences.length ? nextOccurrence(occurrences) : null,
            ticketsSold: metrics.ticketsSold, revenueMinor: metrics.grossRevenueMinor,
            currency: "USD", simulated: true,
          };
        });
      const extras: StudioEventSummary[] = demoStudioExtraEvents
        .filter((event) => event.organizationId === organizationId)
        .map((event) => ({
          id: event.id, slug: event.id, title: event.title,
          categoryId: event.categoryId as StudioEventSummary["categoryId"],
          categoryLabel: demoCategories.find((c) => c.id === event.categoryId)?.label ?? event.categoryId,
          organizationId, lifecycle: event.lifecycle, image: demoEvents[0].image,
          nextOccurrence: null, ticketsSold: 0, revenueMinor: 0, currency: "USD", simulated: true,
        }));
      return [...published, ...extras];
    },
    async getMetrics(organizationId, scope) {
      return computeMetrics(ordersForOrganization(allOrders(), catalog, organizationId), catalog, scope);
    },
    async listAttendees(occurrenceId) {
      return attendeesFromOrders(allOrders(), catalog, occurrenceId);
    },
    async createEventFromDraft() {
      throw new Error("Demo mode saves drafts on this device only; API mode creates the server event.");
    },
    async eventAction() {
      throw new Error("Demo lifecycle is simulated locally; API mode calls the server.");
    },
    async listMembers() {
      return [
        { userId: "demo-owner", email: "elara@example.com", displayName: "Elara Demo", role: "OWNER", status: "ACTIVE", simulated: true },
        { userId: "demo-manager", email: "alex.morgan@example.com", displayName: "Alex Morgan", role: "MANAGER", status: "ACTIVE", simulated: true },
      ];
    },
    async inviteMember() { return { delivery: "demo_only_no_email_sent" }; },
    async updateOrganization(organizationId, name) {
      const org = demoOrganizers.find((o) => o.id === organizationId) ?? demoOrganizers[0];
      return { ...org, name };
    },
    async listOrgVenues() { return demoVenues; },
    async createVenue(_organizationId, input) {
      return {
        id: `venue-demo-${input.slug}`, slug: input.slug, name: input.name,
        city: input.city, address: input.address, countryCode: input.countryCode,
        timeZone: input.timeZone, description: "Demo venue preview.",
        capacityLabel: "Capacity not set (demo)", accessibilityNotes: [],
      };
    },
    async saveLayoutDraft() {
      throw new Error("Demo layout versions save on this device only; API mode creates a server layout version.");
    },
    async listLayouts() {
      return [{ id: "layout-rivermere-v1", version: 1, state: "PUBLISHED", seatCount: 160 }];
    },
    async listOccurrences(organizationId) {
      return demoOccurrences
        .map((occurrence) => {
          const event = demoEvents.find((e) => e.id === occurrence.eventId);
          const resolved = resolve(occurrence.id);
          if (!event || !resolved || event.organizerId !== organizationId) return null;
          return { occurrence: resolved, eventTitle: event.title, eventId: event.id };
        })
        .filter((row): row is NonNullable<typeof row> => Boolean(row))
        .sort((a, b) => a.occurrence.startsAtUtc.localeCompare(b.occurrence.startsAtUtc));
    },
  };
}

export const demoStudioService = createDemoStudioService();
