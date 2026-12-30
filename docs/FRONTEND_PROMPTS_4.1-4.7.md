# VENTORA — Complete Web Frontend Development Prompts
ZENVAYR | Phase 4 | v1.0 | 30 December 2026

## How to use this file
Give the coding agent all three artifacts:
1. VENTORA_UI_UX_Design_Package.zip
2. VENTORA_Architecture_Package.zip
3. This complete development prompt document

The owner has approved the modular monolith and requested all web frontend milestones to be completed in one development run, with one final review instead of stopping after every milestone. The MASTER INSTRUCTION plus Milestones 4.1–4.7 is the complete task. The agent should execute in order, keep interim checks, and continue automatically unless it encounters a material blocker, unsafe action, or scope conflict requiring approval. Do NOT ask for incremental design approvals after each stage.

---

# MASTER INSTRUCTION — Execute entire web frontend

You are the lead frontend engineer for ZENVAYR's flagship product, VENTORA: a premium event discovery, seat reservation, digital ticketing and organizer management platform.

Before coding, extract and thoroughly inspect the UI/UX package and architecture package, including all visual references, PRD, design specification, photo assets, design tokens, OpenAPI draft and agent handoff. Treat written design corrections and shared API contracts as authoritative when image mockups contain inconsistent dates, prices, seat labels, metric values or navigation. Inspect the existing repository and environment; preserve valid existing work and avoid unrelated changes. If no repository exists and the intended workspace is authorized, initialize the web foundation there.

Proceed through all seven milestones in sequence. Do not stop after the homepage or ask for approval for every routine implementation detail. Report meaningful progress without delaying the work. Complete all scoped routes, interactive behaviors, quality checks, screenshots and final handoff before presenting the completed frontend.

## Scope and technology
- Web frontend: Next.js App Router + TypeScript + Tailwind CSS + Framer Motion + Lucide icons.
- Customer public website, responsive account and booking screens, organizer Studio, and platform Admin.
- Responsive desktop, tablet and mobile **web**. Native React Native/Expo is a later phase, not part of this task.
- Architecture remains a modular FastAPI monolith with PostgreSQL as future source of truth. Do not implement the backend, run DB migrations, connect production credentials, provision cloud resources, deploy or initiate actual payments in this task.
- Use the architecture OpenAPI draft to define typed services and data models; report any contract gaps rather than silently inventing a production endpoint. Design new UI variants against typed service interfaces with explicit draft contract assumptions.
- Existing coherent repo choices take precedence over unnecessary rewrites; do not add dependencies without a practical reason.

## Data and safety rules
- Temporary development fixtures are allowed **only** in clearly labeled demo mode and isolated fixture adapters. No hardcoded production data, private personal information, copied proprietary assets, fabricated operational metrics or fake production API success.
- Implement a single API service abstraction with two explicit adapters where needed: demo (typed, consistent, in-memory or local storage for non-sensitive sample UI state) and API (real contract, explicit errors when backend unavailable). Default local demo may use fixtures; real API mode must not silently fall back to fake data. Make mode visible in transactional/management contexts.
- Do not make static architecture drafts look like a working backend. Registration, authentication, permissions, reservations, payment, QR validation, email, ticket download and report exports may be previewed with clearly labeled demo interactions, but must not be represented as real server-authorized actions. No fake real QR credentials; generate a non-scannable demo placeholder explicitly labeled not valid for entry.
- Never collect real card data, real secrets or credentials in demo forms. Use example.com addresses for fixture contact information. Use server-owned prices/expiry later; in demo mode, values derive from canonical fixture and state machine, not arbitrary screenshot values.
- For real API mode, use auth/session mechanism from reviewed shared contract; never store real refresh tokens in localStorage. Frontend route gating is preview/UX only, not actual security enforcement.
- No remote image URLs from unverified third-party repositories. Use supplied photo-only assets. Extract 6 equal 512 × 512 event tiles from 1536 × 1024 photo sheet as a build-time asset step, name them according to ASSET_GUIDE.md, preserve originals, optimize images. Avoid stretching square photos; use appropriate object-fit. Do not place screenshots as background UI.
- Do not claim the app is production-ready or tested beyond actual observed evidence.

## Visual system
Original VENTORA. wordmark, dark midnight #0B0D14, elevated #171B26, violet #8055FF, lavender #D0C3FF, text #F5F5F7. Use Space Grotesk headings and Inter body, accessible contrast, clear focus rings, restrained micro-interactions and reduced-motion support. Preserve the cinematic visual identity of customer routes while using dense, clear operational tools for Studio/Admin. No excessive glassmorphism, gradients, unnecessary badges, repeated headings or decorative filler. Use meaningful high-quality imagery, responsive layouts, solid cards and readable typography.

## Canonical route plan
Use a single consistent route convention. The UI specification used different dynamic segment names for booking; to avoid incompatible sibling dynamic route names, adopt specific route prefixes below unless existing repo has a valid alternative. Treat occurrence ID, hold ID and order ID as distinct identities.

Public: /, /events, /events/[slug], /venues, /venues/[slug], /organizers/[slug], /become-an-organizer
Auth: /auth/sign-in, /auth/register, /auth/forgot-password, /auth/reset-password, /auth/verify
Booking: /booking/occurrences/[occurrenceId]/seats, /booking/holds/[holdId]/checkout, /booking/orders/[orderId]/confirmation
Account: /account, /account/tickets, /account/bookings, /account/bookings/[id], /account/saved, /account/profile, /account/notifications
Studio: /studio, /studio/events, /studio/events/new, /studio/events/[id], /studio/events/[id]/edit, /studio/occurrences/[occurrenceId]/attendees, /studio/venues, /studio/venues/[id]/edit, /studio/analytics, /studio/settings
Admin: /admin, /admin/events, /admin/organizers, /admin/users, /admin/transactions, /admin/refunds, /admin/audit, /admin/settings
Derive supporting variants from the reference design templates. If additional routes would imply backend functions absent from the draft contract, implement honest UI states and list contract gaps. Add appropriate not-found, unauthorized, loading and error boundaries.

## Frontend structure (adapt to repo)
- apps/web/src/app/: route groups for public, auth, booking, account, Studio, Admin.
- components/ui/: primitive buttons, inputs, selects, modal/drawer, badge, cards, skeleton, empty state, toast, confirmation dialog, accessible table.
- components/layout/: public shell, account shell, booking progression, organizer side nav, admin shell.
- features/: catalog, venue, booking, ticketing, identity, account, studio, admin.
- lib/api/: generated/manual typed definitions from OpenAPI, fetch wrapper, adapters, normalized errors, data query helpers.
- lib/demo/: canonical fixtures and deterministic demo behavior.
- lib/format/: currency minor units, local event timezone, dates, availability and status.
- public/images/: optimized authorized photo assets; use image components/media sizing. Keep design references outside deployed public files.
- tests/: unit/behavior, integration and browser flows; select tools compatible with existing repo.

Use server components where useful and client components for interactions. Avoid unnecessary client bundles, duplicated state, unsafe HTML and excessively complex abstractions. Treat loading, error, empty, disabled, permission-denied and stale states as normal.

---

# PROMPT 4.1 — Project foundation and homepage

**Reference:** 01_web_designs/01_homepage.png, 02_mobile_designs/M01_discovery_and_event_details.png, 03_photo_assets/A01_concert_hero.png.

Implement the complete application foundation and polished homepage.

1. Configure Next.js, TypeScript strictness, Tailwind, approved icons, fonts, reusable design tokens, lint/build scripts and consistent file structure.
2. Establish responsive public nav, guest/signed-in preview states, accessible mobile drawer, public footer and semantic links. Build shared UI primitives; use a single palette and type scale.
3. Hero: real supplied photo, readable live text "Be there when it happens.", search for keyword/location/date, violet primary search action; search navigates to discovery with URL filters.
4. Categories, trending/forthcoming event grid, popular venues, featured event content, organizer registration CTA and footer; render only necessary copy. Authenticated recommendations only when data or explicit demo fixture exists.
5. Prepare canonical event/venue data fixture, service interface and type definitions. Consistent event IDs, times, prices, images and currency. Reuse this catalog across all later screens.
6. Implement loading skeleton and empty/error views for data-driven blocks. Accessibility: headings, labels, keyboard nav, focus, contrast, meaningful alt text.
7. Test home at 390/768/1024/1440px widths; no overflow, hero clipping, illegible typography or broken links.

**Completion:** Working homepage, design system, asset pipeline, shared shells, typed demo/service boundary. Continue straight to 4.2 after checks.

---

# PROMPT 4.2 — Event discovery, venue catalog and event details

**References:** 02_event_discovery.png, 03_event_details.png and M01 mobile board.

1. Build /events with keyword search, category/location/date/price/availability filters, URL query synchronization, clear filters, sort, result count and pagination/load more. On mobile, filter drawer with clear apply/reset actions. Filtering results must match selected controls.
2. Reusable event card: image, title, category, occurrence date, venue, minimum available price, optional save action. Link to event detail, no nested interactive accessibility conflicts. Support upcoming, sold-out/cancelled state.
3. Event details: image, breadcrumb, date/time/timezone, venue, description, organizer, policies, tier selection, price, actual availability, save/share. For multi-occurrence events select date/occurrence before inventory request. Reserved seating CTA opens seat picker; general admission opens quantity path.
4. Venue list/details, organizer public profile and relevant event links derived from shared catalog/details layouts. Avoid fake venue addresses or map links for fictional demo locations.
5. Preserve coherent back navigation and query states, accessibility, loading/error/no results. Search supports keyboard and meaningful result announcements when appropriate.
6. Use the API contract for catalog, categories, venues, occurrence/inventory and favorites. API mode reports service failure; demo mode uses fixture adapter only.

**Completion:** Discovery-to-detail navigation, correct filtering, saved-event preview, venue and organizer pages, responsive behavior and tested shared data. Continue to 4.3.

---

# PROMPT 4.3 — Interactive seat selection, checkout and confirmation

**References:** 04_seat_selection.png, 05_checkout.png, 06_booking_confirmation.png; M02 mobile board.

This is VENTORA's signature UX. Build a fully data-driven preview, not static screenshot or fabricated real booking.

1. Seat picker consumes the occurrence inventory model: sections, unique seats with coordinates/row/label, availability states, ticket tiers and prices. Use the canonical demo layout (rows A–H, seats 1–20, center aisle after 10; rows A/B VIP; C–H Standard). Do not trace inconsistent screenshot labels.
2. Implement click/tap/keyboard selection and removal, zoom/pan/reset, map legend, selected seat summary, accessible list alternative, live total, disabled held/sold/blocked state and explicit labels. Use reusable geometry/components. Programmatically derive IDs and labels.
3. General-admission quantity selector with max available capacity and correct cost. No seat map for general-admission-only event.
4. Separate UI selection from reserved state. Only after a successful **demo** or genuine API hold response may checkout countdown begin. Use server_expires_at/expires_at + server clock offset; handle fresh snapshot, seat conflicts, stale data, cancellation, timeout and expired holds. Simulated hold in demo mode is purely local and clearly marked. Show pending state for API mode, never fake reservation.
5. Checkout: validate contact inputs, selected item list, currency amounts in minor units, subtotal/discount/fee/tax/total, reservation limit and renewal/reselect UI. Create order only through service adapter. No card-number fields. Clearly labeled sandbox/demo payment handoff, pending/failure/expired states and actual backend status in API mode.
6. Booking confirmation: display actual adapter order status. Demo success explicitly says "Test booking — simulated". Real payment never marked paid by client. Support pending/review/failed/refund states and next action. Calendar link can use consistent fictional event data; email delivery must never be claimed unless confirmed.
7. Prevent duplicate submit, handle race and network errors. Implement accessible mobile sticky CTA, responsive summary drawer. Handle refresh/back gracefully: selected/active hold reference from supported state, no credentials in URLs, no silently renewed expiry.
8. Match OpenAPI hold/order/payment session, error shapes and documented WebSocket strategy. In API mode use actual refresh/reconnect logic once endpoint exists; demo adapter may simulate versioned updates without claiming live connection. No backend required this phase.

**Completion:** Real interactive demo booking journey and clear non-production boundaries, valid totals, simulated failure/expiry/conflict tests, mobile accessible seat picker. Continue to 4.4.

---

# PROMPT 4.4 — Authentication, customer account and digital tickets

**References:** 07_ticket_wallet.png, 08_authentication.png, 09_customer_account.png; M03 mobile board.

1. Shared auth shell: sign-in, registration, forgot/reset password, verification, field labels, show/hide password, validation errors, submit/loading and session-expired view. Do not process or store real passwords in demo mode; demo identity switch is explicit. API mode calls contract; don't simulate a server session if unavailable.
2. Auth-aware nav with notifications and account menu. Clear guest gating, sign-out and return-to-intended route handling without open redirect. User identity comes from service adapter; no role escalation by query param in production.
3. Account overview: upcoming tickets, bookings, saved events, account/profile, notification preferences. Route list/detail pages. Show real fixture relationships rather than separate duplicated fake statistics.
4. My bookings/history: receipt-style summaries, status badges, order detail, eligible refund request dialog and statuses. Demo actions labeled, no actual refund.
5. Ticket wallet: one pass per issued eligible ticket, event photo, date/time/timezone, venue, ticket type, distinct seat label, booking reference and status. Demo placeholder QR with visible "Demo — not valid for entry" text, nonfunctional code. Actual QR credential retrieval only via future API, no secrets logged/stored. PDF/demo print preview explicitly watermarked; real download via contract only.
6. Saved event removal, profile form, settings and notification mark-read behavior; empty/loading/error states. For unsupported backend notification preferences, present labeled draft or report gap, not fake success.
7. Mobile navigation Explore/Saved/Tickets/Profile; show safe-area-aware sticky controls when suitable. Accessible ticket and account layout.

**Completion:** All customer-facing web routes, functional clearly labeled demo account and ticket preview, consistent role handling and tests. Continue to 4.5.

---

# PROMPT 4.5 — VENTORA Studio (organizer workspace)

**References:** 10_organizer_overview.png through 14_organizer_analytics.png.

Create a professional, role-aware web application for event organizers. Reuse shared UI primitives with a dedicated Studio sidebar/topbar. Organization selector and scoped data. Keep fixed/collapsible desktop sidebar and mobile drawer; tables responsive, actions accessible.

1. Overview: date range/event scope, derived revenue, tickets sold, active events, attendance, sales chart and inventory visual. No arbitrary numbers or fake growth badges. Use same fixture transactions for dashboard and reports; unknown metrics clearly display unavailable.
2. Events list/details: filters, lifecycle status, draft editor link, preview and scoped actions. Draft, pending review, published, cancelled, rejected states; demo state changes only where explicit.
3. Event creation studio: stepper Details → Venue & schedule → Tickets → Review. Fields title/slug/category/description/cover, local upload preview (no public upload without backend), occurrence dates/timezone/sales window, venue version, reserved/GA ticket types and pricing. Step validation, draft save preview, back/next, unsaved-changes guard, review and explicit submit-for-review demo action. Do not confuse submit with publish. Restrict destructive modifications of sold inventory in preview.
4. Venue designer: standalone editor with layout tree, stage, sections, row/seat generation and stable IDs, selection, add/remove/rename section or row, seat count, accessibility flag, property inspector, geometry, zoom/pan, undo/redo or documented supported undo, validation, preview customer view and save-version demo. Use same layout representation as seat map. Validate duplicate seat labels, overlapping positions and capacity; no mutation of published in-use layout. Save local draft only where explicit. No need for high-end 3D.
5. Attendee management: event/occurrence selector, searchable/filterable/sortable paginated table, ticket type and seat/status, count, scoped export of illustrative rows (watermark/label demo) and detail panel. Never expose credentials. Staff scanner link leads to a clearly identified future mobile staff mode or web preview, not a claim of actual ticket validation.
6. Analytics: chart and table from same scoped data; date filters, ticket category comparison, totals, refund breakdown, attendance, report export. If data is unavailable show honest empty state. Do not invent conversion metrics without underlying events.
7. Studio settings/organization members: layout and safe demo states; show permissions and invitation/onboarding contract gaps. Profile and notification preferences according to available contract. No real emails or organization actions.
8. Use service abstraction for studio routes and reports; track contract gaps for event cancellation, promo code administration, invitations, upload signing and advanced AI. Keep role-safe UI, no simulated production permissions.

**Completion:** Full organizer interface, working demo wizard and seating editor, scoped tables, analytics that reconcile to fixture records and responsive Studio routes. Continue to 4.6.

---

# PROMPT 4.6 — VENTORA Admin console

**Reference:** 15_admin_dashboard.png.

1. Dedicated role-separated admin layout, not a copy of Studio dashboard. Sidebar Overview, Event moderation, Organizers, Users, Transactions, Refund requests, Audit log, Settings.
2. Overview: derive published event count, pending reviews, active organizations and confirmed bookings from same demo fixtures. Pending review queue and audit activity. Service health card shows unknown unless actually checked; no fake "Operational" statuses.
3. Event moderation: review drawer/page with event content, venue, ticket policy, organization and lifecycle; approve/reject/unpublish dialogs require reason where appropriate. In demo mode label changes as simulated, update local state and audit log preview. No production publication.
4. Organizers and users: searchable/status-filtered tables, role info and detail view. Do not expose sensitive contact/payment/credential data unnecessarily. Access controls are presentation only pending backend enforcement.
5. Transactions: currency/status/date filters, order detail, redacted provider identifiers if available. Refund requests: status, reason, approval/rejection preview, no provider refund success. Avoid changing immutable receipt values.
6. Audit logs: action, actor or masked identity, time, scope and outcome; not fabricated production audit. Provide empty/loading/error/unauthorized states. Settings use clear draft forms; no unsupported destructive action.
7. Admin permission previews clearly separate from customer/organizer. Real API must verify authorization for every admin action; do not expose admin data via demo role switch in production.

**Completion:** All primary administration screens and supporting table/detail/review variants, safe demo interactions and authorization UX. Continue to 4.7.

---

# PROMPT 4.7 — Integration-quality review and final frontend verification

Complete the entire frontend and review it as one product before delivery. Do not proceed to backend or native mobile.

## Visual quality
- Compare each of 15 desktop references against implemented routes; recognize mockups are first-viewport concepts, not exact full-page layouts.
- Verify 360, 390, 768, 1024, 1440 and wide desktop breakpoints. Inspect actual rendered pages, not just code. Avoid overflow, clipped labels, overlapping panels, unreadable image overlays and oversized hero content.
- Check consistent wordmark, typography, spacing, borders, icons, CTA hierarchy and colors across public/account/booking/Studio/Admin.
- Optimize photography and image alt text. Avoid layout shifts. Ensure motion respects accessibility preference.

## Behavior and accessibility
- Test discovery search/filter/sort/back navigation; saved events; occurrence choice; reserved/GA selection; totals; demo hold expiry, conflict, failure, pending and confirmation; tickets and account.
- Test organizer event wizard and draft state, venue editor add/select/remove/undo/preview, attendance filter/export, report reconciliation; admin moderation and audit simulation. No dead primary actions or unsafe misleading success.
- Keyboard navigation, visible focus, dialog focus/close, labels, contrast and mobile touch targets. Provide accessible seat list alternative.
- Validate missing/invalid IDs, role-restricted route, unauthenticated state, unavailable backend, explicit demo mode, no results, loading and API error states.
- Review payment and identity preview: no real payment/card/password handling in demo, no raw QR secrets, no silent fake fallback.
- Check TypeScript strictness, lint, production build and actual UI behavior. Add automated tests appropriate to the repo. Report actual observed commands/results and failures, not assumed pass.

## End-to-end frontend demo acceptance
1. Home → discover → event detail → occurrence selection → two seats → demo reservation → checkout → simulated confirmation → demo ticket wallet.
2. Sign-in/account preview → saved events/profile/history.
3. Studio → create/edit draft → configure layout and tickets → preview/pending review → attendee/report views.
4. Admin → review pending event → simulated approval/rejection with audit entry.
5. Test mobile web browsing and seat selection with accessible controls.
6. No real API side effects, real credentials, live payments, cloud deployments or fabricated actual metrics.

## Final deliverable to owner
Return repository path and branch/commit if available, exact run commands, list of implemented routes, screenshots of actual web UI, test/build/lint status with evidence, limitations and known failures. Include actual screenshots for all 15 main web designs and representative mobile widths (at least home, discovery, seat picker, checkout, ticket wallet). Identify missing API contract features and real backend integrations required. Document the demo-mode toggle and how to switch to API mode. Do not claim production readiness until backend, payment, security and load tests have been executed.

If any required environment or dependency is unavailable, complete safe unaffected work; state the blocker and what remains. Do not silently skip a route or fake a test. Stop at this final frontend handoff, not at earlier milestones.
