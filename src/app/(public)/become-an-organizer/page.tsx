import type { Metadata } from "next";
import { BarChart3, CalendarPlus, LayoutGrid, Ticket } from "lucide-react";
import { routes } from "@/lib/routes";
import { DemoBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { IS_DEMO } from "@/services";
import { BecomeOrganizerForm } from "@/components/studio/become-organizer-form";

export const metadata: Metadata = {
  title: "Become an organizer",
  description: "Sell tickets with VENTORA Studio — reserved seating, general admission and organizer analytics.",
};

const features = [
  { icon: CalendarPlus, title: "Create events", text: "Draft events with occurrences, ticket types and sales windows, then submit for review." },
  { icon: LayoutGrid, title: "Design your venue", text: "Build versioned seating layouts — sections, rows and seats — that the seat picker sells against." },
  { icon: Ticket, title: "Reserved or general admission", text: "Server-side holds, transactional inventory and exactly-once check-in." },
  { icon: BarChart3, title: "Know your audience", text: "Attendee lists and sales analytics derived from actual orders." },
];

export default function BecomeOrganizerPage() {
  return (
    <section className="mx-auto w-full max-w-[1440px] px-4 py-12 sm:px-6 lg:px-8">
      <DemoBadge label={IS_DEMO ? "Organizer onboarding — demo preview" : "Organizer onboarding — pending review"} />
      <h1 className="mt-4 max-w-3xl font-display text-4xl font-bold tracking-tight text-text-primary sm:text-5xl">
        Put your event on VENTORA.
      </h1>
      <p className="mt-4 max-w-2xl leading-7 text-text-secondary">
        {IS_DEMO
          ? "VENTORA Studio is being built as part of this flagship frontend. In demo mode nothing you enter here creates a real organizer account."
          : "Create an organizer organization, design your venue layout, and submit events for platform review. Payments run in test mode until a genuine provider is verified."}
      </p>
      <div className="mt-10 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {features.map(({ icon: Icon, title, text }) => (
          <article key={title} className="rounded-card border border-border bg-surface p-6">
            <Icon aria-hidden="true" className="h-7 w-7 text-accent" />
            <h2 className="mt-4 font-display text-lg font-bold text-text-primary">{title}</h2>
            <p className="mt-2 text-sm leading-6 text-text-secondary">{text}</p>
          </article>
        ))}
      </div>
      {IS_DEMO ? (
        <>
          <div className="mt-10 flex flex-wrap gap-3">
            <ButtonLink href={routes.studio}>Preview VENTORA Studio</ButtonLink>
            <ButtonLink href={routes.createAccount} variant="secondary">Create an account</ButtonLink>
          </div>
          <p className="mt-4 text-sm text-text-secondary">
            Demo only: Studio preview uses fictional data and cannot publish real events.
          </p>
        </>
      ) : (
        <BecomeOrganizerForm />
      )}
    </section>
  );
}
