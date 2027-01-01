import { test } from "node:test";
import assert from "node:assert/strict";
import {
  refundEligibility,
  safeReturnTo,
  ticketsFromOrders,
  validateAuthForm,
  validateRefundReason,
  validateVerifyCode,
} from "../src/lib/account.ts";
import { demoEvents, demoOccurrences, demoVenues } from "../src/services/demo/catalog-fixture.ts";
import { demoCustomerOrders, demoSeedOrders } from "../src/services/demo/demo-transactions.ts";
import { createDemoAccountService } from "../src/services/demo/demo-account.ts";

const catalog = { events: demoEvents, occurrences: demoOccurrences, venues: demoVenues };

test("auth validation: sign-in/register/forgot/reset shapes", () => {
  assert.equal(validateAuthForm("sign-in", { email: "elara@example.com", password: "x" }).valid, true);
  assert.equal(validateAuthForm("sign-in", { email: "nope", password: "" }).valid, false);
  const reg = validateAuthForm("register", {
    name: "Elara Demo", email: "elara@example.com", password: "ventora-demo1",
    confirmPassword: "ventora-demo1", acceptTerms: true,
  });
  assert.equal(reg.valid, true);
  assert.equal(validateAuthForm("register", {
    name: "E", email: "bad", password: "short", confirmPassword: "no", acceptTerms: false,
  }).valid, false);
  assert.equal(validateAuthForm("forgot", { email: "elara@example.com" }).valid, true);
  assert.equal(validateAuthForm("reset", { email: "", password: "ventora-demo1", confirmPassword: "ventora-demo1" }).valid, true);
  assert.equal(validateVerifyCode("123456"), undefined);
  assert.ok(validateVerifyCode("123"));
});

test("safeReturnTo blocks open redirects", () => {
  assert.equal(safeReturnTo("/account/tickets"), "/account/tickets");
  assert.equal(safeReturnTo("https://evil.example"), "/account");
  assert.equal(safeReturnTo("//evil.example"), "/account");
  assert.equal(safeReturnTo("/\\evil"), "/account");
  assert.equal(safeReturnTo(null), "/account");
  assert.equal(safeReturnTo("/auth/sign-in"), "/account");
  // Booking return path with query (next param) is preserved; external is not.
  assert.equal(
    safeReturnTo("/booking/occurrences/abc/seats?tier=xyz"),
    "/booking/occurrences/abc/seats?tier=xyz",
  );
  assert.equal(safeReturnTo("https://evil.example/booking"), "/account");
});

test("ticket derivation: canonical order yields two passes C5/C6, $120 total", () => {
  const canonical = demoCustomerOrders.find((o) => o.bookingReference === "VNT-2027-0148");
  assert.ok(canonical);
  assert.equal(canonical.quote.totalMinor, 12000);
  const passes = ticketsFromOrders([canonical], catalog);
  assert.equal(passes.length, 2);
  assert.deepEqual(passes.map((p) => p.seatLabel), ["Row C · Seat 5", "Row C · Seat 6"]);
  assert.deepEqual(passes.map((p) => p.id), ["TKT-0148-01", "TKT-0148-02"]);
  assert.ok(passes.every((p) => p.eventTitle === "After Hours Live" && p.venueName === "Rivermere Concert Hall"));
  assert.ok(passes.every((p) => p.ticketTypeName === "Standard" && p.simulated));
});

test("tickets only from PAID orders; GA quantity expands", () => {
  const passes = ticketsFromOrders(demoCustomerOrders, catalog);
  // Canonical 2 + comedy GA 2; refunded Aurora order issues none.
  assert.equal(passes.length, 4);
  assert.equal(passes.filter((p) => p.seatLabel === null).length, 2);
});

test("refund eligibility + reason validation", () => {
  const canonical = demoCustomerOrders[0];
  assert.equal(refundEligibility(canonical, []).eligible, true);
  assert.equal(refundEligibility(canonical, [{ orderId: canonical.id }]).eligible, false);
  const refunded = demoCustomerOrders.find((o) => o.status === "REFUNDED");
  assert.equal(refundEligibility(refunded, []).eligible, false);
  assert.ok(validateRefundReason("no"));
  assert.equal(validateRefundReason("Plans changed, cannot attend."), undefined);
});

test("demo account service: orders, tickets, notifications, refund idempotency", async () => {
  const map = new Map();
  const storage = { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
  const { identity, account } = createDemoAccountService({ storage });
  const profile = await identity.signInDemo("elara@example.com");
  assert.equal(profile.simulated, true);
  assert.equal((await account.listOrders()).length, demoCustomerOrders.length);
  assert.equal((await account.listTickets()).length, 4);
  const notes = await account.listNotifications();
  assert.ok(notes.length >= 2 && notes.every((n) => !n.read));
  const after = await account.markNotificationRead(notes[0].id);
  assert.equal(after.find((n) => n.id === notes[0].id).read, true);
  const order = (await account.listOrders())[0];
  const first = await account.requestRefund(order.id, "Plans changed, cannot attend.");
  const second = await account.requestRefund(order.id, "Plans changed, cannot attend.");
  assert.equal(first.id, second.id);
  await assert.rejects(() => identity.verifyEmailDemo("000000"));
  assert.equal((await identity.verifyEmailDemo("123456")).simulated, true);
  // No password anywhere in persisted demo state.
  assert.ok(![...map.values()].join(" ").toLowerCase().includes("password"));
});

test("seeded transactions reconcile: every order quote equals its items", () => {
  for (const order of demoSeedOrders) {
    const sum = order.items.reduce((s, i) => s + i.unitPriceMinor * i.quantity, 0);
    assert.equal(order.quote.subtotalMinor, sum, order.bookingReference);
    assert.equal(order.quote.totalMinor, sum, order.bookingReference);
    assert.ok(order.contactEmail.endsWith("@example.com"));
  }
});
