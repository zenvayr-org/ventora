import type { Metadata } from "next";
import { StudioShell } from "@/components/studio/studio-shell";
import { StudioOverviewClient } from "@/components/studio/studio-overview";
export const metadata: Metadata = { title: "Studio overview" };
export default function StudioPage() {
  return (
    <StudioShell title="Overview" subtitle="Derived from seeded demo transactions for the selected organization.">
      <StudioOverviewClient />
    </StudioShell>
  );
}
