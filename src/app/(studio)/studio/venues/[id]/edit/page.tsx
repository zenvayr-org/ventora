import type { Metadata } from "next";
import { StudioShell } from "@/components/studio/studio-shell";
import { VenueDesignerClient } from "@/components/studio/studio-venues";
export const metadata: Metadata = { title: "Venue designer" };
export default async function StudioVenueEditPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StudioShell title="Venue designer" subtitle="Same layout model as the customer seat map. Published in-use versions are never mutated."><VenueDesignerClient venueId={id} /></StudioShell>;
}
