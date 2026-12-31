import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import Image from "next/image";
import Link from "next/link";
import { MapPin, Users } from "lucide-react";
import { catalogService } from "@/services";
import { routes } from "@/lib/routes";
import { DemoBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";

// Catalog data is live in API mode; never prerender against the backend.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Venues",
  description: "Fictional VENTORA demo venues and the events happening in them.",
};

export default async function VenuesPage() {
  const venues = await catalogService.listVenues();
  return (
    <section className="mx-auto w-full max-w-[1440px] px-4 py-10 sm:px-6 lg:px-8">
      <DemoBadge label={IS_DEMO ? "Demo venues — fictional" : "Venues"} />
      <h1 className="mt-4 font-display text-4xl font-bold tracking-tight text-text-primary sm:text-5xl">Venues</h1>
      <p aria-live="polite" className="mt-3 text-text-secondary">
        {IS_DEMO ? `${venues.length} fictional demo venues. Addresses are invented for the portfolio demo — no map links.` : `${venues.length} venues.`}
      </p>
      {venues.length === 0 ? (
        <div className="mt-8"><EmptyState title="No venues yet" description={IS_DEMO ? "The demo catalog has no venues to show." : "No venues have been published yet."} /></div>
      ) : (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {venues.map((venue) => (
            <article key={venue.id} className="overflow-hidden rounded-card border border-border bg-surface transition-colors hover:border-primary/60">
              {venue.image ? (
                <div className="relative aspect-[16/9]">
                  <Image src={venue.image.src} alt={venue.image.alt} fill sizes="(max-width: 640px) 100vw, 33vw" className="object-cover" />
                </div>
              ) : (
                <div aria-hidden="true" className="flex aspect-[16/9] items-center justify-center bg-surface-raised font-display text-4xl font-bold text-accent">
                  {venue.name.charAt(0)}
                </div>
              )}
              <div className="p-5">
                <h2 className="font-display text-xl font-bold text-text-primary">
                  <Link href={routes.venue(venue.slug)} className="hover:text-accent">{venue.name}</Link>
                </h2>
                <p className="mt-2 flex items-center gap-2 text-sm text-text-secondary">
                  <MapPin aria-hidden="true" className="h-4 w-4 text-accent" /> {venue.city} · {venue.address}
                </p>
                <p className="mt-1 flex items-center gap-2 text-sm text-text-secondary">
                  <Users aria-hidden="true" className="h-4 w-4 text-accent" /> {venue.capacityLabel}
                </p>
                <Link href={routes.venue(venue.slug)} className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline">
                  View venue and events
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
