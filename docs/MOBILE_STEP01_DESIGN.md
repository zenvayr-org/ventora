# VENTORA Mobile — Step 1 Design Specification

Clickable prototype: `mobile-step01-prototype/index.html` (open in any browser; width toggle 340/390/430).
Scope: design only. No Expo initialization, no website/backend changes, no transactions. Sample names/prices/dates/QR are illustrative; production reads server catalog, occurrence, inventory and order data. No confirmation-email promise, no wallet-pass action, no hardcoded seat grid/prices/reference/QR in the real app.

## Identity & tokens
Exact `design_tokens.json`: background #0B0D14, surface #171B26, raised #202532, border #343A49, text #F5F5F7, secondary #C1C3CF, primary #8055FF, hover #7143EA, accent/focus #D0C3FF, success #3AE59B, warning #F9BE58, error #FF737D; seats VIP #8055FF, Standard #367CF3, unavailable #5C616E, selected #3FE2C5. Space Grotesk headings, Inter body. Solid surfaces, 16–20pt gutter, radius 6/10/12/16, motion 120/200/320ms with reduced-motion respected. Touch targets ≥44pt iOS / 48dp Android (seat buttons use accessible list alternative in app; prototype seats are labeled). Status always text + icon, never color alone. Safe-area padding on tab bar and sticky actions.

## Navigation
Customer tabs everywhere: **Explore, Saved, Tickets, Profile** (M03 alternate tabs ignored). Staff mode lives under Profile, authorized users only. Guest browsing allowed; welcome optional on first launch. Sign-in resumes intended event/occurrence, then revalidates price/seats before requesting a hold.

## Frame list & tap destinations
| Frame | Primary taps → destination |
|---|---|
| Guest welcome | Explore events → Explore; Sign in → Sign in |
| Explore | Search/chips/See all → Discovery; event card → Event detail; Aurora Gallery → Venue detail; bell → Inbox; tabs |
| Discovery/filters | All/Date/Location/Price chips (filter sheets in app); cards → Event detail; empty preview → Empty |
| Event detail (After Hours) | Choose seats → Sign in (guest) or Seat selection (signed in); Save → Saved; back → previous |
| Event detail (Aurora Art Week) | Choose tickets → GA quantity |
| Venue detail (Aurora Gallery) | Upcoming event → Event detail / GA |
| GA quantity | −/+ stepper (limits from server), Continue to review → Checkout (GA review) |
| Seat selection | Seat toggle (unavailable disabled), Continue → Checkout; conflict preview → Seat conflict |
| Checkout | Pay → Confirmation (only after server settlement in app); Cancel → Payment cancelled |
| Confirmation | View tickets → Tickets tab |
| Tickets / QR ticket | View ticket → QR detail; back → Tickets |
| Saved | Card → Event detail; Explore more → Explore |
| Notifications inbox | Tickets ready → Tickets; event alerts → matching event/booking after auth; preferences |
| Sign in & resume | Sign in and continue → return to event, revalidate; Create account; Forgot password |
| Profile | Saved / Booking history / Notifications / Settings / Staff mode / Sign out |
| Staff scanner | Event picker; Simulate scan → Accepted, scan again → Already used; manual code → Unknown; camera denial preview |
| Recovery | Expired hold → See available seats / Back to event; Pending payment → Refresh status / View bookings (never re-pay) |
| States | Loading, Offline, Empty, Sold out, Conflict, Payment cancelled, Camera denial |
| Scan outcomes | Accepted / Already used / Wrong event / Unknown — all "DO NOT ADMIT" except accepted; never success before server confirmation |

## Back behavior
Stack back returns to previous frame preserving tab, scroll, filters, saved state and seat/quantity selection. Android hardware back mirrors header back; at tab root it exits/backgrounds per platform. Checkout back warns hold timer keeps running (server expiry). Confirmation back goes to Tickets, never back into paid checkout. Staff outcome back → scanner with camera paused until next scan. Deep links (Step 2+) open matching event/booking only after auth + ownership check.

## Reusable components
AppHeader/Wordmark, TabBar, SearchField, FilterChip, EventCard (row/grid), VenueCard, SectionHeader, PrimaryButton, GhostButton, StepIndicator (Seats/Checkout/Confirmation), SeatMap + SeatButton + Legend, QuantityStepper, OrderSummary, HoldTimer, TicketCard + QrPanel, NotificationRow, ProfileRow, StaffEventPicker, ScannerFrame, OutcomeState (icon/kicker/title/body/actions), SkeletonCard, EmptyState, ErrorBanner, SignInResumeCard.

## Error / state copy (approved wording in prototype)
- Expired hold: "Time ran out — Your seats were released. Check the map again to see what's still available." → See available seats.
- Pending payment: "Checking payment — We're waiting for a payment update. You can leave this page and check later. Do not pay again." → Refresh order status / View my bookings.
- Seat conflict: "Some seats were just taken — C5 is no longer available. Your other choices are kept."
- Payment cancelled: "No charge was made. Your hold may still be active — check the timer before retrying."
- Offline: "No connection — Offline scans cannot authorize entry."
- Sold out / Empty / Loading: as prototyped, each with reset/explore action.
- Camera denial: "Allow camera access in system settings, or enter the ticket code manually."
- Scan outcomes: Accepted "Ticket confirmed by server"; Already used "This ticket was used at {time}. Ask a supervisor…"; Wrong event "Direct the guest to the correct entrance"; Unknown "We could not verify this code."
- Invalid input (app): inline field errors, e.g. "Enter a valid email address", "Password is required" — never clear entered email.

## Android / iOS differences
- Touch targets 48dp Android / 44pt iOS; tab bar respects home-indicator / gesture-bar insets.
- iOS: swipe-back gesture, large-title optional, camera permission prompt in context, Face ID later (Step 3 decision).
- Android: hardware back, TalkBack labels, ripple feedback, camera permission rationale + settings deep link.
- Both: Dynamic Type / font scaling to 200% without clipping, reduced motion, dark identity only in Step 1, keyboard avoids sticky CTA, timezone shown with occurrence (e.g. PT).

## Review paths mapped
1. Welcome → Explore → After Hours Live → Choose seats → Sign in → return to event → Choose seats → C5/C6 → Checkout → Pay → Confirmation → View tickets → QR. ✔ clickable
2. Explore → Aurora Gallery → Aurora Art Week → Choose tickets → quantity stepper → Continue to review → Pay. ✔
3. Profile → Staff mode → assigned event → Simulate scan → Accepted → Scan next → Simulate scan → Already checked in. ✔
4. Profile → Design states → Expired hold → See available seats; Pending payment → Refresh / View bookings, no duplicate charge copy. ✔
5. Event → Save event → Saved → open event; bell → Inbox → Tickets ready → Tickets. ✔

## Unfinished frames / dependencies (explicit)
- Filter sheets (date/location/price), search results typing, create-account, forgot-password, settings, notification preferences, booking history detail, refund request, organizer features: entry points designed, full frames deferred to Steps 2–7.
- Real QR, prices, seat geometry, hold countdown, order reference: server-driven in app; prototype placeholders only.
- Dependencies: Step 2 Expo/navigation; Step 3 native auth (SecureStore, refresh rotation) + HTTPS/WSS API origins; Step 5 server seat layout + inventory refresh; Step 6 verified payment provider before real purchases (current web checkout is internal/test path — label honestly in app until provider verified); Step 7 staff authorization, camera, push registration/delivery proof on physical device.
- Wallet passes hidden until supported. Confirmation email not promised until delivery established.
- Accessibility audit on device (VoiceOver/TalkBack, large text) and narrow/large phone visual QA remain for Step 2 preview on owner's phone via Expo Go.
