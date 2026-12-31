import type {
  Event,
  Occurrence,
  Order,
  RefundRequest,
  TicketPass,
  Venue,
} from "../services/contracts.ts";

/**
 * Pure identity/account logic shared by UI, demo adapter and tests.
 * Demo auth never processes or stores passwords: validation only checks
 * shape locally, then the password value is discarded by the form.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmail(email: string): string | undefined {
  const value = email.trim();
  if (!value) return "Enter your email address.";
  if (!EMAIL_RE.test(value)) return "Enter a valid email address, like you@example.com.";
  if (value.length > 120) return "Email is too long (120 characters maximum).";
  return undefined;
}

export function validatePassword(password: string, mode: "sign-in" | "register" | "reset"): string | undefined {
  if (!password) return "Enter your password.";
  if (mode !== "sign-in" && password.length < 12) return "Use at least 12 characters.";
  if (mode !== "sign-in" && !/[A-Za-z]/.test(password)) return "Include at least one letter.";
  if (mode !== "sign-in" && !/[0-9]/.test(password)) return "Include at least one number.";
  if (password.length > 128) return "Password is too long.";
  return undefined;
}

export interface AuthInput {
  name?: string;
  email: string;
  password?: string;
  confirmPassword?: string;
  acceptTerms?: boolean;
}

export function validateAuthForm(
  mode: "sign-in" | "register" | "forgot" | "reset",
  input: AuthInput,
): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  if (mode !== "reset") {
    const emailError = validateEmail(input.email);
    if (emailError) errors.email = emailError;
  }
  if (mode === "register") {
    const name = (input.name ?? "").trim();
    if (name.length < 2) errors.name = "Enter your full name.";
    if (name.length > 80) errors.name = "Name is too long (80 characters maximum).";
    if (!input.acceptTerms) errors.terms = "Accept the demo terms to continue.";
  }
  if (mode === "sign-in" || mode === "register" || mode === "reset") {
    const passwordError = validatePassword(input.password ?? "", mode === "sign-in" ? "sign-in" : mode);
    if (passwordError) errors.password = passwordError;
  }
  if (mode === "register" || mode === "reset") {
    if ((input.confirmPassword ?? "") !== (input.password ?? "")) {
      errors.confirmPassword = "Passwords do not match.";
    }
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export function validateVerifyCode(code: string): string | undefined {
  if (!/^\d{6}$/.test(code.trim())) return "Enter the 6-digit demo code (try 123456).";
  return undefined;
}

/** Internal-path-only return target; anything else falls back (no open redirect). */
export function safeReturnTo(value: string | null | undefined, fallback = "/account"): string {
  if (!value) return fallback;
  let decoded: string;
  try {
    decoded = decodeURIComponent(value);
  } catch {
    return fallback;
  }
  if (!decoded.startsWith("/") || decoded.startsWith("//") || decoded.includes("\\")) return fallback;
  if (/[\u0000-\u001f]/.test(decoded)) return fallback;
  if (decoded.startsWith("/auth/")) return fallback;
  return decoded;
}

export interface CatalogLookup {
  events: Event[];
  occurrences: Occurrence[];
  venues: Venue[];
}

/**
 * Expand orders into one pass per issued ticket. Only PAID orders issue
 * passes; quantity line items expand to distinct passes. Seat labels come
 * from the line item label ("Standard · Row C, Seat 5").
 */
export function ticketsFromOrders(orders: Order[], catalog: CatalogLookup): TicketPass[] {
  const passes: TicketPass[] = [];
  for (const order of orders) {
    if (order.status !== "PAID") continue;
    const occurrence = catalog.occurrences.find((o) => o.id === order.occurrenceId);
    if (!occurrence) continue;
    const event = catalog.events.find((e) => e.id === occurrence.eventId);
    const venue = catalog.venues.find((v) => v.id === occurrence.venueId);
    if (!event || !venue) continue;
    let ordinal = 0;
    for (const item of order.items) {
      const tier = occurrence.ticketTypes.find((t) => t.id === item.ticketTypeId);
      const seatMatch = item.label.match(/Row ([A-Z]), Seat (\d+)/);
      for (let i = 0; i < item.quantity; i += 1) {
        ordinal += 1;
        passes.push({
          id: `TKT-${order.bookingReference.replace("VNT-2027-", "")}-${String(ordinal).padStart(2, "0")}`,
          orderId: order.id,
          bookingReference: order.bookingReference,
          occurrenceId: occurrence.id,
          eventTitle: event.title,
          eventSlug: event.slug,
          image: event.image,
          startsAtUtc: occurrence.startsAtUtc,
          timeZone: occurrence.timeZone,
          venueName: venue.name,
          venueCity: venue.city,
          ticketTypeName: tier?.name ?? item.label.split(" · ")[0],
          seatLabel: seatMatch ? `Row ${seatMatch[1]} · Seat ${seatMatch[2]}` : null,
          status: order.status,
          simulated: true,
        });
      }
    }
  }
  return passes.sort((a, b) => a.startsAtUtc.localeCompare(b.startsAtUtc));
}

export function refundEligibility(
  order: Order,
  existing: RefundRequest[],
  now: Date = new Date(),
): { eligible: boolean; reason: string } {
  if (order.status !== "PAID") return { eligible: false, reason: "Only paid demo bookings can request a refund." };
  if (existing.some((r) => r.orderId === order.id)) {
    return { eligible: false, reason: "A demo refund request already exists for this booking." };
  }
  void now;
  return { eligible: true, reason: "Demo only: submitting records a simulated request; no money moves." };
}

export function validateRefundReason(reason: string): string | undefined {
  const value = reason.trim();
  if (value.length < 8) return "Tell us a little more (at least 8 characters).";
  if (value.length > 500) return "Reason is too long (500 characters maximum).";
  return undefined;
}

export function orderStatusLabel(status: Order["status"]): string {
  const labels: Record<Order["status"], string> = {
    PENDING: "Pending (demo)",
    PAYMENT_PENDING: "Payment pending (demo)",
    PAID: "Test booking — paid (simulated)",
    FAILED: "Failed (demo)",
    EXPIRED: "Expired (demo)",
    CANCELLED: "Cancelled (demo)",
    PAYMENT_REVIEW: "Payment review (demo)",
    REFUND_PENDING: "Refund pending (demo)",
    PARTIALLY_REFUNDED: "Partially refunded (demo)",
    REFUNDED: "Refunded (demo)",
  };
  return labels[status];
}
