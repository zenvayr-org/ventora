import type { Metadata } from "next";
import { AccountShell, NotificationsClient } from "@/components/account/account-client";
export const metadata: Metadata = { title: "Notifications" };
export default function NotificationsPage() {
  return <AccountShell title="Notifications"><NotificationsClient /></AccountShell>;
}
