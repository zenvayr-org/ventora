import type { Metadata } from "next";
import { CheckoutClient } from "@/components/booking/checkout-client";

export const metadata: Metadata = {
  title: "Checkout",
  description: "VENTORA secure checkout.",
  robots: { index: false, follow: false },
};

export default async function CheckoutPage({
  params,
}: {
  params: Promise<{ holdId: string }>;
}) {
  const { holdId } = await params;
  return <CheckoutClient holdId={holdId} />;
}
