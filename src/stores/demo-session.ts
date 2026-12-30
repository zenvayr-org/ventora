"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { DemoRolePreview } from "@/services/contracts";

export type DemoRole = DemoRolePreview;

interface DemoSessionState {
  role: DemoRole;
  displayName: string;
  setRole: (role: DemoRole) => void;
  signInDemo: (displayName: string) => void;
  signOut: () => void;
}

/**
 * Explicit demo preview identity — NOT authentication and not security.
 * Real sessions/authorization arrive with the backend; role preview only
 * switches which UI variant is shown and is labelled everywhere it matters.
 */
export const useDemoSession = create<DemoSessionState>()(
  persist(
    (set) => ({
      role: "guest",
      displayName: "Elara Demo",
      setRole: (role) => set({ role }),
      signInDemo: (displayName) => set({ role: "customer", displayName }),
      signOut: () => set({ role: "guest" }),
    }),
    { name: "ventora-demo-session" },
  ),
);
