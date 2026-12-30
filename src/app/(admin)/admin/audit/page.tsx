import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminAuditClient } from "@/components/admin/admin-tables";

export const metadata: Metadata = { title: "Audit log" };

export default function AuditlogPage() {
  return (
    <AdminShell title="Audit log" subtitle="Demo audit preview entries from simulated admin and organizer actions.">
      <AdminAuditClient />
    </AdminShell>
  );
}
