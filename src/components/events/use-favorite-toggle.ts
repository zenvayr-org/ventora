"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { IS_DEMO, catalogService } from "@/services";
import { useSavedEvents } from "@/stores/saved-events";
import { routes } from "@/lib/routes";

let favoritesLoaded = false;

/** API mode: load server favorites once into the saved-events store. */
export function useFavoriteToggle(eventId: string) {
  const router = useRouter();
  const saved = useSavedEvents((state) => state.savedIds.includes(eventId));
  const toggle = useSavedEvents((state) => state.toggle);
  const setSavedIds = useSavedEvents((state) => state.setSavedIds);

  useEffect(() => {
    if (IS_DEMO || favoritesLoaded) return;
    favoritesLoaded = true;
    catalogService
      .listFavoriteEventIds()
      .then(setSavedIds)
      .catch(() => {
        favoritesLoaded = false; // signed out; retry after sign-in
      });
  }, [setSavedIds]);

  async function onToggle() {
    if (IS_DEMO) {
      toggle(eventId);
      return;
    }
    const next = !saved;
    toggle(eventId); // optimistic; reverted on failure
    try {
      await catalogService.setFavorite(eventId, next);
    } catch {
      toggle(eventId);
      router.push(`${routes.signIn}?returnTo=${encodeURIComponent(window.location.pathname)}`);
    }
  }
  return { saved, onToggle };
}
