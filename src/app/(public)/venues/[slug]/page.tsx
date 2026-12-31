import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MapPin, Users } from "lucide-react";
import { catalogService } from "@/services";
import { routes } from "@/lib/routes";
import { DemoBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { EventCard } from "@/components/events/event-card";

// Catalog data is live in API mode; never prerender against the backend.
export const dynamic = "force-dynamic";

/** Demo catalog slugs are known at build time; unknown slugs 404. API mode revisits this. */
// Demo slugs are known at build time; API mode renders new slugs on demand.
export const dynamicParams = true; // API mode: slugs come from backend; unknown slug 404s in page

export async function generateStaticParams() {
  if (!IS_DEMO) return []; // API mode: live backend data, render on demand
  try {
    const items = await catalogService.listVenues();
    return items.map((item) => ({ slug: item.slug }));
  } catch {
    return []; // API mode without backend at build: render on demand
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const venue = await catalogService.getVenueBySlug(slug);
  if (!venue) return { title: "Venue not found" };
  return { title: venue.name, description: `${venue.description} Fictional VENTORA demo venue.` };
}

export default async function VenuePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const venue = await catalogService.getVenueBySlug(slug);
  if (!venue) notFound();
  return (
    <section className="mx-auto w-full max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <Link href={routes.venues} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-text-secondary hover:text-accent">
        <ArrowLeft aria-hidden="true" className="h-4 w-4" /> All venues
      </Link>
      {venue.image ? (
        <div className="relative mt-4 aspect-[16/6] overflow-hidden rounded-card border border-border">
          <Image src={venue.image.src} alt={venue.image.alt} fill priority sizes="100vw" className="object-cover" />
        </div>
      ) : null}
      <div className="mt-6">
        <DemoBadge label={IS_DEMO ? "Demo venue — fictional" : "Venue"} />
        <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-text-primary sm:text-5xl">{venue.name}</h1>
        <p className="mt-3 flex flex-wrap gap-x-6 gap-y-2 text-text-secondary">
          <span className="flex items-center gap-2"><MapPin aria-hidden="true" className="h-5 w-5 text-accent" />{venue.address} (fictional — no map link)</span>
          <span className="flex items-center gap-2"><Users aria-hidden="true" className="h-5 w-5 text-accent" />{venue.capacityLabel}</span>
        </p>
        <p className="mt-5 max-w-3xl leading-7 text-text-secondary">{venue.description}</p>
        <h2 className="mt-8 font-display text-xl font-bold text-text-primary">Accessibility</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-text-secondary">
          {venue.accessibilityNotes.map((note) => <li key={note}>{note}</li>)}
        </ul>
      </div>
      <h2 className="mt-12 font-display text-2xl font-bold text-text-primary">Events at {venue.name}</h2>
      {venue.events.length > 0 ? (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {venue.events.map((event) => <EventCard key={event.id} event={event} />)}
        </div>
      ) : (
        <div className="mt-6"><EmptyState title={IS_DEMO ? "No demo events here yet" : "No events here yet"} description={IS_DEMO ? "This fictional venue has no events in the demo catalog." : "This venue has no published events yet."} /></div>
      )}
    </section>
  );
}
