import type { Metadata } from "next";
import { PaymentClient } from "@/components/booking/payment-client";

export const metadata: Metadata = {
  title: "Payment",
  description: "VENTORA secure payment.",
  robots: { index: false, follow: false },
};

export default async function PaymentPage({
  params,
}: {
  params: Promise<{ attemptId: string }>;
}) {
  const { attemptId } = await params;
  return <PaymentClient attemptId={attemptId} />;
}
