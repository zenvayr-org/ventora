"use client";

import { useMemo, useState } from "react";
import { IS_DEMO } from "@/services";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Building2, MapPin } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import type { EventCard as EventCardData, EventCategory, Venue } from "@/services/contracts";
import { filterByCategory, trendingEvents, upcomingEvents } from "@/lib/catalog";
import { routes } from "@/lib/routes";
import { CategoryTabs, type CategorySelection } from "@/components/events/category-tabs";
import { EventCard } from "@/components/events/event-card";
import { DemoBadge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

function SectionHeading({
  id,
  title,
  viewAllHref,
}: {
  id?: string;
  title: string;
  viewAllHref?: string;
}) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <h2 id={id} className="font-display text-3xl font-bold tracking-tight text-text-primary sm:text-4xl">
        {title}
      </h2>
      {viewAllHref ? (
        <Link
          href={viewAllHref}
          className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-accent hover:underline"
        >
          View all <ArrowRight aria-hidden="true" className="h-4 w-4" />
        </Link>
      ) : null}
    </div>
  );
}

export function HomeSections({
  events,
  categories,
  venues,
}: {
  events: EventCardData[];
  categories: EventCategory[];
  venues: Venue[];
}) {
  const [category, setCategory] = useState<CategorySelection>("all");
  const reduceMotion = useReducedMotion();

  const filtered = useMemo(() => filterByCategory(events, category), [events, category]);
  const trending = useMemo(() => trendingEvents(filtered, 4), [filtered]);
  const upcoming = useMemo(
    () => upcomingEvents(filtered, new Set(trending.map((e) => e.id))),
    [filtered, trending],
  );
  const featuredVenue = venues.find((v) => v.image) ?? venues[0];
  const otherVenues = venues.filter((v) => v.id !== featuredVenue?.id);

  const reveal = reduceMotion
    ? {}
    : {
        initial: { opacity: 0, y: 16 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, margin: "-80px" },
        transition: { duration: 0.32, ease: "easeOut" as const },
      };

  return (
    <>
      <section aria-label="Browse events" className="mx-auto w-full max-w-[1440px] px-4 pt-8 sm:px-6 lg:px-8">
        <CategoryTabs categories={categories} selected={category} onSelect={setCategory} />
        <p aria-live="polite" className="sr-only">
          {filtered.length} {IS_DEMO ? "demo " : ""}{filtered.length === 1 ? "event" : "events"} shown
          {category === "all" ? "" : ` in ${categories.find((c) => c.id === category)?.label}`}
        </p>

        <motion.div {...reveal} className="mt-8">
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <SectionHeading title="Trending events" viewAllHref={routes.events()} />
            </div>
            <DemoBadge />
          </div>
          {trending.length > 0 ? (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              {trending.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>
          ) : (
            <EmptyState
              title={IS_DEMO ? "No demo events in this category yet" : "No events in this category yet"}
              description={IS_DEMO ? "The demo catalog is small on purpose. Try another category, or view the full catalog." : "Try another category, or view the full catalog."}
              action={
                <Button variant="secondary" onClick={() => setCategory("all")}>
                  Show all events
                </Button>
              }
            />
          )}
        </motion.div>

        {upcoming.length > 0 ? (
          <motion.div {...reveal} className="mt-16">
            <SectionHeading title="Upcoming events" viewAllHref={routes.events()} />
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
              {upcoming.map((event) => (
                <EventCard key={event.id} event={event} />
              ))}
            </div>
          </motion.div>
        ) : null}
      </section>

      <motion.section
        {...reveal}
        aria-labelledby="venues-heading"
        className="mx-auto w-full max-w-[1440px] px-4 pt-20 sm:px-6 lg:px-8"
      >
        <SectionHeading id="venues-heading" title="Venues" viewAllHref={routes.venues} />
        <div className="grid gap-5 lg:grid-cols-2">
          {featuredVenue?.image ? (
            <Link
              href={routes.venues}
              className="group relative block min-h-72 overflow-hidden rounded-card border border-border"
            >
              <Image
                src={featuredVenue.image.src}
                alt={featuredVenue.image.alt}
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
              <span className="absolute inset-0 bg-gradient-to-t from-background/90 via-background/20 to-transparent" />
              <span className="absolute inset-x-0 bottom-0 p-6">
                <span className="font-display text-2xl font-bold text-white">
                  {featuredVenue.name}
                </span>
                <span className="mt-1 flex items-center gap-2 text-sm text-text-secondary">
                  <MapPin aria-hidden="true" className="h-4 w-4 text-accent" />
                  {featuredVenue.address}
                </span>
              </span>
            </Link>
          ) : null}
          <ul className="grid gap-5 sm:grid-cols-2">
            {otherVenues.map((venue) => {
              const count = events.filter((e) => e.nextOccurrence.venueId === venue.id).length;
              return (
                <li key={venue.id}>
                  <Link
                    href={routes.venues}
                    className="flex h-full flex-col rounded-card border border-border bg-surface p-5 transition-colors hover:border-primary/60"
                  >
                    <Building2 aria-hidden="true" className="h-6 w-6 text-accent" />
                    <span className="mt-3 font-display text-lg font-bold text-text-primary">
                      {venue.name}
                    </span>
                    <span className="mt-1 text-sm text-text-secondary">{venue.city}</span>
                    <span className="mt-auto pt-4 text-sm font-semibold text-accent">
                      {count} {IS_DEMO ? "demo " : ""}{count === 1 ? "event" : "events"}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      </motion.section>

      <motion.section
        {...reveal}
        aria-labelledby="organizer-heading"
        className="mx-auto w-full max-w-[1440px] px-4 py-20 sm:px-6 lg:px-8"
      >
        <div className="rounded-large border border-primary/40 bg-surface px-6 py-10 sm:px-10">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="max-w-2xl">
              <h2
                id="organizer-heading"
                className="font-display text-3xl font-bold tracking-tight text-text-primary"
              >
                Bring your event to VENTORA
              </h2>
              <p className="mt-3 text-base leading-7 text-text-secondary">
                {IS_DEMO
                  ? "Organizer Studio — event creation, venue designer, attendees and analytics — is previewed with demo data."
                  : "Organizer Studio — event creation, venue designer, attendees and analytics — with server-side inventory and review."}
              </p>
            </div>
            <ButtonLink href={routes.becomeOrganizer}>
              Become an organizer <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </ButtonLink>
          </div>
        </div>
      </motion.section>
    </>
  );
}
