"use client";

import { useEffect } from "react";
import { IS_DEMO, identityService } from "@/services";
import { useDemoSession, type DemoRole } from "@/stores/demo-session";
import type { UserProfile } from "@/services/contracts";

/** Derive the UI role from the real server session (API mode only). */
export function roleFromProfile(profile: UserProfile | null): DemoRole {
  if (!profile) return "guest";
  if (profile.roles?.includes("PLATFORM_ADMIN")) return "admin";
  if (profile.organizations?.length) return "organizer";
  return "customer";
}

/**
 * In API mode, sync the session store from GET /users/me (cookie session).
 * Demo mode keeps the explicit local role preview. The store is
 * presentation state only — the backend authorizes every request.
 */
export function useApiSessionSync() {
  const setRole = useDemoSession((s) => s.setRole);
  const signInDemo = useDemoSession((s) => s.signInDemo);
  useEffect(() => {
    if (IS_DEMO) return;
    let cancelled = false;
    identityService
      .me()
      .then((profile) => {
        if (cancelled) return;
        if (profile) {
          signInDemo(profile.displayName);
          setRole(roleFromProfile(profile));
        } else {
          setRole("guest");
        }
      })
      .catch(() => {
        if (!cancelled) setRole("guest");
      });
    return () => {
      cancelled = true;
    };
  }, [setRole, signInDemo]);
}

export async function signOutEverywhere() {
  if (!IS_DEMO) {
    try {
      await identityService.signOut();
    } catch {
      /* session already gone; still clear local presentation state */
    }
  }
  useDemoSession.getState().signOut();
}
