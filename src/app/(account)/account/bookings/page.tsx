import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import { AccountShell, BookingsClient } from "@/components/account/account-client";
export const metadata: Metadata = { title: "Booking history" };
export default function BookingsPage() {
  return <AccountShell title="Booking history" subtitle={IS_DEMO ? "Your bookings and payment status." : "Your bookings and payment status."}><BookingsClient /></AccountShell>;
}
