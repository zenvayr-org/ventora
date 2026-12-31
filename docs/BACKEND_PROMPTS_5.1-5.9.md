# VENTORA — Complete Backend Development Prompts
ZENVAYR | Phase 5 | v1.0 | 30 December 2026

## Agent usage
Use alongside VENTORA_UI_UX_Design_Package.zip, VENTORA_Architecture_Package.zip, VENTORA_Complete_Web_Frontend_Prompts.md and the completed frontend repository. Execute milestones 5.1–5.9 in order after the owner authorizes backend implementation. Continue through ordinary milestones without stopping for routine approvals, but stop on destructive operations, unresolved security/data integrity concerns, missing credentials or paid/cloud resources requiring approval. Complete unaffected work and report blockers. Do not treat the existence of frontend prompts as proof that frontend is completed.

# MASTER PROMPT — Backend and web integration
You are the lead backend engineer for VENTORA, ZENVAYR's original web-and-mobile event ticketing product. Inspect the existing repository, actual frontend routes and service adapters, architecture package, database draft, OpenAPI draft, PRD and acceptance plan before coding. Keep the approved modular monolith. Preserve the approved frontend appearance, routes and interactions. Do not replace the existing UI with a template. Resolve contract disagreements by a documented versioned change and update shared types on both sides.

## Stack and boundaries
FastAPI, Python, SQLAlchemy, Alembic, PostgreSQL, Redis, WebSockets, optional Celery worker when needed, environment-driven configuration and Docker for local development. PostgreSQL is the only authoritative inventory, order and ticket store. A single application codebase with clearly separated modules and a worker process if needed. No microservices, direct client-to-database connections, or client-defined order amounts.

Implement and test initially with an isolated disposable PostgreSQL environment. Neon and AWS are deployment candidates, not permissions to create resources. No production data, real payment charges, paid accounts, cloud provisioning or secret collection. Use provider sandbox when a verified test credential is explicitly available; otherwise implement the adapter and isolated test double, document that genuine provider integration remains unverified. Use authorized local assets and a local/test media adapter if an external media credential is unavailable. Do not silently substitute fake success in normal API mode.

## Engineering standards
- Domain modules have routers, schemas, services, repository/entity mappings, tests, and explicit transaction boundaries. Share infrastructure primitives, not mutable hidden globals.
- Generate reviewed Alembic migrations from actual SQLAlchemy models; compare with SQL draft and fix constraints in disposable DB. Never apply migration against existing persistent DB without identified authorization. Include downgrade/recovery strategy and backup considerations.
- All API models derive errors, IDs, times, money, pagination and status enums consistently. UUIDs, UTC timestamps with event IANA display timezone, integer minor currency units, one configured currency per occurrence. Avoid floating point money.
- Authenticated endpoints verify server-side identity, role, resource ownership and organization/event scope. UI route guards are not security. No privileged actions from untrusted client role fields.
- Log redacted request IDs and operational errors; never log access/refresh/reset tokens, passwords, raw card data, QR credentials, webhook secrets or unnecessary PII.
- Keep safe environment defaults, .env.example without keys, dependency lock/configuration, typed API clients, tests and documentation. No claims of production-ready performance or security without observed verification.
- Preserve versioned contracts and actual domain data. The 59-operation OpenAPI draft covers major paths but has gaps (email verification, organizer onboarding/invites, promo management, upload signing, event cancellation, push and AI). Document and implement required additions responsibly; do not invent hidden endpoints or break frontend types.
- Provide one coherent local demo seed with clearly fictional events and original assets. Never use screenshots' inconsistent illustrative values or hardcoded metrics as actual live data. Demonstrate actual DB persistence and actual queries.
- AI forecasting/recommendations and native app development are later phases. Ordinary catalog, booking and operation must work without any external AI provider. No unsupported AI claims.

---

# PROMPT 5.1 — Backend foundation and relational data
1. Inspect repository and create/adapt services/api with modular domain packages, typed configuration, FastAPI application, health/readiness, structured redacted logging, shared error envelope, request IDs, JSON schema and OpenAPI generation. Use /api/v1; ensure docs distinguish development from production.
2. Implement database session lifecycle with explicit commit/rollback. Configure local dedicated PostgreSQL and Redis via environment; use Docker Compose or an existing authorized local environment. Use separate test database, do not reuse production database.
3. Implement SQLAlchemy entities and Alembic migrations for drafted schema: users/sessions/roles, organizations/memberships, venue/layout versions/sections/seats, events and occurrences, staff assignments, ticket types, event inventory, holds/items, orders/items, payment attempts/events, tickets/check-ins, refunds, promo codes/redemptions, favorites, notifications, audit, idempotency/outbox.
4. Verify keys, indexes, uniqueness, foreign-key scope, state and financial constraints, and GA capacity invariants. Review draft gaps: contact snapshots, reset/verification token storage, invitation and permission model, payment attempt/refund provider state, audit/retention and migration details. Document additions.
5. Add deterministic fictional seed script permitted only in local/demo environments; include catalog and venue geometry, not fake existing confirmed payments. Do not seed actual secrets or known unsafe admin credentials. Generate test entities separately.
6. Establish transactional unit/integration fixtures. Run migrations in a disposable database from scratch; verify repeatability and rollback strategy; document results. Expose health/readiness with honest state.

Completion: local backend boots, schema migrated to disposable PostgreSQL, actual DB read/write sanity check, generated OpenAPI, environment instructions and test evidence. Continue to 5.2.

---

# PROMPT 5.2 — Identity, sessions, organizations and authorization
1. Implement customer registration, email verification, sign-in, sign-out, refresh, password reset, /users/me profile. Use reputable password hashing library and secure parameter choices, single-use expiring token digests, generic auth/reset responses, rate limits and status checks.
2. Design web session with Secure HttpOnly cookie or BFF session, appropriate SameSite, CSRF protection, explicit trusted origins and credential handling; allow local-only safe config with clearly documented behavior. Native access token/rotating refresh path uses short-lived bearer and secure native storage later. No real token in any URL or browser localStorage; revoke refresh on logout/password reset/replay as appropriate.
3. Model customers, organization owners, managers, scoped event staff, platform admin/support. Explicit memberships and staff assignments, least privilege and action-specific policies. Support scoped organizer onboarding and team invitations under review.
4. Authorization service checks resource ownership for every protected operation, not just roles. Prevent horizontal access, self-elevation, invite misuse, unauthorized org changes and suspended accounts. Admin/support actions require explicit permission and audit.
5. Email verification/reset/invite notifications use durable outbox; test/local mail adapter only unless approved provider configured. Do not claim email delivered when merely queued.
6. Add tests for incorrect/expired/replayed credentials, CSRF, reset enumeration, sign-out, session revocation, cross-user and cross-org access, admin and staff role boundaries. Ensure frontend handles real session response and error states later.

Completion: secure authenticated local workflow with real database identity, tested scope controls, documented permission matrix. Continue to 5.3.

---

# PROMPT 5.3 — Catalog, events, venue layouts and organizer management
1. Implement public categories, published event listing/details, venues, organization profiles, query/filter/sort/pagination, date/currency-aware price display and visible sale/availability status. Never leak unpublished drafts, cancelled events or private organizer fields.
2. Implement organizer organization-scoped event CRUD and lifecycle: DRAFT → PENDING_REVIEW → APPROVED → PUBLISHED, rejection, cancellation/archive according to reviewed policy. Validate occurrence date/time, venue timezone, sales windows, ticket limits and permissions. Enforce publication review and complete valid inventory.
3. Implement venue/layout management with draft/published versions, sections, stable seat IDs, row labels, seat geometry, accessibility metadata and preview. Prevent modification of published in-use layout or sold inventory; validate duplicate labels/overlapping positions and cross-layout/venue misuse.
4. Occurrence-level inventory: configure ticket types for reserved and GA; map each reserved seat to exactly one type for occurrence; ensure capacity and scopes. Use server-owned currency/price and inventory snapshot.
5. Implement image upload signing/validation only when authorized media configuration exists; otherwise local isolated storage with size, MIME and access validation. Reject arbitrary external attachment URLs and protect against unsafe uploads. Reuse authorized original event photos.
6. Implement favorites, organizer onboarding, team and promo configuration where contract finalized. Promo validation uses server rules with bounded usage and correct currency/time.
7. Test event visibility, lifecycle/role authorization, filter correctness including multi-occurrence and currency, layout constraints, published immutability, inventory configuration, media validation and pagination.
8. Keep published event data source in PostgreSQL. Update API contract and UI adapters for newly approved supporting routes.

Completion: organizers can create validated authorized event/venue/occurrence, admin can approve according to policy, resulting published catalog persists and is discoverable through actual API. Continue to 5.4.

---

# PROMPT 5.4 — Transactional booking, holds and real-time inventory
This is the highest-priority correctness milestone. Follow the architecture algorithm and use actual PostgreSQL concurrency tests, not only SQLite or mock repositories.

1. Implement /occurrences/{occurrence_id}/inventory snapshot with monotonic version, server_time, concrete seat states, ticket type/GA available quantities. Never disclose another buyer's identity or hold details.
2. POST /holds accepts occurrence and seat IDs or GA quantity, optional promo; validate input, ownership, sale state/windows, max tickets, currency and prices. Server computes quote, never trusts client amounts.
3. One atomic DB transaction acquires occurrence lock (initial correctness-first approach), then inventory/type rows in deterministic order; reconcile expiries; verify all requested inventory, promo usage and count limits. Insert hold/items and update states/counters atomically. On conflict roll back everything, returning stable error with conflict info. Maintain GA held+sold <=capacity.
4. Eight-minute proposed default configurable on server. Use authoritative server expiry and optional bounded payment grace. Release/expiry idempotently updates only inventory still owned by that hold, increments inventory version and writes transactional outbox. Worker sweep and live requests use same lock ordering. Retry deadlocks safely with bounded retries; record failures.
5. /holds/{id} own read, release, /orders create/reuse one order per hold using immutable server quote; transactional idempotency key with request hash and actor/scope. Repeated key/same request returns original safe outcome; different request conflicts. No sensitive replay token stored unencrypted.
6. Implement outbox + Redis publish/subscribe and WebSocket /api/v1/ws/occurrences/{occurrence_id}/inventory with scoped snapshots/deltas after commit, version and server time, reconnect/gap handling. Redis outage cannot cause double sale; degrade realtime, re-fetch REST. Private status streams must not leak hold/order data.
7. Tests using simultaneous independent DB connections: same seat contention, multi-seat atomic failure, GA oversell, expiry vs re-reservation, idempotency race, release replay, concurrent promo limit, stale socket events, Redis unavailable, transaction rollback. Measure results; don't claim scale unless measured.
8. No payment or ticket issuance until booking invariants pass.

Completion: real DB-backed hold/order engine, real local versioned realtime update or documented blocker, concurrency tests must pass before proceeding to 5.5.

---

# PROMPT 5.5 — Payment adapter, verified sandbox checkout and refunds
1. Maintain payment provider abstraction, hosted sandbox checkout only. Provider choice depends on verified test availability. No live credentials/charges. Do not collect or store card numbers. Server quote, currency, return URL allowlist and order ID.
2. Create/reuse durable payment attempt with unique provider idempotency key. Calls to provider outside DB locks; reconcile interrupted requests. Support pending, success, failure, unknown/review. Use one payable attempt policy and detect multiple successful payments; excess charges go to review/refund.
3. Verify signed webhook using exact raw body and provider configuration. Persist unique provider event ID before processing; validate actual payment/order/amount/currency independently; never rely on browser redirect. Duplicate and out-of-order callbacks safe.
4. In canonical occurrence transaction, verify still-owned inventory and valid hold/grace; atomically consume hold, mark order paid, move inventory held→sold, create distinct ticket rows and outbox. For zero-total allowed orders, define explicitly approved server-side free-order fulfillment with same invariants and no fake provider charge; otherwise reject unsupported free orders.
5. If late confirmed payment after release/reassignment, do not steal inventory or issue any ticket. Persist payment-review/refund-pending, reconcile, initiate authorized sandbox reversal/refund, record outcome and customer-visible status. No silent financial loss. Implement reconciliation job and manual review queue.
6. Refund request/admin decision flows verify order/ticket eligibility, paid amount, prior refunds, event policy, already-used tickets and role. Prevent over-refund and check-in/refund race under lock. During refund processing set affected tickets' check-in eligibility according to explicit policy; revoke upon confirmed refund; reconcile failures. Preserve immutable receipts.
7. Test sandbox or isolated provider-double workflows: success, failure, network timeout, replayed webhook, out-of-order webhook, wrong amount/currency/signature, paid-late after inventory reallocated, duplicate payment and refund replay. Test actual provider sandbox only when authorized credentials are available; otherwise clearly report unverified external integration.
8. Do not expose payment credentials or actual payment status without verified source.

Completion: provider adapter, webhook verification, durable payment ledger, sandbox-only/reconciled order state, refund logic and test evidence. Continue to 5.6 if critical tests pass.

---

# PROMPT 5.6 — Digital tickets and staff check-in
1. Tickets issued only inside paid/free-approved fulfillment transaction; unique (order_item_id,ordinal), quantity exactly matches order. Immutable ticket details and status. No screenshot QR or fake real credentials.
2. Implement own /tickets list/detail/PDF/credential with signed versioned high-entropy ticket credential, no PII; server-side protected signing keys and rotation plan. Restricted credential issuance, no-store response, revocation/version checks, minimal exposed data. Keep raw credentials out of logs and URLs.
3. Generate real QR for authorized **test** issued tickets and downloadable PDF labeled test/sandbox. Verify QR can be read by test scanner. No commercial pass claims.
4. POST /check-ins verifies authorized event staff assignment, signed credential, ticket current state, correct occurrence, check-in eligibility/time, refund hold policy and active event. Atomic ticket lock and unique accepted record. Return accepted, already used, wrong event, invalid, revoked, not-yet-valid with safe data; no identifying info on unauthorized requests.
5. Retry/replay semantics: same idempotency key returns same outcome if response lost; different later scan of used ticket returns ALREADY_USED. Use accepted DB record as authority. Offline scans cannot be authorized first release.
6. Test concurrent scans, wrong event/role, tampered credential, revoked/refunded ticket, session revocation, repeated fulfillment and credential rotation. Ticket endpoint honors customer ownership.
7. Support attendee management and staff mode API; native camera app deferred. Provide accessible web display and technically safe test scanning demo integration.

Completion: actual authorized test tickets, QR and PDF, server-side exactly-once accepted check-in in database; tests pass. Continue to 5.7.

---

# PROMPT 5.7 — Reporting, notifications, moderation and maintenance
1. Organizer dashboard and reports derive numbers from actual scoped occurrence/order/refund/check-in records. Correct date/time and currency filters; do not add across currencies without explicit conversion policy. Revenue, units/tickets, refunds, attendance and inventory reconcile with underlying records. Unknown metrics explicitly unavailable.
2. Attendee list/search/filter/pagination/CSV scoped to organizer and occurrence. Export minimal authorized fields; prevent CSV formula injection and credential leakage.
3. Admin moderation queue, event review reason, organizer/user management, transaction and refund monitoring and audit log. Permissions per action; status transitions and immutable historical data. Do not give platform admins unrestricted impersonation.
4. Implement transactional outbox/worker for booking notifications, event changes, email/push adapter, retry/backoff, dead-letter review and reconciliation. No email/push sent without authorized environment/provider; local preview records actual queue/delivery states. Failures must not undo paid order.
5. Audit actions with actor, scope, purpose and redacted metadata; no secret/PII dump. Health and readiness from actual checks only; non-sensitive external health. Keep access and retention policies explicit.
6. Implement catalog-based deterministic recommendations where useful for existing UI; label rules-based recommendation honestly, not AI. Save AI drafting/search and demand forecasting for later authorized AI phase.
7. Tests for report totals, refund reconciliation, attendee CSV scope, moderation transitions, audit creation, notification retry/idempotency and unrelated organization access denial.

Completion: functional database-driven organizer/admin reporting, notifications and scoped management. Continue to 5.8.

---

# PROMPT 5.8 — Frontend and backend integration
1. Inspect actual web service adapters and implemented UX; replace fixture mode with real API mode everywhere appropriate, preserving UI design and all approved interactions. Demo mode remains separately explicit only for intentional previews. API failures never silently fall back to fake success.
2. Generate/update shared OpenAPI types against implemented backend. Align routes, status fields, request validation and errors; expose versioned changes and update client methods. Verify all primary frontend routes use actual endpoints.
3. Connect auth, catalog filters, occurrence selection, venue map, holds/server timer, order creation, hosted sandbox handoff, verified confirmation, tickets/PDF/QR, account, favorites and notifications. Ensure reload/reconnect, expiry, failure and pending states work.
4. Connect Studio create/edit/publish lifecycle, layouts, ticket types, attendees, scoped analytics, Admin review/refunds/audit. Maintain consistent role navigation; backend authorization still mandatory.
5. Test actual browser web flow with separate customer, organizer, admin and staff demo/test identities. Use approved sandbox or explicit isolated test provider; distinguish actual sandbox payment vs test double. QR validate with staff only.
6. Preserve appearance at 360/390/768/1024/1440px; fix functional or responsive issues without changing visual identity. No native app development or cloud deployment.
7. Document integration matrix: route, actual endpoint, implemented functionality, verification result, remaining gaps. Report external integrations missing credentials clearly.

Completion: real end-to-end localhost/staging-safe web/API/DB workflow, honest backend connectivity/error states, observed UI/HTTP tests. Continue to 5.9.

---

# PROMPT 5.9 — Security, reliability, concurrency and final handoff
Run architecture package acceptance test plan against disposable PostgreSQL. Record commands, versions/environment, pass/fail and observed evidence. Do not fabricate or skip failed critical tests.

## Mandatory verification
- Migration from clean DB, rollback/restore strategy, environment isolation; no secrets committed.
- Unit, integration, actual concurrent DB tests for seat conflict, GA capacity, atomic multi-seat holds, expiry, late payment, idempotency, webhook replay, refund race, duplicate check-in.
- Authorization across customer/organization/event/admin resources, ID swapping, session expiry/revocation, CSRF/origin, rate limit, malicious input and error/log redaction. Review known dependencies and configuration; document findings, not false security certification.
- API contract validation and frontend shared types; HTTP errors and data states correct.
- End-to-end actual UI workflow: organizer draft → configure venue/types → moderation/publish → customer discover/hold/checkout using sandbox/test adapter → verified order/ticket → staff test check-in → DB-backed report. Test failure, expiry, refund and stale realtime paths.
- Worker/outbox retry and crash recovery, Redis outage, provider uncertainty, no duplicate fulfillment; distinguish queued vs sent notifications.
- Performance: measure catalog API p95 and realtime latency using stated test workload and environment. Initial targets p95 <500 ms at 50 simulated concurrent users and inventory update within 2 s are proposed, not guaranteed. Report actual results and lock bottlenecks. Do not load test real production services without approval.
- Build/lint/typecheck frontend and backend tests, inspect actual responsive screens, document failures and remaining contract features.

## Final deliverables
- Repository/branch/commit, source layout, exact local setup/run/test commands and .env.example without secrets.
- Reviewed migrations, schema diagram or relational reference, current generated OpenAPI and shared client contract.
- Actual security/concurrency test report and observed integration results; benchmark scope/limitations.
- Screenshots of genuine web/backend integration; real API examples with sensitive fields redacted.
- Functional coverage matrix, external integrations not yet verified, known limitations, deployment prerequisites and mobile API readiness.
- Clear explanation of sandbox vs test-double results, no claim of live payment eligibility, no commercial launch or production-ready certification.
- Stop after backend and web integration handoff; native mobile, AI features, deployment and portfolio marketing are later phases.
