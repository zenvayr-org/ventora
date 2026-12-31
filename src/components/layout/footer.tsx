import Link from "next/link";
import { IS_DEMO } from "@/services";
import { routes } from "@/lib/routes";
import { Wordmark } from "@/components/layout/wordmark";
import { DemoBadge } from "@/components/ui/badge";

const columns: { heading: string; links: { label: string; href: string }[] }[] = [
  {
    heading: "Discover",
    links: [
      { label: "All events", href: routes.events() },
      { label: "Music", href: routes.events({ category: "music" }) },
      { label: "Sports", href: routes.events({ category: "sports" }) },
      { label: "Venues", href: routes.venues },
    ],
  },
  {
    heading: "Account",
    links: [
      { label: "Sign in", href: routes.signIn },
      { label: "Create account", href: routes.createAccount },
      { label: "My tickets", href: routes.tickets },
      { label: "Saved events", href: routes.saved },
    ],
  },
  {
    heading: "Organizers",
    links: [
      { label: "Become an organizer", href: routes.becomeOrganizer },
      { label: "Studio overview", href: routes.studio },
      { label: IS_DEMO ? "Admin console (demo)" : "Admin console", href: routes.admin },
    ],
  },
];

export function Footer() {
  return (
    <footer className="border-t border-border bg-surface/40">
      <div className="mx-auto grid w-full max-w-[1440px] gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.4fr_repeat(3,1fr)] lg:px-8">
        <div>
          <Wordmark />
          <p className="mt-3 max-w-xs text-sm leading-6 text-text-secondary">
            Experience more. Be there. Premium event discovery and ticketing by ZENVAYR.
          </p>
          <div className="mt-4">
            <DemoBadge label={IS_DEMO ? "Portfolio demo — fictional events" : "Test mode — seeded catalog, no real charges"} />
          </div>
        </div>
        {columns.map((column) => (
          <nav key={column.heading} aria-label={column.heading}>
            <h2 className="font-display text-sm font-bold uppercase tracking-wider text-text-primary">
              {column.heading}
            </h2>
            <ul className="mt-4 space-y-1">
              {column.links.map((link) => (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    className="inline-flex min-h-11 items-center text-sm text-text-secondary transition-colors hover:text-accent"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-border/60">
        <p className="mx-auto w-full max-w-[1440px] px-4 py-5 text-xs leading-5 text-text-secondary sm:px-6 lg:px-8">
          {IS_DEMO
            ? "VENTORA is a ZENVAYR portfolio project in development. Events, venues, prices and availability shown here are fictional demo data — no real tickets are sold."
            : "VENTORA is a ZENVAYR project in development. Payments run through an isolated test double and email is local capture — no real charges or messages yet."}
        </p>
      </div>
    </footer>
  );
}
