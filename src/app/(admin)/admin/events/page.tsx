import type { Metadata } from "next";
import { IS_DEMO } from "@/services";
import { Suspense } from "react";
import { AdminShell, AdminLoading } from "@/components/admin/admin-shell";
import { AdminModerationClient } from "@/components/admin/admin-moderation";

export const metadata: Metadata = { title: "Event moderation" };

export default function EventmoderationPage() {
  return (
    <AdminShell title="Event moderation" subtitle={IS_DEMO ? "Review submitted events. Decisions are simulated locally with an audit preview entry." : "Review submitted events. Decisions change server state and write audit entries."}>
      <Suspense fallback={<AdminLoading />}><AdminModerationClient /></Suspense>
    </AdminShell>
  );
}
