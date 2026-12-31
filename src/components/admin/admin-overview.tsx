"use client";

import Image from "next/image";
import Link from "next/link";
import { CalendarDays, Clock3, ReceiptText, Users } from "lucide-react";
import { useEffect, useState } from "react";
import type { AdminEventReview, AdminOverview as Overview, AuditEntry } from "@/services/contracts";
import { IS_DEMO, adminService } from "@/services";
import { routes } from "@/lib/routes";
import { formatMoney } from "@/lib/format";
import { AdminError, AdminLoading, StatusPill, formatAdminDate, lifecycleTone, prettyStatus } from "./admin-shell";

export function AdminOverviewClient() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [pending, setPending] = useState<AdminEventReview[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([adminService.getOverview(), adminService.listModeration(), adminService.listAudit()])
      .then(([o, moderation, entries]) => {
        if (!active) return;
        setOverview(o);
        setPending(moderation.filter((e) => e.lifecycle === "PENDING_REVIEW"));
        setAudit(entries.slice(0, 5));
      })
      .catch((e: unknown) => { if (active) setError(e instanceof Error ? e.message : "Admin data unavailable."); });
    return () => { active = false; };
  }, []);

  if (error) return <AdminError message={error} />;
  if (!overview) return <AdminLoading />;

  const cards = [
    { label: "Published events", value: overview.publishedEvents, icon: CalendarDays, hint: IS_DEMO ? "Derived from demo catalog + moderation state" : "Published in the database" },
    { label: "Pending reviews", value: overview.pendingReviews, icon: Clock3, hint: IS_DEMO ? "Awaiting simulated moderation" : "Awaiting platform review" },
    { label: "Active organizers", value: overview.activeOrganizations, icon: Users, hint: IS_DEMO ? "Demo organizations with ACTIVE status" : "Organizations with ACTIVE status" },
    { label: "Confirmed bookings", value: overview.confirmedBookings, icon: ReceiptText, hint: `${IS_DEMO ? "Paid demo orders" : "Paid orders (test mode)"} · ${formatMoney({ amountMinor: overview.grossMinor, currency: overview.currency })} gross (${overview.currency} only)` },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, icon: Icon, hint }) => (
          <section key={label} className="rounded-card border border-border bg-surface p-5" aria-label={label}>
            <p className="flex items-center gap-2 text-sm font-semibold text-text-secondary">
              <span className="flex h-9 w-9 items-center justify-center rounded-button bg-primary/20 text-accent">
                <Icon aria-hidden="true" className="h-5 w-5" />
              </span>
              {label}
            </p>
            <p className="mt-3 font-display text-4xl font-bold text-text-primary">{value}</p>
            <p className="mt-1 text-xs leading-5 text-text-secondary">{hint}</p>
          </section>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <section className="rounded-card border border-border bg-surface p-5" aria-labelledby="pending-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="pending-heading" className="font-display text-xl font-bold text-text-primary">Pending event reviews</h2>
              <p className="mt-1 text-sm text-text-secondary">{IS_DEMO ? "Events submitted for approval that require a review (demo queue)." : "Events submitted for approval that require a review."}</p>
            </div>
            <Link href={routes.adminEvents} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline">
              View all in moderation →
            </Link>
          </div>
          {pending.length === 0 ? (
            <p className="mt-5 rounded-button border border-dashed border-border px-4 py-8 text-center text-sm text-text-secondary">
              {IS_DEMO ? "No pending reviews in the demo queue." : "No pending reviews."}
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-border">
              {pending.map((event) => (
                <li key={event.id} className="flex flex-wrap items-center gap-4 py-4">
                  <Image src={event.image.src} alt={event.image.alt} width={96} height={64}
                    className="h-16 w-24 shrink-0 rounded-button object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="font-display font-bold text-text-primary">{event.title}</p>
                    <p className="text-sm text-text-secondary">{event.categoryLabel} · {event.organizationName}</p>
                    <p className="text-xs text-text-secondary">Submitted {formatAdminDate(event.submittedAt)}</p>
                  </div>
                  <StatusPill label={prettyStatus(event.lifecycle)} tone={lifecycleTone(event.lifecycle)} />
                  <Link href={`${routes.adminEvents}?review=${event.id}`}
                    className="inline-flex min-h-11 items-center rounded-button bg-primary px-5 text-sm font-semibold text-white hover:bg-primary-hover">
                    Review
                  </Link>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-xs text-text-secondary">
            {IS_DEMO ? "Refunded demo total" : "Refunded total (test mode)"} {formatMoney({ amountMinor: overview.refundedMinor, currency: overview.currency })} ·
            {" "}{overview.pendingRefunds} pending refund request{overview.pendingRefunds === 1 ? "" : "s"}.
          </p>
        </section>

        <div className="space-y-6">
          <section className="rounded-card border border-border bg-surface p-5" aria-labelledby="health-heading">
            <h2 id="health-heading" className="font-display text-xl font-bold text-text-primary">Operational status</h2>
            {IS_DEMO || !overview.health ? (
              <>
                <p className="mt-1 text-sm text-text-secondary">
                  No backend is connected in demo mode, so service health is honestly unknown —
                  never shown as operational without a real check.
                </p>
                <ul className="mt-4 space-y-3 text-sm">
                  {["Event publishing", "Bookings & checkout", "Payments (processing)", "Notifications", "Admin tools"].map((name) => (
                    <li key={name} className="flex items-center justify-between gap-3">
                      <span className="text-text-primary">{name}</span>
                      <StatusPill label="Unknown — not checked" tone="neutral" />
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <p className="mt-1 text-sm text-text-secondary">
                  Actual checks from the API. Providers stay labelled unverified until a genuine
                  sandbox/live integration is proven.
                </p>
                <ul className="mt-4 space-y-3 text-sm">
                  {[
                    ["Database", overview.health.database],
                    ["Redis", overview.health.redis],
                    [`Payments (${overview.health.paymentProvider})`, overview.health.paymentProviderVerified ? "verified" : "unverified — test double"],
                    [`Mail (${overview.health.mailAdapter})`, overview.health.mailVerified ? "verified" : "unverified — local capture"],
                    ["Outbox", Object.entries(overview.health.outbox).map(([k, v]) => `${k} ${v}`).join(" · ") || "empty"],
                  ].map(([name, state]) => (
                    <li key={name} className="flex items-center justify-between gap-3">
                      <span className="text-text-primary">{name}</span>
                      <StatusPill label={state} tone={state === "ok" ? "success" : "neutral"} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </section>

          <section className="rounded-card border border-border bg-surface p-5" aria-labelledby="audit-heading">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="audit-heading" className="font-display text-xl font-bold text-text-primary">Latest audit activity</h2>
              <Link href={routes.adminAudit} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline">
                View audit log →
              </Link>
            </div>
            <p className="mt-1 text-sm text-text-secondary">{IS_DEMO ? "Demo audit preview entries only." : "Redacted server audit entries."}</p>
            {audit.length === 0 ? (
              <p className="mt-4 text-sm text-text-secondary">{IS_DEMO ? "No audit preview entries yet." : "No audit entries yet."}</p>
            ) : (
              <ul className="mt-4 space-y-4">
                {audit.map((entry) => (
                  <li key={entry.id} className="text-sm">
                    <p className="font-semibold text-text-primary">{entry.action}</p>
                    <p className="text-text-secondary">{entry.scope} · {entry.outcome}</p>
                    <p className="text-xs text-text-secondary">{formatAdminDate(entry.createdAt)} · {entry.actor}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
