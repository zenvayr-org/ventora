"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Check, Plus, Trash2, Upload } from "lucide-react";
import { slugify, validateWizardStep, type EventDraftInput } from "@/lib/studio";
import { routes } from "@/lib/routes";
import { IS_DEMO, catalogService, studioService } from "@/services";
import { Button, ButtonLink } from "@/components/ui/button";
import { StudioError, StudioLoading, useStudioOrg } from "./studio-shell";
import { loadDrafts, saveDraft, type StoredDraft } from "./studio-drafts";
import { LifecycleBadge } from "./studio-events";

const STEPS = ["Details", "Venue & schedule", "Tickets", "Review"];
const inputClass = "min-h-12 w-full rounded-button border border-border bg-background px-4 text-base text-text-primary";
const labelClass = "text-sm font-semibold text-text-primary";

const emptyDraft: EventDraftInput = {
  title: "", slug: "", categoryId: "music", description: "",
  venueId: IS_DEMO ? "venue-rivermere" : "", layoutVersionId: IS_DEMO ? "layout-rivermere-v1" : "",
  startsAtLocal: "", endsAtLocal: "", timeZone: "America/Los_Angeles",
  salesStartLocal: "", salesEndLocal: "",
  ticketTypes: [{ name: "Standard", kind: "RESERVED", priceDollars: "60", quantity: "120" }],
};

function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <div className="mt-2">{children}</div>
      {error ? <p role="alert" className="mt-2 text-sm font-medium text-error">{error}</p> : null}
    </div>
  );
}

export function StudioWizardClient({ eventId }: { eventId?: string }) {
  const router = useRouter();
  const { orgId } = useStudioOrg();
  const [step, setStep] = useState(0);
  const [storedDraft] = useState(() =>
    typeof window !== "undefined" && eventId ? loadDrafts().find((d) => d.id === eventId) ?? null : null);
  const [draft, setDraft] = useState<EventDraftInput>(() => storedDraft?.input ?? emptyDraft);
  const [draftId, setDraftId] = useState<string | null>(eventId && eventId.startsWith("draft-") ? eventId : null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [loaded, setLoaded] = useState(!eventId || Boolean(storedDraft));
  const [publishedNote, setPublishedNote] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [coverName, setCoverName] = useState<string | undefined>(() => storedDraft?.coverName);
  const [venues, setVenues] = useState<{ id: string; name: string; city: string }[]>([]);
  const [layouts, setLayouts] = useState<{ id: string; version: number; state: string; seatCount: number }[]>([]);
  const [busy, setBusy] = useState(false);
  const [categories, setCategories] = useState<{ id: string; label: string }[]>([]);
  const coverInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const loadVenues = IS_DEMO
      ? catalogService.listVenues()
      : studioService.listOrgVenues(orgId).catch(() => catalogService.listVenues());
    loadVenues.then((list) => {
      setVenues(list);
      if (!IS_DEMO && list.length) {
        setDraft((d) => (d.venueId ? d : { ...d, venueId: list[0].id }));
      }
    }).catch(() => {});
    catalogService.listCategories().then(setCategories).catch(() => {});
  }, [orgId]);

  useEffect(() => {
    if (IS_DEMO || !draft.venueId) return;
    studioService.listLayouts(draft.venueId)
      .then((list) => {
        const published = list.filter((l) => l.state === "PUBLISHED");
        setLayouts(published);
        setDraft((d) => (d.layoutVersionId ? d : { ...d, layoutVersionId: published[0]?.id ?? "" }));
      })
      .catch(() => setLayouts([]));
  }, [draft.venueId]);

  useEffect(() => {
    if (!eventId) return;
    let active = true;
    if (storedDraft) return;
    studioService.listEvents(orgId).then(async (events) => {
      if (!active) return;
      const event = events.find((e) => e.id === eventId);
      if (event) {
        const detail = await catalogService.getEventBySlug(event.slug).catch(() => null);
        if (!active) return;
        const occurrence = event.nextOccurrence;
        setDraft({
          title: event.title, slug: event.slug, categoryId: event.categoryId,
          description: detail?.description ?? "",
          venueId: occurrence?.venueId ?? "venue-rivermere",
          layoutVersionId: occurrence?.layoutVersionId ?? "",
          startsAtLocal: occurrence ? occurrence.startsAtUtc.slice(0, 16) : "",
          endsAtLocal: occurrence ? occurrence.endsAtUtc.slice(0, 16) : "",
          timeZone: occurrence?.timeZone ?? "America/Los_Angeles",
          salesStartLocal: "", salesEndLocal: "",
          ticketTypes: occurrence?.ticketTypes.map((t) => ({
            name: t.name, kind: t.kind,
            priceDollars: String(t.unitPrice.amountMinor / 100), quantity: "120",
          })) ?? emptyDraft.ticketTypes,
        });
        if (!IS_DEMO) {
          setPublishedNote(`Lifecycle: ${event.lifecycle}. Saving here creates a new server draft event; the existing listing is not mutated. Use lifecycle actions on the event page to submit/publish.`);
        } else if (event.lifecycle === "PUBLISHED" && event.ticketsSold > 0) {
          setPublishedNote(`Published demo event with ${event.ticketsSold} tickets sold: ticket types already sold cannot be deleted or repriced destructively in this preview. Saving creates a local draft copy — the published listing is not changed.`);
        } else if (event.lifecycle !== "DRAFT") {
          setPublishedNote(`Lifecycle: ${event.lifecycle}. Saving here creates a local demo draft; no server state changes.`);
        }
      }
      setLoaded(true);
    }).catch(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, [eventId, orgId, storedDraft]);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [dirty]);

  const update = (patch: Partial<EventDraftInput>) => { setDraft((d) => ({ ...d, ...patch })); setDirty(true); };
  const allErrors = useMemo(() => [0, 1, 2].flatMap((s) => Object.values(validateWizardStep(s, draft))), [draft]);

  function persist(lifecycle: StoredDraft["lifecycle"]): StoredDraft {
    const id = draftId ?? `draft-${Date.now().toString(36)}`;
    setDraftId(id);
    const stored: StoredDraft = {
      id, organizationId: orgId, lifecycle, updatedAt: new Date().toISOString(), input: draft, coverName,
    };
    saveDraft(stored);
    setDirty(false);
    return stored;
  }
  async function onSaveDraft() {
    if (IS_DEMO) {
      persist("DRAFT");
      setMessage("Draft saved on this device (demo). Nothing was sent to a server.");
      return;
    }
    if (allErrors.length > 0) { setMessage("Fix the highlighted steps before saving."); return; }
    setBusy(true);
    try {
      const created = await studioService.createEventFromDraft(orgId, draft);
      setDirty(false);
      setMessage(`Server draft created (${created.lifecycle}). Opening it…`);
      setTimeout(() => router.push(routes.studioEvent(created.eventId)), 600);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not create the server draft.");
    } finally { setBusy(false); }
  }
  function onNext(event: FormEvent) {
    event.preventDefault();
    const stepErrors = validateWizardStep(step, draft);
    setErrors(stepErrors);
    if (Object.keys(stepErrors).length > 0) return;
    setStep((s) => Math.min(3, s + 1));
  }
  async function onSubmitReview() {
    if (allErrors.length > 0) { setMessage("Fix the highlighted steps before submitting for review."); return; }
    if (IS_DEMO) {
      const stored = persist("PENDING_REVIEW");
      setMessage("Submitted for review (simulated). This is not publishing — an admin would review it in production.");
      setTimeout(() => router.push(routes.studioEvent(stored.id)), 700);
      return;
    }
    setBusy(true);
    try {
      const created = await studioService.createEventFromDraft(orgId, draft);
      const next = await studioService.eventAction(created.eventId, "submit");
      setDirty(false);
      setMessage(`Submitted for platform review (${next}). This is not publishing — an admin approves before it can go live.`);
      setTimeout(() => router.push(routes.studioEvent(created.eventId)), 700);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Could not submit for review.");
    } finally { setBusy(false); }
  }

  if (!loaded) return <StudioLoading />;
  return (
    <div className="space-y-8">
      {publishedNote ? <div role="status" className="rounded-button border border-warning/50 bg-warning/10 px-4 py-3 text-sm font-medium text-warning">{publishedNote}</div> : null}
      {message ? <div role="status" className="rounded-button border border-success/50 bg-success/10 px-4 py-3 text-sm font-medium text-success">{message}</div> : null}
      <ol aria-label="Event creation steps" className="flex flex-wrap items-center gap-2 sm:gap-3">
        {STEPS.map((label, index) => (
          <li key={label} className="flex items-center gap-2 sm:gap-3">
            <button type="button" onClick={() => { if (index < step) setStep(index); }} aria-current={index === step ? "step" : undefined}
              className={`flex min-h-11 items-center gap-2 text-sm font-semibold ${index === step ? "text-text-primary" : "text-text-secondary"}`}>
              <span aria-hidden="true" className={`flex h-8 w-8 items-center justify-center rounded-full text-xs ${index <= step ? "bg-primary text-white" : "border border-border"}`}>
                {index < step ? <Check className="h-4 w-4" /> : index + 1}
              </span>{label}
            </button>
            {index < STEPS.length - 1 ? <span aria-hidden="true" className="h-px w-6 bg-border sm:w-10" /> : null}
          </li>
        ))}
      </ol>

      <form onSubmit={onNext} noValidate>
        {step === 0 ? (
          <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
            <div className="space-y-5 rounded-card border border-border bg-surface p-6">
              <Field id="title" label="Event name *" error={errors.title}>
                <input id="title" value={draft.title} onChange={(e) => update({ title: e.target.value, slug: draft.slug || slugify(e.target.value) })} className={inputClass} placeholder="After Hours Live" />
              </Field>
              <Field id="slug" label="Slug *" error={errors.slug}>
                <input id="slug" value={draft.slug} onChange={(e) => update({ slug: e.target.value })} className={inputClass} placeholder="after-hours-live" />
              </Field>
              <Field id="category" label="Category *" error={errors.categoryId}>
                <select id="category" value={draft.categoryId} onChange={(e) => update({ categoryId: e.target.value })} className={inputClass}>
                  {(categories.length ? categories : [{ id: "music", label: "Music" }]).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </Field>
              <Field id="description" label="Description *" error={errors.description}>
                <textarea id="description" value={draft.description} onChange={(e) => update({ description: e.target.value })} rows={5} className={`${inputClass} py-3`} placeholder="A high-energy live performance…" />
              </Field>
            </div>
            <div className="rounded-card border border-border bg-surface p-6 xl:self-start">
              <h2 className="font-display text-xl font-bold text-text-primary">Event poster</h2>
              <p className="mt-2 text-sm text-text-secondary">{IS_DEMO ? "Local preview only — the file never leaves this device." : "Local preview only — poster upload is not wired yet, so the file never leaves this device."}</p>
              <input ref={coverInput} type="file" accept="image/*" className="sr-only" aria-label="Upload poster (local preview)"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setCoverName(file.name);
                  setCoverUrl(URL.createObjectURL(file));
                  setDirty(true);
                }} />
              <button type="button" onClick={() => coverInput.current?.click()}
                className="mt-4 flex min-h-28 w-full flex-col items-center justify-center gap-2 rounded-card border border-dashed border-border px-4 text-sm font-semibold text-text-primary hover:border-accent">
                <Upload aria-hidden="true" className="h-6 w-6 text-accent" />
                {coverName ?? "Upload poster (preview)"}
                <span className="text-xs font-normal text-text-secondary">JPG, PNG or WEBP · stays on this device</span>
              </button>
              <div className="relative mt-4 aspect-[16/10] overflow-hidden rounded-card">
                {coverUrl
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={coverUrl} alt="Poster preview (local file)" className="h-full w-full object-cover" />
                  : <Image src="/images/events/after-hours-live.webp" alt="Poster preview" fill sizes="360px" className="object-cover" />}
              </div>
            </div>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="grid gap-5 rounded-card border border-border bg-surface p-6 sm:grid-cols-2">
            <Field id="venue" label="Venue *" error={errors.venueId}>
              <select id="venue" value={draft.venueId} onChange={(e) => update({ venueId: e.target.value })} className={inputClass}>
                {venues.map((v) => <option key={v.id} value={v.id}>{v.name} — {v.city}</option>)}
              </select>
            </Field>
            <Field id="layout" label="Venue layout version">
              <select id="layout" value={draft.layoutVersionId} onChange={(e) => update({ layoutVersionId: e.target.value })} className={inputClass}>
                {IS_DEMO ? (
                  <>
                    <option value="layout-rivermere-v1">Rivermere published v1 (A–H × 20)</option>
                    <option value="layout-velvet-room-v1">Velvet Room published v1</option>
                  </>
                ) : layouts.map((layout) => (
                  <option key={layout.id} value={layout.id}>
                    Published layout v{layout.version} ({layout.seatCount} seats)
                  </option>
                ))}
                <option value="">General admission (no layout)</option>
              </select>
            </Field>
            <Field id="starts" label="Start date & time *" error={errors.startsAtLocal}>
              <input id="starts" type="datetime-local" value={draft.startsAtLocal} onChange={(e) => update({ startsAtLocal: e.target.value })} className={inputClass} />
            </Field>
            <Field id="ends" label="End date & time *" error={errors.endsAtLocal}>
              <input id="ends" type="datetime-local" value={draft.endsAtLocal} onChange={(e) => update({ endsAtLocal: e.target.value })} className={inputClass} />
            </Field>
            <Field id="timezone" label="Timezone *" error={errors.timeZone}>
              <select id="timezone" value={draft.timeZone} onChange={(e) => update({ timeZone: e.target.value })} className={inputClass}>
                <option value="America/Los_Angeles">(UTC−08:00) Pacific Time</option>
                <option value="America/New_York">(UTC−05:00) Eastern Time</option>
                <option value="Europe/London">(UTC+00:00) London</option>
                <option value="Asia/Karachi">(UTC+05:00) Karachi</option>
                <option value="UTC">UTC</option>
              </select>
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field id="sales-start" label="Sales start">
                <input id="sales-start" type="datetime-local" value={draft.salesStartLocal} onChange={(e) => update({ salesStartLocal: e.target.value })} className={inputClass} />
              </Field>
              <Field id="sales-end" label="Sales end" error={errors.salesEndLocal}>
                <input id="sales-end" type="datetime-local" value={draft.salesEndLocal} onChange={(e) => update({ salesEndLocal: e.target.value })} className={inputClass} />
              </Field>
            </div>
            <p className="text-sm text-text-secondary sm:col-span-2">
              Published layout versions are immutable once in use. Design a new version in{" "}
              <a href={routes.studioVenues} className="font-semibold text-accent underline">Venues</a> instead of mutating v1.
            </p>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-5 rounded-card border border-border bg-surface p-6">
            {errors.ticketTypes ? <StudioError message={errors.ticketTypes} /> : null}
            {draft.ticketTypes.map((tier, index) => (
              <fieldset key={index} className="grid gap-4 rounded-card border border-border p-4 sm:grid-cols-[1fr_180px_140px_140px_auto]">
                <legend className="px-2 text-sm font-semibold text-text-primary">Ticket type {index + 1}</legend>
                <Field id={`tier-name-${index}`} label="Name" error={errors[`tier-${index}-name`]}>
                  <input id={`tier-name-${index}`} value={tier.name} onChange={(e) => update({ ticketTypes: draft.ticketTypes.map((t, i) => i === index ? { ...t, name: e.target.value } : t) })} className={inputClass} />
                </Field>
                <Field id={`tier-kind-${index}`} label="Kind">
                  <select id={`tier-kind-${index}`} value={tier.kind} onChange={(e) => update({ ticketTypes: draft.ticketTypes.map((t, i) => i === index ? { ...t, kind: e.target.value as typeof t.kind } : t) })} className={inputClass}>
                    <option value="RESERVED">Reserved seating</option>
                    <option value="GENERAL_ADMISSION">General admission</option>
                  </select>
                </Field>
                <Field id={`tier-price-${index}`} label="Price (USD)" error={errors[`tier-${index}-price`]}>
                  <input id={`tier-price-${index}`} inputMode="decimal" value={tier.priceDollars} onChange={(e) => update({ ticketTypes: draft.ticketTypes.map((t, i) => i === index ? { ...t, priceDollars: e.target.value } : t) })} className={inputClass} />
                </Field>
                <Field id={`tier-qty-${index}`} label="Quantity" error={errors[`tier-${index}-quantity`]}>
                  <input id={`tier-qty-${index}`} inputMode="numeric" value={tier.quantity} onChange={(e) => update({ ticketTypes: draft.ticketTypes.map((t, i) => i === index ? { ...t, quantity: e.target.value } : t) })} className={inputClass} />
                </Field>
                <div className="flex items-end">
                  <button type="button" aria-label={`Remove ticket type ${index + 1}`} disabled={draft.ticketTypes.length === 1}
                    onClick={() => update({ ticketTypes: draft.ticketTypes.filter((_, i) => i !== index) })}
                    className="flex h-12 w-12 items-center justify-center rounded-button border border-border text-error disabled:opacity-40">
                    <Trash2 aria-hidden="true" className="h-5 w-5" />
                  </button>
                </div>
              </fieldset>
            ))}
            <Button type="button" variant="secondary" onClick={() => update({ ticketTypes: [...draft.ticketTypes, { name: "VIP", kind: "RESERVED", priceDollars: "120", quantity: "40" }] })}>
              <Plus aria-hidden="true" className="h-4 w-4" /> Add ticket type
            </Button>
            <p className="text-sm text-text-secondary">{IS_DEMO ? "Promo-code administration is not part of this demo." : "Reserved seats map to ticket types by layout section name (VIP/Standard), else the first reserved type. Promo codes are managed via the API."}</p>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-6 rounded-card border border-border bg-surface p-6">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-display text-2xl font-bold text-text-primary">{draft.title || "Untitled event"}</h2>
              <LifecycleBadge lifecycle="DRAFT" />
            </div>
            {allErrors.length > 0 ? (
              <div role="alert" className="rounded-button border border-error/60 bg-error/10 px-4 py-3 text-sm text-error">
                <p className="font-semibold">Fix before submitting:</p>
                <ul className="mt-1 list-inside list-disc">{allErrors.map((e) => <li key={e}>{e}</li>)}</ul>
              </div>
            ) : <p className="text-sm font-medium text-success">{IS_DEMO ? "All steps validate. Submitting sends this demo draft to “pending review” locally — it does not publish." : "All steps validate. Submitting creates the server event and sends it to platform review — it does not publish."}</p>}
            <dl className="grid gap-4 text-sm sm:grid-cols-2">
              <div><dt className="text-text-secondary">Slug / category</dt><dd className="font-semibold text-text-primary">/{draft.slug} · {draft.categoryId}</dd></div>
              <div><dt className="text-text-secondary">Venue</dt><dd className="font-semibold text-text-primary">{venues.find((v) => v.id === draft.venueId)?.name ?? draft.venueId}</dd></div>
              <div><dt className="text-text-secondary">Schedule</dt><dd className="font-semibold text-text-primary">{draft.startsAtLocal || "—"} → {draft.endsAtLocal || "—"} ({draft.timeZone})</dd></div>
              <div><dt className="text-text-secondary">Layout</dt><dd className="font-semibold text-text-primary">{draft.layoutVersionId || "General admission"}</dd></div>
              <div className="sm:col-span-2"><dt className="text-text-secondary">Description</dt><dd className="text-text-primary">{draft.description || "—"}</dd></div>
              <div className="sm:col-span-2"><dt className="text-text-secondary">Tickets</dt>
                <dd className="font-semibold text-text-primary">{draft.ticketTypes.map((t) => `${t.name} (${t.kind === "RESERVED" ? "reserved" : "GA"}) $${t.priceDollars} × ${t.quantity}`).join(" · ")}</dd></div>
            </dl>
          </div>
        ) : null}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {step > 0 ? <Button type="button" variant="secondary" onClick={() => setStep((s) => s - 1)}>Back</Button> : null}
          <Button type="button" variant="secondary" disabled={busy} onClick={() => void onSaveDraft()}>{IS_DEMO ? "Save draft (demo)" : "Save server draft"}</Button>
          {dirty ? <span className="text-xs font-semibold text-warning">Unsaved changes</span> : null}
          <span className="ml-auto flex gap-3">
            <ButtonLink href={routes.studioEvents} variant="ghost" onClick={(e) => {
              if (dirty && !window.confirm(IS_DEMO ? "Discard unsaved demo changes?" : "Discard unsaved changes?")) e.preventDefault();
            }}>Cancel</ButtonLink>
            {step < 3
              ? <Button type="submit">Continue →</Button>
              : <Button type="button" disabled={busy} onClick={() => void onSubmitReview()}>{IS_DEMO ? "Submit for review (demo)" : "Submit for review"}</Button>}
          </span>
        </div>
      </form>
    </div>
  );
}
