import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminOverviewClient } from "@/components/admin/admin-overview";

export const metadata: Metadata = { title: "Admin overview" };

export default function PlatformoverviewPage() {
  return (
    <AdminShell title="Platform overview" subtitle={IS_DEMO ? "Operational summary and moderation workload, derived from the seeded demo dataset." : "Operational summary and moderation workload from actual records."}>
      <AdminOverviewClient />
    </AdminShell>
  );
}
