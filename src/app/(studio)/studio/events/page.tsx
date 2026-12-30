import type { Metadata } from "next";
import { StudioShell } from "@/components/studio/studio-shell";
import { StudioEventsClient } from "@/components/studio/studio-events";
export const metadata: Metadata = { title: "Studio events" };
export default function StudioEventsPage() {
  return <StudioShell title="Events" subtitle="Lifecycle states are demo previews; local drafts live on this device."><StudioEventsClient /></StudioShell>;
}
