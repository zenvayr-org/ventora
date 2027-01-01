import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import { AccountShell, TicketsClient } from "@/components/account/account-client";
export const metadata: Metadata = { title: "My tickets" };
export default function TicketsPage() {
  return <AccountShell title="My tickets" subtitle={IS_DEMO ? "One pass per ticket. Passes are present at entry." : "One pass per ticket. passes carry signed QR credentials."}><TicketsClient /></AccountShell>;
}
