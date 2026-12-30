import {
  BookingError,
  type AccountService,
  type AdminService,
  type BookingService,
  type CatalogService,
  type IdentityService,
  type StudioService,
} from "@/services/contracts";

/**
 * API mode adapters. The backend does not exist yet, so every call fails
 * explicitly with API_UNAVAILABLE. There is deliberately NO silent fallback
 * to demo fixtures in API mode (MASTER instruction data rules).
 */
const unavailable = () => {
  throw new BookingError(
    "API_UNAVAILABLE",
    "VENTORA API mode is selected but the backend is not connected yet. Switch NEXT_PUBLIC_VENTORA_MODE to demo to preview the frontend.",
  );
};

export const apiCatalogService: CatalogService = {
  listCategories: async () => unavailable(),
  listEvents: async () => unavailable(),
  listVenues: async () => unavailable(),
  getEventBySlug: async () => unavailable(),
  getVenueBySlug: async () => unavailable(),
  getOrganizerBySlug: async () => unavailable(),
};

export const apiBookingService: BookingService = {
  mode: "api",
  getInventory: async () => unavailable(),
  createHold: async () => unavailable(),
  getHold: async () => unavailable(),
  releaseHold: async () => unavailable(),
  findActiveHold: async () => unavailable(),
  createOrder: async () => unavailable(),
  simulatePayment: async () => unavailable(),
  getOrder: async () => unavailable(),
  getOccurrenceSummary: async () => unavailable(),
};

export const apiIdentityService: IdentityService = {
  mode: "api",
  signInDemo: async () => unavailable(),
  registerDemo: async () => unavailable(),
  requestPasswordReset: async () => unavailable(),
  resetPasswordDemo: async () => unavailable(),
  verifyEmailDemo: async () => unavailable(),
};

export const apiAccountService: AccountService = {
  mode: "api",
  getProfile: async () => unavailable(),
  updateProfile: async () => unavailable(),
  listOrders: async () => unavailable(),
  getOrder: async () => unavailable(),
  listTickets: async () => unavailable(),
  listNotifications: async () => unavailable(),
  markNotificationRead: async () => unavailable(),
  getPreferences: async () => unavailable(),
  updatePreferences: async () => unavailable(),
  listRefundRequests: async () => unavailable(),
  requestRefund: async () => unavailable(),
};

export const apiStudioService: StudioService = {
  mode: "api",
  listOrganizations: async () => unavailable(),
  listEvents: async () => unavailable(),
  getMetrics: async () => unavailable(),
  listAttendees: async () => unavailable(),
  listOccurrences: async () => unavailable(),
};

export const apiAdminService: AdminService = {
  mode: "api",
  getOverview: async () => unavailable(),
  listModeration: async () => unavailable(),
  moderate: async () => unavailable(),
  listOrganizers: async () => unavailable(),
  listUsers: async () => unavailable(),
  listTransactions: async () => unavailable(),
  listRefunds: async () => unavailable(),
  decideRefund: async () => unavailable(),
  listAudit: async () => unavailable(),
};
