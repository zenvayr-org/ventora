"use client";

import { Check } from "lucide-react";
import type { InventorySnapshot, LineItem, Quote } from "@/services/contracts";
import { formatEventDate, formatEventTime, formatMoney } from "@/lib/format";
import { DemoBadge } from "@/components/ui/badge";
import { IS_DEMO } from "@/services";

const STEPS = ["Seats", "Checkout", "Confirmation"] as const;

export function BookingStepper({ current }: { current: 0 | 1 | 2 }) {
  return (
    <ol aria-label="Booking progress" className="flex items-center gap-2 sm:gap-3">
      {STEPS.map((label, index) => (
        <li key={label} className="flex items-center gap-2 sm:gap-3">
          <span
            aria-current={index === current ? "step" : undefined}
            className={`flex items-center gap-2 text-sm font-semibold ${
              index === current ? "text-text-primary" : "text-text-secondary"
            }`}
          >
            <span
              aria-hidden="true"
              className={`flex h-7 w-7 items-center justify-center rounded-full text-xs ${
                index < current
                  ? "bg-primary text-white"
                  : index === current
                    ? "bg-primary text-white"
                    : "border border-border text-text-secondary"
              }`}
            >
              {index < current ? <Check className="h-4 w-4" /> : index + 1}
            </span>
            {label}
          </span>
          {index < STEPS.length - 1 ? (
            <span aria-hidden="true" className="h-px w-6 bg-border sm:w-12" />
          ) : null}
        </li>
      ))}
    </ol>
  );
}

export function ModeBadge() {
  // API mode: no badge on booking pages; checkout keeps its test-payment label.
  return IS_DEMO ? (
    <DemoBadge label="Demo mode — simulated booking, no real tickets" />
  ) : null;
}

export function OccurrenceSummary({ snapshot }: { snapshot: InventorySnapshot }) {
  const { occurrence, event } = snapshot;
  return (
    <div>
      <h2 className="font-display text-xl font-bold text-text-primary">{event.title}</h2>
      <p className="mt-1 text-sm text-text-secondary">
        {formatEventDate(occurrence.startsAtUtc, occurrence.timeZone)} ·{" "}
        {formatEventTime(occurrence.startsAtUtc, occurrence.timeZone)} ({occurrence.timeZone})
        <br />
        {occurrence.venue.name}, {occurrence.venue.city}
      </p>
    </div>
  );
}

export function QuoteLines({ items, quote }: { items: LineItem[]; quote: Quote }) {
  const money = (amountMinor: number) =>
    formatMoney({ amountMinor, currency: quote.currency });
  return (
    <div>
      <ul className="space-y-2 text-sm">
        {items.map((item, index) => (
          <li key={`${item.seatId ?? item.ticketTypeId}-${index}`} className="flex justify-between gap-3">
            <span className="text-text-secondary">
              {item.label}
              {item.quantity > 1 ? ` × ${item.quantity}` : ""}
            </span>
            <span className="font-semibold text-text-primary">
              {money(item.unitPriceMinor * item.quantity)}
            </span>
          </li>
        ))}
      </ul>
      <dl className="mt-4 space-y-1.5 border-t border-border pt-4 text-sm">
        <div className="flex justify-between">
          <dt className="text-text-secondary">Ticket subtotal</dt>
          <dd className="text-text-primary">{money(quote.subtotalMinor)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-text-secondary">{IS_DEMO ? "Service fee (demo)" : "Service fee"}</dt>
          <dd className="text-text-primary">{money(quote.feeMinor)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-text-secondary">{IS_DEMO ? "Tax (demo)" : "Tax"}</dt>
          <dd className="text-text-primary">{money(quote.taxMinor)}</dd>
        </div>
        {quote.discountMinor > 0 ? (
          <div className="flex justify-between">
            <dt className="text-text-secondary">Discount</dt>
            <dd className="text-success">−{money(quote.discountMinor)}</dd>
          </div>
        ) : null}
        <div className="flex justify-between border-t border-border pt-3">
          <dt className="font-display text-base font-bold text-text-primary">Total</dt>
          <dd className="font-display text-xl font-bold text-text-primary">
            {money(quote.totalMinor)}
          </dd>
        </div>
      </dl>
    </div>
  );
}

export function BookingErrorBox({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="rounded-button border border-error/60 bg-error/10 px-4 py-3 text-sm font-medium text-error"
    >
      {message}
    </div>
  );
}

export function BookingLoading({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="space-y-4">
      <div className="h-10 w-72 animate-pulse rounded-button bg-surface-raised" />
      <div className="h-80 animate-pulse rounded-card border border-border bg-surface" />
      <p className="sr-only">{label}</p>
    </div>
  );
}
