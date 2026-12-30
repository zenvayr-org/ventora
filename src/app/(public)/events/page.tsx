import { catalogService } from "@/services";
import { EventCard } from "@/components/events/event-card";
import { DemoBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { routes } from "@/lib/routes";

/**
 * Milestone 1 route shell for discovery: search params from the homepage are
 * honoured truthfully against the demo catalog. Full filters, sorting and
 * pagination arrive in Milestone 2.
 */
export default async function EventsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().toLowerCase() : "";
  const city = typeof params.city === "string" ? params.city : "";
  const date = typeof params.date === "string" ? params.date : "";
  const category = typeof params.category === "string" ? params.category : "";

  const events = await catalogService.listEvents();
  const matches = events.filter((event) => {
    if (category && event.categoryId !== category) return false;
    if (city && event.venue.city !== city) return false;
    if (date && !event.startsAtUtc.startsWith(date)) return false;
    if (
      q &&
      !`${event.title} ${event.venue.name} ${event.categoryLabel}`
        .toLowerCase()
        .includes(q)
    ) {
      return false;
    }
    return true;
  });

  const activeFilters = [
    q ? `“${params.q}”` : null,
    city || null,
    date === "2027-02" ? "February 2027" : date === "2027-03" ? "March 2027" : null,
    category || null,
  ].filter(Boolean);

  return (
    <section className="mx-auto w-full max-w-[1440px] px-4 py-12 sm:px-6 lg:px-8">
      <DemoBadge label="Milestone 2 preview — full discovery coming" />
      <h1 className="mt-5 font-display text-4xl font-bold tracking-tight text-text-primary sm:text-5xl">
        Discover events
      </h1>
      <p aria-live="polite" className="mt-3 text-base text-text-secondary">
        {matches.length} demo {matches.length === 1 ? "event" : "events"}
        {activeFilters.length > 0 ? ` matching ${activeFilters.join(" · ")}` : " in the catalog"}.
        Full filters and sorting arrive in Milestone 2.
      </p>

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
