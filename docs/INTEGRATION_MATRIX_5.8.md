# VENTORA 5.8 — Frontend ↔ Backend Integration Matrix

Status key: **API** = wired to the real FastAPI backend in API mode;
**Demo** = explicit labelled simulation in demo mode (separate adapter,
never a silent fallback); **Gap** = not implemented / unverified.

Mode switch: `NEXT_PUBLIC_VENTORA_MODE=api|demo` (default demo).
Browser calls go same-origin through the Next.js BFF proxy
`src/app/api/ventora/[...path]/route.ts` → `${VENTORA_API_URL}/api/v1/*`
(default `http://localhost:8000`), forwarding session/CSRF cookies,
`X-CSRF-Token`, `Idempotency-Key`, binary bodies (QR/PDF/CSV) and all
`Set-Cookie` headers. Backend unreachable → explicit `502 API_UNAVAILABLE`;
the UI never substitutes demo data in API mode.
Server components call `VENTORA_API_URL` directly.
Inventory WebSocket: `NEXT_PUBLIC_VENTORA_WS_URL` (default
`ws://localhost:8000`) + `/api/v1/ws/occurrences/{id}/inventory`;
any message triggers a REST snapshot refetch (server stays authoritative).

## Route → endpoint matrix

| Frontend route / area | API-mode endpoint(s) | Status | Gaps / notes |
|---|---|---|---|
| `/` homepage, `/events`, search/filters | `GET /events`, `GET /categories`, `GET /venues`, `GET /recommendations` | API | Seeded fictional catalog, labelled test mode. Filters/sort run client-side over the fetched page (limit 100); cursor pagination not yet wired in UI. |
| `/events/[slug]` | `GET /events/{slug}`, `GET /recommendations?event_slug=`, favorites `PUT/DELETE /favorites/{id}` | API | Recommendations are deterministic rules-based, labelled not AI. |
| `/venues`, `/venues/[slug]` | `GET /venues`, `GET /venues/{slug}` | API | Venue images fall back to local demo imagery when `media_url` is null. |
| `/organizers/[slug]` | `GET /organizations/{slug}/profile` | API | |
| `/become-an-organizer` | `POST /organizations` (PENDING, admin activates) | API | No self-serve activation; honest pending copy. |
| `/sign-in`, `/register`, `/forgot-password`, `/reset-password`, verify | `POST /auth/sign-in` (WEB cookie+CSRF), `/auth/register`, `/auth/verify-email`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/sign-out`, `GET /users/me` | API | Verification/reset tokens delivered via **local mail capture only** (opt-in `VENTORA_MAIL_CAPTURE_FILE` JSON-lines file in local/test/demo so dev flows can complete) — genuine email unverified. Password minimum 12 chars both sides. |
| `/booking/occurrences/[id]/seats` | `GET /occurrences/{id}/inventory`, WS inventory, `POST /holds`, `GET /holds/{id}`, `POST /holds/{id}/release` | API | Server hold + server timer; hold id kept in localStorage to resume after refresh (no list-holds endpoint). |
| `/booking/holds/[id]/checkout` | `POST /orders`, `POST /orders/{id}/checkout` | API | **Test-double hosted checkout only** (`.invalid` URL, labelled test mode). Browser return never marks paid; status polled via `GET /orders/{id}`. Genuine payment provider unverified. |
| `/booking/orders/[id]/confirmation` | `GET /orders/{id}` | API | Shows real order state incl. PAYMENT_PENDING; no email-sent claim. |
| `/account`, `/account/bookings`, booking detail | `GET /orders`, `GET /orders/{id}`, `GET /refund-requests`, `POST /orders/{id}/refund-requests` | API | |
| `/account/tickets` | `GET /tickets`, `GET /tickets/{id}/qr.png`, `GET /tickets/{id}/pdf` | API | Real signed-credential QR/PDF, labelled TEST/SANDBOX. Demo mode keeps placeholder QR labelled not valid for entry. |
| `/account/saved` + save hearts | `GET /favorites`, `PUT/DELETE /favorites/{event_id}` | API | Optimistic toggle with revert; signed-out → sign-in. |
| `/account/profile` | `GET/PATCH /users/me` | API | |
| `/account/notifications` | `GET /notifications`, `POST /notifications/{id}/read`, `GET/PUT /notifications/preferences` | API | In-app only; push adapter is local capture (queued ≠ sent). |
| `/studio` overview, `/studio/analytics` | `GET /organizations/{id}/dashboard`, `GET /organizations/{id}/reports/sales` | API | Per-currency buckets, never summed across currencies; UI shows one bucket (USD preferred). Conversion rate unavailable (no page-view data), shown as such. |
| `/studio/events`, event detail | `GET /organizations/{id}/events`, `GET /studio/events/{id}`, `POST /studio/events/{id}/actions/{submit\|publish\|cancel\|archive}` | API | |
| `/studio/events/new`, edit (wizard) | `POST /organizations/{id}/events`, `POST /studio/events/{id}/occurrences`, `POST /occurrences/{id}/ticket-types`, `PUT /occurrences/{id}/inventory-mapping`, `GET /organizations/{id}/venues`, `GET /venues/{id}/layouts` | API | Editing an existing event creates a new server draft (no in-place edit wiring yet). Reserved-seat mapping by section-name match, else first reserved type. Poster upload not wired. |
| `/studio/venues`, venue designer | `GET/POST /organizations/{id}/venues`, `POST /venues/{id}/layouts`, `POST /layouts/{id}/publish`, `GET /venues/{id}/layouts` | API | Published layouts immutable (server-enforced). |
| `/studio/occurrences/[id]/attendees` | `GET /organizations/{id}/attendees`, `GET /organizations/{id}/attendees.csv` | API | CSV formula-injection safe. Web camera scanner **not implemented**; check-in is API/mobile (`POST /check-ins`). |
| `/studio/settings` | `GET /organizations/{id}/members`, `POST /organizations/{id}/invitations`, `PATCH /organizations/{id}` | API | Invitation delivery `queued_local` (local capture), labelled. |
| `/admin` overview + health | `GET /admin/overview` (incl. actual health checks) | API | Payment/mail/push shown unverified; outbox counts real. Demo mode keeps "Unknown — not checked". |
| `/admin/events` moderation | `GET /admin/moderation?state=…`, `POST /admin/moderation/{id}/decision` (approve/reject/unpublish + reason) | API | |
| `/admin/organizers`, `/admin/users` | `GET /admin/organizations`, `POST /admin/organizations/{id}/status`, `GET /admin/users`, `POST /admin/users/{id}/status` | API | Reason required for suspend; sessions revoked; no impersonation endpoint exists. |
| `/admin/transactions` | `GET /admin/transactions` | API | Provider refs redacted; test-mode labelled. |
| `/admin/refunds` | `GET /admin/refunds`, `POST /admin/refunds/{id}/approve\|reject` | API | Refund execution is test-double only. |
| `/admin/audit` | `GET /admin/audit` | API | Metadata redacted server-side. |
| `/admin/settings` | health/config from `GET /admin/overview` | API (read-only) | No write path; honest read-only copy. |

## Contract alignment (versioned changes)

- Generated OpenAPI is the source of truth: `docs/openapi.json`
  (88 paths / 99 operations) and `src/services/api-types.ts`, regenerated by
  `services/api/scripts/dump_openapi.py`. Frontend service contracts
  (`src/services/contracts.ts`) map wire shapes in
  `src/services/api-adapter.ts`; demo adapters implement the same contracts
  as labelled simulations.
- 5.7 additions: reporting/dashboard/attendees(+CSV)/recommendations,
  admin overview/health/moderation/organizations/users/transactions/audit/
  outbox, notifications + preferences, outbox status/dead-letter,
  `users.city`, additive fields on snapshot/hold/order/ticket payloads,
  `GET /orders`, `GET /refund-requests`.
- 5.8 additions: `PATCH /organizations/{id}` (owner-only rename, audited);
  admin health includes `hold_minutes`/`max_tickets_per_hold`; moderation
  queue rows include `organization_id`, `cover_url`, `policy_text`;
  frontend password validation aligned to backend minimum 12 characters;
  CSRF double-submit header is sent on authenticated reads too (backend
  `require_csrf` guards them).
- Wire-shape facts the adapter depends on (verified against backend code):
  category `name`; event `state`; occurrence `layout_id` +
  `min_price_minor`; hold `state` + nested `quote`; order nested `quote`;
  snapshot `ga` array; sign-in returns `{user}`; sales-report `currencies`
  is a per-currency dict; moderation decisions are lowercase
  `approve|reject|unpublish`; attendees/tickets expose a `label`
  ("Standard · Row C Seat 5") parsed for ticket type/seat.

## Verification evidence

- Backend: full pytest suite incl. `tests/test_e2e_integration.py` —
  seed → register/verify (local capture) → organizer org → admin activate →
  venue/layout publish → event/occurrence/ticket types/mapping → submit →
  admin approve → publish → customer holds C5+C6 ($120.00) → order →
  test-double checkout → signed webhook (duplicate is a no-op) → 2 tickets
  + real QR/PDF bytes → reporting reconciles ($120 gross/net, 2 tickets) →
  staff invite/accept/assign → check-in ACCEPTED exactly once
  (idempotent replay, then ALREADY_USED) → audit/overview reflect journey,
  impersonation route 404/405.
- Frontend: unit tests, typecheck, lint, production build (demo default).
- Live BFF check (2026-12-30, local): backend on disposable PostgreSQL
  (migrated + seeded, 6 events) + Next.js production build in API mode on
  :3100. Verified with curl: homepage 200 with seeded "After Hours Live" +
  "Test mode — seeded catalog" label; `/events` 200; event detail 200 with
  venue + rules-based recommendations; BFF `/api/ventora/events` 200 and
  `/api/ventora/health` ok; register 201 via BFF → token from local capture
  file → verify 200 → sign-in 200 setting `ventora_session`+`ventora_csrf`
  cookies → `/users/me` 200; hold C5+C6 via BFF → ACTIVE, quote total
  12000 minor ($120). Catalog pages are `force-dynamic` so API-mode builds
  never prerender against the backend.

## Known gaps (honest)

- Genuine payment provider: **unverified** — isolated test double only,
  no real charges, refunds execute against the test double.
- Genuine email/push: **unverified** — local capture adapters;
  queued/captured is never presented as sent.
- Backend is **not deployed**; live site remains the demo frontend.
  API mode is local-dev only until a deployment decision + spend approval.
- No native mobile app, no web camera scanner, no AI recommendations
  (rules-based only), no conversion analytics, no poster/media upload UI,
  wizard edit creates a new draft, catalog UI pagination capped at 100.
- 12 WebP images still absent from GitHub (UTF-8 snapshot limitation);
  repo alone will not render homepage images if deployed from git.
