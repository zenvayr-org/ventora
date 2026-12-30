"use client";

import { useState } from "react";
import Link from "next/link";
import type { ResolvedOccurrence } from "@/services/contracts";
import { formatEventDate, formatEventTime, formatMoney } from "@/lib/format";
import { routes } from "@/lib/routes";

const availabilityLabel: Record<string, string> = {
  available: "Tickets available (demo)",
  low: "Selling fast (demo)",
  "sold-out": "Sold out (demo)",
  "not-on-sale": "Not on sale yet (demo)",
};

/**
 * Occurrence + ticket-type selection. Reserved occurrences link to the seat
 * picker; general-admission occurrences link to the quantity path (same
 * booking route, which renders quantity selection when there is no layout).
 */
export function TicketSelector({ occurrences }: { occurrences: ResolvedOccurrence[] }) {
  const sorted = [...occurrences].sort((a, b) => a.startsAtUtc.localeCompare(b.startsAtUtc));
  const [occurrenceId, setOccurrenceId] = useState(sorted[0]?.id ?? "");
  const occurrence = sorted.find((o) => o.id === occurrenceId) ?? sorted[0];
  const [tierId, setTierId] = useState(occurrence?.ticketTypes[0]?.id ?? "");
  if (!occurrence) return null;
  const tier = occurrence.ticketTypes.find((t) => t.id === tierId) ?? occurrence.ticketTypes[0];
  const reserved = tier?.kind === "RESERVED";
  const bookable = occurrence.salesStatus === "ON_SALE" && occurrence.availability !== "sold-out";

  function chooseOccurrence(id: string) {
    setOccurrenceId(id);
    const next = sorted.find((o) => o.id === id);
    if (next) setTierId(next.ticketTypes[0]?.id ?? "");
  }

  return (
    <section
      aria-labelledby="select-tickets-heading"
      className="rounded-card border border-border bg-surface p-6"
    >
      <h2 id="select-tickets-heading" className="font-display text-2xl font-bold text-text-primary">
        Select tickets
      </h2>

      {sorted.length > 1 ? (
        <fieldset className="mt-5">
          <legend className="text-sm font-semibold text-text-primary">Date</legend>
          <div className="mt-2 space-y-2">
            {sorted.map((option) => (
              <label
                key={option.id}
                className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-button border px-4 py-2 text-sm ${
                  option.id === occurrence.id
                    ? "border-primary bg-primary/10 text-text-primary"
                    : "border-border text-text-secondary hover:bg-surface-raised"
                }`}
              >
                <input
                  type="radio"
                  name="occurrence"
                  value={option.id}
                  checked={option.id === occurrence.id}
                  onChange={() => chooseOccurrence(option.id)}
                  className="h-5 w-5 accent-[#8055ff]"
                />
                <span>
                  {formatEventDate(option.startsAtUtc, option.timeZone)} ·{" "}
                  {formatEventTime(option.startsAtUtc, option.timeZone)} ({option.timeZone})
                  <span className="block text-xs">{availabilityLabel[option.availability]}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : (
        <p className="mt-3 text-sm text-text-secondary">
          {formatEventDate(occurrence.startsAtUtc, occurrence.timeZone)} ·{" "}
          {formatEventTime(occurrence.startsAtUtc, occurrence.timeZone)} ({occurrence.timeZone})
        </p>
      )}

      <fieldset className="mt-5">
        <legend className="text-sm font-semibold text-text-primary">Ticket type</legend>
        <div className="mt-2 space-y-2">
          {occurrence.ticketTypes.map((option) => (
            <label
              key={option.id}
              className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-button border px-4 py-3 ${
                option.id === tier?.id
                  ? "border-primary bg-primary/10"
                  : "border-border hover:bg-surface-raised"
              }`}
            >
              <input
                type="radio"
                name="ticket-type"
                value={option.id}
                checked={option.id === tier?.id}
                onChange={() => setTierId(option.id)}
                className="h-5 w-5 accent-[#8055ff]"
              />
              <span className="flex-1">
                <span className="block font-display font-bold text-text-primary">{option.name}</span>
                <span className="block text-xs text-text-secondary">
                  {option.kind === "RESERVED" ? "Reserved seating" : "General admission"}
                </span>
              </span>
              <span className="font-display text-lg font-bold text-text-primary">
                {formatMoney(option.unitPrice)}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <p aria-live="polite" className="mt-4 text-sm text-text-secondary">
        {availabilityLabel[occurrence.availability]} · Demo checkout — no real tickets are sold.
      </p>

      {bookable && tier ? (
        <Link
          href={`${routes.seats(occurrence.id)}?tier=${encodeURIComponent(tier.id)}`}
          className="mt-4 flex min-h-12 items-center justify-center rounded-button bg-primary px-5 text-base font-semibold text-white transition-colors hover:bg-primary-hover"
        >
          {reserved ? "Choose seats" : "Choose tickets"}
        </Link>
      ) : (
        <button
          type="button"
          disabled
          className="mt-4 flex min-h-12 w-full cursor-not-allowed items-center justify-center rounded-button bg-surface-raised px-5 text-base font-semibold text-text-secondary"
        >
          {occurrence.salesStatus === "CANCELLED" ? "Event cancelled (demo)" : "Not bookable in demo"}
        </button>
      )}
      <p className="mt-3 text-center text-xs text-text-secondary">
        {reserved
          ? "Select your preferred seats on the venue map. Nothing is reserved until you confirm a demo hold."
          : "General admission — choose quantities on the next step. Nothing is reserved until you confirm a demo hold."}
      </p>
    </section>
  );
}
