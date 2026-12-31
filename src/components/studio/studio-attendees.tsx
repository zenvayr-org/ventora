"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Download, ScanLine, X } from "lucide-react";
import type { Attendee, ResolvedOccurrence } from "@/services/contracts";
import { attendeesCsv, queryAttendees, type AttendeeQuery } from "@/lib/studio";
import { formatEventDate, formatEventTime, formatMoney } from "@/lib/format";
import { routes } from "@/lib/routes";
import { IS_DEMO, studioService } from "@/services";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { StudioError, StudioLoading, useStudioOrg } from "./studio-shell";

export function StudioAttendeesClient({ occurrenceId }: { occurrenceId: string }) {
  const router = useRouter();
  const { orgId } = useStudioOrg();
  const [occurrences, setOccurrences] = useState<{ occurrence: ResolvedOccurrence; eventTitle: string }[]>([]);
  const [attendees, setAttendees] = useState<Attendee[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [ticketType, setTicketType] = useState("all");
  const [sort, setSort] = useState<AttendeeQuery["sort"]>("purchased");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Attendee | null>(null);
  const [scannerNote, setScannerNote] = useState(false);

  useEffect(() => {
    let active = true;
    studioService.listOccurrences(orgId).then((rows) => { if (active) setOccurrences(rows); }).catch(() => {});
    return () => { active = false; };
  }, [orgId]);
  useEffect(() => {
    let active = true;
    studioService.listAttendees(occurrenceId, orgId)
      .then((rows) => { if (active) { setAttendees(rows); setError(null); } })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : "Could not load attendees."); });
    return () => { active = false; };
  }, [occurrenceId, orgId]);

  const result = useMemo(
    () => queryAttendees(attendees ?? [], { search, status, ticketType, sort, page, pageSize: 8 }),
    [attendees, search, status, ticketType, sort, page],
  );
  const types = useMemo(() => [...new Set((attendees ?? []).map((a) => a.ticketTypeName))], [attendees]);
  const sold = (attendees ?? []).filter((a) => a.orderStatus === "PAID").length;
  const refunded = (attendees ?? []).filter((a) => a.checkInStatus === "REFUNDED").length;
  const pending = (attendees ?? []).filter((a) => a.checkInStatus === "NOT_CHECKED_IN").length;
  const checkedIn = (attendees ?? []).filter((a) => a.checkInStatus === "CHECKED_IN").length;
  const current = occurrences.find((o) => o.occurrence.id === occurrenceId);

  if (error) return <StudioError message={error} />;
  if (!attendees) return <StudioLoading />;
  const selectClass = "min-h-11 rounded-button border border-border bg-surface px-3 text-sm font-semibold text-text-primary";
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm font-semibold text-text-secondary">Occurrence
          <select aria-label="Occurrence" value={occurrenceId} onChange={(e) => router.push(routes.studioAttendees(e.target.value))} className={selectClass}>
            {occurrences.length === 0 ? <option value={occurrenceId}>{occurrenceId}</option> : null}
            {occurrences.map(({ occurrence, eventTitle }) => (
              <option key={occurrence.id} value={occurrence.id}>
                {eventTitle} — {formatEventDate(occurrence.startsAtUtc, occurrence.timeZone)} {formatEventTime(occurrence.startsAtUtc, occurrence.timeZone)}
              </option>
            ))}
          </select>
        </label>
        <span className="ml-auto flex flex-wrap gap-3">
          <Button type="button" variant="secondary" onClick={() => setScannerNote((v) => !v)}>
            <ScanLine aria-hidden="true" className="h-4 w-4" /> Staff scanner
          </Button>
          {IS_DEMO ? (
            <Button type="button" onClick={() => {
              const blob = new Blob([attendeesCsv(attendees)], { type: "text/csv" });
              const url = URL.createObjectURL(blob);
              const a = document.createElement("a");
              a.href = url; a.download = "ventora-demo-attendees.csv"; a.click();
              URL.revokeObjectURL(url);
            }}>
              <Download aria-hidden="true" className="h-4 w-4" /> Export demo CSV
            </Button>
          ) : (
            <a href={`/api/ventora/organizations/${orgId}/attendees.csv?occurrence_id=${occurrenceId}`}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-button bg-primary px-5 font-semibold text-white hover:bg-primary-hover">
              <Download aria-hidden="true" className="h-4 w-4" /> Export CSV
            </a>
          )}
        </span>
      </div>
      {scannerNote ? (
        <div role="status" className="rounded-button border border-warning/50 bg-warning/10 px-4 py-3 text-sm font-medium text-warning">
          {IS_DEMO
            ? "Staff check-in is a future mobile staff mode with server-validated signed credentials. This web preview does not scan or validate tickets, and demo QR placeholders are not valid for entry."
            : "Staff check-in runs through the API with signed credentials and is accepted exactly once. A web camera scanner is not implemented yet — staff use the check-in endpoint/mobile mode."}
        </div>
      ) : null}
      {current ? <p className="text-sm text-text-secondary">{current.eventTitle} · {current.occurrence.venue.name} · {IS_DEMO ? "demo attendees derived from seeded orders." : "attendees from actual orders."} No credentials are shown.</p> : null}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          [IS_DEMO ? "Tickets sold (demo)" : "Tickets sold", sold], ["Checked in", IS_DEMO ? "Unavailable" : checkedIn], ["Pending check-in", pending], ["Refunded", refunded],
        ].map(([label, value]) => (
          <div key={label} className="rounded-card border border-border bg-surface p-5">
            <p className="text-sm text-text-secondary">{label}</p>
            <p className="mt-2 font-display text-3xl font-bold text-text-primary">{value}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-3">
        <label className="sr-only" htmlFor="attendee-search">Search attendees</label>
        <input id="attendee-search" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Search name, email, ticket, seat…"
          className="min-h-11 w-full max-w-md rounded-button border border-border bg-surface px-4 text-text-primary" />
        <select aria-label="Status filter" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className={selectClass}>
          <option value="all">Status: All</option>
          <option value="NOT_CHECKED_IN">Not checked in</option>
          <option value="REFUNDED">Refunded</option>
          <option value="PAID">Paid</option>
        </select>
        <select aria-label="Ticket type filter" value={ticketType} onChange={(e) => { setTicketType(e.target.value); setPage(1); }} className={selectClass}>
          <option value="all">Ticket type: All</option>
          {types.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <select aria-label="Sort attendees" value={sort} onChange={(e) => setSort(e.target.value as AttendeeQuery["sort"])} className={selectClass}>
          <option value="purchased">Sort: purchase date</option>
          <option value="name">Sort: name</option>
          <option value="seat">Sort: seat</option>
          <option value="ticket">Sort: ticket ID</option>
        </select>
      </div>
      <p aria-live="polite" className="text-sm text-text-secondary">{result.total} attendee{result.total === 1 ? "" : "s"} match{IS_DEMO ? " (demo)" : ""}</p>
      {result.rows.length === 0
        ? <EmptyState title="No attendees match" description="Try another search/filter, or pick a different occurrence." />
        : (
          <div className="overflow-x-auto rounded-card border border-border bg-surface">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead><tr className="text-xs uppercase tracking-wide text-text-secondary">
                <th scope="col" className="px-4 py-3">Ticket ID</th><th scope="col" className="px-4 py-3">Attendee</th>
                <th scope="col" className="px-4 py-3">Ticket type</th><th scope="col" className="px-4 py-3">Seat</th>
                <th scope="col" className="px-4 py-3">Check-in status</th><th scope="col" className="px-4 py-3">Actions</th>
              </tr></thead>
              <tbody>
                {result.rows.map((a) => (
                  <tr key={a.ticketId} className="border-t border-border">
                    <td className="px-4 py-3 font-semibold text-text-primary">{a.ticketId}</td>
                    <td className="px-4 py-3"><span className="font-medium text-text-primary">{a.attendeeName}</span><span className="block text-xs text-text-secondary">{a.attendeeEmail}</span></td>
                    <td className="px-4 py-3">{a.ticketTypeName}</td>
                    <td className="px-4 py-3">{a.seatLabel ?? "—"}</td>
                    <td className="px-4 py-3"><span className="rounded-full bg-surface-raised px-3 py-1 text-xs font-semibold text-text-secondary">{a.checkInStatus.replaceAll("_", " ").toLowerCase()}</span></td>
                    <td className="px-4 py-3"><button type="button" onClick={() => setSelected(a)} className="inline-flex min-h-11 items-center font-semibold text-accent underline">Details</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      <div className="flex items-center gap-3">
        <Button type="button" variant="secondary" disabled={result.page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
        <span className="text-sm text-text-secondary">Page {result.page} of {result.pages}</span>
        <Button type="button" variant="secondary" disabled={result.page >= result.pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
      </div>
      {selected ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 p-4 sm:items-center" role="presentation" onClick={() => setSelected(null)}>
          <div role="dialog" aria-modal="true" aria-labelledby="attendee-title" className="w-full max-w-lg rounded-card border border-border bg-surface p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <h2 id="attendee-title" className="font-display text-2xl font-bold text-text-primary">{selected.attendeeName}</h2>
              <button type="button" aria-label="Close attendee details" onClick={() => setSelected(null)} className="flex h-11 w-11 items-center justify-center rounded-button hover:bg-surface-raised"><X aria-hidden="true" className="h-5 w-5" /></button>
            </div>
            <dl className="mt-4 space-y-2 text-sm">
              {[
                ["Ticket ID", selected.ticketId], [IS_DEMO ? "Email (demo)" : "Email", selected.attendeeEmail],
                ["Event", selected.eventTitle], ["Ticket type", selected.ticketTypeName],
                ["Seat", selected.seatLabel ?? "General admission"],
                ["Booking reference", selected.bookingReference],
                ["Order status", selected.orderStatus], ["Check-in", selected.checkInStatus.replaceAll("_", " ")],
                ["Amount", formatMoney({ amountMinor: selected.amountMinor, currency: selected.currency })],
                ["Purchased", formatEventDate(selected.purchasedAt, "UTC")],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 border-b border-border pb-2"><dt className="text-text-secondary">{k}</dt><dd className="text-right font-semibold text-text-primary">{v}</dd></div>
              ))}
            </dl>
            <p className="mt-4 text-xs text-text-secondary">{IS_DEMO ? "No QR credential or payment details are exposed. Demo data only." : "No QR credential or payment details are exposed."}</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
