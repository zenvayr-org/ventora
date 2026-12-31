import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarDays, ChevronRight, MapPin } from "lucide-react";
import { catalogService } from "@/services";
import { formatEventDate, formatEventTime } from "@/lib/format";
import { routes } from "@/lib/routes";
import { DemoBadge } from "@/components/ui/badge";
import { BackToResults, SaveInlineButton, ShareButton } from "@/components/events/event-actions";
import { TicketSelector } from "@/components/events/ticket-selector";
import { EventCard } from "@/components/events/event-card";

// Catalog data is live in API mode; never prerender against the backend.
export const dynamic = "force-dynamic";

/** Demo catalog slugs are known at build time; unknown slugs 404. API mode revisits this. */
// Demo slugs are known at build time; API mode renders new slugs on demand.
export const dynamicParams = true; // API mode: slugs come from backend; unknown slug 404s in page

export async function generateStaticParams() {
  if (!IS_DEMO) return []; // API mode: live backend data, render on demand
  try {
    const items = await catalogService.listEvents();
    return items.map((item) => ({ slug: item.slug }));
  } catch {
    return []; // API mode without backend at build: render on demand
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const event = await catalogService.getEventBySlug(slug);
  if (!event) return { title: "Event not found" };
  const occurrence = event.nextOccurrence;
  return {
    title: event.title,
    description: `${event.title} at ${occurrence.venue.name}, ${formatEventDate(occurrence.startsAtUtc, occurrence.timeZone)}. ${event.description} VENTORA demo event — no real tickets are sold.`,
    openGraph: {
      title: `${event.title} | VENTORA.`,
      description: event.description,
      images: [{ url: event.image.src, alt: event.image.alt }],
    },
  };
}

export default async function EventPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const event = await catalogService.getEventBySlug(slug);
  if (!event) notFound();
  const occurrence = event.nextOccurrence;
  const recommendations = await catalogService.listRecommendations(slug).catch(() => []);

  return (
    <section className="mx-auto w-full max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb">
        <ol className="flex flex-wrap items-center gap-1 text-sm text-text-secondary">
          <li>
            <Link href={routes.home} className="inline-flex min-h-11 items-center hover:text-accent">
              Discover
            </Link>
          </li>
          <li aria-hidden="true"><ChevronRight className="h-4 w-4" /></li>
          <li>
            <Link
              href={routes.events({ category: event.categoryId })}
              className="inline-flex min-h-11 items-center hover:text-accent"
            >
              {event.categoryLabel}
            </Link>
          </li>
          <li aria-hidden="true"><ChevronRight className="h-4 w-4" /></li>
          <li aria-current="page" className="font-semibold text-accent">
            {event.title}
          </li>
        </ol>
      </nav>
      <BackToResults fallback={routes.events({ category: event.categoryId })} />

      <div className="mt-4 grid gap-8 lg:grid-cols-[1fr_400px]">
        <div>
          <div className="relative aspect-[16/8] overflow-hidden rounded-card border border-border">
            <Image
              src={event.image.src}
              alt={event.image.alt}
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 65vw"
              className="object-cover"
              style={{ objectPosition: event.image.focalPoint }}
            />
          </div>
          <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
            <div>
              <DemoBadge label={IS_DEMO ? "Demo event — fictional" : "Test-mode checkout"} />
              <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-text-primary sm:text-5xl">
                {event.title}
              </h1>
            </div>
            <div className="flex gap-2">
              <SaveInlineButton eventId={event.id} eventTitle={event.title} />
              <ShareButton title={event.title} />
            </div>
          </div>
          <ul className="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-base text-text-secondary">
            <li className="flex items-center gap-2">
              <CalendarDays aria-hidden="true" className="h-5 w-5 text-accent" />
              {formatEventDate(occurrence.startsAtUtc, occurrence.timeZone)} ·{" "}
              {formatEventTime(occurrence.startsAtUtc, occurrence.timeZone)} ({occurrence.timeZone})
            </li>
            <li className="flex items-center gap-2">
              <MapPin aria-hidden="true" className="h-5 w-5 text-accent" />
              <span>
                <Link href={routes.venue(occurrence.venue.slug)} className="hover:text-accent hover:underline">
                  {occurrence.venue.name}
                </Link>
                {`, ${occurrence.venue.city}`}
              </span>
            </li>
          </ul>

          <h2 className="mt-10 font-display text-2xl font-bold text-text-primary">About this event</h2>
          <p className="mt-3 max-w-3xl leading-7 text-text-secondary">{event.description}</p>

          <div className="mt-10 grid gap-6 border-t border-border pt-8 sm:grid-cols-2">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-text-secondary">Organizer</h2>
              <Link
                href={routes.organizer(event.organizer.slug)}
                className="mt-3 flex min-h-11 items-center gap-3 font-display text-lg font-bold text-text-primary hover:text-accent"
              >
                <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-button bg-primary font-display text-white">
                  {event.organizer.name.charAt(0)}
                </span>
                {event.organizer.name}
                <ChevronRight aria-hidden="true" className="h-5 w-5" />
              </Link>
              <p className="mt-2 text-sm leading-6 text-text-secondary">{event.organizer.description}</p>
            </div>
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-text-secondary">Venue</h2>
              <Link
                href={routes.venue(occurrence.venue.slug)}
                className="mt-3 flex min-h-11 items-center gap-3 font-display text-lg font-bold text-text-primary hover:text-accent"
              >
                {occurrence.venue.name}
                <ChevronRight aria-hidden="true" className="h-5 w-5" />
              </Link>
              <p className="mt-2 text-sm leading-6 text-text-secondary">
                {occurrence.venue.address}{IS_DEMO ? " (fictional demo address — no map link)" : ""}
              </p>
            </div>
          </div>

          <section id="ticket-policy" aria-labelledby="policy-heading" className="mt-10 border-t border-border pt-8">
            <h2 id="policy-heading" className="font-display text-2xl font-bold text-text-primary">
              Ticket policy
            </h2>
            <dl className="mt-4 space-y-4 text-sm leading-6 text-text-secondary">
              <div>
                <dt className="font-semibold text-text-primary">Refunds</dt>
                <dd>{event.policies.refund}</dd>
              </div>
              <div>
                <dt className="font-semibold text-text-primary">Transfers</dt>
                <dd>{event.policies.transfer}</dd>
              </div>
              <div>
                <dt className="font-semibold text-text-primary">Entry</dt>
                <dd>{event.policies.entry}</dd>
              </div>
            </dl>
          </section>
        </div>

        <div className="lg:sticky lg:top-24 lg:self-start">
          <TicketSelector occurrences={event.occurrences} />
          <p className="mt-4 text-center">
            <Link href="#ticket-policy" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline">
              View ticket policy
            </Link>
          </p>
        </div>
      </div>

      {recommendations.length > 0 ? (
        <section aria-labelledby="recommendations-heading" className="mt-16 border-t border-border pt-10">
          <h2 id="recommendations-heading" className="font-display text-3xl font-bold text-text-primary">
            You may also like
          </h2>
          <p className="mt-2 text-sm text-text-secondary">
            Rules-based suggestions (same category / organizer, upcoming) — not AI.
          </p>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
            {recommendations.slice(0, 3).map(({ event: rec, reasons }) => (
              <div key={rec.id} className="space-y-2">
                <EventCard event={rec} />
                <p className="text-xs text-text-secondary">
                  {reasons.map((r) => r.replaceAll("_", " ")).join(" · ")}
                </p>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </section>
  );
}
