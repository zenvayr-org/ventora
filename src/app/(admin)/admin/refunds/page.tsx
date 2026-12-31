import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminRefundsClient } from "@/components/admin/admin-tables";

export const metadata: Metadata = { title: "Refund requests" };

export default function RefundrequestsPage() {
  return (
    <AdminShell title="Refund requests" subtitle={IS_DEMO ? "Decide demo refund requests. Approval is a preview state — no provider refund is sent." : "Decide refund requests. Approval starts the provider refund (test double)."}>
      <AdminRefundsClient />
    </AdminShell>
  );
}
