"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Eye, Minus, Plus, Redo2, Undo2 } from "lucide-react";
import type { Venue } from "@/services/contracts";
import {
  canonicalLayout, layoutHistoryInit, layoutHistoryPush, layoutHistoryRedo, layoutHistoryUndo,
  layoutSeats, validateLayout, type LayoutHistory, type VenueLayout,
} from "@/lib/studio";
import { routes } from "@/lib/routes";
import { IS_DEMO, catalogService, studioService } from "@/services";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { StudioError, StudioLoading, useStudioOrg } from "./studio-shell";
import { loadLayout, saveLayout } from "./studio-drafts";

export function StudioVenuesClient() {
  const { orgId } = useStudioOrg();
  const [venues, setVenues] = useState<Venue[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", slug: "", address: "", city: "", countryCode: "US", timeZone: "America/Los_Angeles" });
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    const load = IS_DEMO ? catalogService.listVenues() : studioService.listOrgVenues(orgId);
    load
      .then((v) => { if (active) setVenues(v); })
      .catch((err) => { if (active) setError(err instanceof Error ? err.message : "Could not load venues."); });
    return () => { active = false; };
  }, [orgId]);
  async function createVenue() {
    try {
      const venue = await studioService.createVenue(orgId, form);
      setVenues((list) => [...(list ?? []), venue]);
      setMessage(`Venue “${venue.name}” created. Open the designer to build and publish a layout version.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not create venue.");
    }
  }
  if (error) return <StudioError message={error} />;
  if (!venues) return <StudioLoading />;
  const inputClass = "min-h-11 w-full rounded-button border border-border bg-background px-3 text-base text-text-primary";
  return (
    <div className="space-y-6">
    {!IS_DEMO ? (
      <div className="rounded-card border border-border bg-surface p-6">
        <h2 className="font-display text-xl font-bold text-text-primary">Add a venue</h2>
        {message ? <p role="status" className="mt-2 text-sm font-medium text-accent">{message}</p> : null}
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {([
            ["name", "Venue name"], ["slug", "Slug"], ["address", "Address"],
            ["city", "City"], ["countryCode", "Country code"], ["timeZone", "Timezone"],
          ] as const).map(([key, label]) => (
            <div key={key}>
              <label htmlFor={`venue-${key}`} className="text-sm font-semibold text-text-primary">{label}</label>
              <input id={`venue-${key}`} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className={`${inputClass} mt-2`} />
            </div>
          ))}
        </div>
        <Button type="button" className="mt-4" onClick={() => void createVenue()}>Create venue</Button>
      </div>
    ) : null}
    {venues.length === 0 ? <EmptyState title="No venues yet" description={IS_DEMO ? "Demo venues will appear here." : "Create your first venue above, then design its layout."} /> : null}
    <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
      {venues.map((venue) => (
        <article key={venue.id} className="overflow-hidden rounded-card border border-border bg-surface">
          {venue.image ? (
            <div className="relative aspect-[16/9]"><Image src={venue.image.src} alt={venue.image.alt} fill sizes="(max-width:1024px) 100vw, 33vw" className="object-cover" /></div>
          ) : (
            <div aria-hidden="true" className="flex aspect-[16/9] items-center justify-center bg-surface-raised font-display text-4xl font-bold text-accent">{venue.name.charAt(0)}</div>
          )}
          <div className="p-5">
            <h2 className="font-display text-xl font-bold text-text-primary">{venue.name}</h2>
            <p className="mt-1 text-sm text-text-secondary">{venue.address} · {venue.city}{IS_DEMO ? " (fictional demo venue)" : ""}</p>
            <p className="mt-2 text-sm text-text-secondary">{venue.capacityLabel}</p>
            <div className="mt-4 flex flex-wrap gap-3">
              <ButtonLink href={routes.studioVenueEdit(venue.id)}>Open venue designer</ButtonLink>
              <ButtonLink href={routes.venue(venue.slug)} variant="secondary">Customer view</ButtonLink>
            </div>
          </div>
        </article>
      ))}
    </div>
    </div>
  );
}

export function VenueDesignerClient({ venueId }: { venueId: string }) {
  const [venue, setVenue] = useState<Venue | null>(null);
  const [history, setHistory] = useState<LayoutHistory | null>(null);
  const [selectedSection, setSelectedSection] = useState("section-standard");
  const [selectedSeat, setSelectedSeat] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [preview, setPreview] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const drag = useRef<{ startX: number; startY: number; panX: number; panY: number } | null>(null);

  useEffect(() => {
    let active = true;
    catalogService.listVenues().then(async (venues) => {
      if (!active) return;
      let found = venues.find((v) => v.id === venueId) ?? null;
      if (!found && !IS_DEMO) {
        // Org venues may not be in the public catalog yet (no published event).
        const orgs = await studioService.listOrganizations().catch(() => []);
        for (const org of orgs) {
          const orgVenues = await studioService.listOrgVenues(org.id).catch(() => []);
          found = orgVenues.find((v) => v.id === venueId) ?? null;
          if (found) break;
        }
      }
      if (!active) return;
      setVenue(found);
      setHistory(layoutHistoryInit(IS_DEMO ? (loadLayout(venueId) ?? canonicalLayout(venueId)) : canonicalLayout(venueId)));
    }).catch((err) => { if (active) setError(err instanceof Error ? err.message : "Could not load venue."); });
    return () => { active = false; };
  }, [venueId]);

  const layout = history?.present;
  const seats = useMemo(() => (layout ? layoutSeats(layout) : []), [layout]);
  const validation = useMemo(() => (layout ? validateLayout(layout) : []), [layout]);
  if (error) return <StudioError message={error} />;
  if (!venue || !history || !layout) return <StudioLoading />;

  const apply = (next: VenueLayout) => { setHistory((h) => (h ? layoutHistoryPush(h, next) : h)); setMessage(null); };
  const section = layout.sections.find((s) => s.id === selectedSection) ?? layout.sections[0];
  const sectionRows = layout.rows.filter((r) => r.sectionId === section?.id);
  const inputClass = "min-h-11 w-full rounded-button border border-border bg-background px-3 text-base text-text-primary";

  function addSection() {
    const n = layout!.sections.length + 1;
    const id = `section-${Date.now().toString(36)}`;
    apply({ ...layout!, sections: [...layout!.sections, { id, name: `Section ${n}`, ticketCategory: "Standard" }] });
    setSelectedSection(id);
  }
  function addRow() {
    const used = new Set(layout!.rows.map((r) => r.label));
    const label = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").find((l) => !used.has(l)) ?? `R${layout!.rows.length + 1}`;
    apply({ ...layout!, rows: [...layout!.rows, { id: `row-${label.toLowerCase()}-${Date.now().toString(36)}`, label, seatCount: 20, sectionId: section.id }] });
  }
  function updateSection(patch: Partial<VenueLayout["sections"][number]>) {
    apply({ ...layout!, sections: layout!.sections.map((s) => (s.id === section.id ? { ...s, ...patch } : s)) });
  }
  function updateRow(rowId: string, patch: Partial<VenueLayout["rows"][number]>) {
    apply({ ...layout!, rows: layout!.rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)) });
  }
  function toggleAccessible(seatId: string) {
    const has = layout!.accessibleSeatIds.includes(seatId);
    apply({
      ...layout!,
      accessibleSeatIds: has
        ? layout!.accessibleSeatIds.filter((id) => id !== seatId)
        : [...layout!.accessibleSeatIds, seatId],
    });
  }
  async function onSave(publish = false) {
    if (validation.length > 0) { setMessage("Fix validation errors before saving this layout version."); return; }
    if (IS_DEMO) {
      const saved: VenueLayout = { ...layout!, status: "DRAFT", versionLabel: `Draft saved ${new Date().toLocaleDateString("en-GB")}` };
      saveLayout(saved);
      setHistory((h) => (h ? { ...h, present: saved } : h));
      setMessage("Layout version saved on this device (demo). Published v1 in use by After Hours Live was not mutated.");
      return;
    }
    try {
      const sections = layout!.sections.map((section) => ({
        name: section.name,
        seats: seats
          .filter((seat) => seat.sectionId === section.id)
          .map((seat) => ({
            rowLabel: seat.rowLabel, seatLabel: String(seat.number),
            x: seat.x, y: seat.y, accessible: seat.accessible,
          })),
      }));
      const result = await studioService.saveLayoutDraft(venueId, sections, publish);
      setMessage(
        publish
          ? `Layout v${result.version} published (${result.state}). Published versions are immutable and can now be selected in the event wizard.`
          : `Layout draft v${result.version} saved on the server (${result.state}). Publish it to use it for an event.`,
      );
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not save layout.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-text-secondary">
          <Link href={routes.studioVenues} className="font-semibold text-accent underline">Venues</Link> › Venue designer · {layout.versionLabel} · {seats.length} seats
        </p>
        <span className="ml-auto flex flex-wrap gap-3">
          <Button type="button" variant="secondary" aria-pressed={preview} onClick={() => setPreview((p) => !p)}>
            <Eye aria-hidden="true" className="h-4 w-4" /> {preview ? "Back to editor" : "Preview customer view"}
          </Button>
          <Button type="button" onClick={() => void onSave(false)}>{IS_DEMO ? "Save layout version (demo)" : "Save layout draft"}</Button>
          {!IS_DEMO ? <Button type="button" variant="secondary" onClick={() => void onSave(true)}>Save &amp; publish layout</Button> : null}
        </span>
      </div>
      {message ? <div role="status" className="rounded-button border border-success/50 bg-success/10 px-4 py-3 text-sm font-medium text-success">{message}</div> : null}
      {validation.length > 0 ? (
        <div role="alert" className="rounded-button border border-error/60 bg-error/10 px-4 py-3 text-sm text-error">
          <p className="font-semibold">Layout validation</p>
          <ul className="mt-1 list-inside list-disc">{validation.map((v) => <li key={v}>{v}</li>)}</ul>
        </div>
      ) : <p className="text-sm font-medium text-success">Layout valid: unique seat labels, no overlaps, capacity {seats.length}.</p>}

      <div className="grid gap-6 xl:grid-cols-[240px_1fr_300px]">
        <aside className="rounded-card border border-border bg-surface p-4 xl:self-start" aria-label="Layout tree">
          <h2 className="font-display text-lg font-bold text-text-primary">Layout</h2>
          <p className="mt-2 text-sm font-semibold text-text-primary">{venue.name}</p>
          <ul className="mt-3 space-y-1">
            {layout.sections.map((s) => (
              <li key={s.id}>
                <button type="button" aria-pressed={s.id === section?.id} onClick={() => setSelectedSection(s.id)}
                  className={`flex min-h-11 w-full items-center justify-between rounded-button px-3 text-sm font-semibold ${s.id === section?.id ? "bg-primary text-white" : "text-text-primary hover:bg-surface-raised"}`}>
                  {s.name}
                  <span className="text-xs opacity-80">{layout.rows.filter((r) => r.sectionId === s.id).length} rows</span>
                </button>
                <ul className="ml-4 mt-1 space-y-0.5">
                  {layout.rows.filter((r) => r.sectionId === s.id).map((row) => (
                    <li key={row.id} className="px-2 py-1 text-xs text-text-secondary">Row {row.label} · {row.seatCount} seats</li>
                  ))}
                </ul>
              </li>
            ))}
            <li className="px-3 py-2 text-sm text-text-secondary">Stage</li>
          </ul>
          {!preview ? (
            <div className="mt-4 space-y-2">
              <Button type="button" variant="secondary" className="w-full" onClick={addSection}><Plus aria-hidden="true" className="h-4 w-4" /> Add section</Button>
              <Button type="button" variant="secondary" className="w-full" onClick={addRow}><Plus aria-hidden="true" className="h-4 w-4" /> Add row</Button>
            </div>
          ) : null}
        </aside>

        <div className="rounded-card border border-border bg-surface p-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-button bg-primary px-3 py-2 text-xs font-bold text-white">Selection tool</span>
            {!preview ? (
              <>
                <Button type="button" variant="secondary" disabled={history.past.length === 0} onClick={() => setHistory(layoutHistoryUndo(history))}>
                  <Undo2 aria-hidden="true" className="h-4 w-4" /> Undo
                </Button>
                <Button type="button" variant="secondary" disabled={history.future.length === 0} onClick={() => setHistory(layoutHistoryRedo(history))}>
                  <Redo2 aria-hidden="true" className="h-4 w-4" /> Redo
                </Button>
              </>
            ) : null}
            <span className="ml-auto flex items-center gap-1">
              <button type="button" aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(2)))} className="flex h-11 w-11 items-center justify-center rounded-button border border-border"><Minus aria-hidden="true" className="h-4 w-4" /></button>
              <span className="min-w-14 text-center text-sm font-semibold">{Math.round(zoom * 100)}%</span>
              <button type="button" aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(2, +(z + 0.2).toFixed(2)))} className="flex h-11 w-11 items-center justify-center rounded-button border border-border"><Plus aria-hidden="true" className="h-4 w-4" /></button>
              <Button type="button" variant="ghost" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}>Reset</Button>
            </span>
          </div>
          <div
            className="mt-4 overflow-hidden rounded-card bg-background p-4"
            onPointerDown={(e) => { if (zoom > 1) drag.current = { startX: e.clientX, startY: e.clientY, panX: pan.x, panY: pan.y }; }}
            onPointerMove={(e) => { if (drag.current) setPan({ x: drag.current.panX + e.clientX - drag.current.startX, y: drag.current.panY + e.clientY - drag.current.startY }); }}
            onPointerUp={() => { drag.current = null; }}
          >
            <div style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: "center top" }} className="transition-transform">
              <div aria-hidden="true" className="mx-auto mb-6 flex h-14 max-w-xl items-center justify-center rounded-b-[48px] bg-primary font-display text-lg font-bold tracking-[0.4em] text-white">STAGE</div>
              <div className="space-y-2 overflow-x-auto pb-2">
                {layout.rows.map((row) => (
                  <div key={row.id} className="flex min-w-[640px] items-center justify-center gap-1.5">
                    <span aria-hidden="true" className="w-6 text-center text-sm font-bold text-text-secondary">{row.label}</span>
                    {seats.filter((s) => s.rowLabel === row.label).map((seat) => {
                      const isVip = layout.sections.find((s) => s.id === seat.sectionId)?.ticketCategory === "VIP";
                      const selected = selectedSeat === seat.id;
                      return (
                        <span key={seat.id} className="contents">
                          {seat.number === 11 ? <span aria-hidden="true" className="w-6" /> : null}
                          <button
                            type="button"
                            disabled={preview}
                            aria-pressed={selected}
                            aria-label={`Seat ${seat.id}${seat.accessible ? ", accessible" : ""}${preview ? "" : ", select to inspect"}`}
                            onClick={() => setSelectedSeat(seat.id)}
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${isVip ? "bg-seat-vip" : "bg-seat-standard"} ${selected ? "ring-2 ring-white ring-offset-2 ring-offset-background" : ""} ${seat.accessible ? "outline outline-2 outline-accent" : ""}`}
                          >
                            {seat.number}
                          </button>
                        </span>
                      );
                    })}
                    <span aria-hidden="true" className="w-6 text-center text-sm font-bold text-text-secondary">{row.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
          <ul aria-label="Legend" className="mt-4 flex flex-wrap gap-4 text-xs text-text-secondary">
            <li className="flex items-center gap-2"><span aria-hidden="true" className="h-3 w-3 rounded-full bg-seat-vip" /> VIP</li>
            <li className="flex items-center gap-2"><span aria-hidden="true" className="h-3 w-3 rounded-full bg-seat-standard" /> Standard</li>
            <li className="flex items-center gap-2"><span aria-hidden="true" className="h-3 w-3 rounded-full outline outline-2 outline-accent" /> Accessible</li>
            <li>Centre aisle after seat 10 · canonical A–H × 20</li>
          </ul>
          {preview ? <p className="mt-3 text-sm text-text-secondary">Customer preview: seats are not selectable here. The live seat picker uses this same layout model.</p> : null}
        </div>

        <aside className="rounded-card border border-border bg-surface p-5 xl:self-start" aria-label="Section properties">
          <h2 className="font-display text-lg font-bold text-text-primary">Section properties</h2>
          {section ? (
            <div className="mt-4 space-y-4">
              <div>
                <label htmlFor="section-name" className="text-sm font-semibold text-text-primary">Section name</label>
                <input id="section-name" value={section.name} disabled={preview} onChange={(e) => updateSection({ name: e.target.value })} className={`${inputClass} mt-2`} />
              </div>
              <div>
                <label htmlFor="section-category" className="text-sm font-semibold text-text-primary">Ticket category</label>
                <select id="section-category" value={section.ticketCategory} disabled={preview} onChange={(e) => updateSection({ ticketCategory: e.target.value })} className={`${inputClass} mt-2`}>
                  <option>VIP</option><option>Standard</option><option>General admission</option><option>Premium</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-button bg-background p-3"><span className="text-text-secondary">Row count</span><span className="block font-display text-xl font-bold">{sectionRows.length}</span></div>
                <div className="rounded-button bg-background p-3"><span className="text-text-secondary">Seats</span><span className="block font-display text-xl font-bold">{seats.filter((s) => s.sectionId === section.id).length}</span></div>
              </div>
              {!preview ? (
                <>
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-text-primary">Rows in {section.name}</h3>
                    {sectionRows.map((row) => (
                      <div key={row.id} className="grid grid-cols-[64px_1fr_auto] items-end gap-2">
                        <label className="text-xs font-semibold text-text-secondary">Label
                          <input aria-label={`Row label for row ${row.label}`} value={row.label} maxLength={3}
                            onChange={(e) => updateRow(row.id, { label: e.target.value.toUpperCase() })} className={`${inputClass} mt-1`} />
                        </label>
                        <label className="text-xs font-semibold text-text-secondary">Seats per row
                          <input aria-label={`Seats in row ${row.label}`} type="number" min={1} max={60} value={row.seatCount}
                            onChange={(e) => updateRow(row.id, { seatCount: Number(e.target.value) })} className={`${inputClass} mt-1`} />
                        </label>
                        <button type="button" aria-label={`Remove row ${row.label}`}
                          onClick={() => apply({ ...layout, rows: layout.rows.filter((r) => r.id !== row.id) })}
                          className="flex h-11 w-11 items-center justify-center rounded-button border border-border text-error">×</button>
                      </div>
                    ))}
                  </div>
                  <Button type="button" variant="secondary" className="w-full" disabled={layout.sections.length <= 1}
                    onClick={() => {
                      const next = { ...layout, sections: layout.sections.filter((s) => s.id !== section.id), rows: layout.rows.filter((r) => r.sectionId !== section.id) };
                      apply(next);
                      setSelectedSection(next.sections[0].id);
                    }}>
                    Remove section
                  </Button>
                </>
              ) : null}
              <div className="border-t border-border pt-4">
                <h3 className="text-sm font-semibold text-text-primary">Seat inspector</h3>
                {selectedSeat ? (
                  <div className="mt-2 space-y-3 text-sm text-text-secondary">
                    <p>Selected seat <strong className="text-text-primary">{selectedSeat}</strong>
                      {layout.accessibleSeatIds.includes(selectedSeat) ? " · accessible" : ""}</p>
                    {!preview ? (
                      <Button type="button" variant="secondary" onClick={() => toggleAccessible(selectedSeat)}>
                        {layout.accessibleSeatIds.includes(selectedSeat) ? "Remove accessible flag" : "Mark accessible"}
                      </Button>
                    ) : null}
                  </div>
                ) : <p className="mt-2 text-sm text-text-secondary">Select a seat to inspect it{preview ? "" : " and toggle its accessibility flag"}.</p>}
                <p className="mt-3 text-xs text-text-secondary">Accessible seats: {layout.accessibleSeatIds.join(", ") || "none"}</p>
              </div>
            </div>
          ) : <EmptyState title="No section selected" description="Add a section to begin." />}
        </aside>
      </div>
    </div>
  );
}
