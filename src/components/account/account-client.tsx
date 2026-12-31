"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import {
  Bell, CalendarDays, Heart, Loader2, MapPin, Printer, Ticket, User, X,
} from "lucide-react";
import type {
  AccountNotification, NotificationPreferences, Order, TicketPass, UserProfile,
} from "@/services/contracts";
import { orderStatusLabel, refundEligibility, validateRefundReason } from "@/lib/account";
import { formatEventDate, formatEventTime, formatMoney } from "@/lib/format";
import { routes } from "@/lib/routes";
import { accountService, catalogService, IS_DEMO } from "@/services";
import { useDemoSession } from "@/stores/demo-session";
import { useSavedEvents } from "@/stores/saved-events";
import { signOutEverywhere, useApiSessionSync } from "@/stores/api-session";
import { DemoBadge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { EventCard } from "@/components/events/event-card";
import type { EventCard as EventCardData } from "@/services/contracts";

const NAV = [
  { label: "Upcoming tickets", href: routes.tickets, icon: Ticket },
  { label: "Booking history", href: routes.bookings, icon: CalendarDays },
  { label: "Saved events", href: routes.saved, icon: Heart },
  { label: "Profile", href: routes.profile, icon: User },
  { label: "Notifications", href: routes.notifications, icon: Bell },
];

export function AccountShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  const pathname = usePathname();
  const role = useDemoSession((s) => s.role);
  useApiSessionSync();
  const hydrated = useSyncExternalStore(() => () => {}, () => true, () => false);
  if (!hydrated) {
    return <section aria-busy="true" className="mx-auto w-full max-w-[1440px] px-4 py-16 sm:px-6 lg:px-8"><div className="h-64 animate-pulse rounded-card border border-border bg-surface" /><p className="sr-only">Loading account…</p></section>;
  }
  if (role === "guest") {
    return (
      <section className="mx-auto w-full max-w-3xl px-4 py-16 sm:px-6">
        <DemoBadge label={IS_DEMO ? "Demo account preview" : "Account"} />
        <h1 className="mt-5 font-display text-4xl font-bold text-text-primary">Sign in to view your account</h1>
        <p className="mt-4 leading-7 text-text-secondary">
          {IS_DEMO
            ? "You are browsing as a guest. Sign in with the explicit demo identity to preview tickets, bookings and saved events. This gating is presentation only — real authorization is enforced by the backend in API mode."
            : "You are browsing as a guest. Sign in to see your tickets, bookings and saved events. Authorization is enforced by the API on every request."}
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <ButtonLink href={`${routes.signIn}?returnTo=${encodeURIComponent(pathname)}`}>{IS_DEMO ? "Sign in (demo)" : "Sign in"}</ButtonLink>
          <ButtonLink href={routes.events()} variant="secondary">Browse events</ButtonLink>
        </div>
      </section>
    );
  }
  return (
    <section className="mx-auto grid w-full max-w-[1440px] gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[280px_1fr] lg:px-8">
      <aside className="rounded-card border border-border bg-surface p-3 lg:sticky lg:top-24 lg:self-start">
        <nav aria-label="Account">
          <ul className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
            {NAV.map(({ label, href, icon: Icon }) => {
              const active = pathname === href || (href === routes.bookings && pathname.startsWith("/account/bookings"));
              return (
                <li key={href} className="shrink-0 lg:shrink">
                  <Link href={href} aria-current={active ? "page" : undefined} className={`flex min-h-11 items-center gap-3 whitespace-nowrap rounded-button px-4 text-sm font-semibold transition-colors ${active ? "bg-primary text-white" : "text-text-primary hover:bg-surface-raised"}`}>
                    <Icon aria-hidden="true" className="h-5 w-5" />{label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <p className="mt-4 hidden px-3 pb-2 text-xs leading-5 text-text-secondary lg:block">
          {IS_DEMO ? "Demo mode: account data is simulated on this device." : "API mode: account data comes from the backend; payments are test-mode."}
        </p>
      </aside>
      <div className="min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="font-display text-4xl font-bold tracking-tight text-text-primary">{title}</h1>
            {subtitle ? <p className="mt-2 text-text-secondary">{subtitle}</p> : null}
          </div>
          <DemoBadge label={IS_DEMO ? "Demo account — simulated" : "API account — test payments"} />
        </div>
        <div className="mt-8">{children}</div>
      </div>
    </section>
  );
}

function useAccountData<T>(loader: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(async () => {
    try { setData(await loader()); setError(null); }
    catch (e) { setError(e instanceof Error ? e.message : IS_DEMO ? "Could not load demo account data." : "Could not load account data from the API."); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    let active = true;
    loader().then((value) => { if (active) { setData(value); setError(null); } })
      .catch((e) => { if (active) setError(e instanceof Error ? e.message : IS_DEMO ? "Could not load demo account data." : "Could not load account data from the API."); });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { data, error, reload, setData };
}

function Loading() {
  return <div aria-busy="true" className="space-y-4"><div className="h-40 animate-pulse rounded-card border border-border bg-surface" /><div className="h-40 animate-pulse rounded-card border border-border bg-surface" /><p className="sr-only">Loading…</p></div>;
}
function ErrorBox({ message }: { message: string }) {
  return <div role="alert" className="rounded-button border border-error/60 bg-error/10 px-4 py-3 text-sm font-medium text-error">{message}</div>;
}

/* ---------------- Ticket pass ---------------- */

function DemoQr() {
  // Deliberately non-scannable placeholder pattern — not a QR credential.
  const cells = [1,1,1,0,1,0,1,1,1, 1,0,1,0,0,1,1,0,1, 1,1,1,0,1,1,0,1,0, 0,0,0,1,0,1,1,0,1, 1,0,1,1,1,0,0,1,1, 0,1,0,0,1,1,1,0,0, 1,1,1,0,0,1,0,1,1, 1,0,1,1,0,0,1,0,1, 1,1,1,0,1,1,1,1,0];
  return (
    <figure className="text-center">
      <div aria-hidden="true" className="mx-auto grid h-28 w-28 grid-cols-9 gap-[2px] rounded-small bg-white p-2 opacity-80">
        {cells.map((on, i) => <span key={i} className={on ? "bg-black" : "bg-white"} />)}
      </div>
      <figcaption className="mt-2 text-xs font-semibold text-warning">Demo — not valid for entry</figcaption>
    </figure>
  );
}

export function TicketPassCard({ pass }: { pass: TicketPass }) {
  return (
    <article className="relative overflow-hidden rounded-card border border-border bg-surface">
      <span aria-hidden="true" className="pointer-events-none absolute right-3 top-3 z-10 rotate-6 rounded border border-warning/70 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-warning">{IS_DEMO ? "Demo" : "Test"}</span>
      <div className="relative aspect-[16/7]">
        <Image src={pass.image.src} alt={pass.image.alt} fill sizes="(max-width:1024px) 100vw, 50vw" className="object-cover" style={{ objectPosition: pass.image.focalPoint }} />
      </div>
      <div className="p-5">
        <h3 className="font-display text-2xl font-bold text-text-primary">{pass.eventTitle}</h3>
        <p className="mt-2 space-y-1 text-sm text-text-secondary">
          <span className="flex items-center gap-2"><CalendarDays aria-hidden="true" className="h-4 w-4 text-accent" />{formatEventDate(pass.startsAtUtc, pass.timeZone)} · {formatEventTime(pass.startsAtUtc, pass.timeZone)} ({pass.timeZone})</span>
          <span className="flex items-center gap-2"><MapPin aria-hidden="true" className="h-4 w-4 text-accent" />{pass.venueName}, {pass.venueCity}</span>
        </p>
        <div className="mt-5 grid grid-cols-[1fr_auto] items-center gap-4 border-t border-border pt-5">
          <dl className="space-y-3 text-sm">
            <div><dt className="text-text-secondary">Ticket type</dt><dd className="font-display text-lg font-bold text-text-primary">{pass.ticketTypeName}</dd></div>
            <div><dt className="text-text-secondary">Seat</dt><dd className="font-display text-lg font-bold text-text-primary">{pass.seatLabel ?? "General admission"}</dd></div>
          </dl>
          {IS_DEMO ? <DemoQr /> : (
            <figure className="text-center">
              {/* Real signed-credential QR from the API (same-origin BFF, session cookie). */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/ventora/tickets/${pass.id}/qr.png`} alt={`Ticket QR code for ${pass.eventTitle}`} width={112} height={112} className="mx-auto h-28 w-28 rounded-small bg-white p-2" />
              <figcaption className="mt-2 text-xs font-semibold text-warning">Test ticket — signed QR</figcaption>
            </figure>
          )}
        </div>
        <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-border pt-4 text-xs">
          <div><dt className="text-text-secondary">Status</dt><dd className="mt-1 font-semibold text-warning">Test booking</dd></div>
          <div><dt className="text-text-secondary">Ticket ID</dt><dd className="mt-1 font-semibold text-text-primary">{pass.id}</dd></div>
          <div><dt className="text-text-secondary">Booking ref.</dt><dd className="mt-1 font-semibold text-text-primary">{pass.bookingReference}</dd></div>
        </dl>
        <div className="mt-5 flex flex-wrap gap-3">
          {IS_DEMO ? (
            <Button type="button" onClick={() => window.print()} className="flex-1">
              <Printer aria-hidden="true" className="h-4 w-4" /> Print demo pass
            </Button>
          ) : (
            <a href={`/api/ventora/tickets/${pass.id}/pdf`} className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-button bg-primary px-5 font-semibold text-white hover:bg-primary-hover">
              <Printer aria-hidden="true" className="h-4 w-4" /> Download PDF pass
            </a>
          )}
          <ButtonLink href={routes.booking(pass.orderId)} variant="secondary" className="flex-1">View booking</ButtonLink>
        </div>
        <p className="mt-3 text-xs text-text-secondary">{IS_DEMO ? "Print preview is watermarked DEMO. Real PDF/QR credentials come only from the API." : "PDF and QR carry the signed test credential; staff check-in accepts it exactly once."}</p>
      </div>
    </article>
  );
}

export function TicketsClient() {
  const { data, error } = useAccountData(() => accountService.listTickets());
  const [now] = useState(() => Date.now());
  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading />;
  const upcoming = data.filter((t) => new Date(t.startsAtUtc).getTime() >= now);
  const past = data.filter((t) => new Date(t.startsAtUtc).getTime() < now);
  return (
    <div className="space-y-10">
      <div>
        <p className="text-text-secondary">{upcoming.length} upcoming ticket{upcoming.length === 1 ? "" : "s"}{IS_DEMO ? " (demo)" : ""}</p>
        {upcoming.length === 0 ? (
          <div className="mt-4"><EmptyState title={IS_DEMO ? "No upcoming demo tickets" : "No upcoming tickets"} description={IS_DEMO ? "Complete a simulated booking and its passes will appear here, one per ticket." : "Complete a booking and its passes will appear here, one per ticket."} action={<ButtonLink href={routes.events()}>Browse events</ButtonLink>} /></div>
        ) : (
          <div className="mt-4 grid gap-6 xl:grid-cols-2">{upcoming.map((pass) => <TicketPassCard key={pass.id} pass={pass} />)}</div>
        )}
      </div>
      {past.length > 0 ? (
        <div>
          <h2 className="font-display text-2xl font-bold text-text-primary">Past events</h2>
          <div className="mt-4 grid gap-6 xl:grid-cols-2">{past.map((pass) => <TicketPassCard key={pass.id} pass={pass} />)}</div>
        </div>
      ) : null}
    </div>
  );
}

/* ---------------- Overview / bookings ---------------- */

function OrderRow({ order }: { order: Order }) {
  return (
    <tr className="border-t border-border">
      <td className="px-4 py-4 font-semibold text-text-primary">{order.bookingReference}</td>
      <td className="px-4 py-4 text-text-secondary">{formatEventDate(order.createdAt, "UTC")}</td>
      <td className="px-4 py-4 text-text-secondary">{order.ticketCount} ticket{order.ticketCount === 1 ? "" : "s"}</td>
      <td className="px-4 py-4 font-semibold text-text-primary">{formatMoney({ amountMinor: order.quote.totalMinor, currency: order.quote.currency })}</td>
      <td className="px-4 py-4"><span className="rounded-full border border-border bg-surface-raised px-3 py-1 text-xs font-semibold text-text-secondary">{orderStatusLabel(order.status)}</span></td>
      <td className="px-4 py-4 text-right"><Link href={routes.booking(order.id)} className="inline-flex min-h-11 items-center font-semibold text-accent underline">View</Link></td>
    </tr>
  );
}

export function OrdersTable({ orders }: { orders: Order[] }) {
  if (orders.length === 0) return <EmptyState title={IS_DEMO ? "No demo bookings yet" : "No bookings yet"} description={IS_DEMO ? "Simulated bookings from checkout will appear here." : "Bookings from checkout will appear here."} action={<ButtonLink href={routes.events()}>Browse events</ButtonLink>} />;
  return (
    <div className="overflow-x-auto rounded-card border border-border bg-surface">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead><tr className="text-xs uppercase tracking-wide text-text-secondary">
          <th scope="col" className="px-4 py-3">Booking reference</th><th scope="col" className="px-4 py-3">Booked</th>
          <th scope="col" className="px-4 py-3">Tickets</th><th scope="col" className="px-4 py-3">Total</th>
          <th scope="col" className="px-4 py-3">Status</th><th scope="col" className="px-4 py-3"><span className="sr-only">Actions</span></th>
        </tr></thead>
        <tbody>{orders.map((order) => <OrderRow key={order.id} order={order} />)}</tbody>
      </table>
    </div>
  );
}

export function AccountOverviewClient() {
  const displayName = useDemoSession((s) => s.displayName);
  const tickets = useAccountData(() => accountService.listTickets());
  const orders = useAccountData(() => accountService.listOrders());
  const savedIds = useSavedEvents((s) => s.savedIds);
  const [saved, setSaved] = useState<EventCardData[]>([]);
  useEffect(() => {
    (async () => {
      const events = await catalogService.listEvents();
      const ids = IS_DEMO ? savedIds : await catalogService.listFavoriteEventIds().catch(() => []);
      setSaved(events.filter((e) => ids.includes(e.id)));
    })().catch(() => setSaved([]));
  }, [savedIds]);
  if (tickets.error || orders.error) return <ErrorBox message={tickets.error ?? orders.error ?? "Error"} />;
  if (!tickets.data || !orders.data) return <Loading />;
  const next = tickets.data[0];
  return (
    <div className="space-y-10">
      <p className="text-lg text-text-secondary">Welcome back, {displayName.split(" ")[0]}.{IS_DEMO ? <span className="text-sm"> (demo identity)</span> : null}</p>
      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div>
          <h2 className="font-display text-2xl font-bold text-text-primary">Upcoming ticket</h2>
          {next ? <div className="mt-4"><TicketPassCard pass={next} /></div>
            : <div className="mt-4"><EmptyState title="No upcoming tickets" description={IS_DEMO ? "Your next demo ticket will appear here." : "Your next ticket will appear here."} action={<ButtonLink href={routes.events()}>Browse events</ButtonLink>} /></div>}
        </div>
        <div>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold text-text-primary">Saved events</h2>
            <Link href={routes.saved} className="inline-flex min-h-11 items-center font-semibold text-accent underline">View all</Link>
          </div>
          {saved.length === 0
            ? <p className="mt-4 rounded-card border border-dashed border-border bg-surface p-5 text-sm text-text-secondary">No saved events yet. Tap the heart on any event card.</p>
            : <div className="mt-4 space-y-4">{saved.slice(0, 2).map((event) => <EventCard key={event.id} event={event} />)}</div>}
        </div>
      </div>
      <div>
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-text-primary">Booking history</h2>
          <Link href={routes.bookings} className="inline-flex min-h-11 items-center font-semibold text-accent underline">View all history</Link>
        </div>
        <div className="mt-4"><OrdersTable orders={orders.data.slice(0, 3)} /></div>
      </div>
    </div>
  );
}

export function BookingsClient() {
  const { data, error } = useAccountData(() => accountService.listOrders());
  if (error) return <ErrorBox message={error} />;
  if (!data) return <Loading />;
  return <OrdersTable orders={data} />;
}

export function BookingDetailClient({ orderId }: { orderId: string }) {
  const orderState = useAccountData(() => accountService.getOrder(orderId));
  const refunds = useAccountData(() => accountService.listRefundRequests());
  const tickets = useAccountData(() => accountService.listTickets());
  const [dialogOpen, setDialogOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | undefined>();
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (orderState.error) return <ErrorBox message={orderState.error} />;
  if (!orderState.data || !refunds.data || !tickets.data) return <Loading />;
  const order = orderState.data;
  const eligibility = refundEligibility(order, refunds.data);
  const passes = tickets.data.filter((t) => t.orderId === order.id);
  const money = (minor: number) => formatMoney({ amountMinor: minor, currency: order.quote.currency });

  async function submitRefund(event: FormEvent) {
    event.preventDefault();
    const error = validateRefundReason(reason);
    setReasonError(error);
    if (error) return;
    setBusy(true);
    try {
      await accountService.requestRefund(order.id, reason);
      await refunds.reload();
      setDialogOpen(false);
      setMessage(IS_DEMO ? "Demo refund request recorded (simulated). No money moved and no provider was contacted." : "Refund request recorded. An admin reviews it; money moves only through the payment provider (test double until verified).");
    } catch (e) {
      setReasonError(e instanceof Error ? e.message : IS_DEMO ? "Could not record demo request." : "Could not record refund request.");
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-8">
      {message ? <div role="status" className="rounded-button border border-success/50 bg-success/10 px-4 py-3 text-sm font-medium text-success">{message}</div> : null}
      <div className="rounded-card border border-border bg-surface p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm text-text-secondary">Booking reference</p>
            <h2 className="font-display text-3xl font-bold text-text-primary">{order.bookingReference}</h2>
            <p className="mt-2 text-sm text-text-secondary">{order.contactName} · {order.contactEmail} · booked {formatEventDate(order.createdAt, "UTC")}</p>
          </div>
          <span className="rounded-full border border-warning/50 bg-warning/10 px-3 py-1 text-xs font-semibold text-warning">{orderStatusLabel(order.status)}</span>
        </div>
        <ul className="mt-6 space-y-2 border-t border-border pt-5 text-sm">
          {order.items.map((item, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span className="text-text-secondary">{item.label}{item.quantity > 1 ? ` × ${item.quantity}` : ""}</span>
              <span className="font-semibold text-text-primary">{money(item.unitPriceMinor * item.quantity)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-5 space-y-1.5 border-t border-border pt-4 text-sm">
          <div className="flex justify-between"><dt className="text-text-secondary">Subtotal</dt><dd>{money(order.quote.subtotalMinor)}</dd></div>
          <div className="flex justify-between"><dt className="text-text-secondary">{IS_DEMO ? "Fee / tax (demo)" : "Fee / tax"}</dt><dd>{money(order.quote.feeMinor + order.quote.taxMinor)}</dd></div>
          <div className="flex justify-between border-t border-border pt-3 font-display text-lg font-bold"><dt>Total</dt><dd>{money(order.quote.totalMinor)}</dd></div>
        </dl>
        <div className="mt-6 flex flex-wrap gap-3">
          <ButtonLink href={routes.tickets} variant="secondary">View tickets</ButtonLink>
          <Button type="button" variant="secondary" disabled={!eligibility.eligible} onClick={() => setDialogOpen(true)}>
            {IS_DEMO ? "Request refund (demo)" : "Request refund"}
          </Button>
        </div>
        <p className="mt-3 text-sm text-text-secondary">{eligibility.reason}</p>
        {refunds.data.filter((r) => r.orderId === order.id).map((r) => (
          <p key={r.id} className="mt-2 text-sm text-warning">Refund request: {r.status} — “{r.reason}” ({IS_DEMO ? "simulated, " : ""}{formatEventDate(r.createdAt, "UTC")})</p>
        ))}
      </div>
      {passes.length > 0 ? (
        <div>
          <h2 className="font-display text-2xl font-bold text-text-primary">Tickets in this booking</h2>
          <div className="mt-4 grid gap-6 xl:grid-cols-2">{passes.map((pass) => <TicketPassCard key={pass.id} pass={pass} />)}</div>
        </div>
      ) : null}
      {dialogOpen ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-background/80 p-4 sm:items-center" role="presentation" onClick={() => setDialogOpen(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="refund-title" className="w-full max-w-lg rounded-card border border-border bg-surface p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-4">
              <h2 id="refund-title" className="font-display text-2xl font-bold text-text-primary">{IS_DEMO ? "Request a refund (demo)" : "Request a refund"}</h2>
              <button type="button" aria-label="Close refund dialog" onClick={() => setDialogOpen(false)} className="flex h-11 w-11 items-center justify-center rounded-button hover:bg-surface-raised"><X aria-hidden="true" className="h-5 w-5" /></button>
            </div>
            <p className="mt-3 text-sm leading-6 text-text-secondary">{IS_DEMO ? "This records a simulated request on this device only. No refund is issued, no payment provider is contacted, and tickets stay as they are." : "This sends a refund request for admin review. Tickets are revoked only after the provider confirms the refund."}</p>
            <form onSubmit={submitRefund} noValidate className="mt-5 space-y-4">
              <div>
                <label htmlFor="refund-reason" className="text-sm font-semibold text-text-primary">Reason</label>
                <textarea id="refund-reason" value={reason} onChange={(e) => setReason(e.target.value)} rows={4} aria-invalid={Boolean(reasonError)} className="mt-2 w-full rounded-button border border-border bg-background px-4 py-3 text-base text-text-primary" placeholder="Why are you requesting a refund?" />
                {reasonError ? <p role="alert" className="mt-2 text-sm font-medium text-error">{reasonError}</p> : null}
              </div>
              <div className="flex gap-3">
                <Button type="submit" disabled={busy} className="flex-1">{busy ? "Recording…" : IS_DEMO ? "Submit demo request" : "Submit request"}</Button>
                <Button type="button" variant="secondary" onClick={() => setDialogOpen(false)}>Cancel</Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* ---------------- Saved / profile / notifications ---------------- */

export function SavedClient() {
  const savedIds = useSavedEvents((s) => s.savedIds);
  const toggle = useSavedEvents((s) => s.toggle);
  const [events, setEvents] = useState<EventCardData[] | null>(null);
  const [apiSavedIds, setApiSavedIds] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    catalogService.listEvents().then(setEvents).catch((e) => setError(e instanceof Error ? e.message : "Could not load events."));
    if (!IS_DEMO) {
      catalogService.listFavoriteEventIds().then(setApiSavedIds)
        .catch((e) => setError(e instanceof Error ? e.message : "Could not load saved events. Sign in first."));
    }
  }, []);
  if (error) return <ErrorBox message={error} />;
  if (!events || (!IS_DEMO && apiSavedIds === null)) return <Loading />;
  const effectiveIds = IS_DEMO ? savedIds : (apiSavedIds ?? []);
  const saved = events.filter((e) => effectiveIds.includes(e.id));
  async function removeSaved(eventId: string) {
    if (IS_DEMO) { toggle(eventId); return; }
    await catalogService.setFavorite(eventId, false);
    setApiSavedIds((ids) => (ids ?? []).filter((id) => id !== eventId));
  }
  if (saved.length === 0) {
    return <EmptyState title="No saved events yet" description={IS_DEMO ? "Tap the heart on any event card and it will be kept here on this device (demo)." : "Tap the heart on any event card and it will be saved to your account."} action={<ButtonLink href={routes.events()}>Browse events</ButtonLink>} />;
  }
  return (
    <div>
      <p className="text-text-secondary">{saved.length} saved event{saved.length === 1 ? "" : "s"}{IS_DEMO ? " (demo, this device)" : ""}</p>
      <div className="mt-4 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
        {saved.map((event) => (
          <div key={event.id} className="space-y-3">
            <EventCard event={event} />
            <Button type="button" variant="secondary" className="w-full" onClick={() => void removeSaved(event.id)}>Remove from saved</Button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ProfileClient() {
  const router = useRouter();
  const signOut = () => { void signOutEverywhere(); };
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    accountService.getProfile().then((p) => { setProfile(p); setName(p.displayName); setCity(p.city); })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load profile."));
  }, []);
  if (error) return <ErrorBox message={error} />;
  if (!profile) return <Loading />;
  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (name.trim().length < 2) { setError("Enter your display name."); return; }
    setError(null);
    const updated = await accountService.updateProfile({ displayName: name, city });
    setProfile(updated);
    setMessage(IS_DEMO ? "Demo profile saved on this device. No server account was updated." : "Profile saved to your account.");
  }
  const inputClass = "min-h-12 w-full rounded-button border border-border bg-background px-4 text-base text-text-primary";
  return (
    <div className="max-w-2xl space-y-8">
      <div className="flex items-center gap-4 rounded-card border border-border bg-surface p-6">
        <span aria-hidden="true" className="flex h-16 w-16 items-center justify-center rounded-full bg-primary font-display text-2xl font-bold text-white">{profile.displayName.charAt(0)}</span>
        <div>
          <h2 className="font-display text-2xl font-bold text-text-primary">{profile.displayName}</h2>
          <p className="text-sm text-text-secondary">{profile.email}{IS_DEMO ? " · demo identity, not a real account" : ""}</p>
        </div>
      </div>
      {message ? <div role="status" className="rounded-button border border-success/50 bg-success/10 px-4 py-3 text-sm font-medium text-success">{message}</div> : null}
      <form onSubmit={onSubmit} className="space-y-5 rounded-card border border-border bg-surface p-6">
        <div>
          <label htmlFor="display-name" className="text-sm font-semibold text-text-primary">Display name</label>
          <input id="display-name" value={name} onChange={(e) => setName(e.target.value)} className={`${inputClass} mt-2`} autoComplete="name" />
        </div>
        <div>
          <label htmlFor="city" className="text-sm font-semibold text-text-primary">City</label>
          <input id="city" value={city} onChange={(e) => setCity(e.target.value)} className={`${inputClass} mt-2`} autoComplete="address-level2" />
        </div>
        <div>
          <label htmlFor="profile-email" className="text-sm font-semibold text-text-primary">Email</label>
          <input id="profile-email" value={profile.email} disabled className={`${inputClass} mt-2 opacity-60`} />
          <p className="mt-2 text-xs text-text-secondary">{IS_DEMO ? "Email change needs backend verification — disabled in demo." : "Email change needs re-verification and is not available yet."}</p>
        </div>
        <Button type="submit">{IS_DEMO ? "Save demo profile" : "Save profile"}</Button>
      </form>
      <div className="rounded-card border border-border bg-surface p-6">
        <h2 className="font-display text-xl font-bold text-text-primary">Session</h2>
        <p className="mt-2 text-sm text-text-secondary">{IS_DEMO ? "Demo preview only. Signing out switches back to guest; saved events and demo bookings stay on this device." : "Signing out revokes this session on the server."}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Button type="button" variant="secondary" onClick={() => { signOut(); router.push(routes.home); }}>{IS_DEMO ? "Sign out (demo)" : "Sign out"}</Button>
          {IS_DEMO ? <ButtonLink href={`${routes.signIn}?expired=1`} variant="ghost">Preview session-expired state</ButtonLink> : null}
        </div>
      </div>
    </div>
  );
}

export function NotificationsClient() {
  const notifications = useAccountData(() => accountService.listNotifications());
  const prefsState = useAccountData(() => accountService.getPreferences());
  const [message, setMessage] = useState<string | null>(null);
  if (notifications.error || prefsState.error) return <ErrorBox message={notifications.error ?? prefsState.error ?? "Error"} />;
  if (!notifications.data || !prefsState.data) return <Loading />;
  const prefs = prefsState.data;
  async function togglePref(key: keyof NotificationPreferences) {
    const next = { ...prefs, [key]: !prefs[key] };
    prefsState.setData(await accountService.updatePreferences(next));
    setMessage(IS_DEMO ? "Demo preference saved locally. Nothing will actually be sent." : "Preference saved. Email/push delivery is local capture until a real provider is configured.");
  }
  const prefLabels: [keyof NotificationPreferences, string, string][] = [
    ["bookingUpdates", "Booking updates", IS_DEMO ? "Confirmation and refund status (demo)" : "Confirmation and refund status"],
    ["eventReminders", "Event reminders", IS_DEMO ? "Before your events start (demo)" : "Before your events start"],
    ["savedEventAlerts", "Saved event alerts", IS_DEMO ? "Selling-fast notices for saved events (demo)" : "Selling-fast notices for saved events"],
    ["organizerNews", "Organizer news", IS_DEMO ? "Announcements from organizers you follow (demo)" : "Announcements from organizers you follow"],
  ];
  return (
    <div className="grid gap-8 xl:grid-cols-[1fr_360px]">
      <div>
        {notifications.data.length === 0
          ? <EmptyState title="No notifications" description={IS_DEMO ? "Demo notifications will appear here." : "Booking and account notifications will appear here."} />
          : (
            <ul className="space-y-3">
              {notifications.data.map((n: AccountNotification) => (
                <li key={n.id} className={`rounded-card border p-5 ${n.read ? "border-border bg-surface" : "border-primary/60 bg-surface"}`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <h3 className="font-display text-lg font-bold text-text-primary">{n.title}</h3>
                    {!n.read ? <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-bold text-white">New</span> : null}
                  </div>
                  <p className="mt-2 text-sm leading-6 text-text-secondary">{n.body}</p>
                  <p className="mt-2 text-xs text-text-secondary">{formatEventDate(n.createdAt, "UTC")}</p>
                  <div className="mt-3 flex flex-wrap gap-3">
                    {n.href ? <Link href={n.href} className="inline-flex min-h-11 items-center font-semibold text-accent underline">Open</Link> : null}
                    {!n.read ? (
                      <button type="button" onClick={async () => notifications.setData(await accountService.markNotificationRead(n.id))} className="inline-flex min-h-11 items-center font-semibold text-text-primary underline">
                        Mark as read
                      </button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
      </div>
      <div className="rounded-card border border-border bg-surface p-6 xl:self-start">
        <h2 className="font-display text-xl font-bold text-text-primary">{IS_DEMO ? "Preferences (draft)" : "Preferences"}</h2>
        <p className="mt-2 text-sm leading-6 text-text-secondary">{IS_DEMO ? "Stored locally in demo mode." : "Saved to your account. Delivery stays local capture until a real email/push provider is configured."}</p>
        {message ? <p role="status" className="mt-3 text-sm font-medium text-success">{message}</p> : null}
        <ul className="mt-5 space-y-2">
          {prefLabels.map(([key, label, hint]) => (
            <li key={key}>
              <label className="flex min-h-11 cursor-pointer items-start justify-between gap-4 rounded-button px-2 py-2 hover:bg-surface-raised">
                <span><span className="block text-sm font-semibold text-text-primary">{label}</span><span className="block text-xs text-text-secondary">{hint}</span></span>
                <input type="checkbox" checked={prefs[key]} onChange={() => void togglePref(key)} className="mt-1 h-5 w-5 shrink-0 accent-[#8055ff]" aria-label={label} />
              </label>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function AccountLoadingIcon() {
  return <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />;
}
