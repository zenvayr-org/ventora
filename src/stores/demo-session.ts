"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type DemoRole = "guest" | "customer";

interface DemoSessionState {
  role: DemoRole;
  setRole: (role: DemoRole) => void;
}

/**
 * Explicit demo preview state — NOT authentication. Real auth arrives with
 * the backend phase; this only switches which header variant is previewed.
 */
export const useDemoSession = create<DemoSessionState>()(
  persist(
    (set) => ({
      role: "guest",
      setRole: (role) => set({ role }),
    }),
    { name: "ventora-demo-session" },
  ),
);
