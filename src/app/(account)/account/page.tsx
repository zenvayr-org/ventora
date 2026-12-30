import type { Metadata } from "next";
import { AccountOverviewClient, AccountShell } from "@/components/account/account-client";
export const metadata: Metadata = { title: "Your account" };
export default function AccountPage() {
  return <AccountShell title="Your account"><AccountOverviewClient /></AccountShell>;
}
