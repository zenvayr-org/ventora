import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SEAT_ROWS,
  demoGaCapacity,
  formatCountdown,
  generateSeatMap,
  holdRemainingMs,
  isHoldExpired,
  lineItemsForQuantities,
  lineItemsForSeats,
  quoteFor,
  tierForRow,
  transitionHold,
  validateContact,
} from "../src/lib/booking.ts";
import { createDemoBookingService } from "../src/services/demo/demo-booking.ts";
import { demoOccurrences } from "../src/services/demo/catalog-fixture.ts";

const ahl = demoOccurrences.find((o) => o.id === "occ-after-hours-live");
const comedy = demoOccurrences.find((o) => o.id === "occ-the-comedy-room");

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
  };
}

test("seat geometry: rows A–H × 20, aisle after 10, VIP A–B / Standard C–H", () => {
  const seats = generateSeatMap(ahl.id, ahl.ticketTypes);
  assert.equal(seats.length, 160);
  assert.deepEqual([...new Set(seats.map((s) => s.rowLabel))], [...SEAT_ROWS]);
  for (const row of SEAT_ROWS) {
    assert.equal(seats.filter((s) => s.rowLabel === row).length, 20, row);
  }
  const c5 = seats.find((s) => s.rowLabel === "C" && s.seatLabel === "5");
  const c6 = seats.find((s) => s.rowLabel === "C" && s.seatLabel === "6");
  assert.equal(c5.state, "AVAILABLE");
  assert.equal(c6.state, "AVAILABLE");
  // Aisle: seat 11 x-coordinate skips one unit after seat 10.
  const c10 = seats.find((s) => s.rowLabel === "C" && s.seatLabel === "10");
  const c11 = seats.find((s) => s.rowLabel === "C" && s.seatLabel === "11");
  assert.equal(c11.x - c10.x, 2);
  assert.equal(tierForRow(ahl.ticketTypes, "A").name, "VIP");
  assert.equal(tierForRow(ahl.ticketTypes, "B").unitPrice.amountMinor, 12000);
  assert.equal(tierForRow(ahl.ticketTypes, "C").name, "Standard");
  assert.equal(tierForRow(ahl.ticketTypes, "H").unitPrice.amountMinor, 6000);
  // Deterministic unavailable demo seats, labelled states.
  const byLabel = Object.fromEntries(seats.map((s) => [`${s.rowLabel}${s.seatLabel}`, s.state]));
  assert.equal(byLabel.C15, "SOLD");
  assert.equal(byLabel.A3, "HELD");
  assert.equal(byLabel.H1, "BLOCKED");
  assert.equal(new Set(seats.map((s) => s.id)).size, 160);
});

test("totals derive in minor units: C5+C6 = $120, VIP+Standard, GA quantities", () => {
  const seats = generateSeatMap(ahl.id, ahl.ticketTypes);
  const pick = (...labels) =>
    labels.map((label) => seats.find((s) => `${s.rowLabel}${s.seatLabel}` === label));
  const quote = quoteFor(lineItemsForSeats(pick("C5", "C6"), ahl.ticketTypes), "USD");
  assert.equal(quote.subtotalMinor, 12000);
  assert.equal(quote.feeMinor, 0);
  assert.equal(quote.totalMinor, 12000);
  const mixed = quoteFor(lineItemsForSeats(pick("A1", "C5"), ahl.ticketTypes), "USD");
  assert.equal(mixed.totalMinor, 18000);

  const gaItems = lineItemsForQuantities(
    { "tier-tcr-general": 2, "tier-tcr-front": 1 },
    comedy.ticketTypes,
  );
  const gaQuote = quoteFor(gaItems, "USD");
  assert.equal(gaQuote.subtotalMinor, 2 * 2900 + 4900);
  assert.equal(gaQuote.totalMinor, 10700);
  const capacity = demoGaCapacity("tier-tcr-general");
  assert.ok(capacity.capacity > capacity.sold && capacity.sold > 0);
});

test("hold state machine and expiry", () => {
  assert.equal(transitionHold("ACTIVE", "begin-payment"), "PAYMENT_PENDING");
  assert.equal(transitionHold("PAYMENT_PENDING", "consume"), "CONSUMED");
  assert.equal(transitionHold("PAYMENT_PENDING", "payment-failed"), "ACTIVE");
  assert.equal(transitionHold("ACTIVE", "release"), "RELEASED");
  assert.equal(transitionHold("ACTIVE", "expire"), "EXPIRED");
  assert.throws(() => transitionHold("CONSUMED", "release"));
  assert.throws(() => transitionHold("RELEASED", "consume"));
  const expires = "2026-12-30T12:08:00Z";
  assert.equal(holdRemainingMs(expires, new Date("2026-12-30T12:00:00Z")), 8 * 60_000);
  assert.equal(isHoldExpired(expires, new Date("2026-12-30T12:08:00Z")), true);
  assert.equal(formatCountdown(8 * 60_000), "08:00");
  assert.equal(formatCountdown(61_000), "01:01");
});

test("contact validation", () => {
  assert.equal(validateContact({ name: "Demo User", email: "you@example.com" }).valid, true);
  assert.equal(validateContact({ name: "D", email: "you@example.com" }).valid, false);
  assert.equal(validateContact({ name: "Demo User", email: "not-an-email" }).valid, false);
  assert.equal(validateContact({ name: "", email: "" }).valid, false);
});

test("demo booking flow: hold → order → simulated payment, idempotent and conflict-safe", async () => {
  let clock = new Date("2026-12-30T12:00:00Z");
  const service = createDemoBookingService({
    storage: memoryStorage(),
    now: () => clock,
  });
  const inventory = await service.getInventory("occ-after-hours-live");
  assert.equal(inventory.seats.length, 160);
  assert.equal(inventory.simulated, true);
  const c5 = inventory.seats.find((s) => s.rowLabel === "C" && s.seatLabel === "5");
  const c6 = inventory.seats.find((s) => s.rowLabel === "C" && s.seatLabel === "6");

  const hold = await service.createHold(
    "occ-after-hours-live",
    { seatIds: [c5.id, c6.id] },
    "key-1",
  );
  assert.equal(hold.state, "ACTIVE");
  assert.equal(hold.simulated, true);
  assert.equal(hold.quote.totalMinor, 12000);
  assert.equal(holdRemainingMs(hold.expiresAt, clock), 8 * 60_000);

  // Idempotent replay returns the same hold.
  const replay = await service.createHold(
    "occ-after-hours-live",
    { seatIds: [c5.id, c6.id] },
    "key-1",
  );
  assert.equal(replay.id, hold.id);

  // Another buyer cannot hold the same seats.
  await assert.rejects(
    service.createHold("occ-after-hours-live", { seatIds: [c5.id] }, "key-2"),
    /unavailable/,
  );
  // Sold demo seat conflicts too.
  const c15 = inventory.seats.find((s) => s.rowLabel === "C" && s.seatLabel === "15");
  await assert.rejects(
    service.createHold("occ-after-hours-live", { seatIds: [c15.id] }, "key-3"),
    /unavailable/,
  );

  const order = await service.createOrder(hold.id, {
    name: "Demo User",
    email: "you@example.com",
  });
  assert.equal(order.bookingReference, "VNT-2027-0148");
  assert.equal(order.simulated, true);
  // Duplicate order creation returns the same order.
  const orderReplay = await service.createOrder(hold.id, {
    name: "Demo User",
    email: "you@example.com",
  });
  assert.equal(orderReplay.id, order.id);

  const pending = await service.simulatePayment(order.id, "pending");
  assert.equal(pending.status, "PAYMENT_PENDING");
  const paid = await service.simulatePayment(order.id, "success");
  assert.equal(paid.status, "PAID");
  // Webhook-style replay cannot double-issue.
  const paidReplay = await service.simulatePayment(order.id, "success");
  assert.equal(paidReplay.status, "PAID");
  const after = await service.getInventory("occ-after-hours-live");
  assert.equal(after.seats.find((s) => s.id === c5.id).state, "SOLD");
});

test("demo booking: failure keeps hold, expiry releases, GA path has no seat map", async () => {
  let clock = new Date("2026-12-30T12:00:00Z");
  const service = createDemoBookingService({ storage: memoryStorage(), now: () => clock });

  const gaInventory = await service.getInventory("occ-the-comedy-room");
  assert.equal(gaInventory.seats.length, 0);
  assert.ok(gaInventory.gaRemaining["tier-tcr-general"] > 0);
  const gaHold = await service.createHold(
    "occ-the-comedy-room",
    { quantities: { "tier-tcr-general": 2 } },
    "ga-1",
  );
  assert.equal(gaHold.quote.totalMinor, 5800);
  const gaOrder = await service.createOrder(gaHold.id, {
    name: "Demo User",
    email: "you@example.com",
  });
  const failed = await service.simulatePayment(gaOrder.id, "failure");
  assert.equal(failed.status, "FAILED");
  assert.equal((await service.getHold(gaHold.id)).state, "ACTIVE");

  // Expiry: advance past 8 minutes, hold expires and cannot create an order.
  clock = new Date(clock.getTime() + 9 * 60_000);
  assert.equal((await service.getHold(gaHold.id)).state, "EXPIRED");
  await assert.rejects(
    service.createOrder(gaHold.id, { name: "Demo User", email: "you@example.com" }),
    /expired/,
  );
  assert.equal(await service.findActiveHold("occ-the-comedy-room"), null);

  // Release path.
  const hold2 = await service.createHold(
    "occ-the-comedy-room",
    { quantities: { "tier-tcr-front": 1 } },
    "ga-2",
  );
  assert.equal((await service.releaseHold(hold2.id)).state, "RELEASED");

  // Validation and limits.
  await assert.rejects(
    service.createHold("occ-the-comedy-room", { quantities: {} }, "ga-3"),
    /at least one/,
  );
  await assert.rejects(
    service.createHold(
      "occ-the-comedy-room",
      { quantities: { "tier-tcr-general": 99 } },
      "ga-4",
    ),
    /limited|remain/,
  );
  await assert.rejects(service.getInventory("occ-nope"), /does not exist/);
  await assert.rejects(service.getHold("hold-nope"), /not found/);
});
