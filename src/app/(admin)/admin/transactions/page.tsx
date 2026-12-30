import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminTransactionsClient } from "@/components/admin/admin-tables";

export const metadata: Metadata = { title: "Admin transactions" };

export default function TransactionsPage() {
  return (
    <AdminShell title="Transactions" subtitle="Seeded demo transactions shared with account and Studio. Provider references are redacted.">
      <AdminTransactionsClient />
    </AdminShell>
  );
}
