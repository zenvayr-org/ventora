"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import type { EventLifecycle, StudioEventSummary } from "@/services/contracts";
import { formatEventDate, formatEventTime, formatMoney } from "@/lib/format";
import { routes } from "@/lib/routes";
import { IS_DEMO, catalogService, studioService } from "@/services";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { StudioError, StudioLoading, useStudioOrg } from "./studio-shell";
import { deleteDraft, loadDrafts, type StoredDraft } from "./studio-drafts";

export const lifecycleLabel: Record<EventLifecycle, string> = {
  DRAFT: "Draft",
  PENDING_REVIEW: "Pending review",
  APPROVED: "Approved",
  PUBLISHED: "Published",
  REJECTED: "Rejected",
  CANCELLED: "Cancelled",
  ARCHIVED: "Archived",
};
const lifecycleClass: Record<EventLifecycle, string> = {
  DRAFT: "bg-surface-raised text-text-secondary",
  PENDING_REVIEW: "bg-warning/15 text-warning",
  APPROVED: "bg-accent/15 text-accent",
  PUBLISHED: "bg-success/15 text-success",
  ARCHIVED: "bg-surface-raised text-text-secondary",
  REJECTED: "bg-error/15 text-error",
  CANCELLED: "bg-error/15 text-error",
};
export function LifecycleBadge({ lifecycle }: { lifecycle: EventLifecycle }) {
  return <span className={`rounded-full px-3 py-1 text-xs font-semibold ${lifecycleClass[lifecycle]}`}>{lifecycleLabel[lifecycle]}{IS_DEMO ? " (demo)" : ""}</span>;
}

export function StudioEventsClient() {
  const { orgId } = useStudioOrg();
  const [events, setEvents] = useState<StudioEventSummary[] | null>(null);
  const [drafts, setDrafts] = useState<StoredDraft[]>(() => (typeof window !== "undefined" ? loadDrafts() : []));
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    studioService.listEvents(orgId)
      .then((e) => { if (active) { setEvents(e); setError(null); } })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : "Could not load events."); });
    return () => { active = false; };
  }, [orgId]);
  const rows = useMemo(() => {
    const local: StudioEventSummary[] = (IS_DEMO ? drafts : [])
      .filter((d) => d.organizationId === orgId)
      .map((d) => ({
        id: d.id, slug: d.input.slug, title: d.input.title || "Untitled draft",
        categoryId: (d.input.categoryId || "music") as StudioEventSummary["categoryId"],
        categoryLabel: d.input.categoryId, organizationId: orgId, lifecycle: d.lifecycle,
        image: { src: "/images/events/after-hours-live.webp", alt: "Demo event image", focalPoint: "50% 35%" },
        nextOccurrence: null, ticketsSold: 0, revenueMinor: 0, currency: "USD", simulated: true,
      }));
    return [...local, ...(events ?? [])].filter((e) =>
      (filter === "all" || e.lifecycle === filter) &&
      e.title.toLowerCase().includes(search.trim().toLowerCase()));
  }, [events, drafts, orgId, filter, search]);
  if (error) return <StudioError message={error} />;
  if (!events) return <StudioLoading />;
  const selectClass = "min-h-11 rounded-button border border-border bg-surface px-3 text-sm font-semibold text-text-primary";
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <label className="sr-only" htmlFor="studio-event-search">Search events</label>
        <input id="studio-event-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search events…"
          className="min-h-11 w-full max-w-sm rounded-button border border-border bg-surface px-4 text-text-primary" />
        <label className="flex items-center gap-2 text-sm font-semibold text-text-secondary">Status
          <select aria-label="Lifecycle filter" value={filter} onChange={(e) => setFilter(e.target.value)} className={selectClass}>
            <option value="all">All statuses</option>
            {(Object.keys(lifecycleLabel) as EventLifecycle[]).map((l) => <option key={l} value={l}>{lifecycleLabel[l]}</option>)}
          </select>
        </label>
        <ButtonLink href={routes.studioEventNew} className="ml-auto">Create event</ButtonLink>
      </div>
      <p aria-live="polite" className="text-sm text-text-secondary">{rows.length} event{rows.length === 1 ? "" : "s"} in scope{IS_DEMO ? " (demo)" : ""}</p>
      {rows.length === 0
        ? <EmptyState title="No events match" description={IS_DEMO ? "Try another status or search, or create a demo draft." : "Try another status or search, or create an event."} action={<ButtonLink href={routes.studioEventNew}>Create event</ButtonLink>} />
        : (
          <div className="overflow-x-auto rounded-card border border-border bg-surface">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead><tr className="text-xs uppercase tracking-wide text-text-secondary">
                <th scope="col" className="px-4 py-3">Event</th><th scope="col" className="px-4 py-3">Next date</th>
                <th scope="col" className="px-4 py-3">Tickets sold</th><th scope="col" className="px-4 py-3">Revenue</th>
                <th scope="col" className="px-4 py-3">Status</th><th scope="col" className="px-4 py-3">Actions</th>
              </tr></thead>
              <tbody>
                {rows.map((event) => (
                  <tr key={event.id} className="border-t border-border">
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-3">
                        <span className="relative h-12 w-20 shrink-0 overflow-hidden rounded-small"><Image src={event.image.src} alt="" fill sizes="80px" className="object-cover" /></span>
                        <span><span className="font-semibold text-text-primary">{event.title}</span>
                        <span className="block text-xs capitalize text-text-secondary">{event.categoryLabel}</span></span>
                      </span>
                    </td>
                    <td className="px-4 py-3 text-text-secondary">
                      {event.nextOccurrence ? `${formatEventDate(event.nextOccurrence.startsAtUtc, event.nextOccurrence.timeZone)} · ${formatEventTime(event.nextOccurrence.startsAtUtc, event.nextOccurrence.timeZone)}` : "Not scheduled"}
                    </td>
                    <td className="px-4 py-3">{event.ticketsSold}</td>
                    <td className="px-4 py-3">{formatMoney({ amountMinor: event.revenueMinor, currency: event.currency })}</td>
                    <td className="px-4 py-3"><LifecycleBadge lifecycle={event.lifecycle} /></td>
                    <td className="px-4 py-3">
                      <span className="flex flex-wrap gap-2">
                        <Link href={routes.studioEvent(event.id)} className="inline-flex min-h-11 items-center font-semibold text-accent underline">Details</Link>
                        <Link href={routes.studioEventEdit(event.id)} className="inline-flex min-h-11 items-center font-semibold text-accent underline">Edit</Link>
                        {event.lifecycle === "PUBLISHED" ? <Link href={routes.event(event.slug)} className="inline-flex min-h-11 items-center font-semibold text-accent underline">Preview</Link> : null}
                        {IS_DEMO && drafts.some((d) => d.id === event.id) ? (
                          <button type="button" onClick={() => setDrafts(deleteDraft(event.id))} className="inline-flex min-h-11 items-center font-semibold text-error underline">Delete draft</button>
                        ) : null}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
    </div>
  );
}

export function StudioEventDetailClient({ eventId }: { eventId: string }) {
  const { orgId } = useStudioOrg();
  const [event, setEvent] = useState<StudioEventSummary | null>(null);
  const [draft] = useState<StoredDraft | null>(() => (IS_DEMO && typeof window !== "undefined" ? loadDrafts().find((d) => d.id === eventId) ?? null : null));
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    studioService.listEvents(orgId)
      .then((events) => { if (active) { setEvent(events.find((e) => e.id === eventId) ?? null); setLoaded(true); } })
      .catch((err) => { if (active) { setError(err instanceof Error ? err.message : "Could not load event."); setLoaded(true); } });
    return () => { active = false; };
  }, [orgId, eventId]);
  if (error) return <StudioError message={error} />;
  if (!loaded) return <StudioLoading />;
  if (draft) {
    return (
      <div className="max-w-3xl space-y-6 rounded-card border border-border bg-surface p-6">
        <LifecycleBadge lifecycle={draft.lifecycle} />
        <h2 className="font-display text-3xl font-bold text-text-primary">{draft.input.title || "Untitled draft"}</h2>
        <p className="leading-7 text-text-secondary">{draft.input.description || "No description yet."}</p>
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div><dt className="text-text-secondary">Slug</dt><dd className="font-semibold text-text-primary">/{draft.input.slug}</dd></div>
          <div><dt className="text-text-secondary">Starts (local input)</dt><dd className="font-semibold text-text-primary">{draft.input.startsAtLocal || "Not set"} ({draft.input.timeZone})</dd></div>
          <div><dt className="text-text-secondary">Ticket types</dt><dd className="font-semibold text-text-primary">{draft.input.ticketTypes.map((t) => `${t.name} $${t.priceDollars}`).join(", ") || "None"}</dd></div>
          <div><dt className="text-text-secondary">Last saved</dt><dd className="font-semibold text-text-primary">{formatEventDate(draft.updatedAt, "UTC")} (this device)</dd></div>
        </dl>
        <p className="text-sm text-text-secondary">Local demo draft only — not submitted to any server{draft.lifecycle === "PENDING_REVIEW" ? " (submit-for-review was simulated)" : ""}.</p>
        <div className="flex flex-wrap gap-3">
          <ButtonLink href={routes.studioEventEdit(draft.id)}>Continue editing</ButtonLink>
          <ButtonLink href={routes.studioEvents} variant="secondary">Back to events</ButtonLink>
        </div>
      </div>
    );
  }
  if (!event) {
    return <EmptyState title="Event not found in this organization" description="Switch organization above, or return to the events list." action={<ButtonLink href={routes.studioEvents}>Back to events</ButtonLink>} />;
  }
  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-card border border-border bg-surface">
        <div className="relative aspect-[16/6]"><Image src={event.image.src} alt={event.image.alt} fill sizes="100vw" className="object-cover" style={{ objectPosition: event.image.focalPoint }} /></div>
        <div className="p-6">
          <div className="flex flex-wrap items-center gap-3"><LifecycleBadge lifecycle={event.lifecycle} /><span className="text-sm capitalize text-text-secondary">{event.categoryLabel}</span></div>
          <h2 className="mt-3 font-display text-3xl font-bold text-text-primary">{event.title}</h2>
          {event.nextOccurrence ? (
            <p className="mt-2 text-text-secondary">
              {formatEventDate(event.nextOccurrence.startsAtUtc, event.nextOccurrence.timeZone)} · {formatEventTime(event.nextOccurrence.startsAtUtc, event.nextOccurrence.timeZone)} ({event.nextOccurrence.timeZone}) · {event.nextOccurrence.venue.name}
            </p>
          ) : <p className="mt-2 text-text-secondary">{IS_DEMO ? "No occurrence scheduled in demo data." : "No occurrence scheduled yet."}</p>}
          <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-3">
            <div><dt className="text-text-secondary">Tickets sold{IS_DEMO ? " (demo)" : " (test mode)"}</dt><dd className="font-display text-2xl font-bold text-text-primary">{event.ticketsSold}</dd></div>
            <div><dt className="text-text-secondary">Gross revenue{IS_DEMO ? " (demo)" : " (test mode)"}</dt><dd className="font-display text-2xl font-bold text-text-primary">{formatMoney({ amountMinor: event.revenueMinor, currency: event.currency })}</dd></div>
            <div><dt className="text-text-secondary">Ticket types</dt><dd className="font-semibold text-text-primary">{event.nextOccurrence?.ticketTypes.map((t) => `${t.name} ${formatMoney(t.unitPrice)}`).join(" · ") ?? "—"}</dd></div>
          </dl>
          <div className="mt-6 flex flex-wrap gap-3">
            <ButtonLink href={routes.studioEventEdit(event.id)}>Edit</ButtonLink>
            {event.nextOccurrence ? <ButtonLink href={routes.studioAttendees(event.nextOccurrence.id)} variant="secondary">Attendees</ButtonLink> : null}
            {event.lifecycle === "PUBLISHED" ? <ButtonLink href={routes.event(event.slug)} variant="secondary">Customer preview</ButtonLink> : null}
            <ButtonLink href={routes.studioEvents} variant="ghost">Back to events</ButtonLink>
          </div>
          {event.lifecycle === "PUBLISHED" ? (
            <p className="mt-4 text-sm text-text-secondary">{IS_DEMO
              ? "Published demo event with sold inventory: destructive edits (deleting ticket types/seats already sold) are restricted in the editor preview."
              : "Published event: ticket types and seats already sold cannot be destructively edited; layout versions in use are immutable."}</p>
          ) : null}
          {!IS_DEMO ? <EventLifecycleActions event={event} /> : null}
        </div>
      </div>
    </div>
  );
}

export function useCatalogVenues() {
  const [venues, setVenues] = useState<{ id: string; name: string; city: string }[]>([]);
  useEffect(() => {
    let active = true;
    catalogService.listVenues().then((v) => { if (active) setVenues(v); }).catch(() => {});
    return () => { active = false; };
  }, []);
  return venues;
}

export function DraftDeleteButton({ id, onDone }: { id: string; onDone: () => void }) {
  return <Button type="button" variant="secondary" onClick={() => { deleteDraft(id); onDone(); }}>Delete local draft</Button>;
}

/** API-mode lifecycle actions; the server state machine decides validity. */
function EventLifecycleActions({ event }: { event: StudioEventSummary }) {
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function act(action: "submit" | "publish" | "cancel" | "archive") {
    setBusy(true);
    setMessage(null);
    try {
      const next = await studioService.eventAction(event.id, action);
      setMessage(`Event is now ${next.replaceAll("_", " ")}. Refresh to see the updated list.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  }
  const actions: { action: "submit" | "publish" | "cancel" | "archive"; label: string; show: boolean }[] = [
    { action: "submit", label: "Submit for review", show: event.lifecycle === "DRAFT" || event.lifecycle === "REJECTED" },
    { action: "publish", label: "Publish", show: event.lifecycle === "APPROVED" },
    { action: "cancel", label: "Cancel event", show: ["DRAFT", "PENDING_REVIEW", "APPROVED", "PUBLISHED"].includes(event.lifecycle) },
    { action: "archive", label: "Archive", show: ["DRAFT", "REJECTED", "CANCELLED"].includes(event.lifecycle) },
  ];
  return (
    <div className="mt-6 border-t border-border pt-5">
      <h3 className="font-display text-lg font-bold text-text-primary">Lifecycle</h3>
      <p className="mt-1 text-sm text-text-secondary">
        Draft → submit → platform review → approved → publish. The server enforces every transition.
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        {actions.filter((a) => a.show).map(({ action, label }) => (
          <Button key={action} type="button" variant="secondary" disabled={busy} onClick={() => void act(action)}>
            {label}
          </Button>
        ))}
      </div>
      {message ? <p role="status" className="mt-3 text-sm font-medium text-accent">{message}</p> : null}
    </div>
  );
}
