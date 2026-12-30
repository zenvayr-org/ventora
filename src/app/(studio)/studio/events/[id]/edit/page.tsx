import type { Metadata } from "next";
import { StudioShell } from "@/components/studio/studio-shell";
import { StudioWizardClient } from "@/components/studio/studio-wizard";
export const metadata: Metadata = { title: "Edit event" };
export default async function StudioEventEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StudioShell title="Edit event" subtitle="Saving creates/updates a local demo draft; published listings are not mutated."><StudioWizardClient eventId={id} /></StudioShell>;
}
