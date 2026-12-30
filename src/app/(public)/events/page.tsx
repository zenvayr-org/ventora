import type { Metadata } from "next";
import { catalogService } from "@/services";
import { EventCard } from "@/components/events/event-card";
import { DemoBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { routes } from "@/lib/routes";
import { occurrenceLocalMonth } from "@/lib/catalog";
import { formatMonthLabel, validateSearch } from "@/lib/search";

export const metadata: Metadata = {
  title: "Discover events",
  description:
    "Browse VENTORA demo events by search, location, month and category. Fictional portfolio data — no real tickets are sold.",
};

/**
 * Route shell for discovery: search params from the homepage are validated
 * and honoured truthfully against the demo catalog (occurrence-local month,
 * next-occurrence venue). Full filters, sorting and pagination arrive in
 * the discovery milestone.
 */
export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const raw = {
    q: typeof params.q === "string" ? params.q : "",
    city: typeof params.city === "string" ? params.city : "",
    date: typeof params.date === "string" ? params.date : "",
  };
  const category = typeof params.category === "string" ? params.category : "";

  const [events, venues, categories] = await Promise.all([
    catalogService.listEvents(),
    catalogService.listVenues(),
    catalogService.listCategories(),
  ]);
  const cities = [...new Set(venues.map((venue) => venue.city))];
  const validation = validateSearch(raw, { cities });
  const { q, city, date } = validation.values;
  const categoryKnown = !category || categories.some((c) => c.id === category);
  const errors = [
    ...validation.errors,
    ...(categoryKnown ? [] : [`"${category}" is not an event category.`]),
  ];

  const matches =
    errors.length > 0
      ? []
      : events.filter((event) => {
          const occurrence = event.nextOccurrence;
          if (category && event.categoryId !== category) return false;
          if (city && occurrence.venue.city !== city) return false;
          if (date && occurrenceLocalMonth(occurrence) !== date) return false;
          if (
            q &&
            !`${event.title} ${occurrence.venue.name} ${event.categoryLabel}`
              .toLowerCase()
              .includes(q.toLowerCase())
          ) {
            return false;
          }
          return true;
        });

  const activeFilters = [
    q ? `“${q}”` : null,
    city || null,
    date ? formatMonthLabel(date) : null,
    category ? (categories.find((c) => c.id === category)?.label ?? category) : null,
  ].filter(Boolean);

  return (
    <section className="mx-auto w-full max-w-[1440px] px-4 py-12 sm:px-6 lg:px-8">
      <DemoBadge label="Discovery preview — full filters coming" />
      <h1 className="mt-5 font-display text-4xl font-bold tracking-tight text-text-primary sm:text-5xl">
        Discover events
      </h1>
      {errors.length > 0 ? (
        <div
          role="alert"
          className="mt-5 rounded-button border border-error/60 bg-error/10 px-4 py-3 text-sm font-medium text-error"
        >
          {errors.map((error) => (
            <p key={error}>{error}</p>
          ))}
        </div>
      ) : (
        <p aria-live="polite" className="mt-3 text-base text-text-secondary">
          {matches.length} demo {matches.length === 1 ? "event" : "events"}
          {activeFilters.length > 0
            ? ` matching ${activeFilters.join(" · ")}`
            : " in the catalog"}
          . Full filters and sorting arrive in the discovery milestone.
        </p>
      )}

      {matches.length > 0 ? (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {matches.map((event) => (
            <EventCard key={event.id} event={event} />
          ))}
        </div>
      ) : (
        <div className="mt-8">
          <EmptyState
            title="No demo events match that search"
            description="The demo catalog has six fictional events. Clear the search to see all of them."
            action={
              <ButtonLink href={routes.events()} variant="secondary">
                Clear search
              </ButtonLink>
            }
          />
        </div>
      )}
    </section>
  );
}
