import { demoCatalogService } from "@/services/demo/demo-adapter";
import { demoBookingService } from "@/services/demo/demo-booking";
import { demoAccountService, demoIdentityService } from "@/services/demo/demo-account";
import { demoStudioService } from "@/services/demo/demo-studio";
import { demoAdminService } from "@/services/demo/demo-admin";
import {
  apiAccountService,
  apiBookingService,
  apiCatalogService,
  apiIdentityService,
  apiStudioService,
  apiAdminService,
} from "@/services/api-adapter";

/**
 * Single switch point between demo fixtures and the future API.
 * Set NEXT_PUBLIC_VENTORA_MODE=api to select API mode; it fails explicitly
 * until the backend exists and never silently falls back to demo data.
 * Pages and components import services from here, never fixtures directly.
 */
export const VENTORA_MODE: "demo" | "api" =
  process.env.NEXT_PUBLIC_VENTORA_MODE === "api" ? "api" : "demo";
export const IS_DEMO = VENTORA_MODE === "demo";
export const catalogService = IS_DEMO ? demoCatalogService : apiCatalogService;
export const bookingService = IS_DEMO ? demoBookingService : apiBookingService;
export const identityService = IS_DEMO ? demoIdentityService : apiIdentityService;
export const accountService = IS_DEMO ? demoAccountService : apiAccountService;
export const studioService = IS_DEMO ? demoStudioService : apiStudioService;
export const adminService = IS_DEMO ? demoAdminService : apiAdminService;
