import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminSettingsClient } from "@/components/admin/admin-tables";

export const metadata: Metadata = { title: "Admin settings" };

export default function SettingsPage() {
  return (
    <AdminShell title="Settings" subtitle="Platform draft settings. Nothing here is saved to a server in this phase.">
      <AdminSettingsClient />
    </AdminShell>
  );
}
