import { test } from "node:test";
import assert from "node:assert/strict";
import {
  attendeesCsv,
  attendeesFromOrders,
  canonicalLayout,
  computeMetrics,
  layoutHistoryInit,
  layoutHistoryPush,
  layoutHistoryRedo,
  layoutHistoryUndo,
  layoutSeats,
  ordersForOrganization,
  queryAttendees,
  slugify,
  validateLayout,
  validateWizardStep,
} from "../src/lib/studio.ts";
import { demoEvents, demoOccurrences } from "../src/services/demo/catalog-fixture.ts";
import { demoSeedOrders } from "../src/services/demo/demo-transactions.ts";
import { createDemoStudioService } from "../src/services/demo/demo-studio.ts";

const catalog = { events: demoEvents, occurrences: demoOccurrences };

test("studio metrics reconcile to seeded transactions (After Hours Touring)", () => {
  const orders = ordersForOrganization(demoSeedOrders, catalog, "org-after-hours-touring");
  const metrics = computeMetrics(orders, catalog);
  const paid = orders.filter((o) => o.status === "PAID");
  assert.equal(metrics.grossRevenueMinor, paid.reduce((s, o) => s + o.quote.totalMinor, 0));
  assert.equal(metrics.ticketsSold, paid.reduce((s, o) => s + o.ticketCount, 0));
  assert.equal(metrics.salesByDay.reduce((s, d) => s + d.revenueMinor, 0), metrics.grossRevenueMinor);
  assert.equal(metrics.byTicketType.reduce((s, t) => s + t.tickets, 0), metrics.ticketsSold);
  assert.equal(metrics.byEvent.reduce((s, e) => s + e.revenueMinor, 0), metrics.grossRevenueMinor);
  assert.equal(metrics.netRevenueMinor, metrics.grossRevenueMinor - metrics.refundedMinor);
  assert.equal(metrics.checkIns, null);
  // Canonical order is inside the numbers: Standard $60 x many, VIP $120 refund excluded from gross.
  const standard = metrics.byTicketType.find((t) => t.name === "Standard");
  assert.equal(standard.revenueMinor, standard.tickets * 6000);
});

test("metrics scope by event and purchase month", () => {
  const orders = ordersForOrganization(demoSeedOrders, catalog, "org-after-hours-touring");
  const jan = computeMetrics(orders, catalog, { from: "2027-01-01", to: "2027-01-31" });
  const all = computeMetrics(orders, catalog);
  assert.ok(jan.grossRevenueMinor < all.grossRevenueMinor);
  const ahlOnly = computeMetrics(demoSeedOrders, catalog, { eventId: "evt-after-hours-live" });
  assert.equal(ahlOnly.byEvent.length, 1);
  assert.equal(ahlOnly.byEvent[0].title, "After Hours Live");
});

test("attendees derive from orders; C5/C6 present; query filters/sorts/pages", () => {
  const attendees = attendeesFromOrders(demoSeedOrders, catalog, "occ-after-hours-live");
  const seats = attendees.filter((a) => a.bookingReference === "VNT-2027-0148").map((a) => a.seatLabel);
  assert.deepEqual(seats, ["C5", "C6"]);
  const search = queryAttendees(attendees, { search: "elara" });
  assert.equal(search.total, 2);
  const refunded = queryAttendees(attendees, { status: "REFUNDED" });
  assert.ok(refunded.rows.every((a) => a.checkInStatus === "REFUNDED"));
  const page1 = queryAttendees(attendees, { pageSize: 3, page: 1, sort: "seat" });
  assert.equal(page1.rows.length, 3);
  assert.ok(page1.pages >= 2);
  const csv = attendeesCsv(attendees);
  assert.ok(csv.startsWith("# VENTORA DEMO EXPORT"));
  assert.ok(csv.includes("VNT-2027-0148"));
});

test("wizard validation per step", () => {
  const draft = {
    title: "Neon Coast", slug: "neon-coast", categoryId: "music",
    description: "A sufficiently long demo description.",
    venueId: "venue-rivermere", layoutVersionId: "layout-rivermere-v1",
    startsAtLocal: "2027-04-01T20:00", endsAtLocal: "2027-04-01T23:00",
    timeZone: "America/Los_Angeles", salesStartLocal: "2027-03-01T09:00", salesEndLocal: "2027-04-01T18:00",
    ticketTypes: [{ name: "Standard", kind: "RESERVED", priceDollars: "60", quantity: "120" }],
  };
  assert.deepEqual(validateWizardStep(0, draft), {});
  assert.deepEqual(validateWizardStep(1, draft), {});
  assert.deepEqual(validateWizardStep(2, draft), {});
  assert.ok(validateWizardStep(0, { ...draft, slug: "Bad Slug" }).slug);
  assert.ok(validateWizardStep(1, { ...draft, endsAtLocal: "2027-04-01T19:00" }).endsAtLocal);
  assert.ok(validateWizardStep(2, { ...draft, ticketTypes: [{ name: "X", kind: "RESERVED", priceDollars: "-1", quantity: "0" }] })["tier-0-price"]);
  assert.equal(slugify("After Hours: Encore Night!"), "after-hours-encore-night");
});

test("venue designer: canonical A-Hx20, validation, undo/redo", () => {
  const layout = canonicalLayout("venue-rivermere");
  const seats = layoutSeats(layout);
  assert.equal(seats.length, 160);
  assert.deepEqual(validateLayout(layout), []);
  assert.equal(seats.find((s) => s.id === "C5").sectionId, "section-standard");
  assert.equal(seats.find((s) => s.id === "A1").sectionId, "section-vip");
  const duplicate = { ...layout, rows: layout.rows.map((r, i) => (i === 1 ? { ...r, label: "A" } : r)) };
  assert.ok(validateLayout(duplicate).some((e) => e.includes("unique")));
  const badCount = { ...layout, rows: layout.rows.map((r, i) => (i === 0 ? { ...r, seatCount: 0 } : r)) };
  assert.ok(validateLayout(badCount).length > 0);
  let history = layoutHistoryInit(layout);
  const changed = { ...layout, sections: layout.sections.map((s) => ({ ...s, name: `${s.name} 2` })) };
  history = layoutHistoryPush(history, changed);
  assert.equal(history.present.sections[0].name, "VIP 2");
  history = layoutHistoryUndo(history);
  assert.equal(history.present.sections[0].name, "VIP");
  history = layoutHistoryRedo(history);
  assert.equal(history.present.sections[0].name, "VIP 2");
});

test("demo studio service: org scoping + lifecycle states", async () => {
  const map = new Map();
  const storage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
  const studio = createDemoStudioService({ storage });
  const events = await studio.listEvents("org-after-hours-touring");
  const lifecycles = new Set(events.map((e) => e.lifecycle));
  assert.ok(lifecycles.has("PUBLISHED") && lifecycles.has("DRAFT") && lifecycles.has("PENDING_REVIEW"));
  const lantern = await studio.listEvents("org-lantern-presents");
  assert.ok(lantern.some((e) => e.lifecycle === "REJECTED"));
  assert.ok(lantern.some((e) => e.lifecycle === "CANCELLED"));
  const metrics = await studio.getMetrics("org-after-hours-touring");
  assert.ok(metrics.grossRevenueMinor > 0 && metrics.simulated);
  const attendees = await studio.listAttendees("occ-after-hours-live");
  assert.ok(attendees.some((a) => a.seatLabel === "C5"));
  const occurrences = await studio.listOccurrences("org-after-hours-touring");
  assert.equal(occurrences.length, 2);
});
