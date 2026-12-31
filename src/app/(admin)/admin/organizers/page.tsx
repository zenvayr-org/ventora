import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminOrganizersClient } from "@/components/admin/admin-tables";

export const metadata: Metadata = { title: "Admin organizers" };

export default function OrganizersPage() {
  return (
    <AdminShell title="Organizers" subtitle={IS_DEMO ? "Demo organizations on the platform. Enforcement actions need the backend phase." : "Organizations on the platform. Activate or suspend with a reason."}>
      <AdminOrganizersClient />
    </AdminShell>
  );
}
