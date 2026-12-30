# VENTORA.

Premium event discovery and ticketing platform — ZENVAYR's flagship portfolio project.
"Experience more. Be there."

> **Demo honesty:** this is a frontend-only portfolio build. All events, venues, prices,
> dates and availability are fictional demo data from one typed fixture. No real tickets
> are sold, no real payment, reservation, authentication or email exists yet, and any
> QR shown in later milestones is a labelled placeholder, not valid for entry.

## Status

- **Milestone 1 — Foundation + homepage: built, awaiting review.**
  Design tokens, public header (guest + demo signed-in preview), footer, mobile bottom
  nav, typed service contracts + canonical demo fixture + demo adapter, extracted photo
  assets, complete homepage (hero, search, category filtering, trending, upcoming,
  venues, organizer CTA), save-event hearts persisted locally, `/events` route shell
  honouring search params, honest placeholder pages for later milestones.
- Milestone 2 — Discovery + event/venue/organizer pages (next)
- Milestone 3 — Booking: seat map, demo hold, checkout, confirmation, ticket wallet
- Milestone 4 — Auth + account
- Milestone 5 — Organizer Studio
- Milestone 6 — Admin
- Milestone 7 — Hardening: responsive/accessibility/performance sweep

Backend, native mobile app and cloud deployment are deliberately out of scope until
their own phases. Architecture proposal: `FRONTEND_ARCHITECTURE_PROPOSAL.md`.
Design handoff (reference only, not shipped): `design-package/`.

## Run locally

```bash
npm install
npm run dev        # http://localhost:3000
npm run lint
npm run typecheck
npm test
npm run build
```

## Architecture

- Next.js App Router + TypeScript (strict) + Tailwind CSS v4, Framer Motion (restrained),
  Lucide icons, Zustand for client-only state (saved events, demo session preview).
- `src/app/` route groups: `(public)`, `(auth)`, `(account)`, `(studio)`
  (booking/admin groups join in their milestones).
- `src/components/` — `ui/` primitives, `layout/` shells, `events/` domain components.
- `src/services/contracts.ts` — typed service interfaces mirroring the future API.
  `src/services/fixtures/` — the single canonical demo catalog.
  `src/services/demo-adapter.ts` — the only place fixture data enters the app;
  swap it for an HTTP adapter in the backend phase without touching components.
- Money is integer minor units + currency; times are ISO UTC, displayed in event timezone.
- Design tokens live in `src/styles/tokens.css`, mapped into the Tailwind theme in
  `src/app/globals.css`. Space Grotesk display + Inter body via `next/font`.
- Photo assets in `public/images/` are WebP derivatives extracted from the supplied
  design package (six event tiles, concert hero, venue exterior); originals stay in
  `design-package/03_photo_assets/`.

Canonical demo fixture: After Hours Live, Sat 20 Feb 2027 8:00 PM, Rivermere Concert
Hall, Standard $60 / VIP $120 — plus City Arena Finals, The Comedy Room, Design
Forward, Midnight Jazz and Aurora Art Week. Written specification wins over mockup
inconsistencies.
