import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminAuditClient } from "@/components/admin/admin-tables";

export const metadata: Metadata = { title: "Audit log" };

export default function AuditlogPage() {
  return (
    <AdminShell title="Audit log" subtitle={IS_DEMO ? "audit preview entries from admin and organizer actions." : "Redacted server audit entries."}>
      <AdminAuditClient />
    </AdminShell>
  );
}
