import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import { StudioShell } from "@/components/studio/studio-shell";
import { StudioOverviewClient } from "@/components/studio/studio-overview";
export const metadata: Metadata = { title: "Studio overview" };
export default function StudioPage() {
  return (
    <StudioShell title="Overview" subtitle={IS_DEMO ? "Derived from seeded demo transactions for the selected organization." : "Derived from actual orders for the selected organization, per currency."}>
      <StudioOverviewClient />
    </StudioShell>
  );
}
