import { demoCatalogService } from "@/services/demo-adapter";

/** Single switch point: demo adapter now, HTTP adapter in the backend phase. */
export const catalogService = demoCatalogService;
export const IS_DEMO = true;
