import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthShell, ForgotPasswordForm } from "@/components/auth/auth-forms";
export const metadata: Metadata = { title: "Forgot password" };
export default function ForgotPasswordPage() {
  return <AuthShell title="Forgot password"><Suspense fallback={<p className="text-text-secondary">Loading…</p>}><ForgotPasswordForm /></Suspense></AuthShell>;
}
