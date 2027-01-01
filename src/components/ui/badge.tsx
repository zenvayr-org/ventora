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

/** Legacy badge slot — intentionally renders nothing. */
export function DemoBadge(props: { label?: string }) {
  void props;
  return null;
}
