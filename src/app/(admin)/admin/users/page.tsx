import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminUsersClient } from "@/components/admin/admin-tables";

export const metadata: Metadata = { title: "Admin users" };

export default function UsersPage() {
  return (
    <AdminShell title="Users" subtitle={IS_DEMO ? "Demo users with masked emails. No credential, session or payment data is shown." : "Users with masked emails. No impersonation; no credential or payment data."}>
      <AdminUsersClient />
    </AdminShell>
  );
}
