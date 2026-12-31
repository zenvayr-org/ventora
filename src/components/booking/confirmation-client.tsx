"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarPlus, Check, Ticket } from "lucide-react";
import type { InventorySnapshot, Order } from "@/services/contracts";
import { IS_DEMO, bookingService } from "@/services";
import { formatMoney } from "@/lib/format";
import { routes } from "@/lib/routes";
import {
  BookingErrorBox,
  BookingLoading,
  BookingStepper,
  ModeBadge,
  OccurrenceSummary,
  QuoteLines,
} from "@/components/booking/booking-shared";

function calendarHref(snapshot: InventorySnapshot, order: Order): string {
  const { occurrence, event } = snapshot;
  const stamp = (iso: string) => iso.replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const ics = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//VENTORA Demo//EN",
    "BEGIN:VEVENT",
    `UID:${order.id}@ventora.example.com`,
    `DTSTAMP:${stamp(order.createdAt)}`,
    `DTSTART:${stamp(occurrence.startsAtUtc)}`,
    `DTEND:${stamp(occurrence.endsAtUtc)}`,
    `SUMMARY:${event.title}${IS_DEMO ? " (VENTORA demo — not valid for entry)" : " (VENTORA test booking)"}`,
    `LOCATION:${occurrence.venue.name}\\, ${occurrence.venue.city}${IS_DEMO ? " (fictional demo venue)" : ""}`,
    `DESCRIPTION:Test booking ${order.bookingReference}. ${IS_DEMO ? "Simulated demo — no real ticket." : "Test-mode payment; ticket QR is in your account."}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
}

const statusCopy: Record<string, { heading: string; body: string }> = IS_DEMO
  ? {
      PAID: {
        heading: "You're going! (simulated)",
        body: "Test booking — simulated. This demo order was not paid, no real tickets were issued and no email was sent.",
      },
      PAYMENT_PENDING: {
        heading: "Payment pending (simulated)",
        body: "The simulated provider has not confirmed yet. In production this waits for a verified webhook; do not treat it as paid.",
      },
      FAILED: {
        heading: "Payment failed (simulated)",
        body: "No charge was made and no tickets were issued. Start again from the event page if the demo hold has expired.",
      },
      EXPIRED: {
        heading: "Order expired (simulated)",
        body: "The demo hold expired before payment completed, so no tickets were issued.",
      },
    }
  : {
      PAID: {
        heading: "You're going!",
        body: "Test booking — paid through the isolated payment test double (no real charge). Your signed ticket QR codes are in your account; email is local capture until a real provider is configured.",
      },
      PAYMENT_PENDING: {
        heading: "Payment pending",
        body: "The provider has not confirmed yet. The order becomes paid only after the backend verifies the payment webhook — refresh the status below.",
      },
      FAILED: {
        heading: "Payment failed",
        body: "No charge was made and no tickets were issued. Start again from the event page if the hold has expired.",
      },
      EXPIRED: {
        heading: "Order expired",
        body: "The hold expired before payment completed, so no tickets were issued.",
      },
    };

export function ConfirmationClient({ orderId }: { orderId: string }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [snapshot, setSnapshot] = useState<InventorySnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      try {
        const loaded = await bookingService.getOrder(orderId);
        setOrder(loaded);
        setSnapshot(await bookingService.getOccurrenceSummary(loaded.occurrenceId));
      } catch (err) {
        setError(err instanceof Error ? err.message : IS_DEMO ? "Could not load this demo order." : "Could not load this order.");
      }
    })();
  }, [orderId]);

  if (!order && !error) {
    return (
      <section className="mx-auto w-full max-w-[1440px] px-4 py-10 sm:px-6 lg:px-8">
        <BookingLoading label="Loading confirmation…" />
      </section>
    );
  }

  const copy = order ? (statusCopy[order.status] ?? statusCopy.PAYMENT_PENDING) : null;

  return (
    <section className="mx-auto w-full max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex justify-center">
        <BookingStepper current={2} />
      </div>
      {error ? (
        <div className="mx-auto mt-8 max-w-2xl space-y-4">
          <BookingErrorBox message={error} />
          <Link
            href={routes.events()}
            className="inline-flex min-h-11 items-center rounded-button border border-border px-4 text-sm font-semibold text-text-primary hover:bg-surface-raised"
          >
            {IS_DEMO ? "Discover demo events" : "Discover events"}
          </Link>
        </div>
      ) : null}

      {order && snapshot && copy ? (
        <article className="mx-auto mt-8 max-w-3xl rounded-card border border-border bg-surface p-6 sm:p-10">
          <div className="text-center">
            <span
              aria-hidden="true"
              className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full ${
                order.status === "PAID" ? "bg-success text-black" : "bg-warning text-black"
              }`}
            >
              <Check className="h-8 w-8" />
            </span>
            <h1 className="mt-5 font-display text-4xl font-bold tracking-tight text-text-primary">
              {copy.heading}
            </h1>
            <p className="mx-auto mt-3 max-w-xl text-text-secondary">{copy.body}</p>
            <div className="mt-4 flex justify-center">
              <ModeBadge />
            </div>
          </div>

          <div className="mt-8 border-t border-border pt-6">
            <OccurrenceSummary snapshot={snapshot} />
          </div>
          <div className="mt-6">
            <QuoteLines items={order.items} quote={order.quote} />
          </div>
          <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3 border-t border-border pt-5 text-sm">
            <div>
              <dt className="text-text-secondary">Booking reference</dt>
              <dd className="font-display text-lg font-bold text-text-primary">
                {order.bookingReference}
              </dd>
            </div>
            <div>
              <dt className="text-text-secondary">Status</dt>
              <dd className="font-semibold text-accent">
                {order.status.replaceAll("_", " ")} · Test booking
              </dd>
            </div>
            <div>
              <dt className="text-text-secondary">{IS_DEMO ? "Total (simulated)" : "Total (test mode)"}</dt>
              <dd className="font-display text-lg font-bold text-text-primary">
                {formatMoney({
                  amountMinor: order.quote.totalMinor,
                  currency: order.quote.currency,
                })}
              </dd>
            </div>
          </dl>

          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            <Link
              href={routes.tickets}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-button bg-primary px-5 font-semibold text-white hover:bg-primary-hover"
            >
              <Ticket aria-hidden="true" className="h-5 w-5" />
              View my tickets
            </Link>
            <a
              href={calendarHref(snapshot, order)}
              download={IS_DEMO ? "ventora-demo-event.ics" : "ventora-event.ics"}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-button border border-border px-5 font-semibold text-text-primary hover:bg-surface-raised"
            >
              <CalendarPlus aria-hidden="true" className="h-5 w-5" />
              Add to calendar (.ics)
            </a>
          </div>
          {order.status === "PAYMENT_PENDING" && !IS_DEMO ? (
            <div className="mt-6 text-center">
              <button type="button"
                onClick={() => void bookingService.getOrder(order.id).then(setOrder).catch(() => {})}
                className="min-h-11 rounded-button border border-border px-5 text-sm font-semibold text-text-primary hover:bg-surface-raised">
                Refresh payment status
              </button>
            </div>
          ) : null}
          <p className="mt-6 text-center text-sm text-text-secondary">
            {IS_DEMO
              ? "No confirmation email was sent — email delivery does not exist in this demo. Keep this page or the calendar file as your demo record."
              : "No real confirmation email was sent — mail is local capture until a genuine provider is configured. Your tickets live in your account."}
          </p>
        </article>
      ) : null}
    </section>
  );
}
