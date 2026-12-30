import type { Metadata } from "next";
import { StudioShell } from "@/components/studio/studio-shell";
import { StudioVenuesClient } from "@/components/studio/studio-venues";
export const metadata: Metadata = { title: "Studio venues" };
export default function StudioVenuesPage() {
  return <StudioShell title="Venues" subtitle="Fictional demo venues. Open the designer to edit a draft layout version."><StudioVenuesClient /></StudioShell>;
}
