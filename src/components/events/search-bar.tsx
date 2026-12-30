import { CalendarDays, MapPin, Search } from "lucide-react";

/**
 * Homepage search. Native GET form: submits to /events with URL params
 * (q, city, date) — the same state model discovery uses in Milestone 2.
 */
export function SearchBar({ cities }: { cities: string[] }) {
  return (
    <form
      action="/events"
      method="get"
      role="search"
      aria-label="Search events"
      className="flex flex-col gap-2 rounded-large bg-white p-2 shadow-2xl shadow-black/40 sm:flex-row sm:items-stretch sm:gap-0 sm:rounded-button sm:p-1.5"
    >
      <label className="flex min-h-12 flex-1 items-center gap-2 px-3 text-neutral-800">
        <Search aria-hidden="true" className="h-5 w-5 shrink-0 text-neutral-500" />
        <span className="sr-only">Search events, artists or venues</span>
        <input
          type="search"
          name="q"
          placeholder="Search events"
          autoComplete="off"
          className="w-full bg-transparent text-base text-neutral-900 outline-none placeholder:text-neutral-500"
        />
      </label>
      <label className="flex min-h-12 items-center gap-2 border-t border-neutral-200 px-3 text-neutral-800 sm:border-l sm:border-t-0">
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
      <label className="flex min-h-12 items-center gap-2 border-t border-neutral-200 px-3 text-neutral-800 sm:border-l sm:border-t-0">
        <CalendarDays aria-hidden="true" className="h-5 w-5 shrink-0 text-neutral-500" />
        <span className="sr-only">Date</span>
        <select
          name="date"
          defaultValue=""
          className="min-h-11 bg-transparent pr-1 text-base text-neutral-900 outline-none"
        >
          <option value="">Date</option>
          <option value="2027-02">February 2027</option>
          <option value="2027-03">March 2027</option>
        </select>
      </label>
      <button
        type="submit"
        className="min-h-12 shrink-0 rounded-button bg-primary px-7 text-base font-semibold text-white transition-colors hover:bg-primary-hover"
      >
        Find events
      </button>
    </form>
  );
}
