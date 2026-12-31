"use client";

import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { AdminEventReview, ModerationDecision } from "@/services/contracts";
import { IS_DEMO, adminService } from "@/services";
import { queryModeration } from "@/lib/admin";
import { EmptyState } from "@/components/ui/empty-state";
import { AdminError, AdminLoading, StatusPill, formatAdminDate, lifecycleTone, prettyStatus } from "./admin-shell";

const LIFECYCLES = ["ALL", "PENDING_REVIEW", "APPROVED", "PUBLISHED", "DRAFT", "REJECTED", "CANCELLED", "ARCHIVED"];

export function AdminModerationClient() {
  const searchParams = useSearchParams();
  const [rows, setRows] = useState<AdminEventReview[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [lifecycle, setLifecycle] = useState("ALL");
  const [reviewing, setReviewing] = useState<AdminEventReview | null>(null);
  const [decision, setDecision] = useState<ModerationDecision | null>(null);
  const [reason, setReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    adminService.listModeration()
      .then((list) => {
        if (!active) return;
        setRows(list);
        const wanted = searchParams.get("review");
        if (wanted) setReviewing(list.find((r) => r.id === wanted) ?? null);
      })
      .catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : "Moderation queue unavailable."); });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (reviewing) dialogRef.current?.querySelector<HTMLElement>("button")?.focus();
  }, [reviewing]);

  if (error) return <AdminError message={error} />;
  if (!rows) return <AdminLoading />;

  const visible = queryModeration(rows, search, lifecycle);
  const reasonRequired = decision === "REJECT" || decision === "UNPUBLISH";

  async function applyDecision() {
    if (!reviewing || !decision) return;
    setBusy(true);
    setNotice(null);
    try {
      const updated = await adminService.moderate(reviewing.id, decision, reason);
      setRows(updated);
      setNotice(IS_DEMO ? `Simulated: “${reviewing.title}” ${decision.toLowerCase()} applied to demo state only, with an audit preview entry. Nothing was published or unpublished for real.` : `“${reviewing.title}”: ${decision.toLowerCase()} applied on the server and recorded in the audit log.`);
      setReviewing(null);
      setDecision(null);
      setReason("");
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Moderation action failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3">
        <label className="flex min-w-56 flex-1 items-center gap-2 text-sm font-semibold text-text-secondary">
          Search
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Title, organizer, category"
            className="min-h-11 w-full rounded-button border border-border bg-surface px-3 text-sm font-normal text-text-primary" />
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold text-text-secondary">
          Lifecycle
          <select aria-label="Lifecycle filter" value={lifecycle} onChange={(e) => setLifecycle(e.target.value)}
            className="min-h-11 rounded-button border border-border bg-surface px-3 text-sm font-semibold text-text-primary">
            {LIFECYCLES.map((value) => <option key={value} value={value}>{value === "ALL" ? "All states" : prettyStatus(value)}</option>)}
          </select>
        </label>
      </div>
      <p aria-live="polite" className="text-sm text-text-secondary">{visible.length} event{visible.length === 1 ? "" : "s"} in {IS_DEMO ? "demo moderation data" : "the moderation queue"}.</p>
      {notice ? <p role="status" className="rounded-button border border-accent/50 bg-accent/10 px-4 py-3 text-sm font-medium text-text-primary">{notice}</p> : null}

      {visible.length === 0 ? (
        <EmptyState title="No events match" description={IS_DEMO ? "Try clearing the search or lifecycle filter. This is demo moderation data only." : "Try clearing the search or lifecycle filter."} />
      ) : (
        <div className="overflow-x-auto rounded-card border border-border bg-surface">
          <table className="w-full min-w-[760px] text-left text-sm">
            <caption className="sr-only">Event moderation queue{IS_DEMO ? " (demo)" : ""}</caption>
            <thead>
              <tr className="border-b border-border text-text-secondary">
                <th scope="col" className="px-5 py-3 font-semibold">Event</th>
                <th scope="col" className="px-5 py-3 font-semibold">Organizer</th>
                <th scope="col" className="px-5 py-3 font-semibold">Submitted</th>
                <th scope="col" className="px-5 py-3 font-semibold">Review state</th>
                <th scope="col" className="px-5 py-3 font-semibold">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visible.map((event) => (
                <tr key={event.id}>
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <Image src={event.image.src} alt={event.image.alt} width={72} height={48} className="h-12 w-[72px] shrink-0 rounded-button object-cover" />
                      <div>
                        <p className="font-display font-bold text-text-primary">{event.title}</p>
                        <p className="text-xs text-text-secondary">{event.categoryLabel} · {event.venueName}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-5 py-4 text-text-secondary">{event.organizationName}</td>
                  <td className="px-5 py-4 text-text-secondary">{formatAdminDate(event.submittedAt)}</td>
                  <td className="px-5 py-4"><StatusPill label={prettyStatus(event.lifecycle)} tone={lifecycleTone(event.lifecycle)} /></td>
                  <td className="px-5 py-4">
                    <button type="button" onClick={() => { setReviewing(event); setDecision(null); setReason(""); }}
                      className="inline-flex min-h-11 items-center rounded-button bg-primary px-5 text-sm font-semibold text-white hover:bg-primary-hover">
                      Review
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {reviewing ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-6" role="presentation"
          onClick={() => setReviewing(null)}>
          <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="review-title"
            className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-card border border-border bg-surface p-6 sm:rounded-card"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => { if (e.key === "Escape") setReviewing(null); }}>
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="review-title" className="font-display text-2xl font-bold text-text-primary">{reviewing.title}</h2>
                <p className="mt-1 text-sm text-text-secondary">
                  {reviewing.categoryLabel} · {reviewing.organizationName} · submitted {formatAdminDate(reviewing.submittedAt)}
                </p>
              </div>
              <button type="button" aria-label="Close review" onClick={() => setReviewing(null)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-button border border-border text-text-primary">
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>
            <Image src={reviewing.image.src} alt={reviewing.image.alt} width={768} height={320}
              className="mt-5 h-48 w-full rounded-card object-cover" />
            <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
              <div><dt className="font-semibold text-text-secondary">Lifecycle</dt>
                <dd className="mt-1"><StatusPill label={prettyStatus(reviewing.lifecycle)} tone={lifecycleTone(reviewing.lifecycle)} /></dd></div>
              <div><dt className="font-semibold text-text-secondary">Venue</dt><dd className="mt-1 text-text-primary">{reviewing.venueName}</dd></div>
              <div><dt className="font-semibold text-text-secondary">Occurrence</dt><dd className="mt-1 text-text-primary">{reviewing.occurrenceLabel}</dd></div>
              <div><dt className="font-semibold text-text-secondary">Organization</dt><dd className="mt-1 text-text-primary">{reviewing.organizationName}</dd></div>
            </dl>
            <p className="mt-5 text-sm leading-6 text-text-secondary">{reviewing.description}</p>
            <div className="mt-5 rounded-card border border-border bg-surface-raised p-4 text-sm leading-6 text-text-secondary">
              <h3 className="font-display font-bold text-text-primary">Ticket policies</h3>
              <p className="mt-2"><strong className="text-text-primary">Refund:</strong> {reviewing.policies.refund}</p>
              <p><strong className="text-text-primary">Transfer:</strong> {reviewing.policies.transfer}</p>
              <p><strong className="text-text-primary">Entry:</strong> {reviewing.policies.entry}</p>
            </div>

            <fieldset className="mt-6">
              <legend className="text-sm font-semibold text-text-primary">{IS_DEMO ? "Moderation decision (simulated)" : "Moderation decision"}</legend>
              <div className="mt-3 flex flex-wrap gap-3">
                {reviewing.lifecycle === "PENDING_REVIEW" ? (
                  <>
                    <button type="button" aria-pressed={decision === "APPROVE"} onClick={() => setDecision("APPROVE")}
                      className={`min-h-11 rounded-button px-5 text-sm font-semibold ${decision === "APPROVE" ? "bg-success text-black" : "border border-border text-text-primary"}`}>
                      Approve
                    </button>
                    <button type="button" aria-pressed={decision === "REJECT"} onClick={() => setDecision("REJECT")}
                      className={`min-h-11 rounded-button px-5 text-sm font-semibold ${decision === "REJECT" ? "bg-error text-black" : "border border-border text-text-primary"}`}>
                      Reject
                    </button>
                  </>
                ) : null}
                {reviewing.lifecycle === "PUBLISHED" ? (
                  <button type="button" aria-pressed={decision === "UNPUBLISH"} onClick={() => setDecision("UNPUBLISH")}
                    className={`min-h-11 rounded-button px-5 text-sm font-semibold ${decision === "UNPUBLISH" ? "bg-warning text-black" : "border border-border text-text-primary"}`}>
                    Unpublish
                  </button>
                ) : null}
                {reviewing.lifecycle !== "PENDING_REVIEW" && reviewing.lifecycle !== "PUBLISHED" ? (
                  <p className="text-sm text-text-secondary">No moderation action is available for a {prettyStatus(reviewing.lifecycle).toLowerCase()} event{IS_DEMO ? " in this preview" : ""}.</p>
                ) : null}
              </div>
            </fieldset>

            {decision ? (
              <div className="mt-5">
                <label htmlFor="moderation-reason" className="text-sm font-semibold text-text-primary">
                  Reason {reasonRequired ? "(required)" : "(optional)"}
                </label>
                <textarea id="moderation-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={3}
                  aria-invalid={reasonRequired && reason.trim().length < 3}
                  className="mt-2 w-full rounded-button border border-border bg-surface-raised px-3 py-2 text-sm text-text-primary"
                  placeholder={IS_DEMO ? "Recorded in the demo audit preview only" : "Recorded in the audit log (redacted)"} />
                {reasonRequired && reason.trim().length < 3 ? (
                  <p role="alert" className="mt-2 text-sm font-medium text-error">A reason of at least 3 characters is required.</p>
                ) : null}
                <div className="mt-4 flex flex-wrap gap-3">
                  <button type="button" disabled={busy || (reasonRequired && reason.trim().length < 3)} onClick={applyDecision}
                    className="inline-flex min-h-11 items-center rounded-button bg-primary px-5 text-sm font-semibold text-white hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50">
                    {busy ? "Applying…" : IS_DEMO ? `Apply simulated ${decision.toLowerCase()}` : `Apply ${decision.toLowerCase()}`}
                  </button>
                  <button type="button" onClick={() => setDecision(null)}
                    className="inline-flex min-h-11 items-center rounded-button border border-border px-5 text-sm font-semibold text-text-primary">
                    Cancel
                  </button>
                </div>
                <p className="mt-3 text-xs text-text-secondary">{IS_DEMO ? "Demo only: this updates local preview state and the audit preview. No production publication changes." : "This changes the server lifecycle and writes a redacted audit entry. Support accounts are read-only."}</p>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
