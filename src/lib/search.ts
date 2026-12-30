/**
 * Pure validation for homepage/discovery search parameters.
 * Used by the search form (client) and the /events page (server) so a
 * tampered or stale URL gets the same clear error as the form.
 */

export interface SearchInput {
  q?: string;
  city?: string;
  /** "YYYY-MM" month filter. */
  date?: string;
}

export interface SearchValidation {
  valid: boolean;
  /** Human-readable problems, empty when valid. */
  errors: string[];
  /** Trimmed/normalised values safe to filter with. */
  values: { q: string; city: string; date: string };
}

export const MAX_QUERY_LENGTH = 80;

const MONTH_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function validateSearch(
  input: SearchInput,
  options: { cities: string[]; now?: Date },
): SearchValidation {
  const errors: string[] = [];
  const q = (input.q ?? "").trim().replace(/\s+/g, " ");
  const city = (input.city ?? "").trim();
  const date = (input.date ?? "").trim();

  if (q.length > MAX_QUERY_LENGTH) {
    errors.push(`Search text is too long — keep it under ${MAX_QUERY_LENGTH} characters.`);
  }
  if (city && !options.cities.includes(city)) {
    errors.push(`"${city}" is not a location we list events in yet.`);
  }
  if (date) {
    const match = MONTH_PATTERN.exec(date);
    if (!match) {
      errors.push("Date must be a month like 2027-02.");
    } else {
      const now = options.now ?? new Date();
      const currentMonth = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
      if (date < currentMonth) {
        errors.push("That month is in the past — pick an upcoming month.");
      }
    }
  }

  return { valid: errors.length === 0, errors, values: { q, city, date } };
}

/** "2027-02" -> "February 2027" for labels and active-filter text. */
export function formatMonthLabel(month: string): string {
  const match = MONTH_PATTERN.exec(month);
  if (!match) return month;
  return new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1)));
}
