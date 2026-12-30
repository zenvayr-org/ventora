import type { Metadata } from "next";
import { StudioShell } from "@/components/studio/studio-shell";
import { StudioEventDetailClient } from "@/components/studio/studio-events";
export const metadata: Metadata = { title: "Studio event detail" };
export default async function StudioEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <StudioShell title="Event detail"><StudioEventDetailClient eventId={id} /></StudioShell>;
}
