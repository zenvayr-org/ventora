# VENTORA Backend — Final Handoff (Prompt 5.9)

**Status: backend Phases 5.1–5.9 complete locally. NOT deployed, NOT
production-ready, NOT commercially launchable.** The live site
(ventora-ivory.vercel.app) remains the demo frontend. Payments run against an
isolated **test double**; email/push are **local capture only**. No genuine
payment provider, email, push, or cloud service has been verified, and no
claim of live payment eligibility is made. Native mobile, AI features,
deployment, and portfolio marketing are later phases requiring owner approval.

- Repository: `github.com/zenvayr-org/ventora` (public). Backend work is
  **local-only** at handoff time; last pushed frontend commit `b32fb71`,
  local backend HEAD before 5.9: `0392a97` (5.8). This 5.9 commit adds this
  handoff, a README status update, and two frontend lint-warning fixes.
- Layout: Next.js frontend at repo root (`src/`), FastAPI modular monolith in
  `services/api/` (modules: identity, organizations, catalog, venues,
  inventory, booking, payments, ticketing, checkin, reporting, moderation,
  notifications, intelligence), migrations in `services/api/migrations/`,
  generated contract in `docs/openapi.json` + `src/services/api-types.ts`,
  integration matrix in `docs/INTEGRATION_MATRIX_5.8.md`, brief in
  `docs/BACKEND_PROMPTS_5.1-5.9.md`.
- Environment used for 5.9 verification (2026-12-30): Linux VM, 4 vCPU
  visible / ~1.5 shared CPU, 8 GB RAM; Python 3.12.3, Node 24.22.1,
  disposable embedded PostgreSQL (pgserver), no Docker, no network services.

## Setup / run / test (exact commands)

```bash
# Frontend demo mode (default, no backend)
npm install && npm run dev                 # http://localhost:3000

# Backend (local PostgreSQL required; see services/api/README.md)
cd services/api
cp .env.example .env                       # set VENTORA_DATABASE_URL + secrets
.venv/bin/alembic upgrade head
.venv/bin/python -m app.seed               # fictional catalog, local/demo/test only
VENTORA_MAIL_CAPTURE_FILE=/tmp/ventora-mail-capture.jsonl \
  .venv/bin/uvicorn app.main:app --port 8000
.venv/bin/python -m app.worker             # optional outbox worker (local capture)

# Frontend API mode (same-origin BFF proxy /api/ventora/*)
NEXT_PUBLIC_VENTORA_MODE=api VENTORA_API_URL=http://localhost:8000 \
NEXT_PUBLIC_VENTORA_WS_URL=ws://localhost:8000 npm run dev

# Tests / checks
npm test && npm run typecheck && npm run lint && npm run build
cd services/api && .venv/bin/python -m pytest        # disposable embedded PG
cd services/api && .venv/bin/python scripts/dump_openapi.py   # regen contract
```

`.env.example` (in `services/api/`) contains placeholders only — no real
secrets. `.env` is gitignored. API-mode failures surface as explicit
`API_UNAVAILABLE`; there is never a silent demo fallback.

## Schema & contract

- 3 Alembic migrations: `9c7688a9e079` initial schema → `b55a00000001`
  payments/reviews/receipts/check-in attempts → `c57a00000002`
  reporting/notifications. Head creates **40 public tables** (incl.
  `alembic_version`).
- Relational reference: `services/api/README.md` (per-phase schema notes) and
  the architecture package schema draft (33 tables) that this implements and
  extends; models in `services/api/app/models.py`. Money is integer minor
  units + currency; times UTC + IANA timezone; occurrence owns
  date/venue/layout-version/currency/inventory; published layout versions are
  immutable; holds expire after 8 minutes (configurable).
- Generated OpenAPI 3.1: **88 paths, 99 operations, 39 schemas**
  (`docs/openapi.json`); shared TS operation types in
  `src/services/api-types.ts` (`API_OPERATION_COUNT = 99`). Regenerated in 5.9
  and diffed byte-identical — contract in sync. Contract additions vs the
  original draft are versioned in `docs/INTEGRATION_MATRIX_5.8.md` and
  `services/api/README.md`.

## 5.9 verification — observed evidence (2026-12-30, local)

| Check | Command / method | Observed result |
|---|---|---|
| Backend tests | `cd services/api && .venv/bin/python -m pytest -q` | **55/55 passed** (~27 s): foundation 7, identity 12, catalog 5, booking 8, payments 10, tickets 5, reporting 7, e2e 1 |
| Frontend tests | `npm test` | **41/41 passed** |
| Typecheck / lint | `npm run typecheck`, `npm run lint` | Clean; 2 pre-existing lint warnings fixed in 5.9 (router.push instead of `window.location.href`; removed unused eslint-disable) |
| Builds | `npm run build` (demo) and `NEXT_PUBLIC_VENTORA_MODE=api … npm run build` | Both succeed |
| Clean-DB migration | Fresh embedded PG → `alembic upgrade head` | 40 tables, head `c57a00000002` |
| Downgrade / re-upgrade | `alembic downgrade base` → `upgrade head` | Base leaves only `alembic_version`; re-upgrade restores 40 tables at head. Also covered by `test_migration_from_scratch_and_downgrade` |
| Seed | `python -m app.seed` on migrated DB | 5 categories, 5 organizations, 6 venues, 6 events, 7 occurrences (fictional) |
| Secrets scan | `git ls-files` content scan for live-key/private-key/credentialed-URL patterns + full history (`git log --all -p`) | **No real secrets.** Only `.env.example` tracked (placeholders); hits were a redaction regex and a fictional test password. `.env` gitignored |
| Contract validation | Regenerate OpenAPI + api-types, diff | Byte-identical; 88 paths / 99 ops both sides |
| Dependency audit | `npm audit --offline`; `pip check`; pip-audit | npm: **0 vulnerabilities** (offline cache only — not a live advisory check). `pip check`: no broken requirements; all Python deps pinned in `requirements.txt`. **pip-audit not installed and no network install attempted — Python CVE audit NOT performed** |
| E2E journey | `tests/test_e2e_integration.py` (in suite) | Seed → register/verify (local capture) → org → admin activate → venue/layout publish → event/occurrence/types/mapping → submit → approve → publish → hold C5+C6 ($120) → order → test-double checkout → signed webhook (duplicate no-op) → 2 tickets + real QR/PDF → report reconciles $120/2 tickets → staff check-in exactly once (replay, then ALREADY_USED) |

### Concurrency (real PostgreSQL, threaded)

- Same seat: 8 simultaneous holds → exactly 1 wins, 7 `SEAT_UNAVAILABLE`,
  1 HELD row. (Acceptance plan says 50 clients; tested at 8 threads on this
  VM — mechanism is row-lock based, but 50-client scale is **not** evidenced.)
- GA capacity: 10 concurrent holds vs capacity 5 → exactly 5 succeed,
  held+sold ≤ capacity.
- Promo limit race: 6 concurrent, max 1 redemption → exactly 1.
- Idempotency race: 4 concurrent same user+key+request → 1 hold, same id.
- Check-in race: 8 concurrent scans → 1 `ACCEPTED`, 7 `ALREADY_USED`,
  1 check-in row.
- Multi-seat conflict: all-or-nothing, no partial hold.
- Expiry vs re-reserve, late payment after release (never steals inventory,
  goes to review/refund path), webhook replay/ordering, duplicate successful
  payment → review, amount/currency/signature mismatch rejected, provider
  timeout → durable attempt + review (no fake success), refund replay /
  over-refund blocked / partial refund / used-ticket block: all covered by
  named tests in `test_booking.py` / `test_payments.py` / `test_tickets.py`.

### Security checks (tests, not certification)

- Authorization/ID swapping: other user's hold/ticket reads return 404;
  cross-organization Studio writes denied; attendee CSV org-scoped and
  formula-injection safe; staff access event-scoped (`WRONG_EVENT`,
  `REVOKED` outcomes without PII); admin boundary + audited moderation;
  no impersonation endpoint (404/405).
- Sessions: sign-out revokes; password reset revokes sessions; native
  refresh-token rotation with replay revoking the token family; verify
  tokens single-use + expiring; enumeration-safe generic auth responses.
- CSRF: required for cookie mutations (tested); trusted-origins config;
  secure-cookie flag configurable (must be `true` behind HTTPS in any real
  deployment).
- Rate limiting: implemented and tested (`test_rate_limit`).
- Redaction: structured logs redact secret-shaped values
  (`app/core/logging.py`); ticket credentials are signed, carry no PII,
  support key rotation (`kid`); emails masked in admin views; provider
  references redacted.
- This is a test report, **not a security certification**. No external
  penetration test, SAST/DAST, or Python CVE audit has been performed.

### Reliability

- Outbox: retry with backoff, dead-letter after max attempts, idempotent
  notification creation — tested. Queued/captured is never shown as sent.
- Redis outage: tested degradation — booking path never blocks on Redis;
  PostgreSQL remains authoritative; realtime falls back to REST resync
  (snapshot/delta/version test).
- Worker crash-after-transaction specifically: **not** separately
  fault-injected; covered indirectly by outbox retry/idempotency tests.
- Backup/restore: **not verified** — `pg_dump` is unavailable in this
  environment. Strategy for deployment: managed PostgreSQL automated
  backups + PITR, restore drill in staging before launch, Alembic
  downgrade only as a last resort (data-loss risk; prefer forward-fix
  migrations). Monitoring/alerting not implemented.

### Performance (actual, local, no guarantee)

Workload: seeded catalog (6 events), `GET /api/v1/events` (9,270-byte
response), real uvicorn on localhost + embedded PostgreSQL, this shared-CPU
VM. Proposed target was p95 < 500 ms at 50 concurrent users.

- Sequential (n=30): p50 ≈ 19–21 ms, **p95 ≈ 26–33 ms**.
- 50 concurrent clients × 4 requests (n=200, all HTTP 200, ~24–28 req/s):
  p50 ≈ 1,110–1,330 ms, **p95 ≈ 1,770–2,015 ms** across runs — **target NOT
  met in this environment**, with 1 worker and also with 4 workers
  (p95 ≈ 1,926 ms); enlarging the DB pool did not help (tested, reverted).
  Bottleneck is CPU contention on the shared VM (~1.5 CPU), not DB locking
  (read-only path) — but that diagnosis is inferred, not profiled.
- Realtime inventory latency (<2 s proposed): functional WS
  snapshot/delta/resync tested; latency **not separately measured**.
- Required before any launch claim: re-benchmark on sized staging hardware
  with production-like data volume, connection pooling, and caching
  decisions. Do not load-test production services without approval.

## Functional coverage matrix (summary)

| Area | State |
|---|---|
| Auth (web cookie+CSRF, native refresh), orgs/invites/roles, staff, admin | Implemented + tested locally |
| Catalog, venues, immutable layouts, event lifecycle, moderation | Implemented + tested |
| Holds (reserved + GA), promo, orders, realtime inventory | Implemented + tested incl. concurrency |
| Payments, webhooks, refunds, reconciliation | **Test double only**; logic tested, provider unverified |
| Signed ticket credentials, QR/PDF, exactly-once check-in | Implemented + tested (labelled TEST/SANDBOX) |
| Reporting, attendees CSV, audit, outbox, notifications, recommendations | Implemented + tested; recommendations rules-based, labelled not AI; mail/push local capture |
| Frontend API mode via BFF proxy | Implemented; demo mode remains the deployed site |
| Native mobile, web camera scanner, AI, media upload UI, conversion analytics | **Not implemented** |
| Deployment, backups, monitoring, genuine email/push/payment | **Not done / unverified** |

Full route→endpoint matrix and gaps: `docs/INTEGRATION_MATRIX_5.8.md`.

## Sandbox vs test double (honesty)

There is **no provider sandbox** in use. The payment adapter is an isolated
in-repo test double with signed webhook simulation; checkout URLs are
`.invalid`; refunds execute against the double. Email/push adapters capture
locally. Results above prove internal logic (state machines, idempotency,
concurrency, reconciliation) — they prove nothing about any real provider's
behaviour, fees, eligibility, or compliance.

## Known limitations

- Backend not deployed; API mode is local-dev only. Live site = demo frontend.
- 12 WebP images absent from GitHub (UTF-8 snapshot limit); repo alone won't
  render homepage images if deployed from git.
- Catalog UI fetches limit 100, filters client-side; cursor pagination exists
  in API but is not wired in UI. Wizard edit creates a new draft; poster
  upload not wired; reserved-seat mapping by section-name match.
- Concurrency evidenced at 8–10 threads, not 50; catalog p95 target not met
  on this VM; realtime latency unmeasured; backup/restore unverified;
  Python CVE audit not performed; no pen test.
- Demo-mode state remains per-browser localStorage with honest demo labels.

## Deployment prerequisites (future phase, owner approval + spend decision)

1. Managed PostgreSQL (backups/PITR + restore drill), Redis, object storage
   for media, secrets management, HTTPS + `VENTORA_COOKIE_SECURE=true`,
   trusted origins for the real domain.
2. Genuine payment provider selection, sandbox verification, webhook
   endpoint hardening, refund/chargeback runbooks, tax/fee rules.
3. Genuine email (and push if needed) provider + deliverability setup.
4. Sized staging benchmark (catalog p95, hold contention at 50+ clients,
   realtime latency), load-test approval, monitoring/alerting, log
   retention, incident runbook.
5. Security review (dependency CVE audit online, pen test), privacy/terms,
   admin provisioning procedure (deliberately no public admin-creation
   endpoint).
6. Images into GitHub or Cloudinary; Vercel git-linking decision.

## Mobile API readiness

The API is mobile-ready in shape: versioned `/api/v1`, OpenAPI contract,
native refresh-token auth with rotation/replay revocation, cursor
pagination, idempotency keys, signed ticket credentials + check-in endpoint
for staff scanning. Not ready in fact: no native app, no push provider, no
app-store/compliance work, and the backend is undeployed — mobile is a later
phase.

**Stop point:** backend + web integration handoff complete. Next phases
(deployment, genuine providers, native mobile, AI, marketing) require
explicit owner approval.
