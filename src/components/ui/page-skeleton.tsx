/** Instant skeleton shown immediately on navigation while data loads. */
export function PageSkeleton({ cards = 6 }: { cards?: number }) {
  return (
    <section
      aria-busy="true"
      aria-label="Loading"
      className="mx-auto w-full max-w-[1440px] animate-pulse px-4 py-10 sm:px-6 lg:px-8"
    >
      <div className="h-10 w-64 max-w-full rounded-lg bg-surface-raised" />
      <div className="mt-4 h-5 w-96 max-w-full rounded bg-surface" />
      <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: cards }).map((_, i) => (
          <div key={i} className="overflow-hidden rounded-2xl border border-border bg-surface">
            <div className="aspect-[16/10] bg-surface-raised" />
            <div className="space-y-3 p-5">
              <div className="h-5 w-3/4 rounded bg-surface-raised" />
              <div className="h-4 w-1/2 rounded bg-surface-raised" />
              <div className="h-4 w-2/3 rounded bg-surface-raised" />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
