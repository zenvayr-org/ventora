import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import { StudioShell } from "@/components/studio/studio-shell";
import { StudioEventsClient } from "@/components/studio/studio-events";
export const metadata: Metadata = { title: "Studio events" };
export default function StudioEventsPage() {
  return <StudioShell title="Events" subtitle={IS_DEMO ? "Event lifecycle states for this organization." : "Server lifecycle states for this organization."}><StudioEventsClient /></StudioShell>;
}
