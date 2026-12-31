import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import { StudioShell } from "@/components/studio/studio-shell";
import { StudioVenuesClient } from "@/components/studio/studio-venues";
export const metadata: Metadata = { title: "Studio venues" };
export default function StudioVenuesPage() {
  return <StudioShell title="Venues" subtitle={IS_DEMO ? "Fictional demo venues. Open the designer to edit a draft layout version." : "Your organization venues. Open the designer to build layout versions."}><StudioVenuesClient /></StudioShell>;
}
