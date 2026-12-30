import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthShell, VerifyEmailForm } from "@/components/auth/auth-forms";
export const metadata: Metadata = { title: "Verify email" };
export default function VerifyPage() {
  return <AuthShell title="Verify your email"><Suspense fallback={<p className="text-text-secondary">Loading…</p>}><VerifyEmailForm /></Suspense></AuthShell>;
}
