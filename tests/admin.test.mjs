import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeAdminOverview, decideRefundStatus, maskEmail, moderateLifecycle,
  queryModeration, queryTransactions, queryUsers, redactProviderRef,
} from "../src/lib/admin.ts";
import { createDemoAdminService } from "../src/services/demo/demo-admin.ts";
import { demoSeedOrders } from "../src/services/demo/demo-transactions.ts";
import { demoOrganizers } from "../src/services/demo/catalog-fixture.ts";

function memoryStorage() {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v) };
}

test("admin overview counts reconcile to seeded dataset (no mockup numbers)", async () => {
  const service = createDemoAdminService({ storage: memoryStorage() });
  const overview = await service.getOverview();
  const moderation = await service.listModeration();
  const refunds = await service.listRefunds();
  const paid = demoSeedOrders.filter((o) => o.status === "PAID");
  const refunded = demoSeedOrders.filter((o) => o.status === "REFUNDED");
  assert.equal(overview.publishedEvents, moderation.filter((e) => e.lifecycle === "PUBLISHED").length);
  assert.equal(overview.publishedEvents, 25);
  assert.equal(overview.pendingReviews, 3);
  assert.equal(overview.activeOrganizations, demoOrganizers.filter((o) => o.status === "ACTIVE").length);
  assert.equal(overview.confirmedBookings, paid.length);
  assert.equal(overview.grossMinor, paid.reduce((s, o) => s + o.quote.totalMinor, 0));
  assert.equal(overview.refundedMinor, refunded.reduce((s, o) => s + o.quote.totalMinor, 0));
  assert.equal(overview.pendingRefunds, refunds.filter((r) => r.status === "PENDING").length);
  // Canonical order inside the totals: C5+C6 = $120.
  const canonical = demoSeedOrders.find((o) => o.bookingReference === "VNT-2027-0148");
  assert.equal(canonical.quote.totalMinor, 12000);
  const direct = computeAdminOverview({ moderation, organizations: demoOrganizers, orders: demoSeedOrders, refunds });
  assert.deepEqual(direct, overview);
});

test("moderation state machine requires reasons and valid transitions", async () => {
  assert.equal(moderateLifecycle("PENDING_REVIEW", "APPROVE", ""), "PUBLISHED");
  assert.equal(moderateLifecycle("PENDING_REVIEW", "REJECT", "Incomplete policies"), "REJECTED");
  assert.equal(moderateLifecycle("PUBLISHED", "UNPUBLISH", "Policy breach"), "DRAFT");
  assert.throws(() => moderateLifecycle("PENDING_REVIEW", "REJECT", ""), /reason/i);
  assert.throws(() => moderateLifecycle("PUBLISHED", "APPROVE", ""), /Cannot approve/);
  assert.throws(() => moderateLifecycle("REJECTED", "UNPUBLISH", "x".repeat(5)), /Cannot unpublish/);

  const service = createDemoAdminService({ storage: memoryStorage() });
  const after = await service.moderate("evt-studio-pending", "APPROVE", "Policies complete");
  assert.equal(after.find((e) => e.id === "evt-studio-pending").lifecycle, "PUBLISHED");
  const audit = await service.listAudit();
  assert.ok(audit[0].action.includes("approve"));
  assert.ok(audit[0].outcome.includes("PENDING_REVIEW → PUBLISHED"));
  assert.equal(audit[0].simulated, true);
  const overview = await service.getOverview();
  assert.equal(overview.pendingReviews, 2);
  assert.equal(overview.publishedEvents, 26);
  await assert.rejects(() => service.moderate("evt-nope", "APPROVE", ""), /not found/);
});

test("refund decisions: pending only, reject needs reason, approval is demo-only", async () => {
  assert.equal(decideRefundStatus("PENDING", "APPROVE", ""), "APPROVED_DEMO");
  assert.equal(decideRefundStatus("PENDING", "REJECT", "Event attended"), "REJECTED_DEMO");
  assert.throws(() => decideRefundStatus("PENDING", "REJECT", ""), /reason/i);
  assert.throws(() => decideRefundStatus("COMPLETED_DEMO", "APPROVE", ""), /already/);

  const service = createDemoAdminService({ storage: memoryStorage() });
  const refunds = await service.listRefunds();
  const pending = refunds.find((r) => r.status === "PENDING");
  assert.equal(pending.bookingReference, "VNT-2027-0148");
  assert.equal(pending.amountMinor, 12000);
  const after = await service.decideRefund(pending.id, "APPROVE", "");
  assert.equal(after.find((r) => r.id === pending.id).status, "APPROVED_DEMO");
  const audit = await service.listAudit();
  assert.ok(audit[0].outcome.includes("no provider refund was sent"));
  await assert.rejects(() => service.decideRefund(pending.id, "APPROVE", ""), /already/);
  // Completed demo refunds mirror REFUNDED seeded orders exactly.
  const completed = refunds.filter((r) => r.status === "COMPLETED_DEMO");
  assert.equal(completed.length, demoSeedOrders.filter((o) => o.status === "REFUNDED").length);
});

test("admin filters: transactions, users, moderation; emails masked, refs redacted", async () => {
  const service = createDemoAdminService({ storage: memoryStorage() });
  const transactions = await service.listTransactions();
  assert.equal(transactions.length, demoSeedOrders.length);
  const paid = queryTransactions(transactions, { status: "PAID" });
  assert.ok(paid.every((r) => r.status === "PAID"));
  const feb = queryTransactions(transactions, { month: "2027-02" });
  assert.ok(feb.length > 0 && feb.every((r) => r.createdAt.startsWith("2027-02")));
  const search = queryTransactions(transactions, { search: "vnt-2027-0148" });
  assert.equal(search.length, 1);
  assert.equal(search[0].providerRefRedacted, redactProviderRef(search[0].orderId));
  assert.ok(!search[0].providerRefRedacted.includes("order-seed"));

  const users = await service.listUsers();
  assert.ok(users.every((u) => u.maskedEmail.includes("•••@")));
  assert.equal(maskEmail("elara@example.com"), "e•••@example.com");
  const elara = queryUsers(users, "elara", "ALL", "customer");
  assert.equal(elara.length, 1);
  assert.equal(elara[0].orders, 3);
  assert.ok(queryUsers(users, "", "ALL", "admin").length >= 1);
  assert.ok(queryUsers(users, "", "ALL", "organizer").length >= 5);

  const moderation = await service.listModeration();
  assert.equal(queryModeration(moderation, "", "PENDING_REVIEW").length, 3);
  assert.equal(queryModeration(moderation, "encore", "ALL").length, 1);
  assert.equal(queryModeration(moderation, "no-such-event", "ALL").length, 0);
});
