export interface Money {
  /** Integer minor units (cents). Never floats for money. */
  amountMinor: number;
  currency: string;
}

export function formatMoney(money: Money): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: money.currency,
    minimumFractionDigits: money.amountMinor % 100 === 0 ? 0 : 2,
  }).format(money.amountMinor / 100);
}

/** e.g. "Sat, 20 Feb 2027" in the event's own timezone. */
export function formatEventDate(isoUtc: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone,
  }).format(new Date(isoUtc));
}

/** e.g. "8:00 PM" in the event's own timezone. */
export function formatEventTime(isoUtc: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(isoUtc));
}
