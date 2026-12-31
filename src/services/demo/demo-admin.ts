import type {
  AdminEventReview, AdminRefund, AdminService, AdminTransaction, AdminUser, AuditEntry,
  EventLifecycle, Order,
} from "../contracts.ts";
import {
  computeAdminOverview, decideRefundStatus, maskEmail, moderateLifecycle, redactProviderRef,
} from "../../lib/admin.ts";
import { formatEventDate, formatEventTime } from "../../lib/format.ts";
import {
  demoCategories, demoEvents, demoOccurrences, demoOrganizers, demoVenues,
} from "./catalog-fixture.ts";
import { DEMO_CUSTOMER, demoSeedOrders } from "./demo-transactions.ts";
import type { DemoStorage } from "./demo-booking.ts";

/**
 * Demo Admin adapter — SIMULATED ONLY.
 * Counts/transactions/users derive from the seeded demo dataset shared with
 * account + Studio. Moderation/refund decisions persist only in this
 * browser's localStorage and append demo audit-preview entries. Nothing here
 * publishes an event, refunds money, or touches a server.
 */

const ADMIN_KEY = "ventora-demo-admin-v1";
const BOOKING_KEY = "ventora-demo-booking-v1";
const ACCOUNT_KEY = "ventora-demo-account-v1";

interface AdminState {
  lifecycle: Record<string, EventLifecycle>;
  refundStatus: Record<string, AdminRefund["status"]>;
  audit: AuditEntry[];
}

const emptyState: AdminState = { lifecycle: {}, refundStatus: {}, audit: [] };

function browserStorage(): DemoStorage {
  if (typeof window === "undefined") {
    const memory = new Map<string, string>();
    return { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => void memory.set(k, v) };
  }
  return window.localStorage;
}

const orgName = (id: string) => demoOrganizers.find((o) => o.id === id)?.name ?? id;
const categoryLabel = (id: string) => demoCategories.find((c) => c.id === id)?.label ?? id;

/** Pending/rejected/cancelled/draft fixture rows so every lifecycle is reviewable. */
const extraReviews: Omit<AdminEventReview, "simulated">[] = [
  {
    id: "evt-studio-pending", title: "After Hours: Encore Night", categoryLabel: "Music",
    organizationId: "org-after-hours-touring", organizationName: orgName("org-after-hours-touring"),
    lifecycle: "PENDING_REVIEW", submittedAt: "2027-02-08T14:20:00Z",
    description: "Encore performance submitted by the organizer for platform review (demo listing).",
    venueName: "Rivermere Concert Hall", occurrenceLabel: "Proposed: Mar 2027 (demo)",
    policies: demoEvents[0].policies, image: demoEvents[0].image,
  },
  {
    id: "evt-admin-pending-neon", title: "Neon Coast Live", categoryLabel: "Music",
    organizationId: "org-lantern-presents", organizationName: orgName("org-lantern-presents"),
    lifecycle: "PENDING_REVIEW", submittedAt: "2027-02-07T11:05:00Z",
    description: "Electronic showcase awaiting moderation review (demo listing).",
    venueName: "The Lantern House", occurrenceLabel: "Proposed: Apr 2027 (demo)",
    policies: demoEvents[2].policies, image: demoEvents[4].image,
  },
  {
    id: "evt-admin-pending-summit", title: "Product Summit 2027", categoryLabel: "Conferences",
    organizationId: "org-design-forward", organizationName: orgName("org-design-forward"),
    lifecycle: "PENDING_REVIEW", submittedAt: "2027-02-06T09:40:00Z",
    description: "Product leadership summit submitted for review (demo listing).",
    venueName: "Summit Convention Center", occurrenceLabel: "Proposed: May 2027 (demo)",
    policies: demoEvents[3].policies, image: demoEvents[3].image,
  },
  {
    id: "evt-studio-rejected", title: "Rooftop Sessions", categoryLabel: "Music",
    organizationId: "org-lantern-presents", organizationName: orgName("org-lantern-presents"),
    lifecycle: "REJECTED", submittedAt: "2027-01-28T16:00:00Z",
    description: "Rejected in a previous demo review; organizer may revise and resubmit.",
    venueName: "The Lantern House", occurrenceLabel: "Not scheduled (demo)",
    policies: demoEvents[2].policies, image: demoEvents[4].image,
  },
  {
    id: "evt-studio-cancelled", title: "Winter Comedy Special", categoryLabel: "Comedy",
    organizationId: "org-lantern-presents", organizationName: orgName("org-lantern-presents"),
    lifecycle: "CANCELLED", submittedAt: "2027-01-20T12:00:00Z",
    description: "Cancelled by the organizer before publication (demo listing).",
    venueName: "The Lantern House", occurrenceLabel: "Cancelled (demo)",
    policies: demoEvents[2].policies, image: demoEvents[2].image,
  },
  {
    id: "evt-studio-draft", title: "Neon Coast Tour (draft)", categoryLabel: "Music",
    organizationId: "org-after-hours-touring", organizationName: orgName("org-after-hours-touring"),
    lifecycle: "DRAFT", submittedAt: "2027-02-09T08:15:00Z",
    description: "Organizer draft — not submitted for review (demo listing).",
    venueName: "Rivermere Concert Hall", occurrenceLabel: "Draft (demo)",
    policies: demoEvents[0].policies, image: demoEvents[0].image,
  },
];

const seedAudit: AuditEntry[] = [
  {
    id: "audit-seed-1", action: "Event submitted for review", actor: "organizer demo preview",
    scope: "After Hours: Encore Night", outcome: "Pending review (demo)", createdAt: "2027-02-08T14:20:00Z", simulated: true,
  },
  {
    id: "audit-seed-2", action: "Event submitted for review", actor: "organizer demo preview",
    scope: "Neon Coast Live", outcome: "Pending review (demo)", createdAt: "2027-02-07T11:05:00Z", simulated: true,
  },
  {
    id: "audit-seed-3", action: "Event rejected", actor: "admin demo preview",
    scope: "Rooftop Sessions", outcome: "Rejected with reason (demo)", createdAt: "2027-01-29T10:00:00Z", simulated: true,
  },
];

export function createDemoAdminService(options?: { storage?: DemoStorage; now?: () => Date }): AdminService {
  const storage = options?.storage ?? browserStorage();
  const now = options?.now ?? (() => new Date());

  function load(): AdminState {
    try {
      const raw = storage.getItem(ADMIN_KEY);
      if (raw) return { ...emptyState, ...(JSON.parse(raw) as AdminState) };
    } catch { /* ignore */ }
    return structuredClone(emptyState);
  }
  function save(state: AdminState) {
    try { storage.setItem(ADMIN_KEY, JSON.stringify(state)); } catch { /* demo */ }
  }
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
  function eventForOrder(order: Order) {
    const occurrence = demoOccurrences.find((o) => o.id === order.occurrenceId);
    const event = demoEvents.find((e) => e.id === occurrence?.eventId);
    return { occurrence, event };
  }
  function moderationRows(state: AdminState): AdminEventReview[] {
    const published: AdminEventReview[] = demoEvents.map((event) => {
      const occurrence = demoOccurrences.find((o) => o.eventId === event.id);
      const venue = demoVenues.find((v) => v.id === occurrence?.venueId);
      return {
        id: event.id, title: event.title, categoryLabel: categoryLabel(event.categoryId),
        organizationId: event.organizerId, organizationName: orgName(event.organizerId),
        lifecycle: state.lifecycle[event.id] ?? "PUBLISHED",
        submittedAt: "2027-01-05T10:00:00Z",
        description: event.description, venueName: venue?.name ?? "—",
        occurrenceLabel: occurrence
          ? `${formatEventDate(occurrence.startsAtUtc, occurrence.timeZone)} · ${formatEventTime(occurrence.startsAtUtc, occurrence.timeZone)} (${occurrence.timeZone})`
          : "—",
        policies: event.policies, image: event.image, simulated: true,
      };
    });
    const extras = extraReviews.map((row) => ({
      ...row, lifecycle: state.lifecycle[row.id] ?? row.lifecycle, simulated: true,
    }));
    return [...extras, ...published];
  }
  function refundRows(state: AdminState): AdminRefund[] {
    const orders = allOrders();
    const rows: AdminRefund[] = [];
    // Completed demo refunds mirror REFUNDED orders in the shared dataset.
    for (const order of orders.filter((o) => o.status === "REFUNDED")) {
      rows.push({
        id: `refund-seed-${order.bookingReference.toLowerCase()}`, orderId: order.id,
        bookingReference: order.bookingReference, eventTitle: eventForOrder(order).event?.title ?? "—",
        amountMinor: order.quote.totalMinor, currency: order.quote.currency,
        reason: "Demo refund recorded in seeded transactions",
        status: state.refundStatus[`refund-seed-${order.bookingReference.toLowerCase()}`] ?? "COMPLETED_DEMO",
        createdAt: order.createdAt, simulated: true,
      });
    }
    // Pending requests against paid orders (fictional, labelled demo).
    const pendingSeeds: { ref: string; reason: string; createdAt: string }[] = [
      { ref: "VNT-2027-0148", reason: "Schedule change — demo request", createdAt: "2027-02-09T13:30:00Z" },
    ];
    for (const seed of pendingSeeds) {
      const order = orders.find((o) => o.bookingReference === seed.ref);
      if (!order) continue;
      const id = `refund-pending-${seed.ref.toLowerCase()}`;
      rows.push({
        id, orderId: order.id, bookingReference: order.bookingReference,
        eventTitle: eventForOrder(order).event?.title ?? "—",
        amountMinor: order.quote.totalMinor, currency: order.quote.currency,
        reason: seed.reason, status: state.refundStatus[id] ?? "PENDING",
        createdAt: seed.createdAt, simulated: true,
      });
    }
    // Customer-submitted demo refund requests from the account preview.
    try {
      const raw = storage.getItem(ACCOUNT_KEY);
      const requests = raw
        ? ((JSON.parse(raw) as { refundRequests?: { id: string; orderId: string; bookingReference: string; reason: string; createdAt: string }[] }).refundRequests ?? [])
        : [];
      for (const request of requests) {
        if (rows.some((r) => r.id === request.id)) continue;
        const order = orders.find((o) => o.id === request.orderId);
        rows.push({
          id: request.id, orderId: request.orderId, bookingReference: request.bookingReference,
          eventTitle: order ? (eventForOrder(order).event?.title ?? "—") : "—",
          amountMinor: order?.quote.totalMinor ?? 0, currency: order?.quote.currency ?? "USD",
          reason: request.reason, status: state.refundStatus[request.id] ?? "PENDING",
          createdAt: request.createdAt, simulated: true,
        });
      }
    } catch { /* ignore */ }
    return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  function appendAudit(state: AdminState, action: string, scope: string, outcome: string) {
    state.audit.unshift({
      id: `audit-demo-${now().getTime().toString(36)}-${state.audit.length}`,
      action, actor: "admin demo preview", scope, outcome,
      createdAt: now().toISOString(), simulated: true,
    });
  }

  return {
    mode: "demo",
    async getOverview() {
      const state = load();
      return computeAdminOverview({
        moderation: moderationRows(state), organizations: demoOrganizers,
        orders: allOrders(), refunds: refundRows(state),
      });
    },
    async listModeration() { return moderationRows(load()); },
    async moderate(eventId, decision, reason) {
      const state = load();
      const rows = moderationRows(state);
      const row = rows.find((r) => r.id === eventId);
      if (!row) throw new Error("Event not found in demo moderation queue.");
      const next = moderateLifecycle(row.lifecycle, decision, reason);
      state.lifecycle[eventId] = next;
      appendAudit(state, `Event ${decision.toLowerCase()} (simulated)`, row.title,
        `${row.lifecycle} → ${next}${reason.trim() ? ` — ${reason.trim()}` : ""}`);
      save(state);
      return moderationRows(state);
    },
    async listOrganizers() { return demoOrganizers; },
    async listUsers() {
      const byName = new Map<string, AdminUser>();
      for (const order of allOrders()) {
        const key = order.contactEmail;
        const existing = byName.get(key);
        if (existing) {
          existing.orders += 1;
          existing.tickets += order.ticketCount;
          if (!existing.firstSeenAt || order.createdAt < existing.firstSeenAt) existing.firstSeenAt = order.createdAt;
        } else {
          byName.set(key, {
            id: `user-${key}`, displayName: order.contactName, maskedEmail: maskEmail(order.contactEmail),
            role: "customer", status: "ACTIVE", orders: 1, tickets: order.ticketCount,
            firstSeenAt: order.createdAt, simulated: true,
          });
        }
      }
      const users = [...byName.values()];
      users.push({
        id: DEMO_CUSTOMER.id, displayName: "Platform Admin (demo)", maskedEmail: maskEmail("admin@example.com"),
        role: "admin", status: "ACTIVE", orders: 0, tickets: 0, firstSeenAt: null, simulated: true,
      });
      for (const org of demoOrganizers) {
        users.push({
          id: `user-${org.id}`, displayName: `${org.name} owner (demo)`, maskedEmail: maskEmail(org.contactEmail),
          role: "organizer", status: org.status === "SUSPENDED" ? "SUSPENDED" : "ACTIVE",
          orders: 0, tickets: 0, firstSeenAt: null, simulated: true,
        });
      }
      return users.sort((a, b) => a.displayName.localeCompare(b.displayName));
    },
    async listTransactions() {
      return allOrders().map((order): AdminTransaction => {
        const { event } = eventForOrder(order);
        return {
          orderId: order.id, bookingReference: order.bookingReference,
          eventTitle: event?.title ?? "—", organizationName: event ? orgName(event.organizerId) : "—",
          buyerName: order.contactName, status: order.status, currency: order.quote.currency,
          totalMinor: order.quote.totalMinor, ticketCount: order.ticketCount, createdAt: order.createdAt,
          providerRefRedacted: redactProviderRef(order.id), simulated: true,
        };
      }).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async listRefunds() { return refundRows(load()); },
    async decideRefund(refundId, decision, reason) {
      const state = load();
      const rows = refundRows(state);
      const row = rows.find((r) => r.id === refundId);
      if (!row) throw new Error("Refund request not found in demo data.");
      const next = decideRefundStatus(row.status, decision, reason);
      state.refundStatus[refundId] = next;
      appendAudit(state, `Refund ${decision.toLowerCase()} (simulated preview)`,
        `${row.bookingReference} · ${row.eventTitle}`,
        `${next} — no provider refund was sent${reason.trim() ? ` — ${reason.trim()}` : ""}`);
      save(state);
      return refundRows(state);
    },
    async setOrganizationStatus() { /* demo preview only */ },
    async setUserStatus() { /* demo preview only */ },
    async listAudit() {
      const state = load();
      // Session actions first (newest first), then seeded preview entries.
      return [...state.audit, ...[...seedAudit].sort((a, b) => b.createdAt.localeCompare(a.createdAt))];
    },
  };
}

export const demoAdminService = createDemoAdminService();
