"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock, Lock } from "lucide-react";
import {
  BookingError,
  type Hold,
  type InventorySnapshot,
  type Order,
  type PaymentOutcome,
} from "@/services/contracts";
import { IS_DEMO, bookingService } from "@/services";
import { formatCountdown, holdRemainingMs, validateContact } from "@/lib/booking";
import { routes } from "@/lib/routes";
import {
  BookingErrorBox,
  BookingLoading,
  BookingStepper,
  ModeBadge,
  OccurrenceSummary,
  QuoteLines,
} from "@/components/booking/booking-shared";

export function CheckoutClient({ holdId }: { holdId: string }) {
  const router = useRouter();
  const [hold, setHold] = useState<Hold | null>(null);
  const [snapshot, setSnapshot] = useState<InventorySnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ name?: string; email?: string }>({});
  const [outcome, setOutcome] = useState<PaymentOutcome>("success");
  const [submitting, setSubmitting] = useState(false);
  const [pendingOrder, setPendingOrder] = useState<Order | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [hostedUrl, setHostedUrl] = useState<string | null>(null);
  const submitGuard = useRef(false);

  const load = useCallback(async () => {
    try {
      const loadedHold = await bookingService.getHold(holdId);
      setHold(loadedHold);
      setSnapshot(await bookingService.getOccurrenceSummary(loadedHold.occurrenceId));
    } catch (err) {
      setError(err instanceof Error ? err.message : IS_DEMO ? "Could not load this demo hold." : "Could not load this hold.");
    }
  }, [holdId]);

  useEffect(() => {
    let active = true;
    bookingService
      .getHold(holdId)
      .then(async (loadedHold) => {
        const summary = await bookingService.getOccurrenceSummary(loadedHold.occurrenceId);
        if (!active) return;
        setHold(loadedHold);
        setSnapshot(summary);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : IS_DEMO ? "Could not load this demo hold." : "Could not load this hold.");
        }
      });
    return () => {
      active = false;
    };
  }, [holdId]);

  useEffect(() => {
    if (!hold) return;
    const tick = () => setRemainingMs(holdRemainingMs(hold.expiresAt, new Date()));
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [hold]);

  const expired =
    hold !== null &&
    (hold.state === "EXPIRED" || (remainingMs !== null && remainingMs <= 0 && hold.state !== "CONSUMED"));

  async function pay(order: Order, paymentOutcome: PaymentOutcome) {
    if (!IS_DEMO) {
      // API mode: durable attempt + hosted test-checkout handoff. The order
      // becomes PAID only after the backend verifies the provider webhook.
      const handoff = await bookingService.checkout(order.id);
      if (handoff.order.status === "PAID") {
        router.push(routes.confirmation(handoff.order.id));
        return;
      }
      setPendingOrder(handoff.order);
      setHostedUrl(handoff.hostedCheckoutUrl);
      setNotice(
        handoff.testMode
          ? "Test checkout created with the isolated payment test double — no real charge is possible. Complete the test payment, then check the order status; tickets issue only after the verified webhook."
          : "Hosted checkout created. Complete payment with the provider, then check the order status.",
      );
      return;
    }
    const result = await bookingService.simulatePayment(order.id, paymentOutcome);
    if (result.status === "PAID") {
      router.push(routes.confirmation(result.id));
    } else if (result.status === "PAYMENT_PENDING") {
      setPendingOrder(result);
      setNotice(
        "Simulated provider is pending. In production the order would wait for a verified webhook — never mark it paid from the browser.",
      );
    } else if (result.status === "FAILED") {
      setPendingOrder(null);
      setNotice(
        "Simulated payment failed. No charge was made. Your demo hold is still active — you can try again before it expires.",
      );
      await load();
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitGuard.current || submitting || !hold || expired) return;
    const validation = validateContact({ name, email });
    setFieldErrors(validation.errors);
    if (!validation.valid) return;
    submitGuard.current = true;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const order = await bookingService.createOrder(hold.id, { name, email });
      await pay(order, outcome);
    } catch (err) {
      setError(
        err instanceof BookingError
          ? err.message
          : IS_DEMO ? "Simulated checkout failed. No charge was made." : "Checkout failed. No charge was made.",
      );
      await load();
    } finally {
      submitGuard.current = false;
      setSubmitting(false);
    }
  }

  async function checkOrderStatus() {
    if (!pendingOrder || submitting) return;
    setSubmitting(true);
    try {
      const fresh = await bookingService.getOrder(pendingOrder.id);
      setPendingOrder(fresh);
      if (fresh.status === "PAID") router.push(routes.confirmation(fresh.id));
      else setNotice(`Order ${fresh.bookingReference} is ${fresh.status.replaceAll("_", " ")}. Payment is confirmed only by the verified webhook.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check order status.");
    } finally { setSubmitting(false); }
  }

  async function resolvePending(paymentOutcome: PaymentOutcome) {
    if (!pendingOrder || submitting) return;
    setSubmitting(true);
    try {
      await pay(pendingOrder, paymentOutcome);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulated provider update failed.");
      await load();
    } finally {
      setSubmitting(false);
    }
  }

  async function releaseAndReselect() {
    if (!hold) return;
    await bookingService.releaseHold(hold.id).catch(() => null);
    router.push(routes.seats(hold.occurrenceId));
  }

  if (!hold && !error) {
    return (
      <section className="mx-auto w-full max-w-[1440px] px-4 py-10 sm:px-6 lg:px-8">
        <BookingLoading label="Loading checkout…" />
      </section>
    );
  }

  const inputClass =
    "mt-2 min-h-12 w-full rounded-button border border-border bg-background px-4 text-base text-text-primary";

  return (
    <section className="mx-auto w-full max-w-[1440px] px-4 py-8 pb-32 sm:px-6 md:pb-10 lg:px-8">
      <BookingStepper current={1} />
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <h1 className="font-display text-4xl font-bold tracking-tight text-text-primary">
          Checkout
        </h1>
        <ModeBadge />
      </div>
      <p className="mt-2 max-w-2xl text-text-secondary">
        {IS_DEMO
          ? "Simulated checkout for the VENTORA demo. No card details are collected, no payment is taken and no email is sent."
          : "Checkout runs through the hosted payment page — VENTORA never sees card numbers. The configured provider is the isolated test double, so no real charge is possible yet."}
      </p>

      {error ? (
        <div className="mt-6">
          <BookingErrorBox message={error} />
        </div>
      ) : null}
      {notice ? (
        <div role="status" className="mt-6 rounded-button border border-warning/50 bg-warning/10 px-4 py-3 text-sm text-text-primary">
          {notice}
        </div>
      ) : null}

      {hold && expired ? (
        <div className="mt-8 rounded-card border border-border bg-surface p-6">
          <h2 className="font-display text-2xl font-bold text-text-primary">{IS_DEMO ? "Demo hold expired" : "Hold expired"}</h2>
          <p className="mt-2 text-text-secondary">
            {IS_DEMO
              ? "The simulated 8-minute hold ran out, so these seats were released in the demo. Expiry is never silently renewed — choose seats again to create a new demo hold."
              : "The server hold expired and the seats were released. Expiry is never silently renewed — choose seats again to create a new hold."}
          </p>
          <Link
            href={routes.seats(hold.occurrenceId)}
            className="mt-5 inline-flex min-h-12 items-center rounded-button bg-primary px-5 font-semibold text-white hover:bg-primary-hover"
          >
            Choose seats again
          </Link>
        </div>
      ) : hold && snapshot ? (
        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_400px]">
          <form onSubmit={onSubmit} noValidate className="space-y-6">
            <section aria-labelledby="contact-heading" className="rounded-card border border-border bg-surface p-6">
              <h2 id="contact-heading" className="font-display text-2xl font-bold text-text-primary">
                Contact information
              </h2>
              <p className="mt-1 text-sm text-text-secondary">
                {IS_DEMO ? "Used for this demo order only. Nothing is emailed in demo mode." : "Used for this order and its tickets. Email delivery is local capture until a real provider is configured."}
              </p>
              <div className="mt-5">
                <label htmlFor="checkout-name" className="text-sm font-semibold text-text-primary">
                  Full name
                </label>
                <input
                  id="checkout-name"
                  name="name"
                  autoComplete="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  aria-invalid={fieldErrors.name ? true : undefined}
                  aria-describedby={fieldErrors.name ? "checkout-name-error" : undefined}
                  className={inputClass}
                />
                {fieldErrors.name ? (
                  <p id="checkout-name-error" role="alert" className="mt-2 text-sm font-medium text-error">
                    {fieldErrors.name}
                  </p>
                ) : null}
              </div>
              <div className="mt-5">
                <label htmlFor="checkout-email" className="text-sm font-semibold text-text-primary">
                  Email address
                </label>
                <input
                  id="checkout-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  aria-invalid={fieldErrors.email ? true : undefined}
                  aria-describedby={fieldErrors.email ? "checkout-email-error" : undefined}
                  className={inputClass}
                />
                {fieldErrors.email ? (
                  <p id="checkout-email-error" role="alert" className="mt-2 text-sm font-medium text-error">
                    {fieldErrors.email}
                  </p>
                ) : null}
              </div>
            </section>

            <section aria-labelledby="payment-heading" className="rounded-card border border-border bg-surface p-6">
              <h2 id="payment-heading" className="font-display text-2xl font-bold text-text-primary">
                Payment method
              </h2>
              <div className="mt-4 flex items-start gap-3 rounded-button border border-primary bg-primary/10 px-4 py-4">
                <Lock aria-hidden="true" className="mt-0.5 h-5 w-5 text-accent" />
                <div>
                  <p className="font-semibold text-text-primary">{IS_DEMO ? "Hosted payment page (simulated)" : "Hosted payment page (test double)"}</p>
                  <p className="mt-1 text-sm text-text-secondary">
                    {IS_DEMO
                      ? "In production you would complete payment on the provider's secure hosted page — VENTORA never sees card numbers. Here the provider result is simulated."
                      : "You complete payment on the provider's secure hosted page — VENTORA never sees card numbers. Until a genuine provider is verified, this uses the isolated test double."}
                  </p>
                  <p className="mt-2">
                    <span className="rounded-full bg-primary px-2.5 py-1 text-xs font-bold text-white">
                      Test mode
                    </span>{" "}
                    <span className="text-sm text-text-secondary">{IS_DEMO ? "No real payment will be charged." : "Test mode — no real payment will be charged."}</span>
                  </p>
                </div>
              </div>
              {IS_DEMO ? (
              <fieldset className="mt-5">
                <legend className="text-sm font-semibold text-text-primary">
                  Simulated provider result (demo control)
                </legend>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {(
                    [
                      ["success", "Success"],
                      ["failure", "Failure"],
                      ["pending", "Pending"],
                    ] as [PaymentOutcome, string][]
                  ).map(([value, label]) => (
                    <label
                      key={value}
                      className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-button border px-3 text-sm ${
                        outcome === value
                          ? "border-primary bg-primary/10 text-text-primary"
                          : "border-border text-text-secondary hover:bg-surface-raised"
                      }`}
                    >
                      <input
                        type="radio"
                        name="simulated-outcome"
                        value={value}
                        checked={outcome === value}
                        onChange={() => setOutcome(value)}
                        className="h-5 w-5 accent-[#8055ff]"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </fieldset>
              ) : null}
              {pendingOrder ? (
                <div className="mt-5 rounded-button border border-warning/50 bg-warning/10 px-4 py-4">
                  <p className="text-sm font-semibold text-text-primary">
                    Order {pendingOrder.bookingReference} is {pendingOrder.status.replaceAll("_", " ")}{IS_DEMO ? " (simulated)" : ""}.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {!IS_DEMO && hostedUrl ? (
                      <a href={hostedUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-button bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover">
                        Open hosted test checkout
                      </a>
                    ) : null}
                    {!IS_DEMO ? (
                      <button type="button" disabled={submitting} onClick={() => void checkOrderStatus()}
                        className="min-h-11 rounded-button border border-border px-4 text-sm font-semibold text-text-primary hover:bg-surface-raised disabled:opacity-50">
                        Check payment status
                      </button>
                    ) : null}
                    {IS_DEMO ? (<>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void resolvePending("success")}
                      className="min-h-11 rounded-button bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-50"
                    >
                      Simulate provider success
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void resolvePending("failure")}
                      className="min-h-11 rounded-button border border-border px-4 text-sm font-semibold text-text-primary hover:bg-surface-raised disabled:opacity-50"
                    >
                      Simulate provider failure
                    </button>
                    </>) : null}
                  </div>
                </div>
              ) : null}
            </section>
          </form>

          <aside aria-labelledby="summary-heading" className="rounded-card border border-border bg-surface p-6 lg:sticky lg:top-24 lg:self-start">
            <h2 id="summary-heading" className="font-display text-2xl font-bold text-text-primary">
              Order summary
            </h2>
            <div className="mt-4">
              <OccurrenceSummary snapshot={snapshot} />
            </div>
            <div className="mt-5">
              <QuoteLines items={hold.items} quote={hold.quote} />
            </div>
            <p aria-live="polite" className="mt-5 flex items-center gap-2 text-sm text-text-secondary">
              <Clock aria-hidden="true" className="h-4 w-4 text-accent" />
              {IS_DEMO ? "Demo hold expires in" : "Server hold expires in"}{" "}
              <strong className="font-display text-accent">
                {remainingMs !== null ? formatCountdown(remainingMs) : "--:--"}
              </strong>
            </p>
            <button
              type="button"
              disabled={submitting}
              onClick={(event) => {
                const form = (event.currentTarget.closest("section")?.querySelector("form") ??
                  document.querySelector("form")) as HTMLFormElement | null;
                form?.requestSubmit();
              }}
              className="mt-5 hidden min-h-12 w-full items-center justify-center rounded-button bg-primary px-5 text-base font-semibold text-white hover:bg-primary-hover disabled:opacity-50 md:flex"
            >
              {submitting ? "Working…" : IS_DEMO ? "Continue to simulated payment" : "Continue to test checkout"}
            </button>
            <button
              type="button"
              onClick={() => void releaseAndReselect()}
              className="mt-3 min-h-11 w-full rounded-button border border-border px-4 text-sm font-semibold text-text-primary hover:bg-surface-raised"
            >
              {IS_DEMO ? "Release demo hold & reselect" : "Release hold & reselect"}
            </button>
            <p className="mt-3 text-center text-xs text-text-secondary">
              {IS_DEMO ? "Refreshing this page keeps the same demo hold and expiry on this device." : "The hold and its expiry live on the server; refreshing keeps the same hold."}
            </p>
          </aside>

          {/* Mobile sticky CTA */}
          <div className="fixed inset-x-0 bottom-16 z-40 border-t border-border bg-background/97 px-4 py-3 backdrop-blur md:hidden">
            <button
              type="button"
              disabled={submitting}
              onClick={() => document.querySelector("form")?.requestSubmit()}
              className="min-h-12 w-full rounded-button bg-primary px-4 text-base font-semibold text-white hover:bg-primary-hover disabled:opacity-50"
            >
              {submitting
                ? "Working…"
                : `${IS_DEMO ? "Continue to simulated payment" : "Continue to test checkout"}${remainingMs !== null ? ` · ${formatCountdown(remainingMs)}` : ""}`}
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
