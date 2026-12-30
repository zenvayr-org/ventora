"use client";

import type { EventDraftInput, VenueLayout } from "@/lib/studio";

/** Local demo persistence for wizard drafts + venue layouts (this device only). */

export interface StoredDraft {
  id: string;
  organizationId: string;
  lifecycle: "DRAFT" | "PENDING_REVIEW";
  updatedAt: string;
  input: EventDraftInput;
  coverName?: string;
}

const DRAFT_KEY = "ventora-studio-drafts-v1";
const LAYOUT_KEY = "ventora-studio-layouts-v1";

export function loadDrafts(): StoredDraft[] {
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as StoredDraft[]) : [];
  } catch { return []; }
}
export function saveDraft(draft: StoredDraft): StoredDraft[] {
  const drafts = loadDrafts().filter((d) => d.id !== draft.id);
  drafts.unshift(draft);
  try { window.localStorage.setItem(DRAFT_KEY, JSON.stringify(drafts)); } catch { /* demo */ }
  return drafts;
}
export function deleteDraft(id: string): StoredDraft[] {
  const drafts = loadDrafts().filter((d) => d.id !== id);
  try { window.localStorage.setItem(DRAFT_KEY, JSON.stringify(drafts)); } catch { /* demo */ }
  return drafts;
}

export function loadLayout(venueId: string): VenueLayout | null {
  try {
    const raw = window.localStorage.getItem(LAYOUT_KEY);
    if (!raw) return null;
    const all = JSON.parse(raw) as Record<string, VenueLayout>;
    return all[venueId] ?? null;
  } catch { return null; }
}
export function saveLayout(layout: VenueLayout) {
  try {
    const raw = window.localStorage.getItem(LAYOUT_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, VenueLayout>) : {};
    all[layout.venueId] = layout;
    window.localStorage.setItem(LAYOUT_KEY, JSON.stringify(all));
  } catch { /* demo */ }
}
