# VENTORA — Final Web Frontend Handoff (Milestones 4.1–4.7)

Date: 30 December 2026. ZENVAYR flagship portfolio project.
Repository: `github.com/zenvayr-org/ventora` (branch `main`); local `~/workspace/zenvayr/ventora`.
Live preview (parent-managed deploy): https://ventora-ivory.vercel.app

**This is a frontend-only demo. It is NOT production-ready.** No backend, real
authentication, live payments, real reservations, real QR credentials, email
delivery or cloud resources exist. Backend, payment, security and load tests
must be executed in later phases before any production claim.

## Run commands

```bash
npm install
npm run dev          # http://localhost:3000 (demo mode by default)
npm run lint
npm run typecheck
npm test             # node --experimental-strip-types --test tests/*.test.mjs
npm run build
npm run start        # production server after build
```

## Demo / API mode switch

- Default: **demo mode** — typed fixtures isolated in `src/services/demo/`,
  clearly labelled in transactional/management contexts. Demo state
  (saved events, holds/orders, account, Studio drafts, Admin decisions)
  persists only in this browser's localStorage.
- `NEXT_PUBLIC_VENTORA_MODE=api` selects API adapters
  (`src/services/api-adapter.ts`). The backend does not exist yet, so every
  call fails explicitly with `API_UNAVAILABLE`. There is **no silent fallback**
  to demo data in API mode.
- Single switch point: `src/services/index.ts` exports `catalogService`,
  `bookingService`, `identityService`, `accountService`, `studioService`,
  `adminService`. Components import services, never fixtures.
- Demo role preview (guest/customer/organizer/admin) is presentation only,
  labelled everywhere it matters; it grants no real permission.

## Implemented routes (40 patterns)

Public: `/`, `/events`, `/events/[slug]`, `/venues`, `/venues/[slug]`,
`/organizers/[slug]`, `/become-an-organizer`
Auth: `/auth/sign-in`, `/auth/register`, `/auth/forgot-password`,
`/auth/reset-password`, `/auth/verify`
Booking: `/booking/occurrences/[occurrenceId]/seats`,
`/booking/holds/[holdId]/checkout`, `/booking/orders/[orderId]/confirmation`
Account: `/account`, `/account/tickets`, `/account/bookings`,
`/account/bookings/[id]`, `/account/saved`, `/account/profile`,
`/account/notifications`
Studio: `/studio`, `/studio/events`, `/studio/events/new`,
`/studio/events/[id]`, `/studio/events/[id]/edit`,
`/studio/occurrences/[occurrenceId]/attendees`, `/studio/venues`,
`/studio/venues/[id]/edit`, `/studio/analytics`, `/studio/settings`
Admin: `/admin`, `/admin/events`, `/admin/organizers`, `/admin/users`,
`/admin/transactions`, `/admin/refunds`, `/admin/audit`, `/admin/settings`
Plus custom 404 and error boundaries (root + public).

## Milestone summary

- **4.1** Foundation + homepage; OpenAPI-shaped Event/Occurrence contracts;
  validated search; SEO/Open Graph; mobile menu.
- **4.2** Discovery filters/sort/URL state, event details with
  occurrence/tier selection, venues, organizers.
- **4.3** Seat map A–H × 20 (aisle after 10; After Hours Live VIP $120 /
  Standard $60), accessible list alternative, zoom/pan, GA quantity path,
  explicit 8-minute demo hold, checkout (no card fields), simulated payment
  success/failure/pending, "Test booking — simulated" confirmation.
- **4.4** Auth preview (passwords shape-validated then discarded), account,
  ticket wallet (canonical VNT-2027-0148 → C5 + C6 passes, non-scannable
  "Demo — not valid for entry" QR placeholder), bookings, saved, profile,
  notifications.
- **4.5** Studio: org-scoped overview/analytics derived from seeded
  transactions, event wizard, venue designer (same layout model as seat
  map, undo/redo, validation), attendees, settings + contract gaps.
- **4.6** Admin: derived overview counts (published 6, pending 3, active
  organizers 5, confirmed bookings = paid seeded orders), service health
  **Unknown — not checked** (never fake "Operational"), moderation review
  drawer with approve/reject/unpublish + required reasons, organizers/users
  (masked emails), transactions (redacted provider refs), refund decisions
  (preview only, no provider refund), audit preview, draft settings.
  Role gating is presentation-only.
- **4.7** Whole-product audit (code/CSS level — **no browser on the VM, so
  no rendered-page inspection by this agent; screenshots are the parent's
  live-browser step**), dead-action/honesty sweep, contrast verification,
  route-integrity tests, this handoff.

One seeded dataset (`src/services/demo/demo-transactions.ts`) backs account,
Studio and Admin, so every figure reconciles. Canonical facts: After Hours
Live, Sat 20 Feb 2027 8:00 PM, Rivermere Concert Hall, Standard $60 /
VIP $120, C5 + C6 = $120, reference VNT-2027-0148. Written specification
wins over mockup inconsistencies (mockup $49/date, 1,248 events, 28,430
bookings, "Operational" health are **not** used).

## Verification evidence (observed, 30 Dec 2026)

- `npm test`: **41/41 pass** (catalog 10, discovery 5, booking 6, account 7,
  studio 6, admin 4, integrity 3).
- `npm run typecheck`: clean (TypeScript strict).
- `npm run lint`: clean.
- `npm run build`: success, 40 route patterns, 48 static pages generated.
- Production smoke (`next start`): 37 canonical URLs returned 200
  (all public/auth/booking/account/Studio/Admin routes incl. dynamic
  examples); `/events/nope`, `/venues/nope`, `/organizers/nope`, `/nope`
  correctly 404. Invalid hold/order IDs render honest not-found states
  client-side (200 shell).
- Contrast (WCAG ratios computed from tokens): white on primary `#8055FF`
  = **4.51:1** (AA normal text — passes, brand token kept; hover `#7143EA`
  = 5.69:1), text-primary on background 17.83:1, text-secondary on surface
  9.81:1, accent 11.95:1, error 7.39:1. No contrast fix required.
- Honesty sweep (automated in `tests/integrity.test.mjs`): no `href="#"`
  dead links, no fake "Operational", no copied mockup metrics, no raw card
  fields, demo QR/confirmation/health labels present, API mode explicit.
- 4.7 fixes: removed unused `ComingSoon` component, `Button` defaults to
  `type="button"`, root error boundary added, Admin audit session entries
  ordered before seeded preview entries.

## Contract gaps (backend phase must decide/implement)

From the OpenAPI draft handoff, still missing: email verification flow
endpoints, organization team invitations, organizer onboarding/verification,
promo-code management, media upload signing, event cancellation, AI
recommendations, push notifications. Frontend additionally assumes draft
contracts for: notification preferences, Studio draft persistence, venue
layout save-version, attendee export, Admin moderation/refund/audit/settings,
fee/tax rules (demo uses $0 so canonical totals reconcile), and auth session
mechanism (HttpOnly cookie/BFF + CSRF for web per architecture doc).

## Remaining limitations

- **Screenshots pending parent live-browser capture** (desktop/tablet/mobile;
  all 15 reference routes + mobile home/discovery/seat picker/checkout/
  ticket wallet). Responsive behaviour is CSS/code-audited only until then;
  breakpoints 360/390/768/1024/1440 not visually verified by this agent.
- Demo holds/orders/decisions exist only in one browser's localStorage;
  booking/account/Studio/Admin pages are client-rendered with loading shells.
- Seat buttons are 36px (160-seat density) vs 44px elsewhere; the accessible
  list view provides the 44px alternative.
- The 12 WebP images are in the Vercel deployment but not in the GitHub repo
  (binary snapshot limit); a git-only deploy would miss images until a
  binary-capable upload route or Cloudinary is used.
- Event tiles are 512px — fine for cards, soft as large banners.
- Duplicate Discover/Events nav was resolved in 4.2 (Discover → home).
- Primary-button contrast passes AA at 4.51:1 with little headroom; any
  future token lightening must re-check.

## Next phase (not started, needs owner approval)

Backend modular monolith (FastAPI + PostgreSQL per architecture package):
schema executed only in a disposable test DB first, acceptance tests
(50-client same-seat race, webhook replay, GA capacity, Redis outage,
layout-edit-after-sale), sandbox payments only after booking invariants
pass, then native mobile on the same API contract.
