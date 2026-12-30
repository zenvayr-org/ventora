import type { CatalogEvent, EventCategoryId } from "../services/contracts.ts";
import type { Money } from "./format.ts";

/** Cheapest tier price actually offered — the card "From" price. Derived, never hardcoded. */
export function fromPrice(event: Pick<CatalogEvent, "tiers">): Money {
  return event.tiers.reduce((min, tier) =>
    tier.price.amountMinor < min.price.amountMinor ? tier : min,
  ).price;
}

export function filterByCategory(
  events: CatalogEvent[],
  categoryId: EventCategoryId | "all",
): CatalogEvent[] {
  if (categoryId === "all") return events;
  return events.filter((event) => event.categoryId === categoryId);
}

export function trendingEvents(events: CatalogEvent[], limit = 4): CatalogEvent[] {
  return [...events].sort((a, b) => a.trendingRank - b.trendingRank).slice(0, limit);
}

export function upcomingEvents(events: CatalogEvent[], excludeIds: Set<string>): CatalogEvent[] {
  return events
    .filter((event) => !excludeIds.has(event.id))
    .sort((a, b) => a.startsAtUtc.localeCompare(b.startsAtUtc));
}
