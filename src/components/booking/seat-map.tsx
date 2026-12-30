"use client";

import { useRef, useState } from "react";
import { List, Map as MapIcon, Minus, Plus, RotateCcw } from "lucide-react";
import type { Seat, TicketType } from "@/services/contracts";
import { AISLE_AFTER, SEAT_ROWS, seatLabel } from "@/lib/booking";
import { formatMoney } from "@/lib/format";

interface Props {
  seats: Seat[];
  ticketTypes: TicketType[];
  selectedIds: Set<string>;
  onToggle: (seat: Seat) => void;
}

const stateText: Record<Seat["state"], string> = {
  AVAILABLE: "available",
  HELD: "held by another demo buyer",
  HELD_BY_YOU: "held by you",
  SOLD: "sold",
  BLOCKED: "blocked",
};

function seatClasses(seat: Seat, selected: boolean, isVip: boolean): string {
  if (selected) return "bg-seat-selected text-black";
  if (seat.state !== "AVAILABLE") return "cursor-not-allowed bg-seat-unavailable/60 text-white/70";
  return isVip
    ? "bg-seat-vip text-white hover:brightness-125"
    : "bg-seat-standard text-white hover:brightness-125";
}

/**
 * Interactive seat map: rows A–H × 20, aisle after seat 10, zoom/pan/reset,
 * legend, keyboard-operable seat buttons and an accessible list alternative.
 * Selection here is NOT a reservation — only a confirmed demo hold is.
 */
export function SeatMap({ seats, ticketTypes, selectedIds, onToggle }: Props) {
  const [zoom, setZoom] = useState(1);
  const [view, setView] = useState<"map" | "list">("map");
  const scrollRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ x: number; y: number; left: number; top: number } | null>(null);

  const tierById = new Map(ticketTypes.map((t) => [t.id, t]));
  const vipTier = [...ticketTypes]
    .filter((t) => t.kind === "RESERVED")
    .sort((a, b) => b.unitPrice.amountMinor - a.unitPrice.amountMinor)[0];
  const standardTier = [...ticketTypes]
    .filter((t) => t.kind === "RESERVED")
    .sort((a, b) => a.unitPrice.amountMinor - b.unitPrice.amountMinor)[0];

  function resetView() {
    setZoom(1);
    scrollRef.current?.scrollTo({ left: 0, top: 0 });
  }

  const legend = (
    <ul aria-label="Seat legend" className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-text-secondary">
      {vipTier ? (
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="h-4 w-4 rounded-full bg-seat-vip" />
          {vipTier.name} {formatMoney(vipTier.unitPrice)}
        </li>
      ) : null}
      {standardTier && standardTier.id !== vipTier?.id ? (
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="h-4 w-4 rounded-full bg-seat-standard" />
          {standardTier.name} {formatMoney(standardTier.unitPrice)}
        </li>
      ) : null}
      <li className="flex items-center gap-2">
        <span aria-hidden="true" className="h-4 w-4 rounded-full bg-seat-unavailable" />
        Unavailable
      </li>
      <li className="flex items-center gap-2">
        <span aria-hidden="true" className="h-4 w-4 rounded-full bg-seat-selected" />
        Selected
      </li>
    </ul>
  );

  return (
    <section aria-labelledby="seat-map-heading" className="rounded-card border border-border bg-surface p-4 sm:p-6">
      <h2 id="seat-map-heading" className="sr-only">
        Seat map
      </h2>
      <div className="flex flex-wrap items-center justify-between gap-3">
        {legend}
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-pressed={view === "list"}
            onClick={() => setView(view === "map" ? "list" : "map")}
            className="inline-flex min-h-11 items-center gap-2 rounded-button border border-border px-3 text-sm font-semibold text-text-primary hover:bg-surface-raised"
          >
            {view === "map" ? (
              <><List aria-hidden="true" className="h-4 w-4" /> List view</>
            ) : (
              <><MapIcon aria-hidden="true" className="h-4 w-4" /> Map view</>
            )}
          </button>
          {view === "map" ? (
            <>
              <button
                type="button"
                aria-label="Zoom out seat map"
                onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(2)))}
                className="flex h-11 w-11 items-center justify-center rounded-button border border-border text-text-primary hover:bg-surface-raised"
              >
                <Minus aria-hidden="true" className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Zoom in seat map"
                onClick={() => setZoom((z) => Math.min(1.8, +(z + 0.2).toFixed(2)))}
                className="flex h-11 w-11 items-center justify-center rounded-button border border-border text-text-primary hover:bg-surface-raised"
              >
                <Plus aria-hidden="true" className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={resetView}
                className="inline-flex min-h-11 items-center gap-2 rounded-button border border-border px-3 text-sm font-semibold text-text-primary hover:bg-surface-raised"
              >
                <RotateCcw aria-hidden="true" className="h-4 w-4" /> Reset
              </button>
            </>
          ) : null}
        </div>
      </div>

      {view === "map" ? (
        <div
          ref={scrollRef}
          className="mt-5 overflow-auto rounded-button bg-background/60 p-4"
          aria-label="Scrollable seat map. Drag to pan when zoomed."
          onPointerDown={(event) => {
            const el = scrollRef.current;
            if (!el || zoom <= 1) return;
            dragRef.current = { x: event.clientX, y: event.clientY, left: el.scrollLeft, top: el.scrollTop };
          }}
          onPointerMove={(event) => {
            const el = scrollRef.current;
            const drag = dragRef.current;
            if (!el || !drag) return;
            el.scrollLeft = drag.left - (event.clientX - drag.x);
            el.scrollTop = drag.top - (event.clientY - drag.y);
          }}
          onPointerUp={() => (dragRef.current = null)}
          onPointerLeave={() => (dragRef.current = null)}
        >
          <div
            style={{ transform: `scale(${zoom})`, transformOrigin: "top left", width: `${100 / zoom}%` }}
            className="min-w-[640px]"
          >
            <div
              aria-hidden="true"
              className="mx-auto mb-6 flex h-12 w-3/4 items-center justify-center rounded-t-[100%] bg-primary/70 font-display text-sm font-bold tracking-[0.4em] text-white"
            >
              STAGE
            </div>
            <div className="space-y-2">
              {SEAT_ROWS.map((row) => (
                <div key={row} className="flex items-center justify-center gap-1.5">
                  <span aria-hidden="true" className="w-5 text-center text-sm font-bold text-text-secondary">
                    {row}
                  </span>
                  {seats
                    .filter((seat) => seat.rowLabel === row)
                    .map((seat) => {
                      const tier = tierById.get(seat.ticketTypeId);
                      const selected = selectedIds.has(seat.id);
                      const available = seat.state === "AVAILABLE";
                      return (
                        <span key={seat.id} className="contents">
                          {Number(seat.seatLabel) === AISLE_AFTER + 1 ? (
                            <span aria-hidden="true" className="w-6 shrink-0" />
                          ) : null}
                          <button
                            type="button"
                            disabled={!available && !selected}
                            aria-pressed={selected}
                            aria-label={`${seatLabel(seat)}, ${tier?.name ?? "ticket"}, ${tier ? formatMoney(tier.unitPrice) : ""}, ${selected ? "selected" : stateText[seat.state]}${seat.accessible ? ", aisle/accessible position" : ""}`}
                            onClick={() => onToggle(seat)}
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition ${seatClasses(seat, selected, seat.ticketTypeId === vipTier?.id)}`}
                          >
                            {seat.seatLabel}
                          </button>
                        </span>
                      );
                    })}
                  <span aria-hidden="true" className="w-5 text-center text-sm font-bold text-text-secondary">
                    {row}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-5 space-y-5">
          <p className="text-sm text-text-secondary">
            Accessible list alternative: choose available seats by row. Prices and states match the map.
          </p>
          {SEAT_ROWS.map((row) => {
            const rowSeats = seats.filter((seat) => seat.rowLabel === row);
            const tier = tierById.get(rowSeats[0]?.ticketTypeId ?? "");
            return (
              <fieldset key={row}>
                <legend className="font-display text-sm font-bold text-text-primary">
                  Row {row} — {tier?.name} {tier ? formatMoney(tier.unitPrice) : ""}
                </legend>
                <div className="mt-2 flex flex-wrap gap-2">
                  {rowSeats.map((seat) => {
                    const selected = selectedIds.has(seat.id);
                    const available = seat.state === "AVAILABLE";
                    return (
                      <label
                        key={seat.id}
                        className={`inline-flex min-h-11 items-center gap-2 rounded-button border px-3 text-sm ${
                          available || selected
                            ? "cursor-pointer border-border text-text-primary hover:bg-surface-raised"
                            : "cursor-not-allowed border-border/50 text-text-secondary opacity-60"
                        } ${selected ? "border-seat-selected bg-seat-selected/10" : ""}`}
                      >
                        <input
                          type="checkbox"
                          checked={selected}
                          disabled={!available && !selected}
                          onChange={() => onToggle(seat)}
                          aria-label={`${seatLabel(seat)}, ${tier?.name ?? "ticket"}, ${selected ? "selected" : stateText[seat.state]}`}
                          className="h-5 w-5 accent-[#3fe2c5]"
                        />
                        Seat {seat.seatLabel}
                        {!available && !selected ? (
                          <span className="text-xs">({stateText[seat.state]})</span>
                        ) : null}
                      </label>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}
        </div>
      )}
      <p className="mt-4 text-xs text-text-secondary">
        Demo inventory: grey seats are sold, held or blocked in this simulation. Selecting a seat
        does not reserve it — only confirming a demo hold starts the 8-minute countdown.
      </p>
    </section>
  );
}
