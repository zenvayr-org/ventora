# VENTORA API — modular monolith (Phase 5)

FastAPI + SQLAlchemy 2 + Alembic + PostgreSQL. Frontend stays at repo root
for now; the monorepo move to `apps/web` is deferred until backend integration
(5.8) to avoid churn — `services/api/` is added alongside, per architecture.

## Local setup (no Docker required on this VM)
```bash
cd services/api
python3 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
cp .env.example .env   # point VENTORA_DATABASE_URL at your local Postgres
.venv/bin/alembic upgrade head
.venv/bin/python -m app.seed        # local/demo/test only; fictional catalog
.venv/bin/uvicorn app.main:app --reload --port 8000
# http://localhost:8000/api/v1/health  /api/v1/readiness  /api/v1/docs
.venv/bin/python -m pytest          # disposable embedded Postgres (pgserver)
```
Tests use the `pgserver` pip package (embedded PostgreSQL 16) so real
PostgreSQL constraints/concurrency are exercised without Docker/psql.
`docker-compose.yml` is provided for machines that have Docker; it was not
used or verified on the build VM (no Docker there). Redis is optional:
set `VENTORA_REDIS_URL` for a real Redis; tests use `fakeredis` where needed
and readiness honestly reports `redis:not_configured` when unset.
PostgreSQL is the only authoritative store; Redis never decides inventory.

## Schema
39 tables: the 33 drafted in `02_SCHEMA_DRAFT.sql` plus documented additions
`auth_tokens` (verification/reset digests) and `organization_invitations`,
session family/client columns for refresh rotation, order contact snapshot,
venue slug/capacity, and nullable `event_occurrences.layout_id` for GA
occurrences. Money is integer minor units; timestamps timestamptz/UTC.

## Identity (5.2)
- Argon2id password hashing; passwords never logged/stored in plaintext.
- Web: opaque session token in Secure (config) HttpOnly SameSite=Lax cookie;
  only its SHA-256 digest is stored. CSRF: double-submit `X-CSRF-Token`
  header matching a non-HttpOnly cookie, plus trusted-origin check when an
  Origin header is present. State-changing cookie requests require both.
- Native: short-lived JWT access token + rotating opaque refresh token;
  replay of a rotated/revoked refresh token revokes the whole family.
- Verification/reset/invite tokens: single-use, expiring, digest-only,
  delivered via transactional outbox to a local mail adapter that records
  `queued` — queued is never claimed as delivered. No real email is sent.
- Rate limiting is in-process (per-instance) for auth endpoints; a shared
  Redis limiter is required before any multi-instance deployment.
- Authorization is checked server-side per operation (ownership, org
  membership role, staff assignment, platform role). This is a local
  implementation, not a production security certification.

## Contract additions vs OpenAPI draft (documented, versioned here)
`POST /auth/verify-email`, `POST /auth/resend-verification`,
`POST /organizations` (onboarding, creates PENDING org + OWNER membership),
`GET /organizations/{id}`, `POST /organizations/{id}/invitations`,
`POST /organizations/invitations/accept`,
`POST /organizations/{id}/staff-assignments` (occurrence-scoped),
`GET /organizations/{id}/members`. Draft paths keep their shapes.

## Catalog & organizer management (5.3)
Public: `GET /categories`, `/events` (filter/sort/cursor), `/events/{slug}`,
`/venues`, `/venues/{slug}`, `/organizations/{slug}/profile` — published/active
only, drafts never leak. Organizer (OWNER/MANAGER, org-scoped): venues,
layout drafts (geometry validated; published versions immutable), events with
lifecycle DRAFT→PENDING_REVIEW→APPROVED→PUBLISHED (admin approve/reject with
reason + moderation record), occurrences, ticket types, seat→type inventory
mapping (every seat exactly once), promo codes, favorites. Media: local
adapter `POST /media/upload` (raw image bytes, magic-byte + size validation,
content-hash name under `VENTORA_MEDIA_DIR`); no external credential needed.

## Booking, holds, realtime inventory (5.4)
`GET /occurrences/{id}/inventory` (version + server_time snapshot),
`POST /holds` (server quote, `Idempotency-Key`), `GET /holds/{id}`,
`POST /holds/{id}/release`, `POST /orders` (one per hold, immutable quote).
One atomic transaction: occurrence lock first, deterministic row order,
expiry reconciliation inside the lock, all-or-nothing, GA held+sold≤capacity.
Hold TTL `VENTORA_HOLD_MINUTES` (default 8), max tickets
`VENTORA_MAX_TICKETS_PER_HOLD` (default 8), fee/tax bps default 0.
Outbox rows commit with the transaction; Redis publish happens after commit
(`VENTORA_REDIS_URL`, fakeredis locally). WebSocket
`/api/v1/ws/occurrences/{id}/inventory`: snapshot on connect, versioned
deltas, `{"type":"resync"}` for gap/reconnect. Redis outage degrades
realtime only — PostgreSQL stays authoritative, never double-sells.
Concurrency is tested on real embedded PostgreSQL with independent
connections (same-seat, GA oversell, promo limit, idempotency race).
No payment or ticket issuance yet (5.5/5.6).

## Payments, webhooks, refunds (5.5)
**No genuine payment provider exists or is verified** — no sandbox/live
credentials were available. The only implementation is an isolated
test-double provider (`app/modules/payments/provider.py`): no network, no
charges, hosted-checkout URL on the reserved `.invalid` TLD, every response
labelled `test_mode`. Configuring any other provider, or running in
staging/production, returns `PAYMENT_PROVIDER_UNVERIFIED` instead of faking
success. Genuine provider integration remains unverified until authorized
sandbox credentials are supplied and the same contract is exercised there.
`POST /orders/{id}/checkout` (return-URL origin allowlist, one payable
attempt reused, durable attempt + provider idempotency key before the
provider call, bounded payment grace on the hold), `GET /orders/{id}`,
`GET /orders/{id}/receipt` (immutable). Zero-total orders fulfil server-side
under the explicit `VENTORA_FREE_ORDERS_ENABLED` policy — no fake charge.
`POST /payments/webhooks/{provider}` verifies an HMAC signature over the
exact raw body, persists the unique provider event before processing, and
re-validates amount/currency/order independently; duplicate and out-of-order
callbacks are safe. Fulfillment runs in the occurrence-lock transaction
(held inventory verified, hold consumed, held→sold, distinct tickets,
receipt, outbox). Late payment after release/reallocation never steals
inventory or issues tickets: order → `REFUND_PENDING`, manual review queue
(`GET /admin/payment-reviews`) plus a refund request. Duplicate successful
payments and amount/currency mismatches also go to review.
Refunds: `POST /orders/{id}/refund-requests` (idempotent, over-refund
impossible, used tickets excluded, tickets check-in-blocked while pending),
admin approve/reject (`/admin/refunds`), provider refund confirmed only via
signed webhook — then tickets are revoked and inventory released (documented
policy). `POST /admin/payments/reconcile` replays stuck attempt/refund
outcomes from the provider through the webhook path.

## Digital tickets & staff check-in (5.6)
Tickets are issued only inside the 5.5 fulfillment transaction, unique
`(order_item_id, ordinal)`, quantity matching the order. Credential is
signed/versioned with no PII (`v1.<kid>.<ticket_id>.<version>.<hmac>`);
signing keys come from `VENTORA_TICKET_SIGNING_KEYS` (`kid:secret,...`) so
key rotation = add kid, switch `VENTORA_TICKET_SIGNING_CURRENT_KID`, retire
the old kid later; per-ticket rotation (`POST /tickets/{id}/credential/rotate`)
bumps the version and invalidates old copies. Own-only `GET /tickets`,
`/tickets/{id}`, `/tickets/{id}/credential`, `/tickets/{id}/qr.png` (real QR
via segno, decode-verified in tests with zxing-cpp) and `/tickets/{id}/pdf`
(hand-built PDF labelled TEST/SANDBOX, QR as vector rectangles) — credential
responses are `Cache-Control: no-store`, raw credentials never in logs/URLs.
`POST /check-ins` requires a staff assignment for that occurrence (or
platform admin), locks the ticket row, and writes a unique accepted record:
exactly-once under concurrent scans. Outcomes: `ACCEPTED`, `ALREADY_USED`,
`WRONG_EVENT`, `INVALID`, `REVOKED` (incl. refund-pending block),
`NOT_YET_VALID` (window opens `VENTORA_CHECKIN_EARLY_MINUTES` before start).
Same `Idempotency-Key` replays the same outcome. Staff/attendee APIs:
`GET /staff/occurrences`, `GET /occurrences/{id}/attendees` (minimal fields,
no email/credential), `GET /occurrences/{id}/check-ins`. Offline scanning is
not authorized in this release; native camera app is a later phase.

## Reporting, notifications, moderation (5.7)
Organizer (org-scoped, cross-org denied): `GET /organizations/{id}/dashboard`,
`GET /organizations/{id}/reports/sales?from&to&event_id&occurrence_id&currency`,
`GET /organizations/{id}/attendees` (search/filter/pagination) and
`.../attendees.csv` (minimal fields, formula-injection-safe, no credentials).
Money is grouped **per currency and never summed across currencies**;
gross = paid order totals, refunded = SUCCEEDED refunds, net = gross −
refunded; units/attendance/inventory derive from the same records.
Unknown metrics (conversion rate — no page-view data) are `null` +
`unavailable`, never invented. `GET /recommendations?event_slug=` is
deterministic rules (same category/organizer, upcoming), labelled
`basis: rules_based, ai: false` — not AI.
Admin: `GET /admin/overview`, `/admin/health` (actual DB/Redis/outbox
checks; provider/mail/push explicitly unverified), `/admin/moderation`
queue + `POST /admin/moderation/{id}/decision` (approve/reject/unpublish,
reason required for reject/unpublish), `/admin/organizations` + status,
`/admin/users` (masked emails) + status (sessions revoked on suspend;
platform admins cannot be suspended here), `/admin/transactions`
(redacted provider refs), `/admin/audit` (redacted metadata),
`/admin/outbox` + retry/process. PLATFORM_ADMIN writes; SUPPORT is
read-only. **No impersonation endpoint exists.**
Outbox worker: `python -m app.worker [--once]` — due PENDING rows deliver
via local mail/push capture adapters (`captured_local`, never "sent"; no
real email/push provider is configured or verified) or in-app notification
records (idempotent per outbox row). Failures back off exponentially
(`VENTORA_OUTBOX_BACKOFF_BASE_SECONDS`) and dead-letter after
`VENTORA_OUTBOX_MAX_ATTEMPTS` for admin review/retry; each row commits
independently so delivery failure never undoes a paid order. User
notifications: `GET /notifications`, `POST /notifications/{id}/read`,
`GET|PUT /notifications/preferences`. Migration `c57a00000002` adds
`outbox.status`, `notification_preferences`, `users.city` (39 tables).
Additive contract fields for 5.8: occurrence `available_quantity`,
inventory snapshot `occurrence`/`event`, hold item `label`, order
contact/created/paid fields, ticket `event_slug`/`venue_city`/`cover_url`,
`GET /orders`, `GET /refund-requests` (own only).

## Integration (5.8)
- Frontend API mode talks to this backend through the Next.js BFF proxy
  (`/api/ventora/*` -> `VENTORA_API_URL/api/v1/*`); see root README for
  run instructions and `docs/INTEGRATION_MATRIX_5.8.md` for the
  route-to-endpoint matrix, contract changes and gaps.
- Generated OpenAPI: `docs/openapi.json` + `src/services/api-types.ts`
  via `.venv/bin/python scripts/dump_openapi.py` (88 paths, 99 operations).
- End-to-end evidence: `tests/test_e2e_integration.py` (seed -> register/
  verify via local capture -> organizer publish via admin approval ->
  C5+C6 $120 hold -> test-double checkout -> signed webhook -> tickets ->
  staff check-in exactly once). Genuine payment provider and genuine
  email/push remain unverified; test double + local capture only.
- Outbox worker: `.venv/bin/python -m app.worker [--once]`.
