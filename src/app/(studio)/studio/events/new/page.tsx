import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import { StudioShell } from "@/components/studio/studio-shell";
import { StudioWizardClient } from "@/components/studio/studio-wizard";
export const metadata: Metadata = { title: "Create event" };
export default function StudioEventNewPage() {
  return <StudioShell title="Create an event" subtitle={IS_DEMO ? "Details → Venue & schedule → Tickets → Review. Demo draft only." : "Details → Venue & schedule → Tickets → Review. Creates a server draft."}><StudioWizardClient /></StudioShell>;
}
