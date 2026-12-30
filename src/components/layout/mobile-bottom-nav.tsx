"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Heart, Ticket, User } from "lucide-react";
import { routes } from "@/lib/routes";

const items = [
  { label: "Explore", href: routes.home, icon: Compass },
  { label: "Saved", href: routes.saved, icon: Heart },
  { label: "Tickets", href: routes.tickets, icon: Ticket },
  { label: "Profile", href: routes.profile, icon: User },
];

/** Mobile web navigation from the M01 board: Explore / Saved / Tickets / Profile. */
export function MobileBottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Mobile"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/97 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-4">
        {items.map(({ label, href, icon: Icon }) => {
          const active = pathname === href || (href !== routes.home && pathname.startsWith(href));
          return (
            <li key={label}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-14 flex-col items-center justify-center gap-1 text-xs font-semibold ${
                  active ? "text-accent" : "text-text-secondary"
                }`}
              >
                <Icon aria-hidden="true" className="h-5 w-5" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
