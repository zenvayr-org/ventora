"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CreditCard, Lock } from "lucide-react";
import type { PaymentAttemptInfo } from "@/services/contracts";
import { bookingService } from "@/services";
import { formatMoney } from "@/lib/format";
import { routes } from "@/lib/routes";
import { BookingErrorBox, BookingLoading, BookingStepper } from "@/components/booking/booking-shared";

export function PaymentClient({ attemptId }: { attemptId: string }) {
  const router = useRouter();
  const [info, setInfo] = useState<PaymentAttemptInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const guard = useRef(false);

  useEffect(() => {
    let active = true;
    bookingService
      .getPaymentAttempt(attemptId)
      .then((loaded) => {
        if (!active) return;
        if (loaded.orderStatus === "PAID") {
          router.replace(routes.confirmation(loaded.orderId));
          return;
        }
        setInfo(loaded);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Could not load this payment.");
      });
    return () => { active = false; };
  }, [attemptId, router]);

  async function pay() {
    if (!info || guard.current || paying) return;
    guard.current = true;
    setPaying(true);
    setError(null);
    try {
      const result = await bookingService.confirmPayment(attemptId);
      if (result.orderStatus === "PAID") {
        router.push(routes.confirmation(result.orderId));
        return;
      }
      setInfo(result);
      setError("Payment could not be completed. Please try again or choose seats again.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Payment could not be completed.");
    } finally {
      guard.current = false;
      setPaying(false);
    }
  }

  const total = info
    ? formatMoney({ amountMinor: info.amountMinor, currency: info.currency })
    : "";

  return (
    <section className="mx-auto w-full max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <BookingStepper current={1} />
      <h1 className="mt-5 font-display text-4xl font-bold tracking-tight text-text-primary">
        Payment
      </h1>
      {error ? (
        <div className="mt-6 max-w-xl"><BookingErrorBox message={error} /></div>
      ) : null}
      {!info && !error ? (
        <div className="mt-8"><BookingLoading label="Loading payment…" /></div>
      ) : info ? (
        <div className="mt-8 max-w-xl rounded-card border border-border bg-surface p-6">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/10">
              <CreditCard aria-hidden="true" className="h-5 w-5 text-accent" />
            </span>
            <div>
              <p className="font-semibold text-text-primary">Order {info.bookingReference}</p>
              <p className="text-sm text-text-secondary">Secure payment</p>
            </div>
          </div>
          <dl className="mt-6 space-y-2 border-t border-border pt-5 text-sm">
            <div className="flex items-center justify-between">
              <dt className="text-text-secondary">Total due</dt>
              <dd className="font-display text-2xl font-bold text-text-primary">{total}</dd>
            </div>
          </dl>
          <button
            type="button"
            disabled={paying}
            onClick={() => void pay()}
            className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-button bg-primary px-5 text-base font-semibold text-white hover:bg-primary-hover disabled:opacity-50"
          >
            <Lock aria-hidden="true" className="h-4 w-4" />
            {paying ? "Processing…" : `Pay ${total}`}
          </button>
          <Link
            href={routes.checkout(info.holdId)}
            className="mt-3 flex min-h-11 w-full items-center justify-center rounded-button border border-border px-4 text-sm font-semibold text-text-primary hover:bg-surface-raised"
          >
            Cancel and return to checkout
          </Link>
          <p className="mt-4 text-center text-xs text-text-secondary">
            Your tickets are issued as soon as payment is confirmed.
          </p>
        </div>
      ) : null}
    </section>
  );
}
