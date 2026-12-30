import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminOrganizersClient } from "@/components/admin/admin-tables";

export const metadata: Metadata = { title: "Admin organizers" };

export default function OrganizersPage() {
  return (
    <AdminShell title="Organizers" subtitle="Demo organizations on the platform. Enforcement actions need the backend phase.">
      <AdminOrganizersClient />
    </AdminShell>
  );
}
