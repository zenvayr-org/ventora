"use client";

import { Heart } from "lucide-react";
import { useSavedEvents } from "@/stores/saved-events";

export function SaveButton({ eventId, eventTitle }: { eventId: string; eventTitle: string }) {
  const saved = useSavedEvents((state) => state.savedIds.includes(eventId));
  const toggle = useSavedEvents((state) => state.toggle);
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={saved ? `Remove ${eventTitle} from saved events` : `Save ${eventTitle}`}
      onClick={() => toggle(eventId)}
      className="absolute right-3 top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-background/80 text-white backdrop-blur transition-colors hover:bg-background"
    >
      <Heart
        aria-hidden="true"
        className={`h-5 w-5 ${saved ? "fill-primary text-primary" : ""}`}
      />
    </button>
  );
}
