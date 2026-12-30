export const routes = {
  home: "/",
  events: (params?: Record<string, string | undefined>) => {
    const qs = new URLSearchParams();
    for (const [key, value] of Object.entries(params ?? {})) {
      if (value) qs.set(key, value);
    }
    const query = qs.toString();
    return query ? `/events?${query}` : "/events";
  },
  event: (slug: string) => `/events/${slug}`,
  venues: "/venues",
  venue: (slug: string) => `/venues/${slug}`,
  organizer: (slug: string) => `/organizers/${slug}`,
  becomeOrganizer: "/become-an-organizer",
  studio: "/studio",
  seats: (occurrenceId: string) => `/booking/occurrences/${occurrenceId}/seats`,
  checkout: (holdId: string) => `/booking/holds/${holdId}/checkout`,
  confirmation: (orderId: string) => `/booking/orders/${orderId}/confirmation`,
  signIn: "/auth/sign-in",
  createAccount: "/auth/register",
  forgotPassword: "/auth/forgot-password",
  resetPassword: "/auth/reset-password",
  verifyEmail: "/auth/verify",
  account: "/account",
  saved: "/account/saved",
  tickets: "/account/tickets",
  bookings: "/account/bookings",
  booking: (id: string) => `/account/bookings/${id}`,
  notifications: "/account/notifications",
  profile: "/account/profile",
  studioEvents: "/studio/events",
  studioEventNew: "/studio/events/new",
  studioEvent: (id: string) => `/studio/events/${id}`,
  studioEventEdit: (id: string) => `/studio/events/${id}/edit`,
  studioAttendees: (occurrenceId: string) => `/studio/occurrences/${occurrenceId}/attendees`,
  studioVenues: "/studio/venues",
  studioVenueEdit: (id: string) => `/studio/venues/${id}/edit`,
  studioAnalytics: "/studio/analytics",
  studioSettings: "/studio/settings",
  admin: "/admin",
  adminEvents: "/admin/events",
  adminOrganizers: "/admin/organizers",
  adminUsers: "/admin/users",
  adminTransactions: "/admin/transactions",
  adminRefunds: "/admin/refunds",
  adminAudit: "/admin/audit",
  adminSettings: "/admin/settings",
} as const;
