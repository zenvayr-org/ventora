import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthShell, ResetPasswordForm } from "@/components/auth/auth-forms";
export const metadata: Metadata = { title: "Reset password" };
export default function ResetPasswordPage() {
  return <AuthShell title="Reset password"><Suspense fallback={<p className="text-text-secondary">Loading…</p>}><ResetPasswordForm /></Suspense></AuthShell>;
}
