"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Minus, Plus, X } from "lucide-react";
import {
  BookingError,
  type Hold,
  type InventorySnapshot,
  type Seat,
} from "@/services/contracts";
import { IS_DEMO, bookingService, identityService } from "@/services";
import {
  MAX_TICKETS_PER_ORDER,
  lineItemsForQuantities,
  lineItemsForSeats,
  quoteFor,
} from "@/lib/booking";
import { formatMoney } from "@/lib/format";
import { routes } from "@/lib/routes";
import { SeatMap } from "@/components/booking/seat-map";
import {
  BookingErrorBox,
  BookingLoading,
  BookingStepper,
  ModeBadge,
  OccurrenceSummary,
  QuoteLines,
} from "@/components/booking/booking-shared";

export function SeatsClient({ occurrenceId }: { occurrenceId: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const preferredTier = searchParams.get("tier");
  const [snapshot, setSnapshot] = useState<InventorySnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [activeHold, setActiveHold] = useState<Hold | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [signedIn, setSignedIn] = useState<boolean | null>(IS_DEMO ? true : null);
  const idempotencyKey = useRef("");

  const load = useCallback(async () => {
    setError(null);
    try {
      const [inventory, hold] = await Promise.all([
        bookingService.getInventory(occurrenceId),
        bookingService.findActiveHold(occurrenceId).catch(() => null),
      ]);
      setSnapshot(inventory);
      setActiveHold(hold);
      // Preselect one GA ticket of the preferred tier for a sensible start.
      if (inventory.seats.length === 0 && preferredTier) {
        setQuantities((current) =>
          Object.keys(current).length > 0 ? current : { [preferredTier]: 1 },
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : IS_DEMO ? "Could not load demo inventory." : "Could not load inventory from the API.");
    }
  }, [occurrenceId, preferredTier]);

  useEffect(() => {
    if (IS_DEMO) return;
    let cancelled = false;
    identityService.me()
      .then((profile) => { if (!cancelled) setSignedIn(Boolean(profile)); })
      .catch(() => { if (!cancelled) setSignedIn(false); });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      bookingService.getInventory(occurrenceId),
      bookingService.findActiveHold(occurrenceId).catch(() => null),
    ])
      .then(([inventory, hold]) => {
        if (!active) return;
        setSnapshot(inventory);
        setActiveHold(hold);
        try {
          const saved = sessionStorage.getItem(`ventora-selection-${occurrenceId}`);
          if (saved) {
            const parsed = JSON.parse(saved) as { seatIds?: string[]; quantities?: Record<string, number> };
            if (parsed.seatIds?.length) setSelectedIds(new Set(parsed.seatIds));
            if (parsed.quantities && Object.keys(parsed.quantities).length) setQuantities(parsed.quantities);
            sessionStorage.removeItem(`ventora-selection-${occurrenceId}`);
          }
        } catch { /* selection restore is best-effort */ }
        if (inventory.seats.length === 0 && preferredTier) {
          setQuantities((current) =>
            Object.keys(current).length > 0 ? current : { [preferredTier]: 1 },
          );
        }
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : IS_DEMO ? "Could not load demo inventory." : "Could not load inventory from the API.");
        }
      });
    return () => {
      active = false;
    };
  }, [occurrenceId, preferredTier]);

  // API mode: live inventory over WebSocket; any delta refetches the REST
  // snapshot (server remains authoritative). Reconnects with backoff.
  useEffect(() => {
    if (IS_DEMO) return;
    let closed = false;
    let socket: WebSocket | null = null;
    let retry = 0;
    let timer: number | undefined;
    const connect = () => {
      const base = process.env.NEXT_PUBLIC_VENTORA_WS_URL ?? "ws://localhost:8000";
      socket = new WebSocket(`${base}/api/v1/ws/occurrences/${occurrenceId}/inventory`);
      socket.onmessage = () => {
        retry = 0;
        bookingService.getInventory(occurrenceId).then(setSnapshot).catch(() => {});
      };
      socket.onclose = () => {
        if (closed) return;
        retry = Math.min(retry + 1, 5);
        timer = window.setTimeout(connect, 1000 * 2 ** retry);
      };
      socket.onerror = () => socket?.close();
    };
    connect();
    return () => {
      closed = true;
      if (timer) window.clearTimeout(timer);
      socket?.close();
    };
  }, [occurrenceId]);

  const reserved = (snapshot?.seats.length ?? 0) > 0;
  const selectedSeats = useMemo(
    () => (snapshot?.seats ?? []).filter((seat) => selectedIds.has(seat.id)),
    [snapshot, selectedIds],
  );
  const items = useMemo(() => {
    if (!snapshot) return [];
    return reserved
      ? lineItemsForSeats(selectedSeats, snapshot.occurrence.ticketTypes)
      : lineItemsForQuantities(quantities, snapshot.occurrence.ticketTypes);
  }, [snapshot, reserved, selectedSeats, quantities]);
  const quote = snapshot ? quoteFor(items, snapshot.occurrence.currency) : null;
  const ticketCount = items.reduce((sum, item) => sum + item.quantity, 0);

  function toggleSeat(seat: Seat) {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(seat.id)) {
        next.delete(seat.id);
        setAnnouncement(`Removed Row ${seat.rowLabel} Seat ${seat.seatLabel}.`);
      } else if (next.size >= MAX_TICKETS_PER_ORDER) {
        setAnnouncement(`Orders are limited to ${MAX_TICKETS_PER_ORDER} tickets.`);
        return current;
      } else {
        next.add(seat.id);
        setAnnouncement(`Selected Row ${seat.rowLabel} Seat ${seat.seatLabel}.`);
      }
      return next;
    });
  }

  function changeQuantity(tierId: string, delta: number, remaining: number) {
    setQuantities((current) => {
      const total = Object.values(current).reduce((sum, q) => sum + q, 0);
      const nextValue = (current[tierId] ?? 0) + delta;
      if (nextValue < 0) return current;
      if (delta > 0 && total >= MAX_TICKETS_PER_ORDER) {
        setAnnouncement(`Orders are limited to ${MAX_TICKETS_PER_ORDER} tickets.`);
        return current;
      }
      if (nextValue > remaining) {
        setAnnouncement("No more tickets remain for that type.");
        return current;
      }
      return { ...current, [tierId]: nextValue };
    });
  }

  function redirectToSignIn() {
    try {
      sessionStorage.setItem(
        `ventora-selection-${occurrenceId}`,
        JSON.stringify({ seatIds: [...selectedIds], quantities }),
      );
    } catch { /* best-effort */ }
    const query = searchParams.toString();
    const next = `${pathname}${query ? `?${query}` : ""}`;
    router.push(`${routes.signIn}?next=${encodeURIComponent(next)}`);
  }

  async function reserve() {
    if (!snapshot || ticketCount === 0 || submitting) return;
    if (!IS_DEMO && signedIn === false) {
      redirectToSignIn();
      return;
    }
    setSubmitting(true);
    setError(null);
    if (!idempotencyKey.current) {
      idempotencyKey.current = `hold-${occurrenceId}-${Math.random().toString(36).slice(2, 10)}`;
    }
    try {
      const hold = await bookingService.createHold(
        occurrenceId,
        reserved ? { seatIds: [...selectedIds] } : { quantities },
        idempotencyKey.current,
      );
      router.push(routes.checkout(hold.id));
    } catch (err) {
      if (
        !IS_DEMO &&
        ((err instanceof BookingError && err.code === "UNAUTHORIZED") ||
          (err instanceof Error && /authentication required/i.test(err.message)))
      ) {
        setSubmitting(false);
        redirectToSignIn();
        return;
      }
      if (err instanceof BookingError && err.code === "CONFLICT") {
        setError(err.message);
        setSelectedIds(new Set());
        await load();
      } else {
        setError(err instanceof Error ? err.message : IS_DEMO ? "Could not create the demo hold." : "Could not create the hold.");
      }
      setSubmitting(false);
    }
  }

  async function releaseActiveHold() {
    if (!activeHold) return;
    await bookingService.releaseHold(activeHold.id).catch(() => null);
    setActiveHold(null);
    await load();
  }

  if (!snapshot && !error) {
    return (
      <section className="mx-auto w-full max-w-[1440px] px-4 py-10 sm:px-6 lg:px-8">
        <BookingLoading label="Loading seat map…" />
      </section>
    );
  }

  return (
    <section className="mx-auto w-full max-w-[1440px] px-4 py-8 pb-32 sm:px-6 md:pb-10 lg:px-8">
      <BookingStepper current={0} />
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <h1 className="font-display text-4xl font-bold tracking-tight text-text-primary">
          {reserved ? "Choose your seats" : "Choose tickets"}
        </h1>
        <ModeBadge />
      </div>
      {snapshot ? (
        <p className="mt-2 text-text-secondary">
          <Link href={routes.event(snapshot.event.slug)} className="inline-flex min-h-11 items-center gap-2 font-semibold hover:text-accent">
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            {snapshot.event.title}
          </Link>
        </p>
      ) : null}

      {error ? (
        <div className="mt-6 space-y-4">
          <BookingErrorBox message={error} />
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-11 items-center rounded-button border border-border px-4 text-sm font-semibold text-text-primary hover:bg-surface-raised"
          >
            Refresh inventory
          </button>
        </div>
      ) : null}

      {activeHold ? (
        <div role="status" className="mt-6 flex flex-wrap items-center gap-3 rounded-card border border-warning/50 bg-warning/10 px-5 py-4">
          <p className="flex-1 text-sm text-text-primary">
            You already have an active <strong>{IS_DEMO ? "demo hold" : "server hold"}</strong> for this event. Resume checkout
            before it expires, or release it to choose again. Expiry is never silently renewed.
          </p>
          <Link
            href={routes.checkout(activeHold.id)}
            className="inline-flex min-h-11 items-center rounded-button bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
          >
            Resume checkout
          </Link>
          <button
            type="button"
            onClick={() => void releaseActiveHold()}
            className="inline-flex min-h-11 items-center rounded-button border border-border px-4 text-sm font-semibold text-text-primary hover:bg-surface-raised"
          >
            {IS_DEMO ? "Release demo hold" : "Release hold"}
          </button>
        </div>
      ) : null}

      {snapshot && quote ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_380px]">
          <div>
            {reserved ? (
              <SeatMap
                seats={snapshot.seats}
                ticketTypes={snapshot.occurrence.ticketTypes}
                selectedIds={selectedIds}
                onToggle={toggleSeat}
              />
            ) : (
              <section aria-labelledby="ga-heading" className="rounded-card border border-border bg-surface p-6">
                <h2 id="ga-heading" className="font-display text-xl font-bold text-text-primary">
                  General admission
                </h2>
                <p className="mt-2 text-sm text-text-secondary">
                  {IS_DEMO
                    ? "This demo event has no assigned seats. Choose quantities — remaining counts are simulated demo inventory."
                    : "This event has no assigned seats. Choose quantities — remaining counts are live server inventory."}
                </p>
                <div className="mt-5 space-y-3">
                  {snapshot.occurrence.ticketTypes.map((tier) => {
                    const remaining = snapshot.gaRemaining[tier.id] ?? 0;
                    const quantity = quantities[tier.id] ?? 0;
                    return (
                      <div
                        key={tier.id}
                        className="flex flex-wrap items-center gap-3 rounded-button border border-border px-4 py-3"
                      >
                        <div className="flex-1">
                          <p className="font-display font-bold text-text-primary">{tier.name}</p>
                          <p className="text-xs text-text-secondary">
                            {remaining} remaining{IS_DEMO ? " (demo)" : ""} · max {MAX_TICKETS_PER_ORDER} per order
                          </p>
                        </div>
                        <p className="font-display text-lg font-bold text-text-primary">
                          {formatMoney(tier.unitPrice)}
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            aria-label={`Remove one ${tier.name} ticket`}
                            disabled={quantity === 0}
                            onClick={() => changeQuantity(tier.id, -1, remaining)}
                            className="flex h-11 w-11 items-center justify-center rounded-button border border-border text-text-primary hover:bg-surface-raised disabled:opacity-40"
                          >
                            <Minus aria-hidden="true" className="h-4 w-4" />
                          </button>
                          <span aria-label={`${tier.name} quantity`} className="w-8 text-center font-display text-lg font-bold">
                            {quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={`Add one ${tier.name} ticket`}
                            disabled={quantity >= remaining}
                            onClick={() => changeQuantity(tier.id, 1, remaining)}
                            className="flex h-11 w-11 items-center justify-center rounded-button border border-border text-text-primary hover:bg-surface-raised disabled:opacity-40"
                          >
                            <Plus aria-hidden="true" className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>

          <aside aria-labelledby="selection-heading" className="rounded-card border border-border bg-surface p-6 lg:sticky lg:top-24 lg:self-start">
            <OccurrenceSummary snapshot={snapshot} />
            <h2 id="selection-heading" className="mt-6 font-display text-xl font-bold text-text-primary">
              Your selection
            </h2>
            <p aria-live="polite" className="sr-only">
              {announcement}
            </p>
            {items.length === 0 ? (
              <p className="mt-3 text-sm text-text-secondary">
                {reserved ? "Select seats on the map or in list view." : "Choose at least one ticket."}{" "}
                Nothing is reserved yet.
              </p>
            ) : (
              <>
                {reserved ? (
                  <ul className="mt-3 space-y-1">
                    {selectedSeats.map((seat) => (
                      <li key={seat.id} className="flex items-center justify-between text-sm">
                        <span className="text-text-secondary">
                          Row {seat.rowLabel}, Seat {seat.seatLabel}
                        </span>
                        <button
                          type="button"
                          aria-label={`Remove Row ${seat.rowLabel} Seat ${seat.seatLabel}`}
                          onClick={() => toggleSeat(seat)}
                          className="flex h-11 w-11 items-center justify-center rounded-button text-text-secondary hover:bg-surface-raised hover:text-text-primary"
                        >
                          <X aria-hidden="true" className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <div className="mt-4">
                  <QuoteLines items={items} quote={quote} />
                </div>
              </>
            )}
            <button
              type="button"
              disabled={ticketCount === 0 || submitting}
              onClick={() => void reserve()}
              className="mt-6 hidden min-h-12 w-full items-center justify-center rounded-button bg-primary px-5 text-base font-semibold text-white transition-colors hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50 md:flex"
            >
              {submitting ? "Creating hold…" : IS_DEMO ? "Reserve demo hold & continue" : signedIn === false ? "Sign in to reserve" : "Reserve hold & continue"}
            </button>
            <p className="mt-3 text-center text-xs text-text-secondary">
              {IS_DEMO
                ? "Confirming creates a simulated 8-minute demo hold. No real seats are reserved and no payment is taken."
                : "Confirming creates a real 8-minute server hold. Payment uses the test double until a genuine provider is verified."}
            </p>
          </aside>
        </div>
      ) : null}

      {/* Mobile sticky CTA above the bottom nav */}
      {snapshot && quote ? (
        <div className="fixed inset-x-0 bottom-16 z-40 border-t border-border bg-background/97 px-4 py-3 backdrop-blur md:hidden">
          <div className="flex items-center gap-3">
            <p className="flex-1 text-sm">
              <span className="block text-text-secondary">
                {ticketCount} {ticketCount === 1 ? "ticket" : "tickets"}{IS_DEMO ? " (demo)" : ""}
              </span>
              <span className="font-display text-lg font-bold text-text-primary">
                {formatMoney({ amountMinor: quote.totalMinor, currency: quote.currency })}
              </span>
            </p>
            <button
              type="button"
              disabled={ticketCount === 0 || submitting}
              onClick={() => void reserve()}
              className="min-h-12 flex-1 rounded-button bg-primary px-4 text-base font-semibold text-white hover:bg-primary-hover disabled:opacity-50"
            >
              {submitting ? "Creating hold…" : IS_DEMO ? "Reserve demo hold" : signedIn === false ? "Sign in to reserve" : "Reserve hold"}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
