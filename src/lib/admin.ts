import type {
  AdminEventReview, AdminOverview, AdminRefund, AdminRefundStatus, AdminTransaction,
  AdminUser, EventLifecycle, ModerationDecision, Order, Organization,
} from "../services/contracts.ts";

/** Pure Admin logic — derived figures only, shared by demo adapter, UI and tests. */

export function computeAdminOverview(input: {
  moderation: AdminEventReview[];
  organizations: Organization[];
  orders: Order[];
  refunds: AdminRefund[];
}): AdminOverview {
  const paid = input.orders.filter((o) => o.status === "PAID");
  const refunded = input.orders.filter((o) => o.status === "REFUNDED");
  return {
    publishedEvents: input.moderation.filter((e) => e.lifecycle === "PUBLISHED").length,
    pendingReviews: input.moderation.filter((e) => e.lifecycle === "PENDING_REVIEW").length,
    activeOrganizations: input.organizations.filter((o) => o.status === "ACTIVE").length,
    confirmedBookings: paid.length,
    grossMinor: paid.reduce((s, o) => s + o.quote.totalMinor, 0),
    refundedMinor: refunded.reduce((s, o) => s + o.quote.totalMinor, 0),
    pendingRefunds: input.refunds.filter((r) => r.status === "PENDING").length,
    currency: "USD",
    simulated: true,
  };
}

/** Moderation state machine. Reason required for REJECT/UNPUBLISH. */
export function moderateLifecycle(
  current: EventLifecycle,
  decision: ModerationDecision,
  reason: string,
): EventLifecycle {
  if ((decision === "REJECT" || decision === "UNPUBLISH") && reason.trim().length < 3) {
    throw new Error("A reason is required for this moderation decision.");
  }
  if (decision === "APPROVE" && current === "PENDING_REVIEW") return "PUBLISHED";
  if (decision === "REJECT" && current === "PENDING_REVIEW") return "REJECTED";
  if (decision === "UNPUBLISH" && current === "PUBLISHED") return "DRAFT";
  throw new Error(`Cannot ${decision.toLowerCase()} an event in state ${current}.`);
}

/** Refund decision: only PENDING can be decided; approval is a demo preview, never a provider refund. */
export function decideRefundStatus(
  current: AdminRefundStatus,
  decision: "APPROVE" | "REJECT",
  reason: string,
): AdminRefundStatus {
  if (current !== "PENDING") throw new Error(`Refund is already ${current}; it cannot be decided again.`);
  if (decision === "REJECT" && reason.trim().length < 3) {
    throw new Error("A reason is required to reject a refund request.");
  }
  return decision === "APPROVE" ? "APPROVED_DEMO" : "REJECTED_DEMO";
}

export function maskEmail(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "•••";
  return `${local.slice(0, 1)}•••@${domain}`;
}

export function redactProviderRef(orderId: string): string {
  return `demo_pay_•••${orderId.slice(-4)}`;
}

export interface TransactionQuery {
  search?: string;
  status?: string;
  currency?: string;
  month?: string; // YYYY-MM (UTC purchase month)
}

export function queryTransactions(rows: AdminTransaction[], query: TransactionQuery): AdminTransaction[] {
  const search = (query.search ?? "").trim().toLowerCase();
  return rows
    .filter((row) => {
      if (query.status && query.status !== "ALL" && row.status !== query.status) return false;
      if (query.currency && query.currency !== "ALL" && row.currency !== query.currency) return false;
      if (query.month && !row.createdAt.startsWith(query.month)) return false;
      if (search && !`${row.bookingReference} ${row.eventTitle} ${row.buyerName} ${row.organizationName}`.toLowerCase().includes(search)) return false;
      return true;
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function queryUsers(rows: AdminUser[], search: string, status: string, role: string): AdminUser[] {
  const needle = search.trim().toLowerCase();
  return rows.filter((row) => {
    if (status !== "ALL" && row.status !== status) return false;
    if (role !== "ALL" && row.role !== role) return false;
    if (needle && !`${row.displayName} ${row.maskedEmail}`.toLowerCase().includes(needle)) return false;
    return true;
  });
}

export function queryOrganizers(rows: Organization[], search: string, status: string): Organization[] {
  const needle = search.trim().toLowerCase();
  return rows.filter((row) => {
    if (status !== "ALL" && row.status !== status) return false;
    if (needle && !`${row.name} ${row.city}`.toLowerCase().includes(needle)) return false;
    return true;
  });
}

export function queryModeration(rows: AdminEventReview[], search: string, lifecycle: string): AdminEventReview[] {
  const needle = search.trim().toLowerCase();
  return rows
    .filter((row) => {
      if (lifecycle !== "ALL" && row.lifecycle !== lifecycle) return false;
      if (needle && !`${row.title} ${row.organizationName} ${row.categoryLabel}`.toLowerCase().includes(needle)) return false;
      return true;
    })
    .sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}
