"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { identityService } from "@/services";
import { routes } from "@/lib/routes";
import { Button, ButtonLink } from "@/components/ui/button";

/**
 * API-mode organizer onboarding: create an organization for the signed-in
 * user. New organizations start PENDING platform review — honest state,
 * no instant publishing promise.
 */
export function BecomeOrganizerForm({ onCreated }: { onCreated?: (org: { id: string; name: string }) => void } = {}) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const derivedSlug = slug.trim().toLowerCase() || name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const org = await identityService.createOrganization(name.trim(), derivedSlug);
      onCreated?.(org);
      setMessage(
        `Organization “${org.name}” created. You can set up your studio now.`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} If you are not signed in, sign in first.`
          : "Could not create the organization.",
      );
    } finally {
      setBusy(false);
    }
  }

  const inputClass =
    "min-h-12 w-full rounded-button border border-border bg-surface px-4 text-base text-text-primary";
  return (
    <div className="mt-10 max-w-xl rounded-card border border-border bg-surface p-6">
      <h2 className="font-display text-2xl font-bold text-text-primary">Create your organization</h2>
      <p className="mt-2 text-sm leading-6 text-text-secondary">
        Create your organization to start setting up events, venues and ticket sales.
      </p>
      {message ? (
        <div role="status" className="mt-4 rounded-button border border-success/50 bg-success/10 px-4 py-3 text-sm font-medium text-success">
          {message}{" "}
          <Link href={routes.studio} className="font-semibold underline">Open Studio</Link>
        </div>
      ) : null}
      {error ? (
        <div role="alert" className="mt-4 rounded-button border border-error/60 bg-error/10 px-4 py-3 text-sm font-medium text-error">
          {error}{" "}
          <Link href={`${routes.signIn}?returnTo=${encodeURIComponent(routes.becomeOrganizer)}`} className="font-semibold underline">
            Sign in
          </Link>
        </div>
      ) : null}
      <form onSubmit={onSubmit} className="mt-5 space-y-4">
        <div>
          <label htmlFor="org-name" className="text-sm font-semibold text-text-primary">Organization name</label>
          <input id="org-name" value={name} onChange={(e) => setName(e.target.value)} required className={`${inputClass} mt-2`} placeholder="e.g. After Hours Touring" />
        </div>
        <div>
          <label htmlFor="org-slug" className="text-sm font-semibold text-text-primary">URL slug</label>
          <input id="org-slug" value={slug} onChange={(e) => setSlug(e.target.value)} pattern="[a-z0-9]+(-[a-z0-9]+)*" className={`${inputClass} mt-2`} placeholder="e.g. after-hours-touring" />
        </div>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" disabled={busy}>{busy ? "Creating…" : "Create organization"}</Button>
          <ButtonLink href={routes.studio} variant="secondary">Open Studio</ButtonLink>
        </div>
      </form>
    </div>
  );
}
