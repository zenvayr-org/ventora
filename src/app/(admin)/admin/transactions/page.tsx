import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminTransactionsClient } from "@/components/admin/admin-tables";

export const metadata: Metadata = { title: "Admin transactions" };

export default function TransactionsPage() {
  return (
    <AdminShell title="Transactions" subtitle={IS_DEMO ? "Seeded demo transactions shared with account and Studio. Provider references are redacted." : "Transactions from actual orders (test mode). Provider references are redacted."}>
      <AdminTransactionsClient />
    </AdminShell>
  );
}
