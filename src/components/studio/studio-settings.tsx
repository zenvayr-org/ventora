"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { IS_DEMO, studioService } from "@/services";
import type { StudioMember } from "@/services/contracts";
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
  const [members, setMembers] = useState<StudioMember[] | null>(null);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<"MANAGER" | "STAFF">("MANAGER");
  useEffect(() => {
    if (IS_DEMO) return;
    studioService.listMembers(orgId).then(setMembers).catch(() => setMembers([]));
  }, [orgId]);
  const name = edited?.name ?? org?.name ?? "";
  const city = edited?.city ?? org?.city ?? "";
  const setName = (value: string) => setEdited({ name: value, city });
  const setCity = (value: string) => setEdited({ name, city: value });
  if (!org) return <StudioLoading />;
  const inputClass = "min-h-12 w-full rounded-button border border-border bg-background px-4 text-base text-text-primary";
  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (IS_DEMO) {
      try {
        window.localStorage.setItem(`ventora-studio-settings-${orgId}`, JSON.stringify({ name, city, prefs }));
      } catch { /* demo */ }
      setMessage("Demo settings saved on this device. No organization record was changed on a server.");
      return;
    }
    try {
      await studioService.updateOrganization(orgId, name);
      setMessage("Organization name saved on the server. City/contact/notification preferences are not stored yet.");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not save settings.");
    }
  }
  async function invite() {
    try {
      const result = await studioService.inviteMember(orgId, inviteEmail.trim(), inviteRole);
      setMessage(`Invitation created (${result.delivery}). Email delivery is local capture until a real provider is configured.`);
      setInviteEmail("");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not invite member.");
    }
  }
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <form onSubmit={onSubmit} className="space-y-5 rounded-card border border-border bg-surface p-6 xl:self-start">
        <h2 className="font-display text-xl font-bold text-text-primary">{IS_DEMO ? "Organization profile (demo)" : "Organization profile"}</h2>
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
          <p className="mt-2 text-xs text-text-secondary">{IS_DEMO ? "Fictional example.com contact. Changing it needs backend verification." : "Contact email is managed by the platform; changing it needs re-verification."}</p>
        </div>
        <fieldset>
          <legend className="text-sm font-semibold text-text-primary">{IS_DEMO ? "Notification preferences (draft)" : "Notification preferences (not stored yet)"}</legend>
          <ul className="mt-3 space-y-2">
            {([
              ["salesDigest", IS_DEMO ? "Daily sales digest (demo)" : "Daily sales digest"],
              ["refundAlerts", IS_DEMO ? "Refund request alerts (demo)" : "Refund request alerts"],
              ["reviewAlerts", IS_DEMO ? "Event review alerts (demo)" : "Event review alerts"],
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
        <Button type="submit">{IS_DEMO ? "Save demo settings" : "Save settings"}</Button>
      </form>

      <div className="space-y-6">
        <div className="rounded-card border border-border bg-surface p-6">
          <h2 className="font-display text-xl font-bold text-text-primary">{IS_DEMO ? "Team members (demo)" : "Team members"}</h2>
          <p className="mt-2 text-sm leading-6 text-text-secondary">
            {IS_DEMO
              ? "Presentation only — permissions are enforced by the API in production, scoped per organization/event."
              : "Permissions are enforced by the API, scoped per organization. Owners manage members; managers run events; staff check in tickets."}
          </p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead><tr className="text-xs uppercase tracking-wide text-text-secondary">
                <th scope="col" className="py-2">Member</th><th scope="col" className="py-2">Role</th><th scope="col" className="py-2">Permissions</th>
              </tr></thead>
              <tbody>
                {(IS_DEMO
                  ? MEMBERS.map((m) => ({ key: m.email, name: m.name, email: m.email, role: m.role, permissions: m.permissions }))
                  : (members ?? []).map((m) => ({
                      key: m.userId, name: m.displayName, email: m.email,
                      role: `${m.role} · ${m.status}`,
                      permissions: m.role === "OWNER" ? "All Studio actions" : m.role === "MANAGER" ? "Events, attendees, reports" : "Check-in (assigned occurrences)",
                    }))
                ).map((member) => (
                  <tr key={member.key} className="border-t border-border">
                    <td className="py-3"><span className="font-semibold text-text-primary">{member.name}</span><span className="block text-xs text-text-secondary">{member.email}</span></td>
                    <td className="py-3">{member.role}</td>
                    <td className="py-3 text-text-secondary">{member.permissions}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {IS_DEMO ? (
            <Button type="button" variant="secondary" className="mt-4" onClick={() => setMessage("Demo mode: no invitation was sent and no member was added.")}>
              Invite member
            </Button>
          ) : (
            <div className="mt-4 flex flex-wrap gap-3">
              <label className="sr-only" htmlFor="invite-email">Invite email</label>
              <input id="invite-email" type="email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder="teammate@example.com" className="min-h-12 flex-1 rounded-button border border-border bg-background px-4 text-base text-text-primary" />
              <label className="sr-only" htmlFor="invite-role">Invite role</label>
              <select id="invite-role" value={inviteRole} onChange={(e) => setInviteRole(e.target.value as "MANAGER" | "STAFF")} className="min-h-12 rounded-button border border-border bg-background px-3 text-base text-text-primary">
                <option value="MANAGER">Manager</option>
                <option value="STAFF">Staff</option>
              </select>
              <Button type="button" variant="secondary" onClick={() => void invite()}>Invite member</Button>
            </div>
          )}
        </div>
        <div className="rounded-card border border-border bg-surface p-6">
          <h2 className="font-display text-xl font-bold text-text-primary">{IS_DEMO ? "Demo limits (honest list)" : "Not yet available (honest list)"}</h2>
          <ul className="mt-3 list-inside list-disc space-y-1.5 text-sm leading-6 text-text-secondary">
            <li>Genuine payment provider (test double only)</li>
            <li>Real email/push delivery (local capture only)</li>
            <li>Poster/cover upload wiring</li>
            <li>Web camera ticket scanner</li>
            <li>AI recommendations (rules-based only, labelled)</li>
            <li>Payouts &amp; fee/tax configuration</li>
          </ul>
          <p className="mt-3 text-sm text-text-secondary">{IS_DEMO ? "Demo states are labelled — never presented as working server actions." : "Anything not listed as working is not claimed as working."}</p>
        </div>
      </div>
    </div>
  );
}
