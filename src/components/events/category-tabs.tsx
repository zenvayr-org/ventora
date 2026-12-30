"use client";

import type { EventCategory, EventCategoryId } from "@/services/contracts";

export type CategorySelection = EventCategoryId | "all";

export function CategoryTabs({
  categories,
  selected,
  onSelect,
}: {
  categories: EventCategory[];
  selected: CategorySelection;
  onSelect: (category: CategorySelection) => void;
}) {
  const tabs: { id: CategorySelection; label: string }[] = [
    { id: "all", label: "All events" },
    ...categories,
  ];
  return (
    <div
      role="group"
      aria-label="Filter events by category"
      className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
    >
      {tabs.map((tab) => {
        const active = selected === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(tab.id)}
            className={`min-h-11 shrink-0 border-b-2 px-4 text-base font-medium transition-colors ${
              active
                ? "border-primary text-accent"
                : "border-transparent text-text-primary hover:border-border hover:text-accent"
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
