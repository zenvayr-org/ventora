# VENTORA Mobile — ZENVAYR case study

One backend, three surfaces: customer web, organizer Studio/admin, and a
React Native (Expo) app sharing the same FastAPI + PostgreSQL core.

## What the app does
- Guest browsing of 25 events / 7 venues with real photography, search,
  category filters, saved events, venue and organizer pages.
- Reserved seat map rendered from the server layout (no hardcoded grid),
  general-admission quantities, 8-minute server holds with countdown.
- Checkout with idempotent order creation, pending-order restore after
  interruption, in-app payment confirmation, order history, refund requests.
- Ticket wallet: one pass per ticket, signed QR fetched with authentication,
  honest used/revoked states, PDF share.
- Staff mode: server-assigned occurrences only, camera QR scanning with
  exactly-once check-in (accepted / already used / wrong event / invalid),
  offline scans never authorize entry.
- Notifications inbox + preferences; push registration guarded and honest
  about Expo Go limits.

## Architecture
Expo Router + TypeScript strict, TanStack Query, SecureStore refresh token
(access token in memory), single-flight refresh, family-bound access tokens
so sign-out revokes server-side. Money in minor units, server-authoritative
inventory and quotes, idempotency keys on holds/orders/check-ins.

## Honest status
Concept/portfolio product. Payments run through the internal provider path
(no real charges); a genuine payment provider, remote push delivery, store
distribution and production hardening are future work. Design boards in
`design-boards/` are Step 1 references, not app screenshots; genuine device
screenshots pending owner phone capture.

## 60–90 second walkthrough script
1. Explore → filter Music → open After Hours Live (10s)
2. Choose seats C5+C6 → Reserve → countdown (15s)
3. Checkout → Pay → confirmation (15s)
4. Tickets tab → QR pass (10s)
5. Staff mode → scan → Admit → scan again → Already used (20s)
6. Close: shared backend diagram, web + mobile same booking (10s)
