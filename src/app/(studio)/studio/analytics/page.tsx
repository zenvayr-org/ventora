import type { Metadata } from "next";
import { StudioShell } from "@/components/studio/studio-shell";
import { StudioAnalyticsClient } from "@/components/studio/studio-overview";
export const metadata: Metadata = { title: "Studio analytics" };
export default function StudioAnalyticsPage() {
  return <StudioShell title="Event analytics" subtitle="Performance, sales and revenue derived from the same demo transactions as the overview."><StudioAnalyticsClient /></StudioShell>;
}
