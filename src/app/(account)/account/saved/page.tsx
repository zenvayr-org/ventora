import type { Metadata } from "next";
import { AccountShell, SavedClient } from "@/components/account/account-client";
export const metadata: Metadata = { title: "Saved events" };
export default function SavedPage() {
  return <AccountShell title="Saved events"><SavedClient /></AccountShell>;
}
