import type {
  AccountNotification,
  AccountService,
  IdentityService,
  NotificationPreferences,
  Order,
  RefundRequest,
  UserProfile,
} from "../contracts.ts";
import { ticketsFromOrders } from "../../lib/account.ts";
import { demoEvents, demoOccurrences, demoVenues } from "./catalog-fixture.ts";
import { DEMO_CUSTOMER, demoCustomerOrders } from "./demo-transactions.ts";
import type { DemoStorage } from "./demo-booking.ts";

/**
 * Demo identity + account adapter — SIMULATED ONLY.
 * No passwords are processed or stored; sign-in switches an explicit local
 * preview identity. Orders = seeded demo customer orders + this device's
 * demo booking orders (localStorage from 4.3). Profile/preferences/refund
 * requests/notification read-state persist locally as non-sensitive demo
 * state. Real auth/account data arrives with the backend session contract.
 */

const ACCOUNT_KEY = "ventora-demo-account-v1";
const BOOKING_KEY = "ventora-demo-booking-v1";

interface AccountState {
  profile: Pick<UserProfile, "displayName" | "city">;
  preferences: NotificationPreferences;
  readNotificationIds: string[];
  refundRequests: RefundRequest[];
}

const defaultState: AccountState = {
  profile: { displayName: DEMO_CUSTOMER.displayName, city: DEMO_CUSTOMER.city },
  preferences: { bookingUpdates: true, eventReminders: true, savedEventAlerts: false, organizerNews: false },
  readNotificationIds: [],
  refundRequests: [],
};

function browserStorage(): DemoStorage {
  if (typeof window === "undefined") {
    const memory = new Map<string, string>();
    return { getItem: (k) => memory.get(k) ?? null, setItem: (k, v) => void memory.set(k, v) };
  }
  return window.localStorage;
}

const seedNotifications: Omit<AccountNotification, "read">[] = [
  {
    id: "notif-booking-0148",
    title: "Test booking confirmed (simulated)",
    body: "After Hours Live · Row C, Seats 5–6 · VNT-2027-0148. Demo only — no email was sent and tickets are not valid for entry.",
    createdAt: "2027-01-18T18:24:00Z",
    href: "/account/tickets",
    simulated: true,
  },
  {
    id: "notif-reminder-ahl",
    title: "Event reminder (demo)",
    body: "After Hours Live is on Sat, 20 Feb 2027 at Rivermere Concert Hall. Doors 7:00 PM in this demo.",
    createdAt: "2027-02-10T09:00:00Z",
    href: "/events/after-hours-live",
    simulated: true,
  },
  {
    id: "notif-saved-jazz",
    title: "Saved event selling fast (demo)",
    body: "Midnight Jazz at The Velvet Room shows low demo availability.",
    createdAt: "2027-02-11T09:00:00Z",
    href: "/events/midnight-jazz",
    simulated: true,
  },
];

export function createDemoAccountService(options?: { storage?: DemoStorage; now?: () => Date }) {
  const storage = options?.storage ?? browserStorage();
  const now = options?.now ?? (() => new Date());

  function load(): AccountState {
    try {
      const raw = storage.getItem(ACCOUNT_KEY);
      if (raw) return { ...defaultState, ...(JSON.parse(raw) as AccountState) };
    } catch { /* reset */ }
    return structuredClone(defaultState);
  }
  function save(state: AccountState) {
    try { storage.setItem(ACCOUNT_KEY, JSON.stringify(state)); } catch { /* demo */ }
  }
  function localOrders(): Order[] {
    try {
      const raw = storage.getItem(BOOKING_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as { orders?: Order[] };
      return Array.isArray(parsed.orders) ? parsed.orders : [];
    } catch { return []; }
  }
  function allOrders(): Order[] {
    const byId = new Map<string, Order>();
    for (const order of [...demoCustomerOrders, ...localOrders()]) byId.set(order.id, order);
    return [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  function profile(state: AccountState): UserProfile {
    return { id: DEMO_CUSTOMER.id, email: DEMO_CUSTOMER.email, simulated: true, ...state.profile };
  }

  const identity: IdentityService = {
    mode: "demo",
    async signInDemo() { return profile(load()); },
    async registerDemo(name) {
      const state = load();
      state.profile.displayName = name.trim() || state.profile.displayName;
      save(state);
      return profile(state);
    },
    async requestPasswordReset() {
      return { simulated: true, message: "Demo mode: no email was sent. In production a reset link would be emailed by the backend." };
    },
    async resetPasswordDemo() {
      return { simulated: true, message: "Demo mode: password was not stored or changed. Sign in with the demo identity instead." };
    },
    async verifyEmailDemo(code) {
      if (code.trim() !== "123456") throw new Error("That demo code is not correct. Try 123456.");
      return { simulated: true, message: "Demo email verified (simulated). No real address was checked." };
    },
    async signIn() { return profile(load()); },
    async register(name) {
      const state = load();
      state.profile.displayName = name.trim() || state.profile.displayName;
      save(state);
      return { simulated: true, message: "Demo account preview created. No real account or email exists." };
    },
    async verifyEmail(token) { return identity.verifyEmailDemo(token); },
    async resetPassword() { return identity.resetPasswordDemo(); },
    async signOut() { /* demo role preview is cleared by the session store */ },
    async me() { return null; },
    async createOrganization(name, slug) {
      return {
        id: `org-demo-${slug}`, slug, name, status: "PENDING" as const,
        description: "Demo organization preview — not registered on a server.",
        contactEmail: "organizer@example.com", city: "",
      };
    },
  };

  const account: AccountService = {
    mode: "demo",
    async getProfile() { return profile(load()); },
    async updateProfile(next) {
      const state = load();
      state.profile = { displayName: next.displayName.trim(), city: next.city.trim() };
      save(state);
      return profile(state);
    },
    async listOrders() { return allOrders(); },
    async getOrder(orderId) { return allOrders().find((o) => o.id === orderId) ?? null; },
    async listTickets() {
      return ticketsFromOrders(allOrders(), { events: demoEvents, occurrences: demoOccurrences, venues: demoVenues });
    },
    async listNotifications() {
      const state = load();
      return seedNotifications.map((n) => ({ ...n, read: state.readNotificationIds.includes(n.id) }));
    },
    async markNotificationRead(id) {
      const state = load();
      if (!state.readNotificationIds.includes(id)) state.readNotificationIds.push(id);
      save(state);
      return account.listNotifications();
    },
    async getPreferences() { return load().preferences; },
    async updatePreferences(prefs) {
      const state = load();
      state.preferences = prefs;
      save(state);
      return prefs;
    },
    async listRefundRequests() { return load().refundRequests; },
    async requestRefund(orderId, reason) {
      const order = allOrders().find((o) => o.id === orderId);
      if (!order) throw new Error("That demo booking was not found.");
      const state = load();
      const existing = state.refundRequests.find((r) => r.orderId === orderId);
      if (existing) return existing;
      const request: RefundRequest = {
        id: `refund-demo-${now().getTime().toString(36)}`,
        orderId,
        bookingReference: order.bookingReference,
        reason: reason.trim(),
        status: "REQUESTED_DEMO",
        createdAt: now().toISOString(),
        simulated: true,
      };
      state.refundRequests.push(request);
      save(state);
      return request;
    },
  };
  return { identity, account };
}

const demo = createDemoAccountService();
export const demoIdentityService = demo.identity;
export const demoAccountService = demo.account;
