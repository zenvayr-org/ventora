import type { Metadata } from "next";
import { StudioShell } from "@/components/studio/studio-shell";
import { StudioAttendeesClient } from "@/components/studio/studio-attendees";
export const metadata: Metadata = { title: "Attendees" };
export default async function StudioAttendeesPage({ params }: { params: Promise<{ occurrenceId: string }> }) {
  const { occurrenceId } = await params;
  return <StudioShell title="Attendees" subtitle="Demo attendees derived from seeded orders. No credentials exposed."><StudioAttendeesClient occurrenceId={occurrenceId} /></StudioShell>;
}
