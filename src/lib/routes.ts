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
  account: "/account",
  saved: "/account/saved",
  tickets: "/account/tickets",
  profile: "/account/profile",
} as const;
