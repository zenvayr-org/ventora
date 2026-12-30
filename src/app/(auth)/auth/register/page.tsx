import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthShell, RegisterForm } from "@/components/auth/auth-forms";
export const metadata: Metadata = { title: "Create account" };
export default function RegisterPage() {
  return <AuthShell title="Create your account"><Suspense fallback={<p className="text-text-secondary">Loading…</p>}><RegisterForm /></Suspense></AuthShell>;
}
