"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

interface SavedEventsState {
  savedIds: string[];
  toggle: (eventId: string) => void;
  setSavedIds: (ids: string[]) => void;
  isSaved: (eventId: string) => boolean;
}

/**
 * Saved events. Demo mode: localStorage only. API mode: the store mirrors
 * server favorites (loaded by the save buttons); the server is authoritative.
 */
export const useSavedEvents = create<SavedEventsState>()(
  persist(
    (set, get) => ({
      savedIds: [],
      toggle: (eventId) =>
        set((state) => ({
          savedIds: state.savedIds.includes(eventId)
            ? state.savedIds.filter((id) => id !== eventId)
            : [...state.savedIds, eventId],
        })),
      setSavedIds: (ids) => set({ savedIds: ids }),
      isSaved: (eventId) => get().savedIds.includes(eventId),
    }),
    { name: "ventora-saved-events" },
  ),
);
