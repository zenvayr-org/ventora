import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import { AccountShell, TicketsClient } from "@/components/account/account-client";
export const metadata: Metadata = { title: "My tickets" };
export default function TicketsPage() {
  return <AccountShell title="My tickets" subtitle={IS_DEMO ? "One pass per demo ticket. Passes are not valid for entry." : "One pass per ticket. Test-mode passes carry signed QR credentials."}><TicketsClient /></AccountShell>;
}
