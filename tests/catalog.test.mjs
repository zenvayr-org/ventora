import { test } from "node:test";
import assert from "node:assert/strict";
import { filterByCategory, fromPrice, trendingEvents, upcomingEvents } from "../src/lib/catalog.ts";
import { formatEventDate, formatEventTime, formatMoney } from "../src/lib/format.ts";
import { demoEvents } from "../src/services/fixtures/catalog.ts";

test("canonical fixture: After Hours Live facts", () => {
  const event = demoEvents.find((e) => e.slug === "after-hours-live");
  assert.ok(event);
  assert.equal(formatEventDate(event.startsAtUtc, event.timeZone), "Sat, 20 Feb 2027");
  assert.equal(formatEventTime(event.startsAtUtc, event.timeZone), "8:00 PM");
  assert.deepEqual(
    event.tiers.map((t) => [t.name, t.price.amountMinor]),
    [
      ["Standard", 6000],
      ["VIP", 12000],
    ],
  );
});

test("fromPrice is the cheapest tier, derived not hardcoded", () => {
  for (const event of demoEvents) {
    const cheapest = Math.min(...event.tiers.map((t) => t.price.amountMinor));
    assert.equal(fromPrice(event).amountMinor, cheapest, event.slug);
  }
  // The mockup's wrong $49 must never appear for After Hours Live.
  const ahl = demoEvents.find((e) => e.slug === "after-hours-live");
  assert.equal(formatMoney(fromPrice(ahl)), "$60");
});

test("category filtering is truthful", () => {
  assert.equal(filterByCategory(demoEvents, "all").length, 6);
  assert.deepEqual(
    filterByCategory(demoEvents, "music").map((e) => e.slug),
    ["after-hours-live", "midnight-jazz"],
  );
  assert.equal(filterByCategory(demoEvents, "arts").length, 1);
});

test("trending is rank-ordered and upcoming excludes trending, date-ordered", () => {
  const trending = trendingEvents(demoEvents, 4);
  assert.deepEqual(
    trending.map((e) => e.slug),
    ["after-hours-live", "city-arena-finals", "the-comedy-room", "design-forward"],
  );
  const upcoming = upcomingEvents(demoEvents, new Set(trending.map((e) => e.id)));
  assert.deepEqual(
    upcoming.map((e) => e.slug),
    ["midnight-jazz", "aurora-art-week"],
  );
});

test("money formatting uses minor units", () => {
  assert.equal(formatMoney({ amountMinor: 12000, currency: "USD" }), "$120");
  assert.equal(formatMoney({ amountMinor: 4950, currency: "USD" }), "$49.50");
});

test("every fixture event has unique slug/id and valid tiers", () => {
  assert.equal(new Set(demoEvents.map((e) => e.slug)).size, demoEvents.length);
  assert.equal(new Set(demoEvents.map((e) => e.id)).size, demoEvents.length);
  for (const event of demoEvents) {
    assert.ok(event.tiers.length >= 1, event.slug);
    assert.ok(event.image.src.startsWith("/images/events/"), event.slug);
  }
});
