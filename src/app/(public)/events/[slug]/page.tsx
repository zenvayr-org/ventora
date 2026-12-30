import Image from "next/image";
import { notFound } from "next/navigation";
import { CalendarDays, MapPin } from "lucide-react";
import { catalogService } from "@/services";
import { fromPrice } from "@/lib/catalog";
import { formatEventDate, formatEventTime, formatMoney } from "@/lib/format";
import { DemoBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { routes } from "@/lib/routes";

/**
 * Milestone 1 shell: real demo event summary so card navigation is honest.
 * Full event details and booking arrive in Milestones 2–3.
 */
export default async function EventPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const event = await catalogService.getEventBySlug(slug);
  if (!event) notFound();

  return (
    <section className="mx-auto w-full max-w-[1440px] px-4 py-12 sm:px-6 lg:px-8">
      <DemoBadge label="Milestone 2 preview — full event page coming" />
      <div className="mt-6 grid gap-8 lg:grid-cols-2">
        <div className="relative aspect-[16/10] overflow-hidden rounded-card border border-border">
          <Image
            src={event.image.src}
            alt={event.image.alt}
            fill
            sizes="(max-width: 1024px) 100vw, 50vw"
            className="object-cover"
            style={{ objectPosition: event.image.focalPoint }}
          />
        </div>
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-accent">
            {event.categoryLabel}
          </p>
          <h1 className="mt-2 font-display text-4xl font-bold tracking-tight text-text-primary sm:text-5xl">
            {event.title}
          </h1>
          <ul className="mt-5 space-y-2 text-base text-text-secondary">
            <li className="flex items-center gap-2">
              <CalendarDays aria-hidden="true" className="h-5 w-5 text-accent" />
              {formatEventDate(event.startsAtUtc, event.timeZone)} ·{" "}
              {formatEventTime(event.startsAtUtc, event.timeZone)} ({event.timeZone})
            </li>
            <li className="flex items-center gap-2">
              <MapPin aria-hidden="true" className="h-5 w-5 text-accent" />
              {event.venue.name}, {event.venue.address}
            </li>
          </ul>
          <p className="mt-5 text-base text-text-secondary">
            Tickets from{" "}
            <span className="font-display text-xl font-bold text-accent">
              {formatMoney(fromPrice(event))}
            </span>{" "}
            · organized by {event.organizer.name} (demo).
          </p>
          <p className="mt-4 max-w-xl text-sm leading-6 text-text-secondary">
            Full event details, ticket tiers and seat selection arrive in Milestones 2–3.
            This is fictional demo data — no real tickets are sold.
          </p>
          <div className="mt-8">
            <ButtonLink href={routes.events()} variant="secondary">
              Back to events
            </ButtonLink>
          </div>
        </div>
      </div>
    </section>
  );
}
