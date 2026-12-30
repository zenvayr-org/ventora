import type {
  HoldState,
  LineItem,
  Quote,
  Seat,
  SeatState,
  TicketType,
} from "../services/contracts.ts";

/**
 * Pure booking domain logic shared by the demo adapter, UI and tests.
 * Canonical demo layout (written spec wins over mockups): rows A–H,
 * seats 1–20, centre aisle after seat 10, rows A–B VIP, rows C–H Standard.
 * Money is integer minor units; totals are always derived, never stored
 * from screenshot values.
 */

export const SEAT_ROWS = ["A", "B", "C", "D", "E", "F", "G", "H"] as const;
export const SEATS_PER_ROW = 20;
export const AISLE_AFTER = 10;
export const MAX_TICKETS_PER_ORDER = 8;
export const HOLD_MINUTES = 8;
/** Demo fee/tax are explicitly zero so canonical totals reconcile ($60+$60=$120). */
export const DEMO_FEE_MINOR_PER_TICKET = 0;

export function seatId(occurrenceId: string, row: string, number: number): string {
  return `${occurrenceId}:${row}${number}`;
}

/**
 * Deterministic demo inventory states. After Hours Live mirrors the design
 * reference's unavailable seats (C15, C16, D4, E18, F8, G16) plus a few
 * held/blocked; other reserved occurrences use a stable pattern. C5/C6 are
 * always available for the canonical example. This is labelled demo data —
 * real inventory comes from the backend transactionally.
 */
const AHL_STATES: Record<string, SeatState> = {
  C15: "SOLD", C16: "SOLD", D4: "SOLD", E18: "SOLD", F8: "SOLD", G16: "SOLD",
  A3: "HELD", B18: "HELD", H7: "HELD",
  H1: "BLOCKED", H20: "BLOCKED",
};

export function demoSeatState(
  occurrenceId: string,
  row: string,
  number: number,
): SeatState {
  const label = `${row}${number}`;
  if (occurrenceId === "occ-after-hours-live" || occurrenceId === "occ-after-hours-live-2") {
    return AHL_STATES[label] ?? "AVAILABLE";
  }
  if (label === "C5" || label === "C6") return "AVAILABLE";
  const rowIndex = SEAT_ROWS.indexOf(row as (typeof SEAT_ROWS)[number]);
  const hash = (rowIndex * 31 + number * 17 + occurrenceId.length * 7) % 23;
  if (hash === 0) return "SOLD";
  if (hash === 5) return "HELD";
  if (hash === 11 && number === 1) return "BLOCKED";
  return "AVAILABLE";
}

/** Reserved tiers sorted by price desc: [VIP (rows A–B), Standard (rows C–H)]. */
export function reservedTiers(ticketTypes: TicketType[]): TicketType[] {
  return ticketTypes
    .filter((t) => t.kind === "RESERVED")
    .sort((a, b) => b.unitPrice.amountMinor - a.unitPrice.amountMinor);
}

export function tierForRow(ticketTypes: TicketType[], row: string): TicketType {
  const tiers = reservedTiers(ticketTypes);
  if (tiers.length === 0) throw new Error("Occurrence has no reserved ticket types");
  if (row === "A" || row === "B") return tiers[0];
  return tiers[tiers.length - 1];
}

export function generateSeatMap(
  occurrenceId: string,
  ticketTypes: TicketType[],
  stateOverrides: Record<string, SeatState> = {},
): Seat[] {
  const seats: Seat[] = [];
  for (const [rowIndex, row] of SEAT_ROWS.entries()) {
    const tier = tierForRow(ticketTypes, row);
    for (let number = 1; number <= SEATS_PER_ROW; number += 1) {
      const id = seatId(occurrenceId, row, number);
      seats.push({
        id,
        sectionId: row === "A" || row === "B" ? "section-vip" : "section-standard",
        rowLabel: row,
        seatLabel: String(number),
        x: number + (number > AISLE_AFTER ? 1 : 0),
        y: rowIndex,
        accessible: number === 1 || number === SEATS_PER_ROW,
        ticketTypeId: tier.id,
        state: stateOverrides[id] ?? demoSeatState(occurrenceId, row, number),
      });
    }
  }
  return seats;
}

export function seatLabel(seat: Pick<Seat, "rowLabel" | "seatLabel">): string {
  return `Row ${seat.rowLabel}, Seat ${seat.seatLabel}`;
}

export function quoteFor(items: LineItem[], currency: string): Quote {
  const subtotalMinor = items.reduce(
    (sum, item) => sum + item.unitPriceMinor * item.quantity,
    0,
  );
  const ticketCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const feeMinor = DEMO_FEE_MINOR_PER_TICKET * ticketCount;
  const taxMinor = 0;
  const discountMinor = 0;
  return {
    currency,
    subtotalMinor,
    feeMinor,
    taxMinor,
    discountMinor,
    totalMinor: subtotalMinor + feeMinor + taxMinor - discountMinor,
  };
}

export function lineItemsForSeats(seats: Seat[], ticketTypes: TicketType[]): LineItem[] {
  return seats.map((seat) => {
    const tier = ticketTypes.find((t) => t.id === seat.ticketTypeId);
    if (!tier) throw new Error(`Seat ${seat.id} has unknown ticket type`);
    return {
      ticketTypeId: tier.id,
      seatId: seat.id,
      label: `${tier.name} · ${seatLabel(seat)}`,
      quantity: 1,
      unitPriceMinor: tier.unitPrice.amountMinor,
    };
  });
}

export function lineItemsForQuantities(
  quantities: Record<string, number>,
  ticketTypes: TicketType[],
): LineItem[] {
  return ticketTypes
    .filter((tier) => (quantities[tier.id] ?? 0) > 0)
    .map((tier) => ({
      ticketTypeId: tier.id,
      seatId: null,
      label: tier.name,
      quantity: quantities[tier.id],
      unitPriceMinor: tier.unitPrice.amountMinor,
    }));
}

/** Demo GA capacity per ticket type (labelled demo inventory). */
export function demoGaCapacity(ticketTypeId: string): { capacity: number; sold: number } {
  const hash = [...ticketTypeId].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  const capacity = 120 + (hash % 5) * 40;
  const sold = Math.floor(capacity * (0.25 + (hash % 4) * 0.1));
  return { capacity, sold };
}

/* ---------------- Hold state machine ---------------- */

export type HoldAction = "release" | "expire" | "begin-payment" | "consume" | "payment-failed";

const TRANSITIONS: Record<HoldState, Partial<Record<HoldAction, HoldState>>> = {
  ACTIVE: { release: "RELEASED", expire: "EXPIRED", "begin-payment": "PAYMENT_PENDING" },
  PAYMENT_PENDING: { consume: "CONSUMED", expire: "EXPIRED", "payment-failed": "ACTIVE" },
  CONSUMED: {},
  RELEASED: {},
  EXPIRED: {},
};

export function transitionHold(state: HoldState, action: HoldAction): HoldState {
  const next = TRANSITIONS[state][action];
  if (!next) throw new Error(`Invalid hold transition: ${state} + ${action}`);
  return next;
}

export function holdRemainingMs(expiresAtIso: string, now: Date): number {
  return Math.max(0, new Date(expiresAtIso).getTime() - now.getTime());
}

export function isHoldExpired(expiresAtIso: string, now: Date): boolean {
  return holdRemainingMs(expiresAtIso, now) <= 0;
}

export function formatCountdown(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

/* ---------------- Contact validation ---------------- */

export interface ContactInput {
  name: string;
  email: string;
}

export function validateContact(input: ContactInput): {
  valid: boolean;
  errors: { name?: string; email?: string };
} {
  const errors: { name?: string; email?: string } = {};
  const name = input.name.trim();
  const email = input.email.trim();
  if (name.length < 2) errors.name = "Enter the full name for the booking.";
  if (name.length > 80) errors.name = "Name is too long (80 characters maximum).";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    errors.email = "Enter a valid email address, like you@example.com.";
  }
  if (email.length > 120) errors.email = "Email is too long (120 characters maximum).";
  return { valid: Object.keys(errors).length === 0, errors };
}
