import type { Metadata } from "next";
import { StudioShell } from "@/components/studio/studio-shell";
import { StudioSettingsClient } from "@/components/studio/studio-settings";
export const metadata: Metadata = { title: "Studio settings" };
export default function StudioSettingsPage() {
  return <StudioShell title="Settings" subtitle="Organization profile, team permissions preview and contract gaps."><StudioSettingsClient /></StudioShell>;
}
