import type { ReactNode } from "react";

export function Badge({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-raised px-3 py-1 text-xs font-semibold text-text-secondary ${className}`}
    >
      {children}
    </span>
  );
}

/** Honest demo labelling — shown wherever fixture data appears. */
export function DemoBadge({ label = "Demo data" }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/50 bg-warning/10 px-3 py-1 text-xs font-semibold text-warning">
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-warning" />
      {label}
    </span>
  );
}
