"use client";

import { useState, type FormEvent } from "react";
import { CalendarDays, MapPin, Search } from "lucide-react";
import { formatMonthLabel, validateSearch } from "@/lib/search";

/**
 * Homepage search. Native GET form: submits to /events with URL params
 * (q, city, date) — the same state model discovery uses. Client-side
 * validation mirrors the server check on /events (src/lib/search.ts);
 * invalid input is stopped here with a clear, announced error.
 * Date options are derived from catalog occurrence months, not hardcoded.
 */
export function SearchBar({ cities, months }: { cities: string[]; months: string[] }) {
  const [errors, setErrors] = useState<string[]>([]);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    const data = new FormData(event.currentTarget);
    const result = validateSearch(
      {
        q: String(data.get("q") ?? ""),
        city: String(data.get("city") ?? ""),
        date: String(data.get("date") ?? ""),
      },
      { cities },
    );
    if (!result.valid) {
      event.preventDefault();
      setErrors(result.errors);
    } else {
      setErrors([]);
    }
  }

  const fieldClass =
    "flex min-h-12 items-center gap-2 px-3 text-neutral-800 focus-within:rounded-button focus-within:outline-2 focus-within:outline-offset-[-2px] focus-within:outline-primary";

  return (
    <div>
      <form
        action="/events"
        method="get"
        role="search"
        aria-label="Search events"
        aria-describedby={errors.length > 0 ? "search-errors" : undefined}
        onSubmit={onSubmit}
        className="flex flex-col gap-2 rounded-large bg-white p-2 shadow-2xl shadow-black/40 sm:flex-row sm:items-stretch sm:gap-0 sm:rounded-button sm:p-1.5"
      >
        <label className={`${fieldClass} flex-1`}>
          <Search aria-hidden="true" className="h-5 w-5 shrink-0 text-neutral-500" />
          <span className="sr-only">Search events, artists or venues</span>
          <input
            type="search"
            name="q"
            placeholder="Search events"
            autoComplete="off"
            maxLength={120}
            aria-invalid={errors.length > 0 || undefined}
            className="min-h-11 w-full bg-transparent text-base text-neutral-900 outline-none placeholder:text-neutral-500"
          />
        </label>
        <label className={`${fieldClass} border-t border-neutral-200 sm:border-l sm:border-t-0`}>
          <MapPin aria-hidden="true" className="h-5 w-5 shrink-0 text-neutral-500" />
          <span className="sr-only">Location</span>
          <select
            name="city"
            defaultValue=""
            className="min-h-11 bg-transparent pr-1 text-base text-neutral-900 outline-none"
          >
            <option value="">Location</option>
            {cities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
        </label>
        <label className={`${fieldClass} border-t border-neutral-200 sm:border-l sm:border-t-0`}>
          <CalendarDays aria-hidden="true" className="h-5 w-5 shrink-0 text-neutral-500" />
          <span className="sr-only">Date</span>
          <select
            name="date"
            defaultValue=""
            className="min-h-11 bg-transparent pr-1 text-base text-neutral-900 outline-none"
          >
            <option value="">Date</option>
            {months.map((month) => (
              <option key={month} value={month}>
                {formatMonthLabel(month)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="min-h-12 shrink-0 rounded-button bg-primary px-7 text-base font-semibold text-white transition-colors hover:bg-primary-hover"
        >
          Find events
        </button>
      </form>
      {errors.length > 0 ? (
        <div
          id="search-errors"
          role="alert"
          className="mt-3 rounded-button border border-error/60 bg-background/90 px-4 py-3 text-sm font-medium text-error"
        >
          {errors.map((error) => (
            <p key={error}>{error}</p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
