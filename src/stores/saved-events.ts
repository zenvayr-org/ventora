"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

interface SavedEventsState {
  savedIds: string[];
  toggle: (eventId: string) => void;
  isSaved: (eventId: string) => boolean;
}

/** Client-only saved events, persisted locally. Real accounts arrive with the backend. */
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
      isSaved: (eventId) => get().savedIds.includes(eventId),
    }),
    { name: "ventora-saved-events" },
  ),
);
