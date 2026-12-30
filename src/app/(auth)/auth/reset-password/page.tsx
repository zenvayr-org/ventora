import type { Metadata } from "next";
import { AuthShell, ResetPasswordForm } from "@/components/auth/auth-forms";
export const metadata: Metadata = { title: "Reset password" };
export default function ResetPasswordPage() {
  return <AuthShell title="Reset password"><ResetPasswordForm /></AuthShell>;
}
