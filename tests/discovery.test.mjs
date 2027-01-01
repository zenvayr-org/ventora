import { test } from "node:test";
import assert from "node:assert/strict";
import {
  discoveryQuery,
  filterEvents,
  parseDiscovery,
} from "../src/lib/discovery.ts";
import { nextOccurrence, occurrenceFromPrice } from "../src/lib/catalog.ts";
import {
  demoCategories,
  demoEvents,
  demoOccurrences,
  demoOrganizers,
  demoVenues,
} from "../src/services/demo/catalog-fixture.ts";

function cards() {
  return demoEvents.map((event) => {
    const occurrences = demoOccurrences
      .filter((o) => o.eventId === event.id)
      .map((o) => ({ ...o, venue: demoVenues.find((v) => v.id === o.venueId) }));
    const next = nextOccurrence(occurrences, new Date("2026-12-30T00:00:00Z"));
    return {
      ...event,
      categoryLabel: demoCategories.find((c) => c.id === event.categoryId).label,
      organizer: demoOrganizers.find((o) => o.id === event.organizerId),
      nextOccurrence: next,
      minPrice: occurrenceFromPrice(next),
    };
  });
}

const options = {
  cities: [...new Set(demoVenues.map((v) => v.city))],
  categoryIds: demoCategories.map((c) => c.id),
  now: new Date("2026-12-30T00:00:00Z"),
};
const slugs = (events) => events.map((e) => e.slug);

test("discovery filters are truthful: category, city, month, price, availability, keyword", () => {
  const all = cards();
  const run = (params) => {
    const { filters, errors } = parseDiscovery(params, options);
    assert.deepEqual(errors, [], JSON.stringify(params));
    return slugs(filterEvents(all, filters));
  };
  assert.equal(run({ category: "music" }).length, 5);
  for (const cat of ["music","sports","comedy","arts","conferences"]) assert.equal(run({ category: cat }).length, 5, cat);
assert.equal(run({ category: "music,comedy" }).length, 10);
  // Repeated params from checkbox form.
  assert.deepEqual(run({ category: ["music", "comedy"] }), run({ category: "music,comedy" }));
  assert.ok(run({ city: "Northgate" }).includes("design-forward"));
  assert.ok(run({ city: "Northgate" }).every((slug) => ["design-forward","aurora-art-week","canvas-after-dark","modern-forms-exhibition","heritage-makers-fair","futurestack-summit","founders-exchange","creative-tech-forum","sustainability-next"].includes(slug)));
  assert.ok(run({ date: "2027-03" }).length >= 5);
assert.ok(run({ maxPrice: "50" }).includes("the-comedy-room"));
  assert.deepEqual(run({ availability: "low" }), ["midnight-jazz"]);
  assert.deepEqual(run({ q: "jazz" }), ["midnight-jazz"]);
  assert.ok(run({ q: "rivermere" }).includes("after-hours-live"));
  assert.deepEqual(run({ category: "music", city: "Northgate" }), []);
  assert.equal(run({}).length, 25);
});

test("discovery sort orders are deterministic", () => {
  const all = cards();
  const run = (params) => slugs(filterEvents(all, parseDiscovery(params, options).filters));
  const asc = run({ sort: "price-asc" });
  assert.equal(asc.length, 25);
  assert.equal(asc[0], "heritage-makers-fair");
  assert.equal(asc.at(-1), "futurestack-summit");
  assert.equal(run({ sort: "price-desc" })[0], "futurestack-summit");
  assert.equal(run({ sort: "date" })[0], "after-hours-live");
  assert.equal(run({ sort: "recommended" })[0], "after-hours-live");
});

test("discovery validation rejects tampered params", () => {
  for (const params of [
    { category: "opera" },
    { maxPrice: "-5" },
    { maxPrice: "abc" },
    { availability: "plenty" },
    { sort: "random" },
    { shown: "0" },
    { date: "2026-01" },
    { city: "Atlantis" },
  ]) {
    const { errors } = parseDiscovery(params, options);
    assert.ok(errors.length > 0, JSON.stringify(params));
  }
});

test("discovery query round-trips through parse", () => {
  const { filters } = parseDiscovery(
    { q: "jazz", category: "music", maxPrice: "50", sort: "date", shown: "8" },
    options,
  );
  const query = discoveryQuery(filters);
  const params = Object.fromEntries(new URLSearchParams(query.split("?")[1]));
  const reparsed = parseDiscovery(params, options);
  assert.deepEqual(reparsed.errors, []);
  assert.equal(reparsed.filters.q, "jazz");
  assert.deepEqual(reparsed.filters.categories, ["music"]);
  assert.equal(reparsed.filters.maxPriceMinor, 5000);
  assert.equal(reparsed.filters.sort, "date");
  assert.equal(reparsed.filters.shown, 8);
  assert.equal(discoveryQuery({}), "/events");
});

test("fixture: descriptions, policies, organizer contacts are fictional-safe", () => {
  for (const event of demoEvents) {
    assert.ok(event.description.length > 40, event.slug);
    assert.ok(event.policies.refund.length > 0);
  }
  for (const org of demoOrganizers) {
    assert.match(org.contactEmail, /@.*example\.com$/);
  }
  for (const venue of demoVenues) {
    assert.ok(venue.description.length > 30, venue.slug);
    assert.ok(venue.accessibilityNotes.length >= 1, venue.slug);
  }
  // After Hours Live has two occurrences for date selection; canonical first.
  const ahl = demoOccurrences.filter((o) => o.eventId === "evt-after-hours-live");
  assert.equal(ahl.length, 2);
  assert.equal(ahl[0].id, "occ-after-hours-live");
});
