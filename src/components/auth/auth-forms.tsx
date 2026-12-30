"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { safeReturnTo, validateAuthForm, validateVerifyCode } from "@/lib/account";
import { routes } from "@/lib/routes";
import { IS_DEMO, identityService } from "@/services";
import { useDemoSession } from "@/stores/demo-session";
import { DemoBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mx-auto grid w-full max-w-[1440px] lg:min-h-[calc(100vh-4rem)] lg:grid-cols-2">
      <div className="relative hidden overflow-hidden lg:block">
        <Image
          src="/images/hero-concert-1280.webp"
          alt="Singer performing under violet stage lights (demo image)"
          fill
          sizes="50vw"
          className="object-cover"
          style={{ objectPosition: "50% 30%" }}
          priority
        />
        <div aria-hidden="true" className="absolute inset-0 bg-background/25" />
      </div>
      <div className="flex items-center justify-center px-4 py-12 sm:px-6">
        <div className="w-full max-w-md">
          <DemoBadge label={IS_DEMO ? "Demo identity — not real authentication" : "API mode — backend not connected"} />
          <h1 className="mt-5 font-display text-4xl font-bold tracking-tight text-text-primary">{title}</h1>
          <div className="mt-8">{children}</div>
        </div>
      </div>
    </section>
  );
}

function Field({
  id, label, error, children,
}: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-semibold text-text-primary">{label}</label>
      <div className="mt-2">{children}</div>
      {error ? <p id={`${id}-error`} role="alert" className="mt-2 text-sm font-medium text-error">{error}</p> : null}
    </div>
  );
}

const inputClass =
  "min-h-12 w-full rounded-button border border-border bg-surface px-4 text-base text-text-primary placeholder:text-text-secondary";

function PasswordInput({
  id, value, onChange, error, autoComplete,
}: { id: string; value: string; onChange: (v: string) => void; error?: string; autoComplete: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={show ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        placeholder="Enter your password"
        className={`${inputClass} pr-12`}
      />
      <button
        type="button"
        aria-label={show ? "Hide password" : "Show password"}
        aria-pressed={show}
        onClick={() => setShow((s) => !s)}
        className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-button text-text-secondary hover:text-text-primary"
      >
        {show ? <EyeOff aria-hidden="true" className="h-5 w-5" /> : <Eye aria-hidden="true" className="h-5 w-5" />}
      </button>
    </div>
  );
}

function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "error" | "success" }) {
  const classes = tone === "error"
    ? "border-error/60 bg-error/10 text-error"
    : tone === "success"
      ? "border-success/50 bg-success/10 text-success"
      : "border-border bg-surface text-text-secondary";
  return <div role={tone === "error" ? "alert" : "status"} className={`rounded-button border px-4 py-3 text-sm font-medium ${classes}`}>{children}</div>;
}

export function SignInForm() {
  const router = useRouter();
  const params = useSearchParams();
  const signInDemo = useDemoSession((s) => s.signInDemo);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const expired = params.get("expired") === "1";
  const returnTo = safeReturnTo(params.get("returnTo"));

  async function finish() {
    const profile = await identityService.signInDemo(email || "elara@example.com");
    signInDemo(profile.displayName);
    router.push(returnTo);
  }
  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const result = validateAuthForm("sign-in", { email, password });
    setErrors(result.errors);
    if (!result.valid) return;
    setBusy(true); setFormError(null);
    try {
      setPassword(""); // discarded — never stored or sent in demo mode
      await finish();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Sign-in unavailable.");
    } finally { setBusy(false); }
  }
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {expired ? <Notice tone="error">Your demo session expired. Sign in again to continue — this preview never held a real session.</Notice> : null}
      {formError ? <Notice tone="error">{formError}</Notice> : null}
      <Field id="email" label="Email" error={errors.email}>
        <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "email-error" : undefined} className={inputClass} />
      </Field>
      <Field id="password" label="Password" error={errors.password}>
        <PasswordInput id="password" value={password} onChange={setPassword} error={errors.password} autoComplete="current-password" />
      </Field>
      <p className="text-sm text-text-secondary">Demo mode: the password is validated for shape only, then discarded. It is never stored or sent anywhere.</p>
      <div className="text-right">
        <Link href={routes.forgotPassword} className="inline-flex min-h-11 items-center text-sm font-semibold text-accent underline">Forgot password?</Link>
      </div>
      <Button type="submit" disabled={busy} className="w-full">
        {busy ? <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" /> : null}
        {busy ? "Signing in…" : "Sign in (demo)"}
      </Button>
      <Button type="button" variant="secondary" disabled={busy} className="w-full" onClick={async () => { setBusy(true); try { await finish(); } catch (e) { setFormError(e instanceof Error ? e.message : "Unavailable."); } finally { setBusy(false); } }}>
        Continue as demo customer (Elara Demo)
      </Button>
      <p className="text-center text-sm text-text-secondary">
        New to VENTORA? <Link href={routes.createAccount} className="font-semibold text-accent underline">Create an account</Link>
      </p>
    </form>
  );
}

export function RegisterForm() {
  const router = useRouter();
  const params = useSearchParams();
  const signInDemo = useDemoSession((s) => s.signInDemo);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const returnTo = safeReturnTo(params.get("returnTo"));

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const result = validateAuthForm("register", { name, email, password, confirmPassword: confirm, acceptTerms: terms });
    setErrors(result.errors);
    if (!result.valid) return;
    setBusy(true); setFormError(null);
    try {
      setPassword(""); setConfirm("");
      const profile = await identityService.registerDemo(name, email);
      signInDemo(profile.displayName);
      router.push(`${routes.verifyEmail}?returnTo=${encodeURIComponent(returnTo)}`);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Registration unavailable.");
    } finally { setBusy(false); }
  }
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {formError ? <Notice tone="error">{formError}</Notice> : null}
      <Field id="name" label="Full name" error={errors.name}>
        <input id="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Your name" aria-invalid={Boolean(errors.name)} className={inputClass} />
      </Field>
      <Field id="email" label="Email" error={errors.email}>
        <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" aria-invalid={Boolean(errors.email)} className={inputClass} />
      </Field>
      <Field id="password" label="Password" error={errors.password}>
        <PasswordInput id="password" value={password} onChange={setPassword} error={errors.password} autoComplete="new-password" />
      </Field>
      <Field id="confirm-password" label="Confirm password" error={errors.confirmPassword}>
        <PasswordInput id="confirm-password" value={confirm} onChange={setConfirm} error={errors.confirmPassword} autoComplete="new-password" />
      </Field>
      <div>
        <label className="flex min-h-11 items-start gap-3 text-sm text-text-secondary">
          <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} className="mt-1 h-5 w-5 accent-[#8055ff]" />
          I understand this is a demo account preview — no real account, email or password is created or stored.
        </label>
        {errors.terms ? <p role="alert" className="text-sm font-medium text-error">{errors.terms}</p> : null}
      </div>
      <Button type="submit" disabled={busy} className="w-full">
        {busy ? <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" /> : null}
        {busy ? "Creating demo account…" : "Create demo account"}
      </Button>
      <p className="text-center text-sm text-text-secondary">
        Already have an account? <Link href={routes.signIn} className="font-semibold text-accent underline">Sign in</Link>
      </p>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const result = validateAuthForm("forgot", { email });
    setErrors(result.errors);
    if (!result.valid) return;
    setBusy(true);
    try {
      const response = await identityService.requestPasswordReset(email);
      setMessage(response.message);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unavailable.");
    } finally { setBusy(false); }
  }
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <p className="text-sm leading-6 text-text-secondary">Enter your email and we will explain the reset step. Demo mode never sends email.</p>
      {message ? <Notice tone="success">{message} <Link href={routes.resetPassword} className="font-semibold underline">Open demo reset form</Link></Notice> : null}
      <Field id="email" label="Email" error={errors.email}>
        <input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="you@example.com" className={inputClass} />
      </Field>
      <Button type="submit" disabled={busy} className="w-full">{busy ? "Checking…" : "Request reset (demo)"}</Button>
      <p className="text-center text-sm"><Link href={routes.signIn} className="font-semibold text-accent underline">Back to sign in</Link></p>
    </form>
  );
}

export function ResetPasswordForm() {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const result = validateAuthForm("reset", { email: "", password, confirmPassword: confirm });
    setErrors(result.errors);
    if (!result.valid) return;
    setPassword(""); setConfirm("");
    try {
      const response = await identityService.resetPasswordDemo();
      setMessage(response.message);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unavailable.");
    }
  }
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      {message ? <Notice tone="success">{message} <Link href={routes.signIn} className="font-semibold underline">Sign in</Link></Notice> : null}
      <Field id="password" label="New password" error={errors.password}>
        <PasswordInput id="password" value={password} onChange={setPassword} error={errors.password} autoComplete="new-password" />
      </Field>
      <Field id="confirm-password" label="Confirm new password" error={errors.confirmPassword}>
        <PasswordInput id="confirm-password" value={confirm} onChange={setConfirm} error={errors.confirmPassword} autoComplete="new-password" />
      </Field>
      <Button type="submit" className="w-full">Reset password (demo)</Button>
    </form>
  );
}

export function VerifyEmailForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [message, setMessage] = useState<string | null>(null);
  const returnTo = safeReturnTo(params.get("returnTo"));
  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const codeError = validateVerifyCode(code);
    setError(codeError);
    if (codeError) return;
    try {
      const response = await identityService.verifyEmailDemo(code);
      setMessage(response.message);
      setTimeout(() => router.push(returnTo), 600);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Verification unavailable.");
    }
  }
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5">
      <p className="text-sm leading-6 text-text-secondary">Demo verification code: <strong className="text-text-primary">123456</strong>. No email was sent; email verification is an OpenAPI contract gap for the backend phase.</p>
      {message ? <Notice tone="success">{message}</Notice> : null}
      <Field id="code" label="6-digit code" error={error}>
        <input id="code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="123456" aria-invalid={Boolean(error)} className={`${inputClass} tracking-[0.4em]`} />
      </Field>
      <Button type="submit" className="w-full">Verify (demo)</Button>
      <button type="button" onClick={() => setMessage("Demo mode: no code was resent because no email system exists yet.")} className="min-h-11 w-full text-sm font-semibold text-accent underline">
        Resend code
      </button>
    </form>
  );
}
