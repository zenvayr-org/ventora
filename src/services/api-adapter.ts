import {
  BookingError,
  type BookingService,
  type CatalogService,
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
