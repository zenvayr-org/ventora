import type { Metadata } from "next";
import { AccountShell, ProfileClient } from "@/components/account/account-client";
export const metadata: Metadata = { title: "Profile" };
export default function ProfilePage() {
  return <AccountShell title="Profile"><ProfileClient /></AccountShell>;
}
