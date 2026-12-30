# VENTORA.

Premium event discovery and ticketing platform — ZENVAYR's flagship portfolio project.
"Experience more. Be there."

> **Demo honesty:** this is a frontend-only portfolio build. All events, venues, prices,
> dates and availability are fictional demo data from one typed fixture. No real tickets
> are sold, no real payment, reservation, authentication or email exists yet, and any
> QR shown in later milestones is a labelled placeholder, not valid for entry.

## Status

- **Milestone 4.1 — Web frontend foundation + homepage: complete locally, awaiting
  owner review (screenshots pending).** Builds on Milestone 1 (live preview:
  https://ventora-ivory.vercel.app) and aligns the frontend with the approved
  architecture package:
  - Typed contracts mirror the OpenAPI draft (`Price`, `Category`, `Venue`,
    `Organization`, `TicketType`, `Occurrence`, `EventCard`, `EventDetail`).
    Date, venue, layout version, currency and ticket types live on the
    **occurrence**, not the event listing; each demo event has one occurrence.
    Card "From" prices and dates are derived from the next occurrence.
  - Homepage per `01_homepage.png`: responsive header (guest + labelled demo
    signed-in preview, mobile menu), cinematic hero with supplied photography,
    validated search (keyword/location/month; clear announced errors, same
    validation server-side on `/events`), category navigation with truthful
    filtering, trending, upcoming, venue showcase, organizer CTA, footer,
    mobile bottom nav, save-event hearts persisted locally.
  - SEO metadata (title template, description, Open Graph/Twitter, robots),
    accessibility pass (labels, visible focus incl. search fields, 44px
    targets, reduced motion), `next/image` sizing/priority.
  - `/events` route shell honouring validated search params (occurrence-local
    month filtering); honest placeholder pages for later milestones.
- **Milestone 4.2 — Discovery, event details, venues, organizers: complete
  locally.** `/events` with keyword/category/city/month/max-price/availability
  filters, URL-synced state, clear/reset, sort, result count, load-more,
  mobile filter drawer, truthful results and validation errors; event detail
  with breadcrumb, back-to-results query preservation, timezone, description,
  organizer/venue links, policies, occurrence + ticket-type selection,
  save/share, reserved vs general-admission CTA; `/venues`, `/venues/[slug]`,
  `/organizers/[slug]`, `/become-an-organizer`. Duplicate Discover/Events nav
  resolved (Discover → home, Events → discovery). After Hours Live gained a
  second demo occurrence for date selection.
- **Milestone 4.3 — Seat selection, checkout, confirmation: complete
  locally.** Canonical routes `/booking/occurrences/[occurrenceId]/seats`,
  `/booking/holds/[holdId]/checkout`, `/booking/orders/[orderId]/confirmation`.
  Seat map rows A–H × 20 (aisle after 10, VIP A–B $120 / Standard C–H $60 for
  After Hours Live), deterministic labelled demo inventory (sold/held/blocked),
  click/keyboard selection, zoom/pan/reset, legend, accessible list
  alternative, live minor-unit totals, GA quantity path with demo remaining
  capacity, explicit demo hold (8-minute countdown only after reserving,
  conflict/expiry/release/resume states, localStorage persistence), checkout
  contact validation, derived subtotal/fee/tax/total, no card fields,
  labelled simulated payment success/failure/pending with duplicate-submit
  prevention, confirmation stating "Test booking — simulated" with no email
  claim and an .ics calendar download. Booking service interface with demo
  adapter isolated in `src/services/demo/demo-booking.ts`;
  `NEXT_PUBLIC_VENTORA_MODE=api` selects API adapters that fail explicitly
  (no silent demo fallback) until the backend exists.
- Next milestones (owner-approved scope only): auth + account + ticket
  wallet; Organizer Studio; Admin; hardening sweep.

Backend (modular monolith), native mobile app, live payments and cloud
provisioning are deliberately out of scope until their own phases.
Architecture proposal: `FRONTEND_ARCHITECTURE_PROPOSAL.md`.
Reference packages (gitignored, not shipped): `design-package/`,
`architecture-package/`.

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

- Next.js App Router + TypeScript (strict) + Tailwind CSS v4, Framer Motion
  (restrained, reduced-motion aware), Lucide icons, Zustand for client-only
  state (saved events, demo session preview).
- `src/app/` route groups: `(public)`, `(auth)`, `(account)`, `(studio)`
  (booking/admin groups join in their milestones).
- `src/components/` — `ui/` primitives, `layout/` shells, `events/` domain components.
- `src/lib/` — pure derivations (`catalog.ts`: next occurrence, from-price,
  filtering, local month) and search validation (`search.ts`), unit-tested.
- `src/services/contracts.ts` — typed service interfaces mirroring the OpenAPI
  contract. `src/services/index.ts` is the single switch point.
  **Demo data is isolated in `src/services/demo/`** (`catalog-fixture.ts` +
  `demo-adapter.ts`): the adapter is the only place fixture data enters the
  app, and components/pages import services, never fixtures. The backend
  phase adds an HTTP adapter implementing the same `CatalogService`
  interface (mapping snake_case wire fields) without touching components.
  Fixture ticket types carry `availableQuantity: null` — demo data must not
  fabricate inventory counts.
- Money is integer minor units + currency (`Price`); times are ISO UTC,
  displayed in the occurrence timezone.
- Design tokens live in `src/styles/tokens.css`, mapped into the Tailwind
  theme in `src/app/globals.css`. Space Grotesk display + Inter body via
  `next/font`.
- Photo assets in `public/images/` are WebP derivatives extracted from the
  supplied design package (six event tiles, concert hero, venue exterior);
  originals stay in `design-package/03_photo_assets/`. No screenshot is used
  as a frontend component.

Canonical demo fixture: After Hours Live, Sat 20 Feb 2027 8:00 PM, Rivermere
Concert Hall, Standard $60 / VIP $120 — plus City Arena Finals, The Comedy
Room, Design Forward, Midnight Jazz and Aurora Art Week. Written
specification wins over mockup inconsistencies (e.g. the mockup's $49 /
March 2025 date for After Hours Live are not used).

## Known limitations

- No backend, real auth, payments, reservations or email; demo preview
  toggle is not sign-in. `/events` and event pages are shells until the
  discovery milestone; saved-events/account/studio pages are placeholders.
- Desktop/tablet/mobile screenshots still pending owner/browser review;
  responsive behaviour is CSS-audited, not yet visually verified.
- The 12 WebP images are in the Vercel deployment but not yet in the GitHub
  repository (binary snapshot limit), so a fresh deploy from git alone would
  miss images until a binary-capable upload route or Cloudinary is used.
- Event tiles are 512px — fine for cards, soft as large banners.
