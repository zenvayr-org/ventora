# VENTORA.

Premium event discovery and ticketing platform — ZENVAYR's flagship portfolio project.
"Experience more. Be there."

> **Demo honesty:** the deployed site is the demo frontend — fictional data,
> labelled simulations, placeholder QR not valid for entry, no real tickets,
> payment, reservation, authentication or email. Backend Phases 5.1–5.9
> (FastAPI + PostgreSQL in `services/api/`) are complete **locally only** and
> not deployed: real auth/holds/orders/tickets/check-in against a seeded
> fictional catalog, but payments use an isolated **test double** and
> email/push are **local capture only** — genuine payment/email remain
> unverified. See `docs/BACKEND_FINAL_HANDOFF.md` (5.9 verification evidence,
> limitations, deployment prerequisites) and `docs/INTEGRATION_MATRIX_5.8.md`.

## Run locally

Demo mode (default, no backend):
```bash
npm install
npm run dev            # http://localhost:3000
```

API mode (real local backend, test payments + local mail capture):
```bash
# terminal 1 — backend (needs local PostgreSQL; see services/api/README.md)
cd services/api
cp .env.example .env   # set VENTORA_DATABASE_URL
.venv/bin/alembic upgrade head
.venv/bin/python -m app.seed
VENTORA_MAIL_CAPTURE_FILE=/tmp/ventora-mail-capture.jsonl \
  .venv/bin/uvicorn app.main:app --port 8000  # dev tokens land in capture file
.venv/bin/python -m app.worker   # optional: outbox worker (local capture)

# terminal 2 — frontend in API mode
NEXT_PUBLIC_VENTORA_MODE=api \
VENTORA_API_URL=http://localhost:8000 \
NEXT_PUBLIC_VENTORA_WS_URL=ws://localhost:8000 \
npm run dev
```
Browser API calls go same-origin through the BFF proxy `/api/ventora/*`
so session/CSRF cookies work. API failures surface as explicit
`API_UNAVAILABLE` — never a silent demo fallback.

Tests: `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`;
backend: `cd services/api && .venv/bin/python -m pytest`
(disposable embedded PostgreSQL). Regenerate OpenAPI types after backend
route changes: `cd services/api && .venv/bin/python scripts/dump_openapi.py`.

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
- **Milestone 4.4 — Authentication preview, customer account, ticket
  wallet: complete locally.** Auth shell (sign-in/register/forgot/reset/
  verify) with validation, show/hide password, loading states and a
  session-expired preview; demo identity is explicit and passwords are
  validated for shape only, then discarded — never stored or sent. Safe
  internal-only return-to, auth-aware header with notifications + account
  menu + sign-out, demo role preview (guest/customer/organizer/admin,
  presentation only). Account overview, ticket wallet (one pass per ticket;
  canonical VNT-2027-0148 yields Row C Seat 5 + Seat 6 passes with
  non-scannable "Demo — not valid for entry" QR placeholder and watermarked
  print preview), booking history + detail with labelled demo refund-request
  dialog, saved events (real hearts, removal), profile form, notifications
  with mark-read and draft preferences (preference endpoints are a contract
  gap). Seeded demo transactions
  (`src/services/demo/demo-transactions.ts`) are the one dataset behind
  account, Studio and later Admin; all figures derive from it.
- **Milestone 4.5 — VENTORA Studio: complete locally.** Sidebar/topbar with
  organization selector (scoped data), mobile drawer, role-preview gating
  labelled presentation-only. Overview + analytics with metrics/charts
  derived from the seeded transactions (reconciling totals, no fake growth
  or conversion), date/event scope, labelled demo CSV export, check-ins
  shown unavailable. Events list with lifecycle filters
  (draft/pending/published/rejected/cancelled), detail, 4-step creation
  wizard (validation, local cover preview, draft save, unsaved guard,
  submit-for-review ≠ publish, published sold-inventory restriction note).
  Attendees per occurrence (search/filter/sort/paginate/detail, demo export,
  staff scanner explained as future mobile mode). Venue designer on the same
  A–H × 20 layout model as the seat map (sections/rows, add/remove/rename,
  seat counts, accessibility flags, inspector, zoom/pan, undo/redo,
  duplicate/overlap/capacity validation, customer preview, save-version
  demo; published in-use layout never mutated). Settings with members/
  permissions preview and an honest contract-gap list (invitations,
  onboarding, promo admin, upload signing, cancellation, email verification,
  AI/push). Studio service interface + demo adapter separated; API mode
  fails explicitly.
- **Milestone 4.6 — Admin console: complete locally.** Dedicated shell
  distinct from Studio, role-preview gating labelled presentation-only.
  Overview counts derived from the seeded dataset (published 6, pending
  reviews 3, active organizers 5, confirmed bookings = paid seeded orders;
  mockup figures not copied) and service health shown honestly as
  "Unknown — not checked". Event moderation with review drawer and
  approve/reject/unpublish dialogs (reason required for reject/unpublish,
  simulated local state + audit preview entries), organizers/users tables
  (masked emails, no sensitive data), transactions with
  status/currency/month/search filters and redacted provider references,
  refund approve/reject preview (no provider refund ever sent), audit log
  preview, draft settings. Admin service interface + demo adapter; API mode
  fails explicitly.
- **Milestone 4.7 — Integration review + final verification: complete
  locally.** Whole-product code/CSS audit against the 15 references (no
  browser on the VM — screenshots pending parent live-browser capture),
  dead-action and demo-honesty sweep automated in tests, WCAG contrast
  verified from tokens (white on primary #8055FF = 4.51:1, AA pass, brand
  kept), route-integrity tests for all 40 canonical route patterns, root
  error boundary, dead component removed. Final report:
  `docs/FINAL_FRONTEND_HANDOFF.md`. Tests 41/41, typecheck/lint/build clean,
  production smoke 37×200 + invalid slugs 404.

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
- `src/app/` route groups: `(public)`, `(auth)`, `(booking)`, `(account)`,
  `(studio)`, `(admin)` — 40 route patterns (see handoff doc).
- `src/components/` — `ui/` primitives, `layout/` shells, domain components
  (`events/`, `booking/`, `auth/`, `account/`, `studio/`, `admin/`).
- `src/lib/` — pure derivations (catalog, discovery, booking, account,
  studio, admin, search validation), unit-tested.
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
  toggle is not sign-in. All customer/Studio/Admin flows are labelled
  simulations over one seeded demo dataset; decisions persist only in this
  browser's localStorage.
- Desktop/tablet/mobile screenshots still pending owner/browser review;
  responsive behaviour is CSS-audited, not yet visually verified.
- The 12 WebP images are in the Vercel deployment but not yet in the GitHub
  repository (binary snapshot limit), so a fresh deploy from git alone would
  miss images until a binary-capable upload route or Cloudinary is used.
- Event tiles are 512px — fine for cards, soft as large banners.
