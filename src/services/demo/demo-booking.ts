import {
  BookingError,
  type BookingService,
  type Hold,
  type InventorySnapshot,
  type Order,
  type SeatState,
} from "../contracts.ts";
import {
  HOLD_MINUTES,
  MAX_TICKETS_PER_ORDER,
  demoGaCapacity,
  generateSeatMap,
  isHoldExpired,
  lineItemsForQuantities,
  lineItemsForSeats,
  quoteFor,
  transitionHold,
} from "../../lib/booking.ts";
import {
  demoEvents,
  demoOccurrences,
  demoVenues,
} from "./catalog-fixture.ts";

/**
 * Demo booking adapter — SIMULATED ONLY.
 *
 * Holds/orders live in localStorage (non-sensitive demo state) so refresh
 * and back navigation behave sensibly. Nothing here reserves real seats,
 * charges money, sends email or issues valid tickets. The backend phase
 * replaces this with the transactional API (occurrence lock, idempotency,
 * webhook reconciliation per 01_ARCHITECTURE.md).
 */

export interface DemoStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

interface DemoState {
  holds: Hold[];
  orders: Order[];
  idempotency: Record<string, string>; // key -> holdId
  orderSeq: number;
}

const STORAGE_KEY = "ventora-demo-booking-v1";

function browserStorage(): DemoStorage {
  if (typeof window === "undefined") {
    // Server render: ephemeral empty state; client re-reads real storage.
    const memory = new Map<string, string>();
    return {
      getItem: (key) => memory.get(key) ?? null,
      setItem: (key, value) => void memory.set(key, value),
    };
  }
  return window.localStorage;
}

export function createDemoBookingService(options?: {
  storage?: DemoStorage;
  now?: () => Date;
  newId?: (prefix: string) => string;
}): BookingService {
  const storage = options?.storage ?? browserStorage();
  const now = options?.now ?? (() => new Date());
  let counter = 0;
  const newId =
    options?.newId ??
    ((prefix: string) =>
      `${prefix}-demo-${now().getTime().toString(36)}-${(counter += 1)}-${Math.random()
        .toString(36)
        .slice(2, 8)}`);

  function load(): DemoState {
    try {
      const raw = storage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw) as DemoState;
    } catch {
      /* corrupted demo state resets */
    }
    return { holds: [], orders: [], idempotency: {}, orderSeq: 0 };
  }
  function save(state: DemoState) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* storage full/unavailable — demo continues in-memory for this call */
    }
  }

  /** Expire stale holds lazily, exactly once per hold. */
  function reconcile(state: DemoState): DemoState {
    let changed = false;
    for (const hold of state.holds) {
      if (
        (hold.state === "ACTIVE" || hold.state === "PAYMENT_PENDING") &&
        isHoldExpired(hold.expiresAt, now())
      ) {
        hold.state = transitionHold(hold.state, "expire");
        changed = true;
      }
    }
    if (changed) save(state);
    return state;
  }

  function occurrenceOrThrow(occurrenceId: string) {
    const occurrence = demoOccurrences.find((o) => o.id === occurrenceId);
    if (!occurrence) throw new BookingError("NOT_FOUND", "That occurrence does not exist.");
    const event = demoEvents.find((e) => e.id === occurrence.eventId);
    const venue = demoVenues.find((v) => v.id === occurrence.venueId);
    if (!event || !venue) throw new BookingError("NOT_FOUND", "catalog is inconsistent.");
    return { occurrence, event, venue };
  }

  function seatOverrides(state: DemoState, occurrenceId: string): Record<string, SeatState> {
    const overrides: Record<string, SeatState> = {};
    for (const order of state.orders) {
      if (order.occurrenceId !== occurrenceId || order.status !== "PAID") continue;
      for (const item of order.items) if (item.seatId) overrides[item.seatId] = "SOLD";
    }
    for (const hold of state.holds) {
      if (hold.occurrenceId !== occurrenceId) continue;
      if (hold.state !== "ACTIVE" && hold.state !== "PAYMENT_PENDING") continue;
      for (const item of hold.items) {
        if (item.seatId && !overrides[item.seatId]) overrides[item.seatId] = "HELD";
      }
    }
    return overrides;
  }

  function gaRemaining(state: DemoState, occurrenceId: string): Record<string, number> {
    const { occurrence } = occurrenceOrThrow(occurrenceId);
    const remaining: Record<string, number> = {};
    for (const tier of occurrence.ticketTypes) {
      if (tier.kind !== "GENERAL_ADMISSION") continue;
      const { capacity, sold } = demoGaCapacity(tier.id);
      let used = sold;
      for (const order of state.orders) {
        if (order.occurrenceId === occurrenceId && order.status === "PAID") {
          used += order.items
            .filter((i) => i.ticketTypeId === tier.id)
            .reduce((sum, i) => sum + i.quantity, 0);
        }
      }
      for (const hold of state.holds) {
        if (
          hold.occurrenceId === occurrenceId &&
          (hold.state === "ACTIVE" || hold.state === "PAYMENT_PENDING")
        ) {
          used += hold.items
            .filter((i) => i.ticketTypeId === tier.id)
            .reduce((sum, i) => sum + i.quantity, 0);
        }
      }
      remaining[tier.id] = Math.max(0, capacity - used);
    }
    return remaining;
  }

  async function snapshot(occurrenceId: string): Promise<InventorySnapshot> {
    const state = reconcile(load());
    const { occurrence, event, venue } = occurrenceOrThrow(occurrenceId);
    const reserved = occurrence.ticketTypes.some((t) => t.kind === "RESERVED");
    return {
      occurrence: { ...occurrence, venue },
      event: { id: event.id, slug: event.slug, title: event.title, image: event.image },
      version: state.holds.length + state.orders.length,
      serverTime: now().toISOString(),
      seats: reserved
        ? generateSeatMap(occurrenceId, occurrence.ticketTypes, seatOverrides(state, occurrenceId))
        : [],
      gaRemaining: gaRemaining(state, occurrenceId),
      simulated: true,
    };
  }

  return {
    mode: "",
    getInventory: snapshot,
    getOccurrenceSummary: snapshot,

    async createHold(occurrenceId, selection, idempotencyKey) {
      const state = reconcile(load());
      const existingId = state.idempotency[idempotencyKey];
      if (existingId) {
        const existing = state.holds.find((h) => h.id === existingId);
        if (existing && (existing.state === "ACTIVE" || existing.state === "PAYMENT_PENDING")) {
          return existing;
        }
      }
      const { occurrence } = occurrenceOrThrow(occurrenceId);
      if (occurrence.salesStatus !== "ON_SALE") {
        throw new BookingError("INVALID_STATE", "This occurrence is not on sale.");
      }
      const reserved = occurrence.ticketTypes.some((t) => t.kind === "RESERVED");
      let items;
      if (reserved) {
        const seatIds = selection.seatIds ?? [];
        if (seatIds.length === 0) {
          throw new BookingError("VALIDATION", "Select at least one seat.");
        }
        if (seatIds.length > MAX_TICKETS_PER_ORDER) {
          throw new BookingError(
            "VALIDATION",
            `orders are limited to ${MAX_TICKETS_PER_ORDER} tickets.`,
          );
        }
        const seats = generateSeatMap(
          occurrenceId,
          occurrence.ticketTypes,
          seatOverrides(state, occurrenceId),
        );
        const chosen = seatIds.map((id) => seats.find((s) => s.id === id));
        if (chosen.some((s) => !s)) {
          throw new BookingError("VALIDATION", "One of those seats does not exist.");
        }
        const unavailable = chosen.filter((s) => s!.state !== "AVAILABLE");
        if (unavailable.length > 0) {
          throw new BookingError(
            "CONFLICT",
            `Seat ${unavailable.map((s) => `${s!.rowLabel}${s!.seatLabel}`).join(", ")} just became unavailable in this. Pick another seat.`,
          );
        }
        items = lineItemsForSeats(chosen as NonNullable<(typeof chosen)[number]>[], occurrence.ticketTypes);
      } else {
        const quantities = selection.quantities ?? {};
        const total = Object.values(quantities).reduce((sum, q) => sum + q, 0);
        if (total === 0) throw new BookingError("VALIDATION", "Choose at least one ticket.");
        if (total > MAX_TICKETS_PER_ORDER) {
          throw new BookingError(
            "VALIDATION",
            `orders are limited to ${MAX_TICKETS_PER_ORDER} tickets.`,
          );
        }
        const remaining = gaRemaining(state, occurrenceId);
        for (const [tierId, quantity] of Object.entries(quantities)) {
          if (quantity < 0 || !Number.isInteger(quantity)) {
            throw new BookingError("VALIDATION", "Quantities must be whole numbers.");
          }
          if (quantity > (remaining[tierId] ?? 0)) {
            throw new BookingError(
              "CONFLICT",
              "Not enough tickets remain for that ticket type.",
            );
          }
        }
        items = lineItemsForQuantities(quantities, occurrence.ticketTypes);
      }
      const created = now();
      const hold: Hold = {
        id: newId("hold"),
        occurrenceId,
        state: "ACTIVE",
        expiresAt: new Date(created.getTime() + HOLD_MINUTES * 60_000).toISOString(),
        serverTime: created.toISOString(),
        items,
        quote: quoteFor(items, occurrence.currency),
        simulated: true,
      };
      state.holds.push(hold);
      state.idempotency[idempotencyKey] = hold.id;
      save(state);
      return hold;
    },

    async getHold(holdId) {
      const state = reconcile(load());
      const hold = state.holds.find((h) => h.id === holdId);
      if (!hold) {
        throw new BookingError(
          "NOT_FOUND",
          "That hold was not found on this device. Start again from the event page.",
        );
      }
      return hold;
    },

    async releaseHold(holdId) {
      const state = reconcile(load());
      const hold = state.holds.find((h) => h.id === holdId);
      if (!hold) throw new BookingError("NOT_FOUND", "That hold was not found.");
      if (hold.state === "ACTIVE") {
        hold.state = transitionHold(hold.state, "release");
        save(state);
      }
      return hold;
    },

    async findActiveHold(occurrenceId) {
      const state = reconcile(load());
      return (
        state.holds.find(
          (h) =>
            h.occurrenceId === occurrenceId &&
            (h.state === "ACTIVE" || h.state === "PAYMENT_PENDING"),
        ) ?? null
      );
    },

    async createOrder(holdId, contact) {
      const state = reconcile(load());
      const hold = state.holds.find((h) => h.id === holdId);
      if (!hold) throw new BookingError("NOT_FOUND", "That hold was not found.");
      if (hold.state === "EXPIRED") {
        throw new BookingError("EXPIRED", "This hold has expired. Choose seats again.");
      }
      if (hold.state !== "ACTIVE" && hold.state !== "PAYMENT_PENDING") {
        throw new BookingError("INVALID_STATE", `This hold is ${hold.state.toLowerCase()}.`);
      }
      // Idempotent: one order per hold unless the previous attempt failed.
      const existing = state.orders.find(
        (o) => o.holdId === holdId && o.status !== "FAILED" && o.status !== "CANCELLED",
      );
      if (existing) return existing;
      state.orderSeq += 1;
      const order: Order = {
        id: newId("order"),
        holdId,
        occurrenceId: hold.occurrenceId,
        bookingReference: `VNT-2027-${String(147 + state.orderSeq).padStart(4, "0")}`,
        status: "PENDING",
        items: hold.items,
        quote: hold.quote,
        ticketCount: hold.items.reduce((sum, i) => sum + i.quantity, 0),
        contactName: contact.name.trim(),
        contactEmail: contact.email.trim(),
        createdAt: now().toISOString(),
        simulated: true,
      };
      state.orders.push(order);
      save(state);
      return order;
    },

    async simulatePayment(orderId, outcome) {
      const state = reconcile(load());
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) throw new BookingError("NOT_FOUND", "That order was not found.");
      if (order.status === "PAID") return order; // replay-safe
      const hold = state.holds.find((h) => h.id === order.holdId);
      if (!hold) throw new BookingError("NOT_FOUND", "The hold for this order is missing.");
      if (hold.state === "EXPIRED") {
        order.status = "EXPIRED";
        save(state);
        throw new BookingError(
          "EXPIRED",
          "The hold expired before payment completed. No tickets were issued.",
        );
      }
      if (hold.state === "ACTIVE") hold.state = transitionHold(hold.state, "begin-payment");
      if (outcome === "pending") {
        order.status = "PAYMENT_PENDING";
      } else if (outcome === "failure") {
        order.status = "FAILED";
        if (hold.state === "PAYMENT_PENDING") {
          hold.state = transitionHold(hold.state, "payment-failed");
        }
      } else {
        order.status = "PAID";
        if (hold.state === "PAYMENT_PENDING") hold.state = transitionHold(hold.state, "consume");
      }
      save(state);
      return order;
    },

    async checkout() {
      throw new BookingError("INVALID_STATE",
        "Hosted checkout exists only in; mode simulates the provider result.");
    },
    async getPaymentAttempt() {
      throw new BookingError("INVALID_STATE", "Payment page is unavailable.");
    },
    async confirmPayment() {
      throw new BookingError("INVALID_STATE", "Payment page is unavailable.");
    },
    async getOrder(orderId) {
      const state = reconcile(load());
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) {
        throw new BookingError(
          "NOT_FOUND",
          "That order was not found on this device.",
        );
      }
      return order;
    },
  };
}

export const demoBookingService = createDemoBookingService();
