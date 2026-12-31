import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Mail, MapPin } from "lucide-react";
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
    const events = await catalogService.listEvents();
    return [...new Set(events.map((e) => e.organizer.slug))].map((slug) => ({ slug }));
  } catch {
    return []; // API mode without backend at build: render on demand
  }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const organizer = await catalogService.getOrganizerBySlug(slug);
  if (!organizer) return { title: "Organizer not found" };
  return { title: organizer.name, description: `${organizer.description} Fictional VENTORA demo organizer.` };
}

export default async function OrganizerPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const organizer = await catalogService.getOrganizerBySlug(slug);
  if (!organizer) notFound();
  return (
    <section className="mx-auto w-full max-w-[1440px] px-4 py-8 sm:px-6 lg:px-8">
      <Link href={routes.events()} className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-text-secondary hover:text-accent">
        <ArrowLeft aria-hidden="true" className="h-4 w-4" /> Discover events
      </Link>
      <div className="mt-4 flex items-start gap-4">
        <span aria-hidden="true" className="flex h-16 w-16 shrink-0 items-center justify-center rounded-card bg-primary font-display text-2xl font-bold text-white">
          {organizer.name.charAt(0)}
        </span>
        <div>
          <DemoBadge label={IS_DEMO ? "Demo organizer — fictional" : "Organizer"} />
          <h1 className="mt-2 font-display text-4xl font-bold tracking-tight text-text-primary">{organizer.name}</h1>
          <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-text-secondary">
            <span className="flex items-center gap-2"><MapPin aria-hidden="true" className="h-4 w-4 text-accent" />{organizer.city}</span>
            <span className="flex items-center gap-2"><Mail aria-hidden="true" className="h-4 w-4 text-accent" />{organizer.contactEmail}</span>
          </p>
        </div>
      </div>
      <p className="mt-6 max-w-3xl leading-7 text-text-secondary">{organizer.description}</p>
      <h2 className="mt-12 font-display text-2xl font-bold text-text-primary">Events by {organizer.name}</h2>
      {organizer.events.length > 0 ? (
        <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {organizer.events.map((event) => <EventCard key={event.id} event={event} />)}
        </div>
      ) : (
        <div className="mt-6"><EmptyState title={IS_DEMO ? "No demo events yet" : "No events yet"} description={IS_DEMO ? "This fictional organizer has no events in the demo catalog." : "This organizer has no published events yet."} /></div>
      )}
    </section>
  );
}
