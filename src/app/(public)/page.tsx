import Image from "next/image";
import { IS_DEMO } from "@/services";
import { catalogService } from "@/services";
import { SearchBar } from "@/components/events/search-bar";
import { HomeSections } from "@/components/events/home-sections";
import { DemoBadge } from "@/components/ui/badge";
import { catalogMonths } from "@/lib/catalog";

// Catalog data is live in API mode; never prerender against the backend.
export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [events, categories, venues] = await Promise.all([
    catalogService.listEvents(),
    catalogService.listCategories(),
    catalogService.listVenues(),
  ]);
  const cities = [...new Set(venues.map((venue) => venue.city))];

  return (
    <>
      <section aria-labelledby="hero-heading" className="relative overflow-hidden">
        <Image
          src="/images/hero-concert-1912.webp"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover object-[72%_center]"
        />
        {/* Scrim keeps headline contrast reliable over photography. */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-background via-background/70 to-background/10"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-background to-transparent"
        />
        <div className="relative mx-auto w-full max-w-[1440px] px-4 pb-14 pt-14 sm:px-6 sm:pt-20 lg:px-8 lg:pb-20 lg:pt-24">
          <DemoBadge label={IS_DEMO ? "Portfolio demo — fictional events" : "Test mode — seeded catalog"} />
          <h1
            id="hero-heading"
            className="mt-5 max-w-2xl font-display text-5xl font-bold leading-[1.02] tracking-tight text-white sm:text-6xl lg:text-7xl"
          >
            Be there when it happens.
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-8 text-text-primary sm:text-xl">
            Discover remarkable live experiences near you.
          </p>
          <div className="mt-9 max-w-4xl">
            <SearchBar cities={cities} months={catalogMonths(events)} />
          </div>
        </div>
      </section>

      <HomeSections events={events} categories={categories} venues={venues} />
    </>
  );
}
