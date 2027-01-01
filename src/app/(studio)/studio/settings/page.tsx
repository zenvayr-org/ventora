import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import { StudioShell } from "@/components/studio/studio-shell";
import { StudioSettingsClient } from "@/components/studio/studio-settings";
export const metadata: Metadata = { title: "Studio settings" };
export default function StudioSettingsPage() {
  return <StudioShell title="Settings" subtitle={IS_DEMO ? "Organization profile and team permissions." : "Organization profile and team members."}><StudioSettingsClient /></StudioShell>;
}
