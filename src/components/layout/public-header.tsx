"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell, Menu, X } from "lucide-react";
import { routes } from "@/lib/routes";
import { useDemoSession } from "@/stores/demo-session";
import { Wordmark } from "@/components/layout/wordmark";

const navItems = [
  { label: "Discover", href: routes.events() },
  { label: "Events", href: routes.events() },
  { label: "Venues", href: routes.venues },
  { label: "Become an organizer", href: routes.becomeOrganizer },
];

export function PublicHeader() {
  const pathname = usePathname();
  const role = useDemoSession((state) => state.role);
  const setRole = useDemoSession((state) => state.setRole);
  const signedIn = role === "customer";
  const [menuOpen, setMenuOpen] = useState(false);

  // Close the mobile menu on Escape (links close it on click).
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/95 backdrop-blur">
      <div className="mx-auto flex min-h-16 w-full max-w-[1440px] items-center gap-4 px-4 sm:px-6 lg:px-8">
        <Wordmark />
        <nav aria-label="Primary" className="mx-auto hidden items-center gap-1 lg:flex">
          {navItems.map((item) => {
            const active = pathname === item.href.split("?")[0] && item.label !== "Discover";
            return (
              <Link
                key={item.label}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center rounded-button px-4 text-sm font-medium transition-colors ${
                  active
                    ? "text-accent"
                    : "text-text-primary hover:bg-surface-raised hover:text-accent"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-2 lg:ml-0">
          <button
            type="button"
            aria-pressed={signedIn}
            onClick={() => setRole(signedIn ? "guest" : "customer")}
            title="Demo only: preview the signed-in header. This is not real sign-in."
            className="hidden min-h-11 items-center rounded-full border border-dashed border-border px-3 text-xs font-semibold text-text-secondary transition-colors hover:border-accent hover:text-accent md:inline-flex"
          >
            Demo preview: {signedIn ? "Customer" : "Guest"}
          </button>
          {signedIn ? (
            <>
              <Link
                href={routes.profile}
                aria-label="Notifications, 1 unread demo notification"
                className="relative flex h-11 w-11 items-center justify-center rounded-full text-text-primary transition-colors hover:bg-surface-raised"
              >
                <Bell aria-hidden="true" className="h-5 w-5" />
                <span aria-hidden="true" className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-primary" />
              </Link>
              <Link
                href={routes.account}
                className="flex min-h-11 items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-raised"
              >
                <span
                  aria-hidden="true"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-primary font-display text-sm font-bold text-white"
                >
                  D
                </span>
                Account
              </Link>
            </>
          ) : (
            <>
              <Link
                href={routes.signIn}
                className="hidden min-h-11 items-center rounded-button px-4 text-sm font-semibold text-text-primary transition-colors hover:bg-surface-raised sm:inline-flex"
              >
                Sign in
              </Link>
              <Link
                href={routes.createAccount}
                className="inline-flex min-h-11 items-center rounded-button bg-primary px-4 text-sm font-semibold text-white transition-colors hover:bg-primary-hover sm:px-5"
              >
                Create account
              </Link>
            </>
          )}
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="mobile-menu"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((open) => !open)}
            className="flex h-11 w-11 items-center justify-center rounded-button text-text-primary transition-colors hover:bg-surface-raised lg:hidden"
          >
            {menuOpen ? (
              <X aria-hidden="true" className="h-5 w-5" />
            ) : (
              <Menu aria-hidden="true" className="h-5 w-5" />
            )}
          </button>
        </div>
      </div>
      {menuOpen ? (
        <nav
          id="mobile-menu"
          aria-label="Menu"
          className="border-t border-border/60 px-4 pb-4 pt-2 sm:px-6 lg:hidden"
        >
          <ul className="space-y-1">
            {navItems.map((item) => (
              <li key={item.label}>
                <Link
                  href={item.href}
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-11 items-center rounded-button px-3 text-base font-medium text-text-primary transition-colors hover:bg-surface-raised hover:text-accent"
                >
                  {item.label}
                </Link>
              </li>
            ))}
            {!signedIn ? (
              <li>
                <Link
                  href={routes.signIn}
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-11 items-center rounded-button px-3 text-base font-medium text-text-primary transition-colors hover:bg-surface-raised hover:text-accent"
                >
                  Sign in
                </Link>
              </li>
            ) : null}
          </ul>
          <button
            type="button"
            aria-pressed={signedIn}
            onClick={() => setRole(signedIn ? "guest" : "customer")}
            title="Demo only: preview the signed-in header. This is not real sign-in."
            className="mt-3 inline-flex min-h-11 items-center rounded-full border border-dashed border-border px-3 text-xs font-semibold text-text-secondary transition-colors hover:border-accent hover:text-accent md:hidden"
          >
            Demo preview: {signedIn ? "Customer" : "Guest"}
          </button>
        </nav>
      ) : null}
    </header>
  );
}
