import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import { AccountShell, BookingsClient } from "@/components/account/account-client";
export const metadata: Metadata = { title: "Booking history" };
export default function BookingsPage() {
  return <AccountShell title="Booking history" subtitle={IS_DEMO ? "Simulated bookings on this device plus the seeded demo booking." : "Your bookings from the server (test-mode payments)."}><BookingsClient /></AccountShell>;
}
