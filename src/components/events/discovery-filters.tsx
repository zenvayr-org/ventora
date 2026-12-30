"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { SlidersHorizontal, X } from "lucide-react";
import type { Category } from "@/services/contracts";
import { PRICE_CEILINGS, type DiscoveryFilters } from "@/lib/discovery";
import { formatMonthLabel } from "@/lib/search";

interface Props {
  categories: Category[];
  cities: string[];
  months: string[];
  filters: DiscoveryFilters;
}

const inputClass =
  "min-h-11 w-full rounded-button border border-border bg-background px-3 text-sm text-text-primary";
const legendClass = "font-display text-sm font-bold text-text-primary";

function FilterFields({ categories, cities, months, filters, prefix }: Props & { prefix: string }) {
  return (
    <div className="space-y-6">
      <div>
        <label htmlFor={`${prefix}-q`} className={legendClass}>
          Keyword
        </label>
        <input
          id={`${prefix}-q`}
          name="q"
          type="search"
          defaultValue={filters.q}
          placeholder="Event, venue or organizer"
          maxLength={120}
          className={`${inputClass} mt-2`}
        />
      </div>
      <fieldset>
        <legend className={legendClass}>Event type</legend>
        <div className="mt-2 space-y-1">
          {categories.map((category) => (
            <label
              key={category.id}
              className="flex min-h-11 cursor-pointer items-center gap-3 rounded-button px-2 text-sm text-text-secondary hover:bg-surface-raised"
            >
              <input
                type="checkbox"
                name="category"
                value={category.id}
                defaultChecked={filters.categories.includes(category.id)}
                className="h-5 w-5 accent-[#8055ff]"
              />
              {category.label}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <label htmlFor={`${prefix}-city`} className={legendClass}>
          City
        </label>
        <select id={`${prefix}-city`} name="city" defaultValue={filters.city} className={`${inputClass} mt-2`}>
          <option value="">All cities</option>
          {cities.map((city) => (
            <option key={city} value={city}>
              {city}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${prefix}-date`} className={legendClass}>
          Month
        </label>
        <select id={`${prefix}-date`} name="date" defaultValue={filters.date} className={`${inputClass} mt-2`}>
          <option value="">Any date</option>
          {months.map((month) => (
            <option key={month} value={month}>
              {formatMonthLabel(month)}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${prefix}-price`} className={legendClass}>
          Maximum from-price
        </label>
        <select
          id={`${prefix}-price`}
          name="maxPrice"
          defaultValue={filters.maxPriceMinor ? String(filters.maxPriceMinor / 100) : ""}
          className={`${inputClass} mt-2`}
        >
          <option value="">Any price</option>
          {PRICE_CEILINGS.map((dollars) => (
            <option key={dollars} value={dollars}>
              Up to ${dollars}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor={`${prefix}-availability`} className={legendClass}>
          Availability (demo)
        </label>
        <select
          id={`${prefix}-availability`}
          name="availability"
          defaultValue={filters.availability}
          className={`${inputClass} mt-2`}
        >
          <option value="all">All events</option>
          <option value="available">Tickets available</option>
          <option value="low">Selling fast</option>
          <option value="sold-out">Sold out</option>
        </select>
      </div>
      {filters.sort !== "recommended" ? (
        <input type="hidden" name="sort" value={filters.sort} />
      ) : null}
    </div>
  );
}

/**
 * Discovery filters. Native GET forms so state lives in the URL and works
 * without JS; category checkboxes submit as repeated params which the page
 * normalises. Desktop: sidebar. Mobile: drawer with Apply/Reset.
 */
export function DiscoveryFiltersPanel(props: Props) {
  const [open, setOpen] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <div className="lg:hidden">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="filter-drawer"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-11 items-center gap-2 rounded-button border border-border bg-surface px-4 text-sm font-semibold text-text-primary"
        >
          <SlidersHorizontal aria-hidden="true" className="h-4 w-4" />
          Filters
        </button>
      </div>

      <aside aria-label="Event filters" className="hidden lg:block">
        <form
          action="/events"
          method="get"
          className="rounded-card border border-border bg-surface p-5"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-text-primary">Filters</h2>
            <Link href="/events" className="inline-flex min-h-11 items-center text-sm font-semibold text-accent hover:underline">
              Clear filters
            </Link>
          </div>
          <div className="mt-4">
            <FilterFields {...props} prefix="desktop" />
          </div>
          <button
            type="submit"
            className="mt-6 min-h-11 w-full rounded-button bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover"
          >
            Apply filters
          </button>
        </form>
      </aside>

      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Event filters" id="filter-drawer">
          <button
            type="button"
            aria-label="Close filters"
            onClick={() => setOpen(false)}
            className="absolute inset-0 h-full w-full bg-black/70"
          />
          <form
            action="/events"
            method="get"
            className="absolute inset-y-0 left-0 flex w-[min(88vw,360px)] flex-col bg-surface shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <h2 className="font-display text-lg font-bold text-text-primary">Filters</h2>
              <button
                ref={closeRef}
                type="button"
                aria-label="Close filters"
                onClick={() => setOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-button text-text-primary hover:bg-surface-raised"
              >
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              <FilterFields {...props} prefix="mobile" />
            </div>
            <div className="flex gap-3 border-t border-border px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <Link
                href="/events"
                className="inline-flex min-h-11 flex-1 items-center justify-center rounded-button border border-border px-4 text-sm font-semibold text-text-primary"
              >
                Reset
              </Link>
              <button
                type="submit"
                className="min-h-11 flex-1 rounded-button bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover"
              >
                Apply
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}

export function SortSelect({ filters }: { filters: DiscoveryFilters }) {
  return (
    <form action="/events" method="get" className="flex items-center gap-2">
      {filters.q ? <input type="hidden" name="q" value={filters.q} /> : null}
      {filters.categories.length > 0 ? (
        <input type="hidden" name="category" value={filters.categories.join(",")} />
      ) : null}
      {filters.city ? <input type="hidden" name="city" value={filters.city} /> : null}
      {filters.date ? <input type="hidden" name="date" value={filters.date} /> : null}
      {filters.maxPriceMinor ? (
        <input type="hidden" name="maxPrice" value={filters.maxPriceMinor / 100} />
      ) : null}
      {filters.availability !== "all" ? (
        <input type="hidden" name="availability" value={filters.availability} />
      ) : null}
      <label htmlFor="discovery-sort" className="text-sm text-text-secondary">
        Sort
      </label>
      <select
        id="discovery-sort"
        name="sort"
        defaultValue={filters.sort}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
        className="min-h-11 rounded-button border border-border bg-surface px-3 text-sm text-text-primary"
      >
        <option value="recommended">Recommended</option>
        <option value="date">Date</option>
        <option value="price-asc">Price: low to high</option>
        <option value="price-desc">Price: high to low</option>
      </select>
      <noscript>
        <button type="submit" className="min-h-11 rounded-button border border-border px-3 text-sm font-semibold text-text-primary">
          Apply
        </button>
      </noscript>
    </form>
  );
}
