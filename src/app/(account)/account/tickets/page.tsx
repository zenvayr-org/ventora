import type { Metadata } from "next";
import { AccountShell, TicketsClient } from "@/components/account/account-client";
export const metadata: Metadata = { title: "My tickets" };
export default function TicketsPage() {
  return <AccountShell title="My tickets" subtitle="One pass per demo ticket. Passes are not valid for entry."><TicketsClient /></AccountShell>;
}
