import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminUsersClient } from "@/components/admin/admin-tables";

export const metadata: Metadata = { title: "Admin users" };

export default function UsersPage() {
  return (
    <AdminShell title="Users" subtitle="Demo users with masked emails. No credential, session or payment data is shown.">
      <AdminUsersClient />
    </AdminShell>
  );
}
