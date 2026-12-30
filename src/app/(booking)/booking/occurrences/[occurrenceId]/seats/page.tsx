import type { Metadata } from "next";
import { Suspense } from "react";
import { SeatsClient } from "@/components/booking/seats-client";
import { BookingLoading } from "@/components/booking/booking-shared";

export const metadata: Metadata = {
  title: "Choose seats",
  description: "VENTORA demo seat selection — simulated inventory, no real reservation.",
};

export default async function SeatsPage({
  params,
}: {
  params: Promise<{ occurrenceId: string }>;
}) {
  const { occurrenceId } = await params;
  return (
    <Suspense
      fallback={
        <section className="mx-auto w-full max-w-[1440px] px-4 py-10 sm:px-6 lg:px-8">
          <BookingLoading label="Loading seat map…" />
        </section>
      }
    >
      <SeatsClient occurrenceId={occurrenceId} />
    </Suspense>
  );
}
