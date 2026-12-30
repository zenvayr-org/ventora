import Image from "next/image";
import Link from "next/link";
import { CalendarDays, MapPin } from "lucide-react";
import type { EventCard as EventCardData } from "@/services/contracts";
import { fromPrice } from "@/lib/catalog";
import { formatEventDate, formatMoney } from "@/lib/format";
import { routes } from "@/lib/routes";
import { SaveButton } from "@/components/events/save-button";

const stateBadge: Record<string, string> = {
  low: "Selling fast (demo)",
  "sold-out": "Sold out (demo)",
  "not-on-sale": "Not on sale yet (demo)",
};

export function EventCard({
  event,
  fromPath,
}: {
  event: EventCardData;
  /** Discovery URL to return to, preserving filters (validated on detail). */
  fromPath?: string;
}) {
  const occurrence = event.nextOccurrence;
  const price = fromPrice(event);
  return (
    <article className="group relative flex flex-col overflow-hidden rounded-card border border-border bg-surface transition-colors duration-200 hover:border-primary/60">
      <SaveButton eventId={event.id} eventTitle={event.title} />
      <Link href={fromPath ? `${routes.event(event.slug)}?from=${encodeURIComponent(fromPath)}` : routes.event(event.slug)} className="flex flex-1 flex-col">
        <span className="relative block aspect-[16/10] overflow-hidden">
          <Image
            src={event.image.src}
            alt={event.image.alt}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            style={{ objectPosition: event.image.focalPoint }}
          />
          {occurrence.salesStatus === "CANCELLED" ? (
            <span className="absolute left-3 top-3 rounded-full bg-background/85 px-3 py-1 text-xs font-semibold text-error backdrop-blur">
              Cancelled (demo)
            </span>
          ) : stateBadge[occurrence.availability] ? (
            <span className="absolute left-3 top-3 rounded-full bg-background/85 px-3 py-1 text-xs font-semibold text-warning backdrop-blur">
              {stateBadge[occurrence.availability]}
            </span>
          ) : null}
        </span>
        <span className="flex flex-1 flex-col p-5">
          <span className="font-display text-lg font-bold leading-snug text-text-primary">
            {event.title}
          </span>
          <span className="mt-1 text-sm text-text-secondary">{event.categoryLabel}</span>
          <span className="mt-4 flex items-end justify-between gap-3">
            <span className="space-y-1.5 text-sm text-text-secondary">
              <span className="flex items-center gap-2">
                <CalendarDays aria-hidden="true" className="h-4 w-4 shrink-0 text-accent" />
                {formatEventDate(occurrence.startsAtUtc, occurrence.timeZone)}
              </span>
              <span className="flex items-center gap-2">
                <MapPin aria-hidden="true" className="h-4 w-4 shrink-0 text-accent" />
                {occurrence.venue.name}
              </span>
            </span>
            <span className="shrink-0 border-l border-border pl-3 text-right">
              <span className="block text-xs text-text-secondary">From</span>
              <span className="font-display text-lg font-bold text-accent">
                {formatMoney(price)}
              </span>
            </span>
          </span>
        </span>
      </Link>
    </article>
  );
}
