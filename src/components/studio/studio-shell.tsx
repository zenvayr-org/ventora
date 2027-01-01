"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3, CalendarDays, Home, MapPin, Menu, Settings, Users, X,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import type { Organization } from "@/services/contracts";
import { routes } from "@/lib/routes";
import { IS_DEMO, identityService, studioService } from "@/services";
import { BecomeOrganizerForm } from "./become-organizer-form";
import { useDemoSession } from "@/stores/demo-session";
import { useApiSessionSync } from "@/stores/api-session";
import { DemoBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";

const NAV = [
  { label: "Overview", href: routes.studio, icon: Home },
  { label: "Events", href: routes.studioEvents, icon: CalendarDays },
  { label: "Venues", href: routes.studioVenues, icon: MapPin },
  { label: "Attendees", href: routes.studioAttendees("occ-after-hours-live"), icon: Users, match: "/studio/occurrences" },
  { label: "Analytics", href: routes.studioAnalytics, icon: BarChart3 },
  { label: "Settings", href: routes.studioSettings, icon: Settings },
];

const ORG_KEY = "ventora-studio-org";

export function useStudioOrg() {
  const [orgs, setOrgs] = useState<Organization[]>([]);
  const [loaded, setLoaded] = useState(IS_DEMO);
  const [orgId, setOrgIdState] = useState(() => IS_DEMO ? "org-after-hours-touring" : ((typeof window !== "undefined" ? window.localStorage.getItem(ORG_KEY) : null) ?? ""));
  useEffect(() => {
    let active = true;
    const load = () => studioService.listOrganizations().then((list) => {
      if (!active) return;
      setOrgs(list);
      setLoaded(true);
      setOrgIdState((current) => (list.some((o) => o.id === current) ? current : (list[0]?.id ?? "")));
    }).catch(() => { if (active) setLoaded(true); });
    load();
    const onOrg = (event: Event) => setOrgIdState((event as CustomEvent<string>).detail);
    const onRefresh = () => load();
    window.addEventListener("ventora-studio-org", onOrg);
    window.addEventListener("ventora-studio-orgs-refresh", onRefresh);
    return () => { active = false; window.removeEventListener("ventora-studio-org", onOrg); window.removeEventListener("ventora-studio-orgs-refresh", onRefresh); };
  }, []);
  const setOrgId = (id: string) => {
    setOrgIdState(id);
    try { window.localStorage.setItem(ORG_KEY, id); } catch { /* demo */ }
    window.dispatchEvent(new CustomEvent("ventora-studio-org", { detail: id }));
  };
  return { orgs, orgId, setOrgId, loaded, org: orgs.find((o) => o.id === orgId) };
}

export function StudioShell({
  title, subtitle, actions, children,
}: { title: string; subtitle?: string; actions?: ReactNode; children: ReactNode }) {
  const pathname = usePathname();
  const role = useDemoSession((s) => s.role);
  const setRole = useDemoSession((s) => s.setRole);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { orgs, orgId, setOrgId, loaded } = useStudioOrg();
  const [signedIn, setSignedIn] = useState<boolean | null>(IS_DEMO ? true : null);
  useEffect(() => {
    if (IS_DEMO) return;
    let active = true;
    identityService.me().then((profile) => { if (active) setSignedIn(Boolean(profile)); }).catch(() => { if (active) setSignedIn(false); });
    return () => { active = false; };
  }, []);
  useApiSessionSync();

  const nav = (
    <nav aria-label="Studio">
      <ul className="space-y-1">
        {NAV.map(({ label, href, icon: Icon, match }) => {
          const active = match ? pathname.startsWith(match) : pathname === href || (href !== routes.studio && pathname.startsWith(href));
          return (
            <li key={label}>
              <Link href={href} aria-current={active ? "page" : undefined} onClick={() => setDrawerOpen(false)}
                className={`flex min-h-11 items-center gap-3 rounded-button px-4 text-sm font-semibold transition-colors ${active ? "bg-primary text-white" : "text-text-primary hover:bg-surface-raised"}`}>
                <Icon aria-hidden="true" className="h-5 w-5" />{label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );

  return (
    <div className="mx-auto grid w-full max-w-[1440px] lg:grid-cols-[260px_1fr]">
      <aside className="hidden border-r border-border bg-surface/60 p-4 lg:block lg:min-h-[calc(100vh-4rem)]">
        <p className="px-2 pb-1 font-display text-lg font-bold text-text-primary">VENTORA <span className="text-accent">Studio</span></p>
        <p className="px-2 pb-4 text-xs text-text-secondary">{IS_DEMO ? "Organizer workspace " : "Organizer workspace"}</p>
        {nav}
        <p className="mt-6 px-2 text-xs leading-5 text-text-secondary">
Only organization members can access this workspace.
        </p>
      </aside>
      <div className="min-w-0 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" aria-expanded={drawerOpen} aria-label={drawerOpen ? "Close Studio menu" : "Open Studio menu"}
            onClick={() => setDrawerOpen((o) => !o)}
            className="flex h-11 w-11 items-center justify-center rounded-button border border-border text-text-primary lg:hidden">
            {drawerOpen ? <X aria-hidden="true" className="h-5 w-5" /> : <Menu aria-hidden="true" className="h-5 w-5" />}
          </button>
          <label className="flex items-center gap-2 text-sm font-semibold text-text-secondary">
            Organization
            <select aria-label={IS_DEMO ? "Organization" : "Organization"} value={orgId} onChange={(e) => setOrgId(e.target.value)}
              className="min-h-11 rounded-button border border-border bg-surface px-3 text-sm font-semibold text-text-primary">
              {orgs.length === 0 ? <option value={orgId}>{IS_DEMO ? "After Hours Touring" : "No organization yet"}</option> : null}
              {orgs.map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}
            </select>
          </label>
          <DemoBadge label={IS_DEMO ? "Studio" : "Studio"} />
          <div className="ml-auto flex flex-wrap gap-3">{actions}</div>
        </div>
        {drawerOpen ? <div className="mt-4 rounded-card border border-border bg-surface p-3 lg:hidden">{nav}</div> : null}
        <h1 className="mt-6 font-display text-4xl font-bold tracking-tight text-text-primary">{title}</h1>
        {subtitle ? <p className="mt-2 max-w-3xl text-text-secondary">{subtitle}</p> : null}
        {!IS_DEMO && (signedIn === null || !loaded) ? (
          <div className="mt-8"><StudioLoading /></div>
        ) : !IS_DEMO && !signedIn ? (
          <div role="status" className="mt-6 rounded-card border border-border bg-surface p-6">
            <h2 className="font-display text-xl font-bold text-text-primary">Sign in to open Studio</h2>
            <p className="mt-2 text-sm leading-6 text-text-secondary">Sign in with your VENTORA account to manage your organization, events and sales.</p>
            <ButtonLink href={`${routes.signIn}?next=${encodeURIComponent(pathname)}`} className="mt-4">Sign in</ButtonLink>
          </div>
        ) : !IS_DEMO && orgs.length === 0 ? (
          <div className="mt-2">
            <p className="max-w-2xl text-sm leading-6 text-text-secondary">You do not have an organization yet. Create one to start using Studio.</p>
            <BecomeOrganizerForm onCreated={(org) => {
              setRole("organizer");
              window.dispatchEvent(new Event("ventora-studio-orgs-refresh"));
              setOrgId(org.id);
            }} />
          </div>
        ) : (
          <>
            {IS_DEMO && role !== "organizer" && role !== "admin" ? (
              <div role="status" className="mt-6 rounded-card border border-warning/50 bg-warning/10 p-5">
                <h2 className="font-display text-lg font-bold text-warning">Organizer access</h2>
                <p className="mt-2 text-sm leading-6 text-text-secondary">You are signed in as <strong className="text-text-primary">{role}</strong>. Only authorized organization members can open Studio.</p>
                <button type="button" onClick={() => setRole("organizer")} className="mt-4 inline-flex min-h-11 items-center rounded-button bg-primary px-5 text-sm font-semibold text-white hover:bg-primary-hover">Open organizer studio</button>
              </div>
            ) : null}
            <div className="mt-8">{children}</div>
          </>
        )}
        <p className="mt-10 text-xs text-text-secondary">
          <ButtonLink href={routes.home} variant="ghost" className="px-0">← Back to VENTORA home</ButtonLink>
        </p>
      </div>
    </div>
  );
}

export function StudioLoading() {
  return <div aria-busy="true" className="space-y-4"><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0,1,2,3].map((i) => <div key={i} className="h-28 animate-pulse rounded-card border border-border bg-surface" />)}</div><div className="h-72 animate-pulse rounded-card border border-border bg-surface" /><p className="sr-only">Loading Studio…</p></div>;
}
export function StudioError({ message }: { message: string }) {
  return <div role="alert" className="rounded-button border border-error/60 bg-error/10 px-4 py-3 text-sm font-medium text-error">{message}</div>;
}

/** Accessible SVG line/area chart derived from data points. */
export function SalesChart({ points, formatValue }: { points: { label: string; value: number }[]; formatValue: (v: number) => string }) {
  if (points.length === 0) return <p className="text-sm text-text-secondary">No paid sales in this scope yet.</p>;
  const width = 640; const height = 220; const pad = 36;
  const max = Math.max(...points.map((p) => p.value), 1);
  const x = (i: number) => pad + (points.length === 1 ? (width - pad * 2) / 2 : (i / (points.length - 1)) * (width - pad * 2));
  const y = (v: number) => height - pad - (v / max) * (height - pad * 2);
  const line = points.map((p, i) => `${x(i)},${y(p.value)}`).join(" ");
  return (
    <figure>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Sales chart, peak ${formatValue(max)}`} className="w-full">
        {[0, 0.5, 1].map((f) => (
          <g key={f}>
            <line x1={pad} x2={width - pad} y1={y(max * f)} y2={y(max * f)} stroke="#343a49" strokeDasharray="3 4" />
            <text x={4} y={y(max * f) + 4} fill="#c1c3cf" fontSize="11">{formatValue(max * f)}</text>
          </g>
        ))}
        <polyline points={`${pad},${height - pad} ${line} ${width - pad},${height - pad}`} fill="#8055ff" opacity="0.18" stroke="none" />
        <polyline points={line} fill="none" stroke="#8055ff" strokeWidth="2.5" />
        {points.map((p, i) => (
          <g key={p.label}>
            <circle cx={x(i)} cy={y(p.value)} r="4" fill="#f5f5f7" stroke="#8055ff" strokeWidth="2" />
            <text x={x(i)} y={height - 12} textAnchor="middle" fill="#c1c3cf" fontSize="11">{p.label}</text>
          </g>
        ))}
      </svg>
      <figcaption className="sr-only">
        <table><caption>Sales data</caption><tbody>
          {points.map((p) => <tr key={p.label}><th scope="row">{p.label}</th><td>{formatValue(p.value)}</td></tr>)}
        </tbody></table>
      </figcaption>
    </figure>
  );
}

export function BarRows({ rows, formatValue }: { rows: { label: string; value: number; hint?: string }[]; formatValue: (v: number) => string }) {
  const max = Math.max(...rows.map((r) => r.value), 1);
  if (rows.length === 0) return <p className="text-sm text-text-secondary">No data in this scope.</p>;
  return (
    <ul className="space-y-4">
      {rows.map((row) => (
        <li key={row.label}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-semibold text-text-primary">{row.label}{row.hint ? <span className="block text-xs font-normal text-text-secondary">{row.hint}</span> : null}</span>
            <span className="font-display font-bold text-text-primary">{formatValue(row.value)}</span>
          </div>
          <div aria-hidden="true" className="mt-1.5 h-3 overflow-hidden rounded-full bg-surface-raised">
            <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(2, (row.value / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
