"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { StudioLoading, useStudioOrg } from "./studio-shell";

const MEMBERS = [
  { name: "Elara Demo", email: "elara@example.com", role: "Owner (demo)", permissions: "All Studio actions (preview)" },
  { name: "Alex Morgan", email: "alex.morgan@example.com", role: "Event manager (demo)", permissions: "Events, attendees (scoped)" },
  { name: "Priya Shah", email: "priya.shah@example.com", role: "Box office (demo)", permissions: "Attendees, reports (scoped)" },
  { name: "Jordan Lee", email: "jordan.lee@example.com", role: "Staff (demo)", permissions: "Future mobile check-in only" },
];

export function StudioSettingsClient() {
  const { org, orgId } = useStudioOrg();
  const [edited, setEdited] = useState<{ name: string; city: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [prefs, setPrefs] = useState({ salesDigest: true, refundAlerts: true, reviewAlerts: false });
  const name = edited?.name ?? org?.name ?? "";
  const city = edited?.city ?? org?.city ?? "";
  const setName = (value: string) => setEdited({ name: value, city });
  const setCity = (value: string) => setEdited({ name, city: value });
  if (!org) return <StudioLoading />;
  const inputClass = "min-h-12 w-full rounded-button border border-border bg-background px-4 text-base text-text-primary";
  function onSubmit(event: FormEvent) {
    event.preventDefault();
    try {
      window.localStorage.setItem(`ventora-studio-settings-${orgId}`, JSON.stringify({ name, city, prefs }));
    } catch { /* demo */ }
    setMessage("Demo settings saved on this device. No organization record was changed on a server.");
  }
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <form onSubmit={onSubmit} className="space-y-5 rounded-card border border-border bg-surface p-6 xl:self-start">
        <h2 className="font-display text-xl font-bold text-text-primary">Organization profile (demo)</h2>
        {message ? <p role="status" className="text-sm font-medium text-success">{message}</p> : null}
        <div>
          <label htmlFor="org-name" className="text-sm font-semibold text-text-primary">Organization name</label>
          <input id="org-name" value={name} onChange={(e) => setName(e.target.value)} className={`${inputClass} mt-2`} />
        </div>
        <div>
          <label htmlFor="org-city" className="text-sm font-semibold text-text-primary">City</label>
          <input id="org-city" value={city} onChange={(e) => setCity(e.target.value)} className={`${inputClass} mt-2`} />
        </div>
        <div>
          <label htmlFor="org-email" className="text-sm font-semibold text-text-primary">Contact email</label>
          <input id="org-email" value={org.contactEmail} disabled className={`${inputClass} mt-2 opacity-60`} />
          <p className="mt-2 text-xs text-text-secondary">Fictional example.com contact. Changing it needs backend verification.</p>
        </div>
        <fieldset>
          <legend className="text-sm font-semibold text-text-primary">Notification preferences (draft)</legend>
          <ul className="mt-3 space-y-2">
            {([
              ["salesDigest", "Daily sales digest (demo)"],
              ["refundAlerts", "Refund request alerts (demo)"],
              ["reviewAlerts", "Event review alerts (demo)"],
            ] as const).map(([key, label]) => (
              <li key={key}>
                <label className="flex min-h-11 items-center justify-between gap-4 rounded-button px-2 py-2 text-sm font-medium text-text-primary hover:bg-surface-raised">
                  {label}
                  <input type="checkbox" checked={prefs[key]} onChange={() => setPrefs((p) => ({ ...p, [key]: !p[key] }))} className="h-5 w-5 accent-[#8055ff]" aria-label={label} />
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
        <Button type="submit">Save demo settings</Button>
      </form>

      <div className="space-y-6">
        <div className="rounded-card border border-border bg-surface p-6">
          <h2 className="font-display text-xl font-bold text-text-primary">Team members (demo)</h2>
          <p className="mt-2 text-sm leading-6 text-text-secondary">
            Presentation only — permissions are enforced by the API in production, scoped per organization/event.
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead><tr className="text-xs uppercase tracking-wide text-text-secondary">
                <th scope="col" className="py-2">Member</th><th scope="col" className="py-2">Role</th><th scope="col" className="py-2">Permissions</th>
              </tr></thead>
              <tbody>
                {MEMBERS.map((member) => (
                  <tr key={member.email} className="border-t border-border">
                    <td className="py-3"><span className="font-semibold text-text-primary">{member.name}</span><span className="block text-xs text-text-secondary">{member.email}</span></td>
                    <td className="py-3">{member.role}</td>
                    <td className="py-3 text-text-secondary">{member.permissions}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button type="button" variant="secondary" className="mt-4" onClick={() => setMessage("Invitations are an OpenAPI contract gap — no email was sent and no member was added.")}>
            Invite member
          </Button>
        </div>
        <div className="rounded-card border border-border bg-surface p-6">
          <h2 className="font-display text-xl font-bold text-text-primary">Contract gaps (honest list)</h2>
          <ul className="mt-3 list-inside list-disc space-y-1.5 text-sm leading-6 text-text-secondary">
            <li>Organization team invitations &amp; organizer onboarding endpoints</li>
            <li>Promo-code administration</li>
            <li>Media upload signing (poster/cover)</li>
            <li>Event cancellation workflow</li>
            <li>Email verification &amp; notification preferences</li>
            <li>AI assistance &amp; push notifications</li>
          </ul>
          <p className="mt-3 text-sm text-text-secondary">These are shown as labelled demo/draft states only — never as working server actions.</p>
        </div>
      </div>
    </div>
  );
}
