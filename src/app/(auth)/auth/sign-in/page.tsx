import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthShell, SignInForm } from "@/components/auth/auth-forms";
export const metadata: Metadata = { title: "Sign in" };
export default function SignInPage() {
  return <AuthShell title="Welcome back"><Suspense fallback={<p className="text-text-secondary">Loading…</p>}><SignInForm /></Suspense></AuthShell>;
}
