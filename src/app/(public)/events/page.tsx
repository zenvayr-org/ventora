import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import Link from "next/link";
import { catalogService } from "@/services";
import { EventCard } from "@/components/events/event-card";
import { RememberDiscoveryPath } from "@/components/events/event-actions";
import { DiscoveryFiltersPanel, SortSelect } from "@/components/events/discovery-filters";
import { DemoBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { catalogMonths } from "@/lib/catalog";
import {
  PAGE_SIZE,
  discoveryQuery,
  filterEvents,
  hasActiveFilters,
  parseDiscovery,
} from "@/lib/discovery";
import { formatMonthLabel } from "@/lib/search";
import { formatMoney } from "@/lib/format";

// Catalog data is live in API mode; never prerender against the backend.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Discover events",
  description:
    "Browse VENTORA demo events by keyword, category, city, month, price and availability. Fictional portfolio data — no real tickets are sold.",
};

export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const [events, venues, categories] = await Promise.all([
    catalogService.listEvents(),
    catalogService.listVenues(),
    catalogService.listCategories(),
  ]);
  const cities = [...new Set(venues.map((venue) => venue.city))];
  const { filters, errors } = parseDiscovery(params, {
    cities,
    categoryIds: categories.map((c) => c.id),
  });
  const matches = errors.length > 0 ? [] : filterEvents(events, filters);
  const visible = matches.slice(0, filters.shown);

  const activeLabels = [
    filters.q ? `“${filters.q}”` : null,
    ...filters.categories.map(
      (id) => categories.find((c) => c.id === id)?.label ?? id,
    ),
    filters.city || null,
    filters.date ? formatMonthLabel(filters.date) : null,
    filters.maxPriceMinor
      ? `up to ${formatMoney({ amountMinor: filters.maxPriceMinor, currency: "USD" })}`
      : null,
    filters.availability !== "all" ? filters.availability.replace("-", " ") : null,
  ].filter(Boolean);

  return (
    <section className="mx-auto w-full max-w-[1440px] px-4 py-10 sm:px-6 lg:px-8">
      <RememberDiscoveryPath />
      <DemoBadge label={IS_DEMO ? "Demo catalog — fictional events" : "Catalog — test-mode checkout"} />
      <h1 className="mt-4 font-display text-4xl font-bold tracking-tight text-text-primary sm:text-5xl">
        Discover events
      </h1>

      <div className="mt-8 grid gap-8 lg:grid-cols-[280px_1fr]">
        <DiscoveryFiltersPanel
          categories={categories}
          cities={cities}
          months={catalogMonths(events)}
          filters={filters}
        />
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-2xl font-bold text-text-primary">
              {hasActiveFilters(filters) ? "Matching events" : "Events near you"}
            </h2>
            <SortSelect filters={filters} />
          </div>

          {errors.length > 0 ? (
            <div
              role="alert"
              className="mt-5 rounded-button border border-error/60 bg-error/10 px-4 py-3 text-sm font-medium text-error"
            >
              {errors.map((error) => (
                <p key={error}>{error}</p>
              ))}
              <Link href="/events" className="mt-2 inline-flex min-h-11 items-center font-semibold underline">
                Clear all filters
              </Link>
            </div>
          ) : (
            <p aria-live="polite" className="mt-3 text-sm text-text-secondary">
              {matches.length} {IS_DEMO ? "demo " : ""}{matches.length === 1 ? "event" : "events"}
              {activeLabels.length > 0 ? ` matching ${activeLabels.join(" · ")}` : " in the catalog"}
              {matches.length > visible.length
                ? ` — showing ${visible.length} of ${matches.length}`
                : ""}
              .
            </p>
          )}

          {visible.length > 0 ? (
            <>
              <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {visible.map((event) => (
                  <EventCard key={event.id} event={event} />
                ))}
              </div>
              {matches.length > visible.length ? (
                <div className="mt-8 text-center">
                  <ButtonLink
                    href={discoveryQuery({ ...filters, shown: filters.shown + PAGE_SIZE })}
                    variant="secondary"
                  >
                    Load more events ({matches.length - visible.length} remaining)
                  </ButtonLink>
                </div>
              ) : null}
            </>
          ) : errors.length === 0 ? (
            <div className="mt-6">
              <EmptyState
                title={IS_DEMO ? "No demo events match those filters" : "No events match those filters"}
                description={IS_DEMO ? "The demo catalog has six fictional events. Clear a filter or two to see more of them." : "Clear a filter or two to see more events."}
                action={
                  <ButtonLink href="/events" variant="secondary">
                    Clear all filters
                  </ButtonLink>
                }
              />
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
