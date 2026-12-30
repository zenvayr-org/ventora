import type {
  EventCard,
  EventCategoryId,
  Occurrence,
  Price,
} from "../services/contracts.ts";

/**
 * Pure catalog derivations shared by the demo adapter, UI and tests.
 * Prices and dates are always derived from occurrences — never hardcoded.
 */

/** Cheapest ticket-type price on one occurrence — its "From" price. */
export function occurrenceFromPrice(
  occurrence: Pick<Occurrence, "ticketTypes">,
): Price {
  if (occurrence.ticketTypes.length === 0) {
    throw new Error("Occurrence has no ticket types to price from");
  }
  return occurrence.ticketTypes.reduce((min, type) =>
    type.unitPrice.amountMinor < min.unitPrice.amountMinor ? type : min,
  ).unitPrice;
}

/** Card "From" price: derived from the next occurrence's ticket types. */
export function fromPrice(event: Pick<EventCard, "nextOccurrence">): Price {
  return occurrenceFromPrice(event.nextOccurrence);
}

/**
 * The next occurrence at or after `now` (earliest if all are past, so a
 * stale demo still renders truthfully instead of disappearing).
 */
export function nextOccurrence<T extends Pick<Occurrence, "startsAtUtc">>(
  occurrences: T[],
  now: Date = new Date(),
): T {
  if (occurrences.length === 0) throw new Error("Event has no occurrences");
  const sorted = [...occurrences].sort((a, b) =>
    a.startsAtUtc.localeCompare(b.startsAtUtc),
  );
  return sorted.find((o) => new Date(o.startsAtUtc) >= now) ?? sorted[0];
}

export function filterByCategory<T extends Pick<EventCard, "categoryId">>(
  events: T[],
  categoryId: EventCategoryId | "all",
): T[] {
  if (categoryId === "all") return events;
  return events.filter((event) => event.categoryId === categoryId);
}

export function trendingEvents(events: EventCard[], limit = 4): EventCard[] {
  return [...events].sort((a, b) => a.trendingRank - b.trendingRank).slice(0, limit);
}

export function upcomingEvents(events: EventCard[], excludeIds: Set<string>): EventCard[] {
  return events
    .filter((event) => !excludeIds.has(event.id))
    .sort((a, b) =>
      a.nextOccurrence.startsAtUtc.localeCompare(b.nextOccurrence.startsAtUtc),
    );
}

/**
 * "YYYY-MM" of an occurrence in its own timezone — the month a visitor
 * sees on the card, which can differ from the UTC month near midnight.
 */
export function occurrenceLocalMonth(
  occurrence: Pick<Occurrence, "startsAtUtc" | "timeZone">,
): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    timeZone: occurrence.timeZone,
  }).formatToParts(new Date(occurrence.startsAtUtc));
  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  return `${year}-${month}`;
}

/** Distinct local months present in a catalog, sorted — search date options. */
export function catalogMonths(events: EventCard[]): string[] {
  return [...new Set(events.map((e) => occurrenceLocalMonth(e.nextOccurrence)))].sort();
}
