import type { EventCard } from "../services/contracts.ts";
import { occurrenceLocalMonth } from "./catalog.ts";
import { validateSearch } from "./search.ts";

/**
 * Pure discovery state: parse/validate URL params, filter truthfully,
 * sort deterministically. Shared by the /events page (server) and tests.
 * URL params: q, category (comma list), city, date (YYYY-MM),
 * maxPrice (whole dollars, from-price ceiling), availability,
 * sort, shown (load-more count).
 */

export type DiscoverySort = "recommended" | "date" | "price-asc" | "price-desc";
export type AvailabilityFilter = "all" | "available" | "low" | "sold-out";

export interface DiscoveryFilters {
  q: string;
  categories: string[];
  city: string;
  date: string;
  maxPriceMinor: number | null;
  availability: AvailabilityFilter;
  sort: DiscoverySort;
  shown: number;
}

export const PAGE_SIZE = 4;
export const PRICE_CEILINGS = [30, 50, 75, 100, 150, 250];

const SORTS: DiscoverySort[] = ["recommended", "date", "price-asc", "price-desc"];
const AVAILABILITY: AvailabilityFilter[] = ["all", "available", "low", "sold-out"];

export function parseDiscovery(
  params: Record<string, string | string[] | undefined>,
  options: { cities: string[]; categoryIds: string[]; now?: Date },
): { filters: DiscoveryFilters; errors: string[] } {
  const one = (key: string) => (typeof params[key] === "string" ? params[key] : "");
  const search = validateSearch(
    { q: one("q"), city: one("city"), date: one("date") },
    { cities: options.cities, now: options.now },
  );
  const errors = [...search.errors];

  const rawCategory = Array.isArray(params.category)
    ? params.category.join(",")
    : one("category");
  const categories = rawCategory
    .split(",")
    .map((c) => c.trim())
    .filter(Boolean);
  for (const category of categories) {
    if (!options.categoryIds.includes(category)) {
      errors.push(`"${category}" is not an event category.`);
    }
  }

  let maxPriceMinor: number | null = null;
  const rawPrice = one("maxPrice");
  if (rawPrice) {
    const dollars = Number(rawPrice);
    if (!Number.isInteger(dollars) || dollars <= 0 || dollars > 10000) {
      errors.push("Maximum price must be a whole dollar amount.");
    } else {
      maxPriceMinor = dollars * 100;
    }
  }

  const rawAvailability = one("availability") || "all";
  if (!AVAILABILITY.includes(rawAvailability as AvailabilityFilter)) {
    errors.push(`"${rawAvailability}" is not an availability filter.`);
  }
  const rawSort = one("sort") || "recommended";
  if (!SORTS.includes(rawSort as DiscoverySort)) {
    errors.push(`"${rawSort}" is not a sort option.`);
  }
  let shown = PAGE_SIZE;
  const rawShown = one("shown");
  if (rawShown) {
    const parsed = Number(rawShown);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 500) {
      errors.push("Result count must be a positive number.");
    } else {
      shown = parsed;
    }
  }

  return {
    errors,
    filters: {
      q: search.values.q,
      categories,
      city: search.values.city,
      date: search.values.date,
      maxPriceMinor,
      availability: AVAILABILITY.includes(rawAvailability as AvailabilityFilter)
        ? (rawAvailability as AvailabilityFilter)
        : "all",
      sort: SORTS.includes(rawSort as DiscoverySort)
        ? (rawSort as DiscoverySort)
        : "recommended",
      shown,
    },
  };
}

export function filterEvents(events: EventCard[], filters: DiscoveryFilters): EventCard[] {
  const q = filters.q.toLowerCase();
  const matches = events.filter((event) => {
    const occurrence = event.nextOccurrence;
    if (filters.categories.length > 0 && !filters.categories.includes(event.categoryId)) {
      return false;
    }
    if (filters.city && occurrence.venue.city !== filters.city) return false;
    if (filters.date && occurrenceLocalMonth(occurrence) !== filters.date) return false;
    if (filters.maxPriceMinor !== null && event.minPrice.amountMinor > filters.maxPriceMinor) {
      return false;
    }
    if (filters.availability === "available" && occurrence.availability === "sold-out") {
      return false;
    }
    if (filters.availability === "low" && occurrence.availability !== "low") return false;
    if (filters.availability === "sold-out" && occurrence.availability !== "sold-out") {
      return false;
    }
    if (
      q &&
      !`${event.title} ${occurrence.venue.name} ${event.categoryLabel} ${event.organizer.name}`
        .toLowerCase()
        .includes(q)
    ) {
      return false;
    }
    return true;
  });

  const byDate = (a: EventCard, b: EventCard) =>
    a.nextOccurrence.startsAtUtc.localeCompare(b.nextOccurrence.startsAtUtc);
  switch (filters.sort) {
    case "date":
      return matches.sort(byDate);
    case "price-asc":
      return matches.sort(
        (a, b) => a.minPrice.amountMinor - b.minPrice.amountMinor || byDate(a, b),
      );
    case "price-desc":
      return matches.sort(
        (a, b) => b.minPrice.amountMinor - a.minPrice.amountMinor || byDate(a, b),
      );
    default:
      return matches.sort((a, b) => a.trendingRank - b.trendingRank);
  }
}

/** Serialize filters back to a query string (omits defaults). */
export function discoveryQuery(filters: Partial<DiscoveryFilters>): string {
  const params = new URLSearchParams();
  if (filters.q) params.set("q", filters.q);
  if (filters.categories && filters.categories.length > 0) {
    params.set("category", filters.categories.join(","));
  }
  if (filters.city) params.set("city", filters.city);
  if (filters.date) params.set("date", filters.date);
  if (filters.maxPriceMinor) params.set("maxPrice", String(filters.maxPriceMinor / 100));
  if (filters.availability && filters.availability !== "all") {
    params.set("availability", filters.availability);
  }
  if (filters.sort && filters.sort !== "recommended") params.set("sort", filters.sort);
  if (filters.shown && filters.shown !== PAGE_SIZE) params.set("shown", String(filters.shown));
  const query = params.toString();
  return query ? `/events?${query}` : "/events";
}

export function hasActiveFilters(filters: DiscoveryFilters): boolean {
  return Boolean(
    filters.q ||
      filters.categories.length > 0 ||
      filters.city ||
      filters.date ||
      filters.maxPriceMinor !== null ||
      filters.availability !== "all",
  );
}
