# VENTORA Mobile — Steps 6–9 acceptance report

Date: 2027-01-01. No production writes, deploys, publishes, purchases or real
charges were made in this work. Isolated backend tests use disposable embedded
PostgreSQL. Owner device: Expo Go tunnel failed on his phone (packager not
reachable); he directed moving on — device evidence remains unverified.

## Step 6 — Checkout + ticket wallet: implemented, isolated-verified
- Hold summary → Continue to checkout (`/checkout/[holdId]`): creates order
  with a persisted idempotency key (`mobile-order-<holdId>`), starts checkout
  attempt, Pay button confirms via the internal payment endpoint (no card
  inputs, neutral copy), double-tap guard, pending order persisted in
  AsyncStorage and restored after restart, paid order routes to confirmation.
- Confirmation + order detail (`/orders/[orderId]`), order history (`/orders`),
  refund request with optional reason, pending-payment guidance (do not pay twice).
- Tickets tab: real list from `GET /tickets`; ticket detail shows authenticated
  QR (Bearer binary fetch → data URI), honest Used/Revoked/blocked status with
  no QR shown when invalid, PDF download/share via cache file + share sheet.
- Evidence: backend payments+tickets+identity+e2e suites 31 passed (isolated);
  mobile logic tests cover pending restore + status copy. Live phone checkout:
  NOT device-verified.

## Step 7 — Scanner + notifications: implemented, isolated-verified
- Staff mode under Profile → assigned occurrences only (`GET /staff/occurrences`;
  server re-checks assignment per scan). Camera QR scan (expo-camera) with
  permission/granted/denied states, pause after first read, idempotency key per
  credential (retry reuses it), outcomes Admit / Already used / Wrong event /
  Revoked / Not yet valid / Invalid. Offline or uncertain = "Not verified, do
  not admit" — entry is never authorized without a server decision.
- Notifications inbox + preferences (booking updates, reminders, saved alerts,
  organizer news), mark-read, in-app deep link to Tickets after auth.
- Push: registration code guarded by device/Expo Go/EAS-project checks with
  honest messaging. Remote push delivery: NOT verified (Expo Go cannot receive
  remote push on Android SDK 53+; needs installed build + EAS project + server
  sender). No delivery claim is made.
- Backend native sign-out revocation gap FIXED locally: access token carries
  refresh-family id (`fid` claim); Bearer principal resolves the family and
  rejects revoked families; sign-out revokes the family. New test
  `test_native_sign_out_revokes_refresh_family` passes (identity suite 14).
  NOT deployed — parent SSM deploy commands in the handoff report. Until
  deployed, live server still has the old behavior.

## Step 8 — Testing + Android APK
- Mobile: typecheck clean; logic tests 5/5; Android JS export OK; web export OK.
- expo-doctor: 1 check fails in this VM only — duplicate `react` (mobile
  19.3.0 vs parent web node_modules 19.3.1). Not an app defect; clean clone
  has no parent node_modules.
- Mobile lint: no ESLint config in apps/mobile (pre-existing); `expo lint`
  reports files ignored. Recorded, not silently skipped.
- Backend isolated: 31 passed. Web: 41/41.
- APK: see Step 8 addendum below (filled after build attempt).
- Not device-verified: cold start, back behavior, large fonts, TalkBack,
  airplane mode, camera scan on hardware, APK installation.

## Step 9 — Portfolio presentation
- `docs/mobile-portfolio/CASE_STUDY.md` + design boards M01–M06 (Step 1
  references, labelled as design boards — NOT app screenshots).
- Genuine app screenshots: attempted via Expo web export + headless Chromium;
  the VM's sandboxed Chromium cannot reach localhost or load file:// modules,
  captures were blank and were deleted rather than presented. Real screenshots
  must come from the owner's phone / installed APK. QR credentials: none shown.
- Walkthrough script (60–90s) in the case study; recording not made.

## Owner test — Windows PowerShell (Android phone)
```powershell
git clone https://github.com/zenvayr-org/ventora.git
Set-Location .\ventora\apps\mobile
npm ci
npx expo start
```
Scan QR with Expo Go (same Wi-Fi). Tunnel alternative: `npx expo start --tunnel`.
Walkthrough: Explore → event → Choose seats → sign in → select → Reserve →
Continue to checkout → Pay → confirmation → Tickets tab → ticket QR.
Staff: Profile → Staff mode (needs organizer assignment) → event → scan.
Use local/staging API (`.env.local`) for account/hold/payment testing.

## Step 8 addendum — APK build attempt (2027-01-01)
Local route attempted $0: JDK + Android SDK installed on VM, `expo prebuild`
generated `apps/mobile/android/` (gitignored), Gradle assemble attempted.
BLOCKED: VM network policy breaks Gradle/Maven downloads (SSL broken pipe /
connection failures fetching dependencies); no APK produced, installation
unverified. EAS cloud build needs an Expo account (not created, no spend).
Exact owner/EAS commands:
```powershell
Set-Location .\ventora\apps\mobile
npm ci
npx eas-cli login
npx eas-cli build --platform android --profile preview
```
Or local Android Studio route: `npx expo prebuild --platform android`, open
`apps\mobile\android` in Android Studio, Build > Build APK(s).
