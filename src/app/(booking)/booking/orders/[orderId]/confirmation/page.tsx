import type { Metadata } from "next";
import { ConfirmationClient } from "@/components/booking/confirmation-client";

export const metadata: Metadata = {
  title: "Booking confirmation",
  description: "VENTORA test booking confirmation — simulated, not valid for entry.",
  robots: { index: false, follow: false },
};

export default async function ConfirmationPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  return <ConfirmationClient orderId={orderId} />;
}
