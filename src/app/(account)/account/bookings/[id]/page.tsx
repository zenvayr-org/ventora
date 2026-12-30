import type { Metadata } from "next";
import { AccountShell, BookingDetailClient } from "@/components/account/account-client";
export const metadata: Metadata = { title: "Booking detail" };
export default async function BookingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AccountShell title="Booking detail"><BookingDetailClient orderId={id} /></AccountShell>;
}
