# VENTORA — Web Frontend Architecture Proposal

Status: awaiting Muhammad Humayun's approval. No application code written yet.
Date: 30 December 2026. Scope: web frontend only. No backend, no native mobile app, no cloud deployment in this phase.

Source reviewed: START_HERE.md, PRD v1, UI_UX_SPECIFICATION.md, FRONTEND_AGENT_PROMPT.md,
ASSET_GUIDE.md, design_tokens.json, all 15 web mockups, 3 mobile boards (9 screens), 3 photo assets.
Written specification wins over mockup inconsistencies.

## 1. Recommendation in one paragraph

Build one Next.js (App Router) + TypeScript + Tailwind CSS v4 web app with restrained
Framer Motion and Lucide icons, in a new `ventora` repository under zenvayr-org, scaffolded at
`~/workspace/zenvayr/ventora/` (design package kept in `design-package/`, outside the app source).
Feature-based folders, one typed demo-fixture adapter behind service interfaces that mirror the
future API, three layout shells (public/account, Studio, Admin) plus a minimal transactional shell,
and a token-driven design system from design_tokens.json. Every interaction works against the
fixture adapter and is honestly labelled demo/test; nothing claims real payment, reservation,
email, authentication or ticket validity. The structure is monorepo-ready: when backend/mobile
phases start, the app can move to `apps/web` and shared types to `packages/contracts` without a rewrite.

## 2. Stack and dependencies (kept deliberately small)

- Next.js App Router + React + TypeScript (strict), Tailwind CSS v4 (CSS-first tokens).
- Framer Motion: restrained page/section reveals only, reduced-motion respected.
- Lucide React: all icons, no image-generated icons.
- Zustand: only for client session state that must persist across routes (saved events,
  booking selection/hold simulation, demo auth preview state, venue-editor undo stack).
  Server/catalog data is never duplicated into Zustand.
- No chart library initially: sales/analytics charts as accessible SVG components derived from
  fixture data, with data-table alternatives. Revisit only if interactivity demands it.
- Fonts: Space Grotesk (display) + Inter (body) via next/font, self-hosted at build.
- Testing: Vitest + Testing Library for components/logic, Playwright for key flows and
  viewport screenshots (390/768/1024/1440), axe checks in Playwright for accessibility.
  (Note: screenshot capability on this VM must be verified in Milestone 1; if unavailable,
  report that plainly and use deployed-preview checks later with approval.)
- Lint/typecheck/build gates on every milestone.

## 3. Folder architecture

```
ventora/
  design-package/            # supplied handoff (reference only, not shipped)
  public/images/             # extracted/optimized photo assets (WebP/AVIF)
  src/
    app/
      (public)/              # /, /events, /events/[slug], /venues, /venues/[slug], /organizers/[slug]
      (booking)/             # /booking/[eventId]/seats, /booking/[holdId]/checkout, /booking/[orderId]/confirmation
      (auth)/                # /auth/sign-in, register, forgot-password, reset-password, verify
      (account)/             # /account, tickets, bookings, bookings/[id], saved, profile, notifications
      (studio)/              # /studio, events, events/new, events/[id], events/[id]/attendees,
                             # venues, venues/[id]/edit, analytics, settings
      (admin)/               # /admin, events, organizers, users, transactions, refunds, audit
      layout.tsx  globals.css  not-found.tsx  error.tsx  loading.tsx
    components/
      ui/                    # Button, Input, Select, Checkbox, RadioCard, Badge/StatusPill,
                             # Card, Dialog, Sheet/Drawer, Tabs, Stepper, Toast, Skeleton,
                             # EmptyState, ErrorState, DemoBadge, Pagination, DataTable
      layout/                # PublicHeader (guest/authenticated), TransactionalHeader,
                             # MobileBottomNav, Footer, AccountShell, StudioShell, AdminShell,
                             # SidebarNav, OrganisationSwitcher
      events/                # EventCard, EventGrid, SearchBar, CategoryTabs, FilterPanel,
                             # FilterSheet, SortSelect, SaveButton, TicketTierSelector
      booking/               # SeatMap, SeatListAlternative, SeatLegend, SelectionSummary,
                             # OrderSummary, HoldCountdown, CheckoutForm, ConfirmationCard
      tickets/               # TicketPass, DemoQrPlaceholder
      studio/                # StatCard, ChartCard, SalesChart, EventWizard, VenueDesigner,
                             # LayoutTree, PropertiesPanel, AttendeeTable
      admin/                 # ModerationTable, ReviewDialog, AuditFeed
    features/                # feature logic/hooks per domain (discovery, booking, account, studio, admin)
    lib/
      format.ts              # money (minor units), dates with timezone, counts
      routes.ts              # typed route builders, no stringly-typed links scattered around
      validation.ts          # shared form validation rules
    services/
      contracts.ts           # typed interfaces: CatalogService, BookingService, TicketService,
                             # AuthService, StudioService, AdminService
      fixtures/              # single canonical typed demo catalog (see §6)
      demo-adapter.ts        # implements contracts against fixtures; clearly demo-only
      index.ts               # single switch point: demo adapter now, HTTP adapter later
    stores/                  # Zustand: saved-events, booking-session, demo-session, venue-editor
    styles/tokens.css        # design tokens as CSS variables, mapped into Tailwind theme
  tests/  e2e/
```

Rules: components never import fixtures directly — only through services. Pages compose;
features own logic; ui/ knows nothing about VENTORA data. Money is integer minor units + currency.
Times stored ISO/UTC in fixtures, displayed in event timezone.

## 4. Route structure

Primary (from the 15 mockups):
`/` · `/events` · `/events/[slug]` · `/booking/[eventId]/seats` · `/booking/[holdId]/checkout` ·
`/booking/[orderId]/confirmation` · `/account/tickets` · `/auth/sign-in` · `/account` ·
`/studio` · `/studio/events/new` · `/studio/venues/[id]/edit` · `/studio/events/[id]/attendees` ·
`/studio/analytics` · `/admin`

Supporting (derived from templates, per spec §4):
`/venues`, `/venues/[slug]`, `/organizers/[slug]`, `/auth/register`, `/auth/forgot-password`,
`/auth/reset-password`, `/account/bookings`, `/account/bookings/[id]`, `/account/saved`,
`/account/profile`, `/account/notifications`, `/studio/events`, `/studio/events/[id]`,
`/studio/venues`, `/studio/settings`, `/admin/events`, `/admin/organizers`, `/admin/users`,
`/admin/transactions`, `/admin/refunds`, `/admin/audit`

Discovery state lives in URL query params (q, category, city, date, price, sort, page) so
homepage search, category tabs and filters share one truthful state model.
General-admission events use a quantity selector in the booking shell — no fabricated seat map.
Staff check-in is NOT a web route in this phase (mobile concept only); Studio attendee page
links to it as a clearly-marked future capability.

## 5. Design system

Tokens from design_tokens.json as CSS variables: midnight #0B0D14, surface #171B26,
raised #202532, border #343A49, text #F5F5F7 / #C1C3CF, violet #8055FF (hover #7143EA),
lavender accent/focus #D0C3FF, success #3AE59B, warning #F9BE58, error #FF737D;
seat VIP violet, Standard #367CF3, unavailable #5C616E, selected teal #3FE2C5.
Radius 6/10/12/16, spacing 4–96 scale, max width 1440, gutters 16 mobile / 32 desktop,
44px minimum touch targets, motion 120/200/320ms with prefers-reduced-motion support.
VENTORA. is live typography (white + violet period). Contrast verified per combination;
status always text + colour, never colour alone. One consistent save affordance (heart),
one stepper, one status-pill system across customer/Studio/Admin.

## 6. Canonical demo fixture (single source of truth)

One typed catalog in services/fixtures: 6 events (After Hours Live, City Arena Finals,
The Comedy Room, Design Forward, Midnight Jazz, Aurora Art Week), venues, organizer,
ticket tiers, seat inventory, orders/tickets, attendees, Studio metrics inputs, Admin queue.
Canonical facts override mockups: After Hours Live, 20 Feb 2027 8:00 PM, Rivermere Concert Hall,
Standard $60 / VIP $120, rows A–H × 20 seats, aisle after seat 10, A–B VIP, C–H Standard,
example booking C5+C6 = $120, reference VNT-2027-0148 labelled placeholder.
All counts, charts, prices and totals are derived from this data — never copied from screenshots.
Demo QR is a placeholder graphic labelled "Demo QR — not valid for entry".
Fictional addresses, example.com emails, no real people.

Asset preparation: extract A02's six 512×512 tiles to named WebP/AVIF files with focal-point
metadata; A01 hero (1912×823, dark left for headline) and A03 venue (1672×941) optimized with
responsive sizes. Originals preserved in design-package. No screenshot is ever used as UI.

## 7. Interaction & state honesty

- Search/filters/sort actually filter the fixture catalog; result count + empty state + clear filters.
- Seat selection is local; "Reserve seats" starts a clearly-labelled demo hold with countdown
  from simulated expiry; expiry releases seats; conflict state demonstrable.
- Checkout: validated contact form, promo field, transparent quote lines from adapter,
  hosted-payment handoff simulation with pending/success/failure/cancelled states, test-mode
  banners, no raw card inputs, duplicate-submit protection.
- Confirmation shows verified-status variants (confirmed/pending/failed); never claims email sent —
  shows "demo: no email sent" status.
- Wallet: one pass per ticket (C5 and C6 = two passes), upcoming/past, status separate from demo label.
- Auth: full validation, show/hide password, register/reset/verify variants; guest vs signed-in
  preview is an explicit demo session toggle, not fake security. Route guards are UX only.
- Studio: wizard with per-step validation, draft state, unsaved-changes warning; venue designer
  data-driven with add/remove sections/rows, selection, properties, undo, zoom, preview,
  duplicate-label/capacity validation; attendees search/filter/sort/paginate + real CSV export
  of fixture data; analytics derived from same fixture scope.
- Admin: moderation approve/reject with reason + confirmation dialog + audit entry in demo state;
  operational status shows "Unknown (demo)" — no fake green "Operational".

## 8. Responsive & accessibility

Breakpoints <640 / 640–1023 / ≥1024; verified at 360/390/768/1024/1440.
Mobile: compact header, Explore/Saved/Tickets/Profile bottom nav (public/account only),
filter sheet, sticky booking CTA/summary, seat map zoom/pan + accessible list alternative.
Studio/Admin sidebars become drawers; tables scroll or stack with labels preserved;
venue designer panels become sheets/tabs.
Keyboard: roving focus in seat grid, focus-trapped dialogs/sheets, visible focus rings,
skip link, aria-live for result counts, seat totals, hold warnings (thresholds, not every second),
form errors linked via aria-describedby + error summary. Charts ship with data-table alternatives.

## 9. Milestones (each: build → verify → report with screenshots; push/deploy only as you direct)

1. Foundation + homepage: scaffold, tokens, shells, ui primitives, asset extraction,
   homepage vs 01_homepage.png. Stop for your visual review.
2. Discovery + event/venue/organizer pages: URL-driven search/filter/save.
3. Booking: seat map + list alternative, demo hold, checkout, confirmation, ticket wallet.
4. Auth + account: sign-in/register/reset, account overview, bookings, saved, profile, notifications.
5. Studio: overview, events, creation wizard, venue designer, attendees, analytics, settings.
6. Admin: dashboard, moderation, organizers/users, transactions/refunds, audit.
7. Hardening: responsive sweep, keyboard/axe audit, performance, SEO/meta, final report
   with backend integration task list.

## 10. Decisions for your approval

1. Repository: create new public `zenvayr-org/ventora` and scaffold locally at
   `~/workspace/zenvayr/ventora/` (recommended), or keep local-only until Milestone 1 review?
2. Milestone 1 stops after homepage for your review (recommended), or continue through
   discovery in the same run?
3. Demo session: explicit "Preview as customer / organizer / admin" switcher in demo builds
   (recommended for portfolio demos), or separate sign-in simulation per role?
4. Deployment: none in this phase per your instruction. When you want a live preview,
   Vercel free Hobby like VÉLUNE (non-commercial) — confirm later, no spend now.

Known limitations to accept: fixture data only; no real auth/payment/email/QR validity;
A02 tiles are 512px (fine for cards, soft for large banners); brand/trademark clearance
for "VENTORA" not verified; screenshot verification depends on browser tooling available here.
