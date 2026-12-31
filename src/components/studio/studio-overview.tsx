"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Coins, Download, ScanLine, Ticket } from "lucide-react";
import type { StudioEventSummary, StudioMetrics } from "@/services/contracts";
import { formatEventDate, formatMoney } from "@/lib/format";
import { routes } from "@/lib/routes";
import { IS_DEMO, studioService } from "@/services";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { BarRows, SalesChart, StudioError, StudioLoading, useStudioOrg } from "./studio-shell";

const moneyIn = (currency: string) => (minor: number) =>
  formatMoney({ amountMinor: Math.round(minor), currency });

function MetricCards({ metrics }: { metrics: StudioMetrics }) {
  const money = moneyIn(metrics.currency);
  const suffix = IS_DEMO ? " (demo)" : " (test mode)";
  const cards = [
    { label: `Gross revenue${suffix}`, value: money(metrics.grossRevenueMinor), icon: Coins, hint: `Net ${money(metrics.netRevenueMinor)} after ${money(metrics.refundedMinor)} refunds · ${metrics.currency} only, never summed across currencies` },
    { label: `Tickets sold${suffix}`, value: String(metrics.ticketsSold), icon: Ticket, hint: `${metrics.orders} paid orders` },
    { label: "Active events", value: String(metrics.activeEvents), icon: CalendarDays, hint: IS_DEMO ? "With paid demo sales in scope" : "Published events for this organization" },
    { label: "Check-ins", value: metrics.checkIns === null ? "Unavailable" : String(metrics.checkIns), icon: ScanLine, hint: IS_DEMO ? "Events have not started; no live check-in data" : "Accepted staff check-ins, exactly once" },
  ];
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {cards.map(({ label, value, icon: Icon, hint }) => (
        <div key={label} className="rounded-card border border-border bg-surface p-5">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-button bg-primary/15 text-accent"><Icon aria-hidden="true" className="h-5 w-5" /></span>
            <p className="text-sm font-medium text-text-secondary">{label}</p>
          </div>
          <p className="mt-3 font-display text-3xl font-bold text-text-primary">{value}</p>
          <p className="mt-1 text-xs text-text-secondary">{hint}</p>
        </div>
      ))}
    </div>
  );
}

export function StudioOverviewClient() {
  const { orgId } = useStudioOrg();
  const [month, setMonth] = useState("all");
  const [metrics, setMetrics] = useState<StudioMetrics | null>(null);
  const [events, setEvents] = useState<StudioEventSummary[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    const scope = month === "all" ? undefined : { from: `${month}-01`, to: `${month}-31` };
    Promise.all([studioService.getMetrics(orgId, scope), studioService.listEvents(orgId)])
      .then(([m, e]) => { if (active) { setMetrics(m); setEvents(e); setError(null); } })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : "Could not load Studio."); });
    return () => { active = false; };
  }, [orgId, month]);
  if (error) return <StudioError message={error} />;
  if (!metrics) return <StudioLoading />;
  const upcoming = events.filter((e) => e.nextOccurrence);
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm font-semibold text-text-secondary">
          Sales month
          <select aria-label="Sales month" value={month} onChange={(e) => setMonth(e.target.value)} className="min-h-11 rounded-button border border-border bg-surface px-3 text-text-primary">
            <option value="all">{IS_DEMO ? "All demo sales" : "All sales"}</option>
            <option value="2027-01">January 2027</option>
            <option value="2027-02">February 2027</option>
          </select>
        </label>
        <ButtonLink href={routes.studioEventNew} className="ml-auto">Create event</ButtonLink>
      </div>
      <MetricCards metrics={metrics} />
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="rounded-card border border-border bg-surface p-6">
          <h2 className="font-display text-xl font-bold text-text-primary">Sales</h2>
          <p className="mb-4 text-xs text-text-secondary">{IS_DEMO ? "Derived from seeded demo orders by purchase date. No growth badges — there is no prior-period baseline." : "Derived from actual paid orders by purchase date, per currency. No growth badges — there is no prior-period baseline."}</p>
          <SalesChart points={metrics.salesByDay.map((d) => ({ label: d.date.slice(5), value: d.revenueMinor }))} formatValue={moneyIn(metrics.currency)} />
        </div>
        <div className="rounded-card border border-border bg-surface p-6">
          <h2 className="font-display text-xl font-bold text-text-primary">Ticket sales by type</h2>
          <p className="mb-4 text-xs text-text-secondary">{IS_DEMO ? "Sold in scope (demo). Remaining inventory is server-owned in production." : "Sold in scope. Remaining inventory is server-owned."}</p>
          <BarRows rows={metrics.byTicketType.map((t) => ({ label: t.name, value: t.tickets, hint: moneyIn(metrics.currency)(t.revenueMinor) }))} formatValue={(v) => `${v}`} />
        </div>
      </div>
      <div className="rounded-card border border-border bg-surface p-6">
        <h2 className="font-display text-xl font-bold text-text-primary">Upcoming events</h2>
        {upcoming.length === 0
          ? <p className="mt-3 text-sm text-text-secondary">{IS_DEMO ? "No published upcoming events for this organization in the demo catalog." : "No upcoming events for this organization yet."}</p>
          : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead><tr className="text-xs uppercase tracking-wide text-text-secondary"><th scope="col" className="py-2">Event</th><th scope="col" className="py-2">Date</th><th scope="col" className="py-2">Tickets sold{IS_DEMO ? " (demo)" : ""}</th><th scope="col" className="py-2">Status</th></tr></thead>
                <tbody>
                  {upcoming.map((event) => (
                    <tr key={event.id} className="border-t border-border">
                      <td className="py-3">
                        <span className="flex items-center gap-3">
                          <span className="relative h-12 w-20 shrink-0 overflow-hidden rounded-small"><Image src={event.image.src} alt="" fill sizes="80px" className="object-cover" /></span>
                          <span><Link href={routes.studioEvent(event.id)} className="font-semibold text-text-primary underline">{event.title}</Link>
                          <span className="block text-xs text-text-secondary">{event.nextOccurrence?.venue.name}</span></span>
                        </span>
                      </td>
                      <td className="py-3 text-text-secondary">{event.nextOccurrence ? formatEventDate(event.nextOccurrence.startsAtUtc, event.nextOccurrence.timeZone) : "—"}</td>
                      <td className="py-3 text-text-primary">{event.ticketsSold}</td>
                      <td className="py-3"><span className="rounded-full bg-success/15 px-3 py-1 text-xs font-semibold text-success">{event.lifecycle.replaceAll("_", " ")}{IS_DEMO ? " (demo)" : ""}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </div>
    </div>
  );
}

export function StudioAnalyticsClient() {
  const { orgId } = useStudioOrg();
  const [events, setEvents] = useState<StudioEventSummary[]>([]);
  const [eventId, setEventId] = useState("all");
  const [range, setRange] = useState("all");
  const [metrics, setMetrics] = useState<StudioMetrics | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    studioService.listEvents(orgId).then((e) => { if (active) setEvents(e.filter((x) => x.lifecycle === "PUBLISHED")); }).catch(() => {});
    return () => { active = false; };
  }, [orgId]);
  useEffect(() => {
    let active = true;
    const scope = {
      ...(eventId !== "all" ? { eventId } : {}),
      ...(range === "jan" ? { from: "2027-01-01", to: "2027-01-31" } : {}),
      ...(range === "feb" ? { from: "2027-02-01", to: "2027-02-28" } : {}),
    };
    studioService.getMetrics(orgId, scope)
      .then((m) => { if (active) { setMetrics(m); setError(null); } })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : "Could not load analytics."); });
    return () => { active = false; };
  }, [orgId, eventId, range]);

  const reportCsv = useMemo(() => {
    if (!metrics) return "";
    return [
      IS_DEMO ? "# VENTORA DEMO REPORT — simulated sales, not real revenue" : `# VENTORA TEST REPORT — test-mode sales in ${metrics.currency}, not real revenue`,
      `event,tickets,gross_revenue_${metrics.currency.toLowerCase()},refunded_${metrics.currency.toLowerCase()}`,
      ...metrics.byEvent.map((e) => `"${e.title}",${e.tickets},${(e.revenueMinor / 100).toFixed(2)},${(e.refundedMinor / 100).toFixed(2)}`),
      `TOTAL,${metrics.ticketsSold},${(metrics.grossRevenueMinor / 100).toFixed(2)},${(metrics.refundedMinor / 100).toFixed(2)}`,
    ].join("\n");
  }, [metrics]);

  if (error) return <StudioError message={error} />;
  if (!metrics) return <StudioLoading />;
  const selectClass = "min-h-11 rounded-button border border-border bg-surface px-3 text-sm font-semibold text-text-primary";
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm font-semibold text-text-secondary">Event
          <select aria-label="Event scope" value={eventId} onChange={(e) => setEventId(e.target.value)} className={`${selectClass} mt-1 block`}>
            <option value="all">All events</option>
            {events.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
          </select>
        </label>
        <label className="text-sm font-semibold text-text-secondary">Date range (purchase date)
          <select aria-label="Date range" value={range} onChange={(e) => setRange(e.target.value)} className={`${selectClass} mt-1 block`}>
            <option value="all">{IS_DEMO ? "All demo sales" : "All sales"}</option>
            <option value="jan">Jan 1 – Jan 31, 2027</option>
            <option value="feb">Feb 1 – Feb 28, 2027</option>
          </select>
        </label>
        <Button type="button" className="ml-auto" onClick={() => {
          const blob = new Blob([reportCsv], { type: "text/csv" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url; a.download = IS_DEMO ? "ventora-demo-report.csv" : "ventora-test-report.csv"; a.click();
          URL.revokeObjectURL(url);
        }}>
          <Download aria-hidden="true" className="h-4 w-4" /> {IS_DEMO ? "Export demo report" : "Export test report"}
        </Button>
      </div>
      <MetricCards metrics={metrics} />
      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <div className="rounded-card border border-border bg-surface p-6">
          <h2 className="font-display text-xl font-bold text-text-primary">Ticket sales over time</h2>
          <p className="mb-4 text-xs text-text-secondary">{IS_DEMO ? "Tickets per purchase day, derived from demo orders." : "Tickets per purchase day, derived from paid orders."}</p>
          <SalesChart points={metrics.salesByDay.map((d) => ({ label: d.date.slice(5), value: d.tickets }))} formatValue={(v) => `${Math.round(v)}`} />
        </div>
        <div className="rounded-card border border-border bg-surface p-6">
          <h2 className="font-display text-xl font-bold text-text-primary">Ticket category sales</h2>
          <div className="mt-4">
            <BarRows rows={metrics.byTicketType.map((t) => ({
              label: t.name, value: t.tickets,
              hint: metrics.ticketsSold ? `${((t.tickets / metrics.ticketsSold) * 100).toFixed(1)}% · ${moneyIn(metrics.currency)(t.revenueMinor)}` : moneyIn(metrics.currency)(t.revenueMinor),
            }))} formatValue={(v) => `${v}`} />
          </div>
        </div>
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="rounded-card border border-border bg-surface p-6">
          <h2 className="font-display text-xl font-bold text-text-primary">Conversion</h2>
          <p className="mt-3 text-sm leading-6 text-text-secondary">
            Unavailable: no event-view or booking-start events are collected, so no
            funnel percentages are invented. Paid orders in scope: <strong className="text-text-primary">{metrics.orders}</strong>.
          </p>
        </div>
        <div className="rounded-card border border-border bg-surface p-6">
          <h2 className="font-display text-xl font-bold text-text-primary">Event revenue</h2>
          {metrics.byEvent.length === 0
            ? <p className="mt-3 text-sm text-text-secondary">No sales in this scope.</p>
            : (
              <table className="mt-4 w-full text-left text-sm">
                <thead><tr className="text-xs uppercase tracking-wide text-text-secondary"><th scope="col" className="py-2">Event</th><th scope="col" className="py-2">Tickets</th><th scope="col" className="py-2">Gross</th><th scope="col" className="py-2">Refunded</th></tr></thead>
                <tbody>
                  {metrics.byEvent.map((e) => (
                    <tr key={e.eventId} className="border-t border-border">
                      <td className="py-3 font-semibold text-text-primary">{e.title}</td>
                      <td className="py-3">{e.tickets}</td><td className="py-3">{moneyIn(metrics.currency)(e.revenueMinor)}</td><td className="py-3">{moneyIn(metrics.currency)(e.refundedMinor)}</td>
                    </tr>
                  ))}
                  <tr className="border-t border-border font-bold text-text-primary">
                    <td className="py-3">Total</td><td className="py-3">{metrics.ticketsSold}</td>
                    <td className="py-3">{moneyIn(metrics.currency)(metrics.grossRevenueMinor)}</td><td className="py-3">{moneyIn(metrics.currency)(metrics.refundedMinor)}</td>
                  </tr>
                </tbody>
              </table>
            )}
        </div>
      </div>
      {metrics.ticketsSold === 0 ? <EmptyState title={IS_DEMO ? "No demo sales in this scope" : "No sales in this scope"} description="Try All events / All sales, or another organization." /> : null}
    </div>
  );
}
