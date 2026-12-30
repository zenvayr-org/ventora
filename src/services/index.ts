import { demoCatalogService } from "@/services/demo/demo-adapter";

/**
 * Single switch point: demo adapter now, HTTP adapter in the backend phase.
 * Pages and components import services from here, never fixtures directly.
 */
export const catalogService = demoCatalogService;
export const IS_DEMO = true;
