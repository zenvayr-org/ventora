import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import { StudioShell } from "@/components/studio/studio-shell";
import { StudioAttendeesClient } from "@/components/studio/studio-attendees";
export const metadata: Metadata = { title: "Attendees" };
export default async function StudioAttendeesPage({ params }: { params: Promise<{ occurrenceId: string }> }) {
  const { occurrenceId } = await params;
  return <StudioShell title="Attendees" subtitle={IS_DEMO ? "Demo attendees derived from seeded orders. No credentials exposed." : "Attendees from actual orders. No credentials exposed."}><StudioAttendeesClient occurrenceId={occurrenceId} /></StudioShell>;
}
