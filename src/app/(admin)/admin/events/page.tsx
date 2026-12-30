import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminShell, AdminLoading } from "@/components/admin/admin-shell";
import { AdminModerationClient } from "@/components/admin/admin-moderation";

export const metadata: Metadata = { title: "Event moderation" };

export default function EventmoderationPage() {
  return (
    <AdminShell title="Event moderation" subtitle="Review submitted events. Decisions are simulated locally with an audit preview entry.">
      <Suspense fallback={<AdminLoading />}><AdminModerationClient /></Suspense>
    </AdminShell>
  );
}
