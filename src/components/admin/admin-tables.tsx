"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import type {
  AdminRefund, AdminTransaction, AdminUser, AuditEntry, Organization,
} from "@/services/contracts";
import { IS_DEMO, adminService } from "@/services";
import { queryOrganizers, queryTransactions, queryUsers } from "@/lib/admin";
import { formatMoney } from "@/lib/format";
import { routes } from "@/lib/routes";
import { EmptyState } from "@/components/ui/empty-state";
import { AdminError, AdminLoading, StatusPill, formatAdminDate, prettyStatus } from "./admin-shell";

function useAdminData<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    load().then((value) => { if (active) setData(value); })
      .catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : "Admin data unavailable."); });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { data, setData, error };
}

function SearchField({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <label className="flex min-w-56 flex-1 items-center gap-2 text-sm font-semibold text-text-secondary">
      Search
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        className="min-h-11 w-full rounded-button border border-border bg-surface px-3 text-sm font-normal text-text-primary" />
    </label>
  );
}

function FilterSelect({ label, value, onChange, options }: {
  label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[];
}) {
  return (
    <label className="flex items-center gap-2 text-sm font-semibold text-text-secondary">
      {label}
      <select aria-label={`${label} filter`} value={value} onChange={(e) => onChange(e.target.value)}
        className="min-h-11 rounded-button border border-border bg-surface px-3 text-sm font-semibold text-text-primary">
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );
}

function TableWrap({ caption, head, children }: { caption: string; head: string[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-card border border-border bg-surface">
      <table className="w-full min-w-[720px] text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-border text-text-secondary">
            {head.map((label) => <th key={label} scope="col" className="px-5 py-3 font-semibold">{label}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">{children}</tbody>
      </table>
    </div>
  );
}

const orderTone = (status: string) =>
  status === "PAID" ? "success" as const : status === "REFUNDED" ? "accent" as const
    : status === "FAILED" || status === "CANCELLED" ? "error" as const : "warning" as const;

export function AdminOrganizersClient() {
  const { data, setData, error } = useAdminData<Organization[]>(() => adminService.listOrganizers());
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [selected, setSelected] = useState<Organization | null>(null);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  async function setOrgStatus(next: string) {
    if (!selected) return;
    try {
      await adminService.setOrganizationStatus(selected.id, next, reason);
      setData(await adminService.listOrganizers());
      setSelected({ ...selected, status: next as Organization["status"] });
      setNotice(`Organization is now ${next}. Recorded in the audit log.`);
      setReason("");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Status change failed.");
    }
  }
  if (error) return <AdminError message={error} />;
  if (!data) return <AdminLoading />;
  const visible = queryOrganizers(data, search, status);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3">
        <SearchField value={search} onChange={setSearch} placeholder="Organization or city" />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[
          { value: "ALL", label: "All statuses" }, { value: "ACTIVE", label: "Active" },
          { value: "PENDING", label: "Pending" }, { value: "SUSPENDED", label: "Suspended" },
        ]} />
      </div>
      <p aria-live="polite" className="text-sm text-text-secondary">{visible.length} {IS_DEMO ? "demo organizations" : "organizations"}.</p>
      {visible.length === 0 ? <EmptyState title="No organizers match" description={IS_DEMO ? "Clear the search or status filter to see demo organizations." : "Clear the search or status filter."} /> : (
        <TableWrap caption={IS_DEMO ? "Organizers (demo)" : "Organizers"} head={["Organization", "City", "Status", "Contact", "Action"]}>
          {visible.map((org) => (
            <tr key={org.id}>
              <td className="px-5 py-4 font-display font-bold text-text-primary">{org.name}</td>
              <td className="px-5 py-4 text-text-secondary">{org.city}</td>
              <td className="px-5 py-4"><StatusPill label={prettyStatus(org.status)} tone={org.status === "ACTIVE" ? "success" : org.status === "PENDING" ? "warning" : "error"} /></td>
              <td className="px-5 py-4 text-text-secondary">{org.contactEmail}</td>
              <td className="px-5 py-4">
                <button type="button" onClick={() => setSelected(org)}
                  className="inline-flex min-h-11 items-center rounded-button border border-border px-4 text-sm font-semibold text-text-primary">
                  View detail
                </button>
              </td>
            </tr>
          ))}
        </TableWrap>
      )}
      {selected ? (
        <section aria-labelledby="org-detail" className="rounded-card border border-border bg-surface p-5">
          <h2 id="org-detail" className="font-display text-xl font-bold text-text-primary">{selected.name}</h2>
          <p className="mt-2 text-sm leading-6 text-text-secondary">{selected.description}</p>
          <p className="mt-3 text-sm text-text-secondary">
            Status {prettyStatus(selected.status)}{selected.city ? ` · ${selected.city}` : ""}{selected.contactEmail ? ` · ${IS_DEMO ? "demo contact " : ""}${selected.contactEmail}` : ""}
          </p>
          {selected.slug ? (
            <Link href={routes.organizer(selected.slug)} className="mt-4 inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline">
              Open public organizer page →
            </Link>
          ) : null}
          {IS_DEMO ? (
            <p className="mt-2 text-xs text-text-secondary">Demo only: no suspend/verify action changes a server record.</p>
          ) : (
            <div className="mt-4 space-y-3">
              {notice ? <p role="status" className="text-sm font-medium text-accent">{notice}</p> : null}
              <label className="block text-sm font-semibold text-text-primary" htmlFor="org-status-reason">
                Reason (required to suspend)
              </label>
              <input id="org-status-reason" value={reason} onChange={(e) => setReason(e.target.value)}
                className="min-h-11 w-full rounded-button border border-border bg-surface-raised px-3 text-sm text-text-primary" />
              <div className="flex flex-wrap gap-3">
                {selected.status !== "ACTIVE" ? (
                  <button type="button" onClick={() => void setOrgStatus("ACTIVE")} className="inline-flex min-h-11 items-center rounded-button bg-success px-4 text-sm font-semibold text-black">Activate</button>
                ) : null}
                {selected.status !== "SUSPENDED" ? (
                  <button type="button" onClick={() => void setOrgStatus("SUSPENDED")} className="inline-flex min-h-11 items-center rounded-button bg-error px-4 text-sm font-semibold text-black">Suspend</button>
                ) : null}
              </div>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}

export function AdminUsersClient() {
  const { data, setData, error } = useAdminData<AdminUser[]>(() => adminService.listUsers());
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [role, setRole] = useState("ALL");
  const [selected, setSelected] = useState<AdminUser | null>(null);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  async function setUserStatus(next: string) {
    if (!selected) return;
    try {
      await adminService.setUserStatus(selected.id, next, reason);
      setData(await adminService.listUsers());
      setSelected({ ...selected, status: next as AdminUser["status"] });
      setNotice(`User is now ${next}. Sessions are revoked on suspend; recorded in the audit log.`);
      setReason("");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Status change failed.");
    }
  }
  if (error) return <AdminError message={error} />;
  if (!data) return <AdminLoading />;
  const visible = queryUsers(data, search, status, role);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3">
        <SearchField value={search} onChange={setSearch} placeholder="Name or masked email" />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[
          { value: "ALL", label: "All statuses" }, { value: "ACTIVE", label: "Active" }, { value: "SUSPENDED", label: "Suspended" },
        ]} />
        <FilterSelect label="Role" value={role} onChange={setRole} options={[
          { value: "ALL", label: "All roles" }, { value: "customer", label: "Customer" },
          { value: "organizer", label: "Organizer" }, { value: "admin", label: "Admin" }, { value: "support", label: "Support" },
        ]} />
      </div>
      <p aria-live="polite" className="text-sm text-text-secondary">
        {visible.length} {IS_DEMO ? "demo users" : "users"}. Emails are masked; no credential or payment data is shown. No impersonation exists.
      </p>
      {visible.length === 0 ? <EmptyState title="No users match" description={IS_DEMO ? "Clear the search or filters to see demo users." : "Clear the search or filters."} /> : (
        <TableWrap caption={IS_DEMO ? "Users (demo, masked emails)" : "Users (masked emails)"} head={["User", "Masked email", "Role", "Status", "Orders", "Action"]}>
          {visible.map((user) => (
            <tr key={user.id}>
              <td className="px-5 py-4 font-display font-bold text-text-primary">{user.displayName}</td>
              <td className="px-5 py-4 text-text-secondary">{user.maskedEmail}</td>
              <td className="px-5 py-4 text-text-secondary">{prettyStatus(user.role)}</td>
              <td className="px-5 py-4"><StatusPill label={prettyStatus(user.status)} tone={user.status === "ACTIVE" ? "success" : "error"} /></td>
              <td className="px-5 py-4 text-text-secondary">{user.orders} ({user.tickets} tickets)</td>
              <td className="px-5 py-4">
                <button type="button" onClick={() => setSelected(user)}
                  className="inline-flex min-h-11 items-center rounded-button border border-border px-4 text-sm font-semibold text-text-primary">
                  View detail
                </button>
              </td>
            </tr>
          ))}
        </TableWrap>
      )}
      {selected ? (
        <section aria-labelledby="user-detail" className="rounded-card border border-border bg-surface p-5">
          <h2 id="user-detail" className="font-display text-xl font-bold text-text-primary">{selected.displayName}</h2>
          <p className="mt-2 text-sm leading-6 text-text-secondary">
            {prettyStatus(selected.role)} · {prettyStatus(selected.status)} · {selected.maskedEmail} ·
            {" "}{selected.orders} {IS_DEMO ? "demo orders" : "orders"}, {selected.tickets} tickets
            {selected.firstSeenAt ? ` · ${IS_DEMO ? "first demo order" : "joined"} ${formatAdminDate(selected.firstSeenAt)}` : ""}.
          </p>
          {IS_DEMO ? (
            <p className="mt-2 text-xs text-text-secondary">
              Presentation only: no impersonation, password, session or payment detail exists in this frontend preview.
            </p>
          ) : (
            <div className="mt-4 space-y-3">
              <p className="text-xs text-text-secondary">No impersonation exists. Platform admins cannot be suspended here.</p>
              {notice ? <p role="status" className="text-sm font-medium text-accent">{notice}</p> : null}
              <label className="block text-sm font-semibold text-text-primary" htmlFor="user-status-reason">
                Reason (required to suspend)
              </label>
              <input id="user-status-reason" value={reason} onChange={(e) => setReason(e.target.value)}
                className="min-h-11 w-full rounded-button border border-border bg-surface-raised px-3 text-sm text-text-primary" />
              <div className="flex flex-wrap gap-3">
                {selected.status !== "ACTIVE" ? (
                  <button type="button" onClick={() => void setUserStatus("ACTIVE")} className="inline-flex min-h-11 items-center rounded-button bg-success px-4 text-sm font-semibold text-black">Activate</button>
                ) : (
                  <button type="button" onClick={() => void setUserStatus("SUSPENDED")} className="inline-flex min-h-11 items-center rounded-button bg-error px-4 text-sm font-semibold text-black">Suspend</button>
                )}
              </div>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}

export function AdminTransactionsClient() {
  const { data, error } = useAdminData<AdminTransaction[]>(() => adminService.listTransactions());
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [currency, setCurrency] = useState("ALL");
  const [month, setMonth] = useState("");
  const [selected, setSelected] = useState<AdminTransaction | null>(null);
  if (error) return <AdminError message={error} />;
  if (!data) return <AdminLoading />;
  const months = [...new Set(data.map((row) => row.createdAt.slice(0, 7)))].sort().reverse();
  const visible = queryTransactions(data, { search, status, currency, month });
  const totalMinor = visible.filter((r) => r.status === "PAID").reduce((s, r) => s + r.totalMinor, 0);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3">
        <SearchField value={search} onChange={setSearch} placeholder="Reference, event, buyer, organizer" />
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[
          { value: "ALL", label: "All statuses" },
          ...[...new Set(data.map((r) => r.status))].map((s) => ({ value: s, label: prettyStatus(s) })),
        ]} />
        <FilterSelect label="Currency" value={currency} onChange={setCurrency} options={[
          { value: "ALL", label: "All currencies" },
          ...[...new Set(data.map((r) => r.currency))].map((c) => ({ value: c, label: c })),
        ]} />
        <FilterSelect label="Month" value={month} onChange={setMonth} options={[
          { value: "", label: "All months" }, ...months.map((m) => ({ value: m, label: m })),
        ]} />
      </div>
      <p aria-live="polite" className="text-sm text-text-secondary">
        {visible.length} {IS_DEMO ? "demo transactions" : "transactions (test mode)"} · paid total in view {formatMoney({ amountMinor: totalMinor, currency: currency === "ALL" ? "USD" : currency })}{currency === "ALL" ? " (USD view; filter by currency for exact totals)" : ""}.
        Receipt values are immutable.
      </p>
      {visible.length === 0 ? <EmptyState title="No transactions match" description={IS_DEMO ? "Clear the search or filters to see seeded demo transactions." : "Clear the search or filters."} /> : (
        <TableWrap caption={IS_DEMO ? "Transactions (demo)" : "Transactions (test mode)"} head={["Reference", "Event", "Buyer", "Date", "Status", "Total", "Action"]}>
          {visible.map((row) => (
            <tr key={row.orderId}>
              <td className="px-5 py-4 font-semibold text-text-primary">{row.bookingReference}</td>
              <td className="px-5 py-4 text-text-secondary">{row.eventTitle}<span className="block text-xs">{row.organizationName}</span></td>
              <td className="px-5 py-4 text-text-secondary">{row.buyerName}</td>
              <td className="px-5 py-4 text-text-secondary">{formatAdminDate(row.createdAt)}</td>
              <td className="px-5 py-4"><StatusPill label={prettyStatus(row.status)} tone={orderTone(row.status)} /></td>
              <td className="px-5 py-4 font-semibold text-text-primary">{formatMoney({ amountMinor: row.totalMinor, currency: row.currency })}</td>
              <td className="px-5 py-4">
                <button type="button" onClick={() => setSelected(row)}
                  className="inline-flex min-h-11 items-center rounded-button border border-border px-4 text-sm font-semibold text-text-primary">
                  Order detail
                </button>
              </td>
            </tr>
          ))}
        </TableWrap>
      )}
      {selected ? (
        <section aria-labelledby="tx-detail" className="rounded-card border border-border bg-surface p-5">
          <h2 id="tx-detail" className="font-display text-xl font-bold text-text-primary">{selected.bookingReference}</h2>
          <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
            <div><dt className="font-semibold text-text-secondary">Event</dt><dd className="text-text-primary">{selected.eventTitle} · {selected.organizationName}</dd></div>
            <div><dt className="font-semibold text-text-secondary">Buyer</dt><dd className="text-text-primary">{selected.buyerName}</dd></div>
            <div><dt className="font-semibold text-text-secondary">Status / total</dt>
              <dd className="text-text-primary">{prettyStatus(selected.status)} · {formatMoney({ amountMinor: selected.totalMinor, currency: selected.currency })} · {selected.ticketCount} tickets</dd></div>
            <div><dt className="font-semibold text-text-secondary">Provider reference (redacted)</dt>
              <dd className="text-text-primary">{selected.providerRefRedacted}</dd></div>
          </dl>
          <p className="mt-3 text-xs text-text-secondary">{IS_DEMO ? "Demo transaction only — no real payment exists and no receipt value can be edited here." : "Test-mode transaction — provider reference is redacted and no receipt value can be edited here."}</p>
        </section>
      ) : null}
    </div>
  );
}

export function AdminRefundsClient() {
  const { data, setData, error } = useAdminData<AdminRefund[]>(() => adminService.listRefunds());
  const [status, setStatus] = useState("ALL");
  const [selected, setSelected] = useState<AdminRefund | null>(null);
  const [decision, setDecision] = useState<"APPROVE" | "REJECT" | null>(null);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (error) return <AdminError message={error} />;
  if (!data) return <AdminLoading />;
  const visible = status === "ALL" ? data : data.filter((r) => r.status === status);

  async function apply() {
    if (!selected || !decision) return;
    setBusy(true);
    try {
      const updated = await adminService.decideRefund(selected.id, decision, reason);
      setData(updated);
      setNotice(IS_DEMO ? `Simulated preview: refund for ${selected.bookingReference} marked ${decision === "APPROVE" ? "approved (demo)" : "rejected (demo)"}. No provider refund was sent and no money moved.` : decision === "APPROVE" ? `Refund for ${selected.bookingReference} approved; the provider (test double) processes it and tickets revoke only on confirmed refund.` : `Refund for ${selected.bookingReference} rejected with reason recorded.`);
      setSelected(null); setDecision(null); setReason("");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Refund decision failed.");
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3">
        <FilterSelect label="Status" value={status} onChange={setStatus} options={[
          { value: "ALL", label: "All statuses" },
          ...(IS_DEMO
            ? [
                { value: "PENDING", label: "Pending" },
                { value: "APPROVED_DEMO", label: "Approved (demo)" }, { value: "REJECTED_DEMO", label: "Rejected (demo)" },
                { value: "COMPLETED_DEMO", label: "Completed (demo)" },
              ]
            : [
                { value: "REQUESTED", label: "Requested" }, { value: "PROCESSING", label: "Processing" },
                { value: "SUCCEEDED", label: "Succeeded" }, { value: "FAILED", label: "Failed" },
                { value: "REJECTED", label: "Rejected" },
              ]),
        ]} />
      </div>
      <p aria-live="polite" className="text-sm text-text-secondary">{visible.length} {IS_DEMO ? "demo refund requests" : "refund requests"}.</p>
      {notice ? <p role="status" className="rounded-button border border-accent/50 bg-accent/10 px-4 py-3 text-sm font-medium text-text-primary">{notice}</p> : null}
      {visible.length === 0 ? <EmptyState title="No refund requests match" description={IS_DEMO ? "Clear the status filter to see demo refund requests." : "Clear the status filter."} /> : (
        <TableWrap caption={IS_DEMO ? "Refund requests (demo)" : "Refund requests"} head={["Reference", "Event", "Amount", "Reason", "Status", "Action"]}>
          {visible.map((row) => (
            <tr key={row.id}>
              <td className="px-5 py-4 font-semibold text-text-primary">{row.bookingReference}
                <span className="block text-xs font-normal text-text-secondary">{formatAdminDate(row.createdAt)}</span></td>
              <td className="px-5 py-4 text-text-secondary">{row.eventTitle}</td>
              <td className="px-5 py-4 font-semibold text-text-primary">{formatMoney({ amountMinor: row.amountMinor, currency: row.currency })}</td>
              <td className="px-5 py-4 text-text-secondary">{row.reason}</td>
              <td className="px-5 py-4"><StatusPill label={prettyStatus(row.status)} tone={row.status === "PENDING" || row.status === "REQUESTED" || row.status === "PROCESSING" ? "warning" : row.status.startsWith("REJECTED") || row.status === "FAILED" ? "error" : "success"} /></td>
              <td className="px-5 py-4">
                {row.status === "PENDING" || row.status === "REQUESTED" ? (
                  <button type="button" onClick={() => { setSelected(row); setDecision(null); setReason(""); }}
                    className="inline-flex min-h-11 items-center rounded-button bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover">
                    Decide
                  </button>
                ) : <span className="text-xs text-text-secondary">{IS_DEMO ? "Decided (demo)" : "Decided"}</span>}
              </td>
            </tr>
          ))}
        </TableWrap>
      )}
      {selected ? (
        <section aria-labelledby="refund-decide" className="rounded-card border border-border bg-surface p-5">
          <h2 id="refund-decide" className="font-display text-xl font-bold text-text-primary">
            Decide refund — {selected.bookingReference}
          </h2>
          <p className="mt-2 text-sm text-text-secondary">
            {selected.eventTitle} · {formatMoney({ amountMinor: selected.amountMinor, currency: selected.currency })} · “{selected.reason}”
          </p>
          <div className="mt-4 flex flex-wrap gap-3" role="group" aria-label="Refund decision">
            <button type="button" aria-pressed={decision === "APPROVE"} onClick={() => setDecision("APPROVE")}
              className={`min-h-11 rounded-button px-5 text-sm font-semibold ${decision === "APPROVE" ? "bg-success text-black" : "border border-border text-text-primary"}`}>
              {IS_DEMO ? "Approve preview" : "Approve refund"}
            </button>
            <button type="button" aria-pressed={decision === "REJECT"} onClick={() => setDecision("REJECT")}
              className={`min-h-11 rounded-button px-5 text-sm font-semibold ${decision === "REJECT" ? "bg-error text-black" : "border border-border text-text-primary"}`}>
              {IS_DEMO ? "Reject preview" : "Reject refund"}
            </button>
          </div>
          {decision ? (
            <div className="mt-4">
              <label htmlFor="refund-reason" className="text-sm font-semibold text-text-primary">
                Reason {decision === "REJECT" ? "(required)" : "(optional)"}
              </label>
              <textarea id="refund-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3}
                className="mt-2 w-full rounded-button border border-border bg-surface-raised px-3 py-2 text-sm text-text-primary"
                placeholder={IS_DEMO ? "Recorded in the demo audit preview only" : "Recorded in the audit log (redacted)"} />
              {decision === "REJECT" && reason.trim().length < 3 ? (
                <p role="alert" className="mt-2 text-sm font-medium text-error">A reason of at least 3 characters is required to reject.</p>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="button" disabled={busy || (decision === "REJECT" && reason.trim().length < 3)} onClick={apply}
                  className="inline-flex min-h-11 items-center rounded-button bg-primary px-5 text-sm font-semibold text-white hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50">
                  {busy ? "Applying…" : IS_DEMO ? "Apply simulated decision" : "Apply decision"}
                </button>
                <button type="button" onClick={() => setSelected(null)}
                  className="inline-flex min-h-11 items-center rounded-button border border-border px-5 text-sm font-semibold text-text-primary">
                  Cancel
                </button>
              </div>
              <p className="mt-3 text-xs text-text-secondary">{IS_DEMO ? "Approval here is a preview state only — it never calls a payment provider or moves money." : "Approval starts the provider refund (test double until verified). Checked-in tickets block refunds; tickets revoke only after confirmed refund."}</p>
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

export function AdminAuditClient() {
  const { data, error } = useAdminData<AuditEntry[]>(() => adminService.listAudit());
  const [search, setSearch] = useState("");
  if (error) return <AdminError message={error} />;
  if (!data) return <AdminLoading />;
  const needle = search.trim().toLowerCase();
  const visible = needle
    ? data.filter((e) => `${e.action} ${e.scope} ${e.outcome} ${e.actor}`.toLowerCase().includes(needle))
    : data;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3">
        <SearchField value={search} onChange={setSearch} placeholder="Action, scope, outcome, actor" />
      </div>
      <p aria-live="polite" className="text-sm text-text-secondary">
        {visible.length} {IS_DEMO ? "demo audit preview entries. These are simulated local records, not a production audit trail." : "audit entries. Metadata is redacted server-side."}
      </p>
      {visible.length === 0 ? <EmptyState title="No audit entries match" description={IS_DEMO ? "Clear the search to see demo audit preview entries." : "Clear the search."} /> : (
        <TableWrap caption={IS_DEMO ? "Audit log preview (demo)" : "Audit log"} head={["Action", "Actor", "Scope", "Outcome", "Time"]}>
          {visible.map((entry) => (
            <tr key={entry.id}>
              <td className="px-5 py-4 font-semibold text-text-primary">{entry.action}</td>
              <td className="px-5 py-4 text-text-secondary">{entry.actor}</td>
              <td className="px-5 py-4 text-text-secondary">{entry.scope}</td>
              <td className="px-5 py-4 text-text-secondary">{entry.outcome}</td>
              <td className="px-5 py-4 text-text-secondary">{formatAdminDate(entry.createdAt)}</td>
            </tr>
          ))}
        </TableWrap>
      )}
    </div>
  );
}

export function AdminSettingsClient() {
  const { data: overview } = useAdminData(() => adminService.getOverview());
  const [holdMinutes, setHoldMinutes] = useState("8");
  const [moderationRequired, setModerationRequired] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const holdValid = /^\d+$/.test(holdMinutes) && Number(holdMinutes) >= 1 && Number(holdMinutes) <= 30;
  return (
    <div className="max-w-2xl space-y-6">
      <section className="rounded-card border border-border bg-surface p-6" aria-labelledby="admin-settings-heading">
        <h2 id="admin-settings-heading" className="font-display text-xl font-bold text-text-primary">{IS_DEMO ? "Platform draft settings" : "Platform settings (read-only)"}</h2>
        <p className="mt-2 text-sm leading-6 text-text-secondary">
          {IS_DEMO
            ? "Draft form only. Saving here changes nothing on a server — real platform settings need the backend config contract and admin authorization."
            : `Actual server configuration: hold ${overview?.health?.holdMinutes ?? "—"} minutes, database ${overview?.health?.database ?? "unknown"}, Redis ${overview?.health?.redis ?? "unknown"}, payments ${overview?.health?.paymentProvider ?? "unknown"} (unverified), mail ${overview?.health?.mailAdapter ?? "unknown"} (local capture). Changing config needs a deployment, not this form.`}
        </p>
        <div className="mt-5 space-y-5">
          <div>
            <label htmlFor="hold-minutes" className="text-sm font-semibold text-text-primary">
              Reservation hold length (minutes, architecture default 8)
            </label>
            <input id="hold-minutes" inputMode="numeric" value={holdMinutes} onChange={(e) => setHoldMinutes(e.target.value)}
              aria-invalid={!holdValid}
              className="mt-2 min-h-11 w-32 rounded-button border border-border bg-surface-raised px-3 text-sm text-text-primary" />
            {!holdValid ? <p role="alert" className="mt-2 text-sm font-medium text-error">Enter a whole number between 1 and 30.</p> : null}
          </div>
          <label className="flex min-h-11 items-center gap-3 text-sm font-semibold text-text-primary">
            <input type="checkbox" checked={moderationRequired} onChange={(e) => setModerationRequired(e.target.checked)}
              className="h-5 w-5 accent-[#8055ff]" />
            Require moderation before publication{IS_DEMO ? " (draft)" : ""}
          </label>
          <button type="button" disabled={!holdValid}
            onClick={() => setNotice(IS_DEMO ? `Draft noted locally only: hold ${holdMinutes} minutes, moderation ${moderationRequired ? "required" : "not required"}. Nothing was saved to a server.` : "Read-only in API mode: platform config changes ship with a deployment.")}
            className="inline-flex min-h-11 items-center rounded-button bg-primary px-5 text-sm font-semibold text-white hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50">
            {IS_DEMO ? "Save draft preview" : "Config is deployment-managed"}
          </button>
          {notice ? <p role="status" className="rounded-button border border-accent/50 bg-accent/10 px-4 py-3 text-sm font-medium text-text-primary">{notice}</p> : null}
        </div>
      </section>
      <section className="rounded-card border border-dashed border-border bg-surface p-6" aria-labelledby="admin-gaps-heading">
        <h2 id="admin-gaps-heading" className="font-display text-xl font-bold text-text-primary">Not available in this phase</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-6 text-text-secondary">
          {IS_DEMO ? (
            <>
              <li>Service health checks — shown as Unknown in demo mode.</li>
              <li>Organization verification/suspension and user enforcement actions.</li>
              <li>Provider refund execution, payout and fee configuration.</li>
              <li>Destructive platform actions of any kind.</li>
            </>
          ) : (
            <>
              <li>Genuine payment provider — test double only, unverified.</li>
              <li>Real email/push delivery — local capture only.</li>
              <li>Payout and fee/tax configuration.</li>
              <li>Impersonation — deliberately does not exist.</li>
            </>
          )}
        </ul>
      </section>
    </div>
  );
}
