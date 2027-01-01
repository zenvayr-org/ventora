import { test } from "node:test";
import assert from "node:assert/strict";
import {
  catalogMonths,
  filterByCategory,
  fromPrice,
  nextOccurrence,
  occurrenceFromPrice,
  occurrenceLocalMonth,
  trendingEvents,
  upcomingEvents,
} from "../src/lib/catalog.ts";
import { formatEventDate, formatEventTime, formatMoney } from "../src/lib/format.ts";
import { formatMonthLabel, validateSearch } from "../src/lib/search.ts";
import {
  demoEvents,
  demoOccurrences,
  demoVenues,
} from "../src/services/demo/catalog-fixture.ts";

/** Join fixture listings to occurrences the way the demo adapter does. */
function cards() {
  return demoEvents.map((event) => {
    const occurrences = demoOccurrences.filter((o) => o.eventId === event.id);
    const next = nextOccurrence(occurrences, new Date("2026-12-30T00:00:00Z"));
    return {
      ...event,
      nextOccurrence: {
        ...next,
        venue: demoVenues.find((v) => v.id === next.venueId),
      },
      minPrice: occurrenceFromPrice(next),
    };
  });
}

test("canonical fixture: After Hours Live occurrence facts", () => {
  const event = demoEvents.find((e) => e.slug === "after-hours-live");
  assert.ok(event);
  // Date/venue/prices live on the occurrence, not the listing.
  assert.equal(event.startsAtUtc, undefined);
  assert.equal(event.venueId, undefined);
  const occurrence = demoOccurrences.find((o) => o.eventId === event.id);
  assert.ok(occurrence);
  assert.equal(occurrence.venueId, "venue-rivermere");
  assert.equal(occurrence.layoutVersionId, "layout-rivermere-v1");
  assert.equal(occurrence.currency, "USD");
  assert.equal(formatEventDate(occurrence.startsAtUtc, occurrence.timeZone), "Sat, 20 Feb 2027");
  assert.equal(formatEventTime(occurrence.startsAtUtc, occurrence.timeZone), "8:00 PM");
  assert.deepEqual(
    occurrence.ticketTypes.map((t) => [t.name, t.kind, t.unitPrice.amountMinor]),
    [
      ["Standard", "RESERVED", 6000],
      ["VIP", "RESERVED", 12000],
    ],
  );
});

test("fromPrice derives from next-occurrence ticket types, never hardcoded", () => {
  for (const card of cards()) {
    const cheapest = Math.min(
      ...card.nextOccurrence.ticketTypes.map((t) => t.unitPrice.amountMinor),
    );
    assert.equal(fromPrice(card).amountMinor, cheapest, card.slug);
    assert.equal(card.minPrice.amountMinor, cheapest, card.slug);
  }
  // The mockup's wrong $49 must never appear for After Hours Live.
  const ahl = cards().find((e) => e.slug === "after-hours-live");
  assert.equal(formatMoney(fromPrice(ahl)), "$60");
});

test("nextOccurrence picks the earliest future occurrence", () => {
  const past = { id: "a", startsAtUtc: "2026-01-01T00:00:00Z" };
  const soon = { id: "b", startsAtUtc: "2027-02-01T00:00:00Z" };
  const later = { id: "c", startsAtUtc: "2027-03-01T00:00:00Z" };
  const now = new Date("2026-12-30T00:00:00Z");
  assert.equal(nextOccurrence([later, past, soon], now).id, "b");
  // All past: earliest is returned so stale data renders truthfully.
  assert.equal(nextOccurrence([later, soon], new Date("2028-01-01T00:00:00Z")).id, "b");
  assert.throws(() => nextOccurrence([], now));
});

test("occurrenceLocalMonth uses event-local time, not UTC month", () => {
  const ahl = demoOccurrences.find((o) => o.id === "occ-after-hours-live");
  // 2027-02-21T04:00Z is still 20 Feb in Los Angeles.
  assert.equal(occurrenceLocalMonth(ahl), "2027-02");
  const newYear = { startsAtUtc: "2027-01-01T04:00:00Z", timeZone: "America/Los_Angeles" };
  assert.equal(occurrenceLocalMonth(newYear), "2026-12");
  assert.deepEqual(catalogMonths(cards()), ["2027-02", "2027-03", "2027-04"]);
});

test("category filtering is truthful", () => {
  const all = cards();
  assert.equal(filterByCategory(all, "all").length, 25);
  assert.equal(filterByCategory(all, "music").length, 5);
  for (const cat of ["music", "sports", "comedy", "arts", "conferences"]) {
    assert.equal(filterByCategory(all, cat).length, 5, cat);
  }
});

test("trending is rank-ordered and upcoming excludes trending, occurrence-date-ordered", () => {
  const all = cards();
  const trending = trendingEvents(all, 4);
  assert.deepEqual(
    trending.map((e) => e.slug),
    ["after-hours-live", "city-arena-finals", "the-comedy-room", "design-forward"],
  );
  const upcoming = upcomingEvents(all, new Set(trending.map((e) => e.id)));
  assert.equal(upcoming.length, 21);
  assert.ok(upcoming.every((e) => !trending.some((t) => t.id === e.id)));
  const dates = upcoming.map((e) => e.nextOccurrence.startsAtUtc);
  assert.deepEqual(dates, [...dates].sort());
});

test("fixture integrity: occurrences reference real events/venues, GA has no layout", () => {
  assert.equal(new Set(demoEvents.map((e) => e.slug)).size, demoEvents.length);
  assert.equal(new Set(demoOccurrences.map((o) => o.id)).size, demoOccurrences.length);
  for (const event of demoEvents) {
    assert.ok(
      demoOccurrences.some((o) => o.eventId === event.id),
      `${event.slug} has an occurrence`,
    );
    assert.ok(event.image.src.startsWith("/images/ventora/events/"), event.slug);
  }
  for (const occurrence of demoOccurrences) {
    assert.ok(demoEvents.some((e) => e.id === occurrence.eventId), occurrence.id);
    assert.ok(demoVenues.some((v) => v.id === occurrence.venueId), occurrence.id);
    assert.ok(occurrence.ticketTypes.length >= 1, occurrence.id);
    assert.ok(occurrence.endsAtUtc > occurrence.startsAtUtc, occurrence.id);
    for (const type of occurrence.ticketTypes) {
      assert.equal(type.unitPrice.currency, occurrence.currency, occurrence.id);
      // Demo must not fabricate inventory counts.
      assert.equal(type.availableQuantity, null, occurrence.id);
      if (type.kind === "GENERAL_ADMISSION") {
        assert.equal(occurrence.layoutVersionId, null, occurrence.id);
      }
    }
  }
});

test("money formatting uses minor units", () => {
  assert.equal(formatMoney({ amountMinor: 12000, currency: "USD" }), "$120");
  assert.equal(formatMoney({ amountMinor: 4950, currency: "USD" }), "$49.50");
});

test("search validation accepts a normal search and normalises it", () => {
  const result = validateSearch(
    { q: "  jazz   night ", city: "Lakeview", date: "2027-02" },
    { cities: ["Lakeview", "Northgate"], now: new Date("2026-12-30T00:00:00Z") },
  );
  assert.equal(result.valid, true);
  assert.deepEqual(result.values, { q: "jazz night", city: "Lakeview", date: "2027-02" });
  assert.equal(formatMonthLabel("2027-02"), "February 2027");
});

test("search validation rejects past/invalid months, unknown city, overlong query", () => {
  const cities = ["Lakeview"];
  const now = new Date("2026-12-30T00:00:00Z");
  assert.equal(validateSearch({ date: "2026-11" }, { cities, now }).valid, false);
  assert.equal(validateSearch({ date: "2027-13" }, { cities, now }).valid, false);
  assert.equal(validateSearch({ date: "next friday" }, { cities, now }).valid, false);
  assert.equal(validateSearch({ city: "Atlantis" }, { cities, now }).valid, false);
  assert.equal(validateSearch({ q: "x".repeat(81) }, { cities, now }).valid, false);
  // Empty search = browse all, valid.
  assert.equal(validateSearch({}, { cities, now }).valid, true);
});
