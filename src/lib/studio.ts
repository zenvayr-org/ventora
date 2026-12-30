import type {
  Attendee,
  Event,
  Occurrence,
  Order,
  StudioMetrics,
} from "../services/contracts.ts";

/**
 * Pure Studio logic: metrics/attendees derived from the seeded demo
 * transactions (never mockup numbers), wizard validation, and the venue
 * layout model shared with the customer seat map (rows A–H × 20 canonical).
 */

export interface StudioCatalog {
  events: Event[];
  occurrences: Occurrence[];
}

function occurrenceEvent(catalog: StudioCatalog, occurrenceId: string) {
  const occurrence = catalog.occurrences.find((o) => o.id === occurrenceId);
  const event = occurrence ? catalog.events.find((e) => e.id === occurrence.eventId) : undefined;
  return { occurrence, event };
}

export function ordersForOrganization(
  orders: Order[],
  catalog: StudioCatalog,
  organizationId: string,
): Order[] {
  return orders.filter((order) => {
    const { event } = occurrenceEvent(catalog, order.occurrenceId);
    return event?.organizerId === organizationId;
  });
}

export function computeMetrics(
  orders: Order[],
  catalog: StudioCatalog,
  scope: { eventId?: string; from?: string; to?: string } = {},
): StudioMetrics {
  const scoped = orders.filter((order) => {
    const { event } = occurrenceEvent(catalog, order.occurrenceId);
    if (scope.eventId && event?.id !== scope.eventId) return false;
    const day = order.createdAt.slice(0, 10);
    if (scope.from && day < scope.from) return false;
    if (scope.to && day > scope.to) return false;
    return true;
  });
  const paid = scoped.filter((o) => o.status === "PAID");
  const refunded = scoped.filter((o) => o.status === "REFUNDED" || o.status === "PARTIALLY_REFUNDED");
  const gross = paid.reduce((s, o) => s + o.quote.totalMinor, 0);
  const refundedMinor = refunded.reduce((s, o) => s + o.quote.totalMinor, 0);

  const byDay = new Map<string, { date: string; revenueMinor: number; tickets: number }>();
  for (const order of paid) {
    const date = order.createdAt.slice(0, 10);
    const row = byDay.get(date) ?? { date, revenueMinor: 0, tickets: 0 };
    row.revenueMinor += order.quote.totalMinor;
    row.tickets += order.ticketCount;
    byDay.set(date, row);
  }
  const byType = new Map<string, { name: string; tickets: number; revenueMinor: number }>();
  for (const order of paid) {
    const { occurrence } = occurrenceEvent(catalog, order.occurrenceId);
    for (const item of order.items) {
      const name = occurrence?.ticketTypes.find((t) => t.id === item.ticketTypeId)?.name ?? item.label;
      const row = byType.get(name) ?? { name, tickets: 0, revenueMinor: 0 };
      row.tickets += item.quantity;
      row.revenueMinor += item.unitPriceMinor * item.quantity;
      byType.set(name, row);
    }
  }
  const byEventMap = new Map<string, StudioMetrics["byEvent"][number]>();
  for (const order of scoped) {
    const { event } = occurrenceEvent(catalog, order.occurrenceId);
    if (!event) continue;
    const row = byEventMap.get(event.id) ?? {
      eventId: event.id, title: event.title, tickets: 0, revenueMinor: 0, refundedMinor: 0,
    };
    if (order.status === "PAID") {
      row.tickets += order.ticketCount;
      row.revenueMinor += order.quote.totalMinor;
    }
    if (order.status === "REFUNDED" || order.status === "PARTIALLY_REFUNDED") {
      row.refundedMinor += order.quote.totalMinor;
    }
    byEventMap.set(event.id, row);
  }
  const activeEventIds = new Set(
    scoped
      .filter((o) => o.status === "PAID")
      .map((o) => occurrenceEvent(catalog, o.occurrenceId).event?.id)
      .filter(Boolean),
  );
  return {
    currency: "USD",
    grossRevenueMinor: gross,
    refundedMinor,
    netRevenueMinor: gross - refundedMinor,
    ticketsSold: paid.reduce((s, o) => s + o.ticketCount, 0),
    orders: paid.length,
    activeEvents: activeEventIds.size,
    // Events are in the future in demo data; check-ins are unknown, not 0-claimed live.
    checkIns: null,
    salesByDay: [...byDay.values()].sort((a, b) => a.date.localeCompare(b.date)),
    byTicketType: [...byType.values()].sort((a, b) => b.tickets - a.tickets),
    byEvent: [...byEventMap.values()].sort((a, b) => b.revenueMinor - a.revenueMinor),
    simulated: true,
  };
}

export function attendeesFromOrders(orders: Order[], catalog: StudioCatalog, occurrenceId: string): Attendee[] {
  const { occurrence, event } = occurrenceEvent(catalog, occurrenceId);
  if (!occurrence || !event) return [];
  const attendees: Attendee[] = [];
  for (const order of orders.filter((o) => o.occurrenceId === occurrenceId)) {
    let ordinal = 0;
    for (const item of order.items) {
      const tierName = occurrence.ticketTypes.find((t) => t.id === item.ticketTypeId)?.name ?? item.label;
      const seatMatch = item.label.match(/Row ([A-Z]), Seat (\d+)/);
      for (let i = 0; i < item.quantity; i += 1) {
        ordinal += 1;
        attendees.push({
          ticketId: `TKT-${order.bookingReference.replace("VNT-2027-", "")}-${String(ordinal).padStart(2, "0")}`,
          orderId: order.id,
          bookingReference: order.bookingReference,
          attendeeName: order.contactName,
          attendeeEmail: order.contactEmail,
          occurrenceId,
          eventTitle: event.title,
          ticketTypeName: tierName,
          seatLabel: seatMatch ? `${seatMatch[1]}${seatMatch[2]}` : null,
          orderStatus: order.status,
          checkInStatus:
            order.status === "REFUNDED" ? "REFUNDED" : order.status === "PAID" ? "NOT_CHECKED_IN" : "UNKNOWN",
          purchasedAt: order.createdAt,
          amountMinor: item.unitPriceMinor,
          currency: order.quote.currency,
          simulated: true,
        });
      }
    }
  }
  return attendees;
}

export interface AttendeeQuery {
  search?: string;
  status?: string;
  ticketType?: string;
  sort?: "name" | "seat" | "purchased" | "ticket";
  page?: number;
  pageSize?: number;
}

export function queryAttendees(attendees: Attendee[], query: AttendeeQuery) {
  const search = (query.search ?? "").trim().toLowerCase();
  let rows = attendees.filter((a) => {
    if (search && !`${a.attendeeName} ${a.attendeeEmail} ${a.ticketId} ${a.seatLabel ?? ""} ${a.bookingReference}`.toLowerCase().includes(search)) return false;
    if (query.status && query.status !== "all" && a.checkInStatus !== query.status && a.orderStatus !== query.status) return false;
    if (query.ticketType && query.ticketType !== "all" && a.ticketTypeName !== query.ticketType) return false;
    return true;
  });
  const sort = query.sort ?? "purchased";
  rows = [...rows].sort((a, b) => {
    if (sort === "name") return a.attendeeName.localeCompare(b.attendeeName);
    if (sort === "seat") return (a.seatLabel ?? "ZZ").localeCompare(b.seatLabel ?? "ZZ");
    if (sort === "ticket") return a.ticketId.localeCompare(b.ticketId);
    return a.purchasedAt.localeCompare(b.purchasedAt);
  });
  const pageSize = Math.max(1, query.pageSize ?? 10);
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, query.page ?? 1), pages);
  return { rows: rows.slice((page - 1) * pageSize, page * pageSize), total, page, pages, pageSize };
}

export function attendeesCsv(attendees: Attendee[]): string {
  const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const lines = [
    "# VENTORA DEMO EXPORT — simulated attendees, not real customer data",
    "ticket_id,attendee,email,ticket_type,seat,order_status,check_in_status,booking_reference",
    ...attendees.map((a) =>
      [a.ticketId, a.attendeeName, a.attendeeEmail, a.ticketTypeName, a.seatLabel ?? "", a.orderStatus, a.checkInStatus, a.bookingReference]
        .map(escape).join(","),
    ),
  ];
  return lines.join("\n");
}

/* ---------------- Event wizard ---------------- */

export interface EventDraftInput {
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

export function slugify(value: string): string {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
}

export function validateWizardStep(step: number, draft: EventDraftInput): Record<string, string> {
  const errors: Record<string, string> = {};
  if (step === 0) {
    if (draft.title.trim().length < 3) errors.title = "Give the event a title (at least 3 characters).";
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(draft.slug)) errors.slug = "Slug must be lowercase words separated by hyphens.";
    if (!draft.categoryId) errors.categoryId = "Choose a category.";
    if (draft.description.trim().length < 20) errors.description = "Describe the event in at least 20 characters.";
  }
  if (step === 1) {
    if (!draft.venueId) errors.venueId = "Choose a venue.";
    if (!draft.startsAtLocal) errors.startsAtLocal = "Set the start date and time.";
    if (!draft.endsAtLocal) errors.endsAtLocal = "Set the end date and time.";
    if (draft.startsAtLocal && draft.endsAtLocal && draft.endsAtLocal <= draft.startsAtLocal) {
      errors.endsAtLocal = "End must be after start.";
    }
    if (!draft.timeZone) errors.timeZone = "Choose a timezone.";
    if (draft.salesStartLocal && draft.salesEndLocal && draft.salesEndLocal <= draft.salesStartLocal) {
      errors.salesEndLocal = "Sales end must be after sales start.";
    }
    if (draft.salesEndLocal && draft.startsAtLocal && draft.salesEndLocal > draft.startsAtLocal) {
      errors.salesEndLocal = "Demo rule: sales end before the event starts.";
    }
  }
  if (step === 2) {
    if (draft.ticketTypes.length === 0) errors.ticketTypes = "Add at least one ticket type.";
    draft.ticketTypes.forEach((tier, index) => {
      if (tier.name.trim().length < 2) errors[`tier-${index}-name`] = "Name this ticket type.";
      const price = Number(tier.priceDollars);
      if (!Number.isFinite(price) || price < 0 || price > 100000) errors[`tier-${index}-price`] = "Enter a price in dollars (0 or more).";
      const quantity = Number(tier.quantity);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100000) errors[`tier-${index}-quantity`] = "Quantity must be a whole number of 1 or more.";
    });
    const names = draft.ticketTypes.map((t) => t.name.trim().toLowerCase());
    if (new Set(names).size !== names.length) errors.ticketTypes = "Ticket type names must be unique.";
  }
  return errors;
}

/* ---------------- Venue layout designer model ---------------- */

export interface LayoutSeat {
  id: string;
  rowLabel: string;
  number: number;
  x: number;
  y: number;
  accessible: boolean;
  sectionId: string;
}
export interface LayoutRow { id: string; label: string; seatCount: number; sectionId: string }
export interface LayoutSection { id: string; name: string; ticketCategory: string }
export interface VenueLayout {
  id: string;
  venueId: string;
  versionLabel: string;
  status: "DRAFT" | "PUBLISHED";
  sections: LayoutSection[];
  rows: LayoutRow[];
  accessibleSeatIds: string[];
}

export function canonicalLayout(venueId: string): VenueLayout {
  const rows: LayoutRow[] = ["A", "B", "C", "D", "E", "F", "G", "H"].map((label) => ({
    id: `row-${label.toLowerCase()}`,
    label,
    seatCount: 20,
    sectionId: label === "A" || label === "B" ? "section-vip" : "section-standard",
  }));
  return {
    id: `layout-${venueId}-draft`,
    venueId,
    versionLabel: "Draft based on published v1",
    status: "DRAFT",
    sections: [
      { id: "section-vip", name: "VIP", ticketCategory: "VIP" },
      { id: "section-standard", name: "Standard", ticketCategory: "Standard" },
    ],
    rows,
    accessibleSeatIds: ["H1", "H20"],
  };
}

export function layoutSeats(layout: VenueLayout): LayoutSeat[] {
  const seats: LayoutSeat[] = [];
  layout.rows.forEach((row, rowIndex) => {
    for (let number = 1; number <= row.seatCount; number += 1) {
      const id = `${row.label}${number}`;
      seats.push({
        id,
        rowLabel: row.label,
        number,
        x: number + (number > 10 ? 1 : 0),
        y: rowIndex,
        accessible: layout.accessibleSeatIds.includes(id),
        sectionId: row.sectionId,
      });
    }
  });
  return seats;
}

export function validateLayout(layout: VenueLayout): string[] {
  const errors: string[] = [];
  if (layout.sections.length === 0) errors.push("Add at least one section.");
  if (layout.rows.length === 0) errors.push("Add at least one row.");
  const rowLabels = layout.rows.map((r) => r.label.trim().toUpperCase());
  if (rowLabels.some((label) => !label)) errors.push("Every row needs a label.");
  if (new Set(rowLabels).size !== rowLabels.length) errors.push("Row labels must be unique (duplicate seat labels would result).");
  for (const row of layout.rows) {
    if (!layout.sections.some((s) => s.id === row.sectionId)) errors.push(`Row ${row.label} belongs to a missing section.`);
    if (!Number.isInteger(row.seatCount) || row.seatCount < 1 || row.seatCount > 60) {
      errors.push(`Row ${row.label}: seats per row must be 1–60.`);
    }
  }
  const seats = layoutSeats(layout);
  const positions = new Set(seats.map((s) => `${s.x},${s.y}`));
  if (positions.size !== seats.length) errors.push("Overlapping seat positions detected.");
  const labels = seats.map((s) => s.id);
  if (new Set(labels).size !== labels.length) errors.push("Duplicate seat labels detected.");
  if (seats.length > 5000) errors.push("Demo capacity limit is 5,000 seats.");
  for (const id of layout.accessibleSeatIds) {
    if (!labels.includes(id)) errors.push(`Accessible seat ${id} does not exist in this layout.`);
  }
  return errors;
}

export interface LayoutHistory { past: VenueLayout[]; present: VenueLayout; future: VenueLayout[] }
export function layoutHistoryInit(layout: VenueLayout): LayoutHistory {
  return { past: [], present: layout, future: [] };
}
export function layoutHistoryPush(history: LayoutHistory, next: VenueLayout): LayoutHistory {
  return { past: [...history.past.slice(-49), history.present], present: next, future: [] };
}
export function layoutHistoryUndo(history: LayoutHistory): LayoutHistory {
  const previous = history.past[history.past.length - 1];
  if (!previous) return history;
  return { past: history.past.slice(0, -1), present: previous, future: [history.present, ...history.future] };
}
export function layoutHistoryRedo(history: LayoutHistory): LayoutHistory {
  const [next, ...rest] = history.future;
  if (!next) return history;
  return { past: [...history.past, history.present], present: next, future: rest };
}
