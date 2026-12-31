import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import { StudioShell } from "@/components/studio/studio-shell";
import { StudioAnalyticsClient } from "@/components/studio/studio-overview";
export const metadata: Metadata = { title: "Studio analytics" };
export default function StudioAnalyticsPage() {
  return <StudioShell title="Event analytics" subtitle={IS_DEMO ? "Performance, sales and revenue derived from the same demo transactions as the overview." : "Performance, sales and revenue derived from actual orders, per currency."}><StudioAnalyticsClient /></StudioShell>;
}
