"use client";

import { Button } from "@/components/ui/button";

/** Root error boundary — honest failure state, never a fake success. */
export default function RootError({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className="mx-auto w-full max-w-[1440px] px-4 py-16 sm:px-6 lg:px-8">
      <div role="alert" className="rounded-card border border-error/60 bg-error/10 px-6 py-10 text-center">
        <h1 className="font-display text-2xl font-bold text-text-primary">Something went wrong</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-text-secondary">
          This page could not be loaded. In API mode the real service error would be reported here —
          demo mode never invents a successful result.
        </p>
        <div className="mt-6">
          <Button type="button" onClick={reset}>Try again</Button>
        </div>
      </div>
    </section>
  );
}
