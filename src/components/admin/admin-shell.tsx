"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarCheck2, FlaskConical, Home, Layers, Menu, ReceiptText, ScrollText,
  Settings, ShieldCheck, Undo2, Users, X,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { routes } from "@/lib/routes";
import { IS_DEMO } from "@/services";
import { useDemoSession } from "@/stores/demo-session";
import { useApiSessionSync } from "@/stores/api-session";
import { DemoBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";

const NAV = [
  { label: "Overview", href: routes.admin, icon: Home },
  { label: "Event moderation", href: routes.adminEvents, icon: CalendarCheck2 },
  { label: "Organizers", href: routes.adminOrganizers, icon: Layers },
  { label: "Users", href: routes.adminUsers, icon: Users },
  { label: "Transactions", href: routes.adminTransactions, icon: ReceiptText },
  { label: "Refund requests", href: routes.adminRefunds, icon: Undo2 },
  { label: "Audit log", href: routes.adminAudit, icon: ScrollText },
  { label: "Settings", href: routes.adminSettings, icon: Settings },
];

/**
 * Dedicated Admin shell — visually distinct from Studio (shield identity,
 * platform scope). Role gating here is presentation only: production admin
 * authorization must be verified by the API on every request.
 */
export function AdminShell({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  const pathname = usePathname();
  const role = useDemoSession((s) => s.role);
  const setRole = useDemoSession((s) => s.setRole);
  const [drawerOpen, setDrawerOpen] = useState(false);
  useApiSessionSync();

  const nav = (
    <nav aria-label="Admin">
      <ul className="space-y-1">
        {NAV.map(({ label, href, icon: Icon }) => {
          const active = href === routes.admin ? pathname === href : pathname.startsWith(href);
          return (
            <li key={label}>
              <Link href={href} aria-current={active ? "page" : undefined} onClick={() => setDrawerOpen(false)}
                className={`flex min-h-11 items-center gap-3 rounded-button px-4 text-sm font-semibold transition-colors ${active ? "bg-primary text-white" : "text-text-primary hover:bg-surface-raised"}`}>
                <Icon aria-hidden="true" className="h-5 w-5 shrink-0" />{label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );

  return (
    <div className="mx-auto grid w-full max-w-[1440px] lg:grid-cols-[260px_1fr]">
      <aside className="hidden border-r border-border bg-[#0e1018] p-4 lg:block lg:min-h-[calc(100vh-4rem)]">
        <p className="px-2 font-display text-lg font-bold text-text-primary">VENTORA<span className="text-accent">.</span></p>
        <p className="mx-2 mb-4 mt-2 inline-flex items-center gap-2 rounded-button bg-surface-raised px-3 py-1.5 text-xs font-semibold text-text-primary">
          <ShieldCheck aria-hidden="true" className="h-4 w-4 text-accent" /> Admin console
        </p>
        {nav}
        <p className="mt-6 px-2 text-xs leading-5 text-text-secondary">
          {IS_DEMO
            ? "Platform scope, separate from organizer Studio. Demo role preview is presentation only — real admin permission is verified server-side in API mode."
            : "Platform scope, separate from organizer Studio. Admin permission is verified server-side on every request; there is no impersonation."}
        </p>
      </aside>
      <div className="min-w-0 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" aria-expanded={drawerOpen} aria-label={drawerOpen ? "Close Admin menu" : "Open Admin menu"}
            onClick={() => setDrawerOpen((o) => !o)}
            className="flex h-11 w-11 items-center justify-center rounded-button border border-border text-text-primary lg:hidden">
            {drawerOpen ? <X aria-hidden="true" className="h-5 w-5" /> : <Menu aria-hidden="true" className="h-5 w-5" />}
          </button>
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold text-text-secondary">
            <FlaskConical aria-hidden="true" className="h-3.5 w-3.5" />
            {IS_DEMO ? "Demo environment — simulated admin data" : "API mode — test payments, local mail capture"}
          </span>
          {IS_DEMO ? <DemoBadge label="No real publication, refund or user action" /> : null}
        </div>
        {drawerOpen ? <div className="mt-4 rounded-card border border-border bg-surface p-3 lg:hidden">{nav}</div> : null}
        <h1 className="mt-6 font-display text-4xl font-bold tracking-tight text-text-primary">{title}</h1>
        {subtitle ? <p className="mt-2 max-w-3xl text-text-secondary">{subtitle}</p> : null}
        {role !== "admin" ? (
          <div role="status" className="mt-8 rounded-card border border-warning/50 bg-warning/10 p-6">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold text-warning">
              <ShieldCheck aria-hidden="true" className="h-5 w-5" /> {IS_DEMO ? "Admin preview required" : "Platform admin sign-in required"}
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">
              {IS_DEMO ? (
                <>You are previewing as <strong className="text-text-primary">{role}</strong>. Admin data is hidden
                until you switch to the explicit admin demo preview. This switch is presentation only and grants
                no real permission — production admin access is authorized by the API, never by the browser.</>
              ) : (
                <>Admin data needs a signed-in platform admin (support accounts are read-only).
                Authorization is enforced by the API on every request, never by the browser.</>
              )}
            </p>
            {IS_DEMO ? (
              <button type="button" onClick={() => setRole("admin")}
                className="mt-5 inline-flex min-h-11 items-center rounded-button bg-primary px-5 text-sm font-semibold text-white hover:bg-primary-hover">
                Switch to admin demo preview
              </button>
            ) : (
              <ButtonLink href={routes.signIn} className="mt-5">Sign in</ButtonLink>
            )}
          </div>
        ) : (
          <div className="mt-8">{children}</div>
        )}
        <p className="mt-10 text-xs text-text-secondary">
          <ButtonLink href={routes.home} variant="ghost" className="px-0">← Back to VENTORA home</ButtonLink>
        </p>
      </div>
    </div>
  );
}

export function AdminLoading() {
  return (
    <div aria-busy="true" className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className="h-28 animate-pulse rounded-card border border-border bg-surface" />)}
      </div>
      <div className="h-72 animate-pulse rounded-card border border-border bg-surface" />
      <p className="sr-only">Loading Admin…</p>
    </div>
  );
}

export function AdminError({ message }: { message: string }) {
  return (
    <div role="alert" className="rounded-button border border-error/60 bg-error/10 px-4 py-3 text-sm font-medium text-error">
      {message}
    </div>
  );
}

export function StatusPill({ label, tone }: { label: string; tone: "success" | "warning" | "error" | "neutral" | "accent" }) {
  const tones = {
    success: "border-success/50 bg-success/10 text-success",
    warning: "border-warning/50 bg-warning/10 text-warning",
    error: "border-error/50 bg-error/10 text-error",
    neutral: "border-border bg-surface-raised text-text-secondary",
    accent: "border-accent/50 bg-accent/10 text-accent",
  } as const;
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold ${tones[tone]}`}>
      {label}
    </span>
  );
}

export function lifecycleTone(lifecycle: string): "success" | "warning" | "error" | "neutral" | "accent" {
  if (lifecycle === "PUBLISHED") return "success";
  if (lifecycle === "PENDING_REVIEW") return "warning";
  if (lifecycle === "REJECTED" || lifecycle === "CANCELLED") return "error";
  return "neutral";
}

export const prettyStatus = (status: string) =>
  status.toLowerCase().replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export const formatAdminDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(iso));
