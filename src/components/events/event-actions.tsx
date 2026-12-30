"use client";

import { useState } from "react";
import { Check, Heart, Share2 } from "lucide-react";
import { useSavedEvents } from "@/stores/saved-events";

export function SaveInlineButton({ eventId, eventTitle }: { eventId: string; eventTitle: string }) {
  const saved = useSavedEvents((state) => state.savedIds.includes(eventId));
  const toggle = useSavedEvents((state) => state.toggle);
  return (
    <button
      type="button"
      aria-pressed={saved}
      onClick={() => toggle(eventId)}
      className="inline-flex min-h-11 items-center gap-2 rounded-button border border-border bg-surface px-4 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-raised"
    >
      <Heart aria-hidden="true" className={`h-4 w-4 ${saved ? "fill-primary text-primary" : ""}`} />
      {saved ? "Saved" : "Save"} <span className="sr-only">{eventTitle}</span>
    </button>
  );
}

export function ShareButton({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch {
        /* user cancelled — fall through to copy */
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }
  return (
    <button
      type="button"
      onClick={share}
      className="inline-flex min-h-11 items-center gap-2 rounded-button border border-border bg-surface px-4 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-raised"
    >
      {copied ? (
        <Check aria-hidden="true" className="h-4 w-4 text-success" />
      ) : (
        <Share2 aria-hidden="true" className="h-4 w-4" />
      )}
      <span aria-live="polite">{copied ? "Link copied" : "Share"}</span>
    </button>
  );
}

import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { ArrowLeft } from "lucide-react";

const DISCOVERY_PATH_KEY = "ventora-discovery-path";

/** Remember the current discovery URL (filters included) for back navigation. */
export function RememberDiscoveryPath() {
  useEffect(() => {
    try {
      sessionStorage.setItem(
        DISCOVERY_PATH_KEY,
        window.location.pathname + window.location.search,
      );
    } catch {
      /* storage unavailable — back link falls back to category */
    }
  }, []);
  return null;
}

/** Back link preserving discovery filters; only internal /events paths honoured. */
export function BackToResults({ fallback }: { fallback: string }) {
  const href = useSyncExternalStore(
    () => () => {},
    () => {
      try {
        const from = sessionStorage.getItem(DISCOVERY_PATH_KEY);
        return from && /^\/events(\?|$)/.test(from) ? from : fallback;
      } catch {
        return fallback;
      }
    },
    () => fallback,
  );
  return (
    <Link
      href={href}
      className="mt-1 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-text-secondary hover:text-accent"
    >
      <ArrowLeft aria-hidden="true" className="h-4 w-4" />
      Back to results
    </Link>
  );
}
