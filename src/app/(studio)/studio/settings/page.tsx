import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import { StudioShell } from "@/components/studio/studio-shell";
import { StudioSettingsClient } from "@/components/studio/studio-settings";
export const metadata: Metadata = { title: "Studio settings" };
export default function StudioSettingsPage() {
  return <StudioShell title="Settings" subtitle={IS_DEMO ? "Organization profile, team permissions preview and contract gaps." : "Organization profile, team members and honest limits."}><StudioSettingsClient /></StudioShell>;
}
