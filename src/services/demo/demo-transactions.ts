import type { LineItem, Order } from "../contracts.ts";
import { quoteFor } from "../../lib/booking.ts";
import { demoOccurrences } from "./catalog-fixture.ts";

/**
 * Seeded DEMO transactions — the one coherent dataset behind the customer
 * account, Studio metrics/attendees and (later) Admin. Every figure in
 * those screens is derived from these orders; nothing is copied from
 * mockup numbers. All people are fictional, emails are example.com.
 *
 * Canonical order: VNT-2027-0148, After Hours Live, Standard C5 + C6,
 * $60 + $60 = $120, belonging to the demo customer.
 */

export const DEMO_CUSTOMER = {
  id: "user-demo-elara",
  displayName: "Elara Demo",
  email: "elara@example.com",
  city: "Lakeview",
};

function tier(occurrenceId: string, tierId: string) {
  const occurrence = demoOccurrences.find((o) => o.id === occurrenceId);
  const found = occurrence?.ticketTypes.find((t) => t.id === tierId);
  if (!occurrence || !found) throw new Error(`Seed integrity: ${occurrenceId}/${tierId}`);
  return { occurrence, tier: found };
}

function seatItem(occurrenceId: string, tierId: string, row: string, seat: number): LineItem {
  const { tier: t } = tier(occurrenceId, tierId);
  return {
    ticketTypeId: tierId,
    seatId: `${occurrenceId}:${row}${seat}`,
    label: `${t.name} · Row ${row}, Seat ${seat}`,
    quantity: 1,
    unitPriceMinor: t.unitPrice.amountMinor,
  };
}

function gaItem(occurrenceId: string, tierId: string, quantity: number): LineItem {
  const { tier: t } = tier(occurrenceId, tierId);
  return { ticketTypeId: tierId, seatId: null, label: t.name, quantity, unitPriceMinor: t.unitPrice.amountMinor };
}

let seq = 148;
function order(
  occurrenceId: string,
  items: LineItem[],
  contactName: string,
  createdAt: string,
  status: Order["status"] = "PAID",
  reference?: string,
): Order {
  const { occurrence } = tier(occurrenceId, items[0].ticketTypeId);
  const ref = reference ?? `VNT-2027-${String((seq += 1)).padStart(4, "0")}`;
  return {
    id: `order-seed-${ref.toLowerCase()}`,
    holdId: `hold-seed-${ref.toLowerCase()}`,
    occurrenceId,
    bookingReference: ref,
    status,
    items,
    quote: quoteFor(items, occurrence.currency),
    ticketCount: items.reduce((sum, i) => sum + i.quantity, 0),
    contactName,
    contactEmail: `${contactName.toLowerCase().replace(/[^a-z]+/g, ".")}@example.com`,
    createdAt,
    simulated: true,
  };
}

const AHL = "occ-after-hours-live";
const AHL2 = "occ-after-hours-live-2";
const MJ = "occ-midnight-jazz";

/** Orders belonging to the demo customer (account + wallet). */
export const demoCustomerOrders: Order[] = [
  order(
    AHL,
    [seatItem(AHL, "tier-ahl-standard", "C", 5), seatItem(AHL, "tier-ahl-standard", "C", 6)],
    DEMO_CUSTOMER.displayName,
    "2027-01-18T18:24:00Z",
    "PAID",
    "VNT-2027-0148",
  ),
  order(
    "occ-the-comedy-room",
    [gaItem("occ-the-comedy-room", "tier-tcr-general", 2)],
    DEMO_CUSTOMER.displayName,
    "2027-01-22T19:05:00Z",
  ),
  order(
    "occ-aurora-art-week",
    [gaItem("occ-aurora-art-week", "tier-aaw-day", 1)],
    DEMO_CUSTOMER.displayName,
    "2027-01-25T15:40:00Z",
    "REFUNDED",
  ),
];

/**
 * Other fictional buyers. Reserved-seat orders only use seats the demo
 * inventory already marks SOLD, so seat map, attendees and metrics agree.
 */
const otherOrders: Order[] = [
  // After Hours Live — sold seats C15 C16 D4 E18 F8 G16
  order(AHL, [seatItem(AHL, "tier-ahl-standard", "C", 15), seatItem(AHL, "tier-ahl-standard", "C", 16)], "Alex Morgan", "2027-01-12T17:12:00Z"),
  order(AHL, [seatItem(AHL, "tier-ahl-standard", "D", 4)], "Taylor Reed", "2027-01-14T20:31:00Z"),
  order(AHL, [seatItem(AHL, "tier-ahl-standard", "E", 18), seatItem(AHL, "tier-ahl-standard", "F", 8)], "Priya Shah", "2027-01-20T16:02:00Z"),
  order(AHL, [seatItem(AHL, "tier-ahl-standard", "G", 16)], "Jordan Lee", "2027-02-02T21:44:00Z"),
  order(AHL, [seatItem(AHL, "tier-ahl-vip", "A", 14)], "Casey Brooks", "2027-02-05T18:19:00Z", "REFUNDED"),
  // Second AHL night
  order(AHL2, [seatItem(AHL2, "tier-ahl2-standard", "C", 15)], "Riley Carter", "2027-01-28T19:26:00Z"),
  order(AHL2, [seatItem(AHL2, "tier-ahl2-standard", "D", 4), seatItem(AHL2, "tier-ahl2-standard", "E", 18)], "Sam Nguyen", "2027-02-03T17:58:00Z"),
  // Midnight Jazz (reserved, deterministic pattern — seats chosen from SOLD pattern rows)
  order(MJ, [seatItem(MJ, "tier-mj-standard", "C", 11)], "Mina Park", "2027-01-30T22:10:00Z"),
  order(MJ, [seatItem(MJ, "tier-mj-vip", "A", 16)], "Owen Hart", "2027-02-06T20:45:00Z"),
  // General admission events
  order("occ-city-arena-finals", [gaItem("occ-city-arena-finals", "tier-caf-general", 4)], "Dev Patel", "2027-01-15T14:20:00Z"),
  order("occ-city-arena-finals", [gaItem("occ-city-arena-finals", "tier-caf-premium", 2)], "Lena Fischer", "2027-01-29T13:37:00Z"),
  order("occ-city-arena-finals", [gaItem("occ-city-arena-finals", "tier-caf-general", 2)], "Marco Ruiz", "2027-02-04T16:51:00Z", "FAILED"),
  order("occ-the-comedy-room", [gaItem("occ-the-comedy-room", "tier-tcr-front", 2)], "Nora Kim", "2027-01-19T21:03:00Z"),
  order("occ-the-comedy-room", [gaItem("occ-the-comedy-room", "tier-tcr-general", 3)], "Ben Osei", "2027-02-01T18:29:00Z"),
  order("occ-design-forward", [gaItem("occ-design-forward", "tier-df-standard", 2)], "Ivy Chen", "2027-01-21T10:15:00Z"),
  order("occ-design-forward", [gaItem("occ-design-forward", "tier-df-pro", 1)], "Tom Alvarez", "2027-02-07T11:42:00Z"),
  order("occ-design-forward", [gaItem("occ-design-forward", "tier-df-standard", 5)], "Design Forward Collective", "2027-02-09T09:30:00Z"),
  order("occ-aurora-art-week", [gaItem("occ-aurora-art-week", "tier-aaw-week", 2)], "Ana Silva", "2027-01-26T12:08:00Z"),
  order("occ-aurora-art-week", [gaItem("occ-aurora-art-week", "tier-aaw-day", 3)], "Chris Novak", "2027-02-08T15:22:00Z"),
];

/** Every seeded demo order (customer + other buyers), newest last. */
export const demoSeedOrders: Order[] = [...demoCustomerOrders, ...otherOrders].sort((a, b) =>
  a.createdAt.localeCompare(b.createdAt),
);
