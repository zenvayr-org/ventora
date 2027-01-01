# VENTORA Mobile (Expo)

Steps 2–5: Expo Router navigation, native auth/API, discovery/details, seat selection + holds.
Stops at the active reservation summary. Checkout/tickets = Step 6, scanner/notifications = Step 7.

## Test on your Android phone (Windows PowerShell, 8 GB laptop, no emulator)

Install Expo Go on the phone. Phone and laptop on the same trusted Wi-Fi.

```powershell
git clone https://github.com/zenvayr-org/ventora.git
Set-Location .\ventora\apps\mobile
npm ci
npx expo start
```

Scan the QR code with Expo Go. If Wi-Fi blocks it:

```powershell
npx expo start --tunnel
```

Optional `.env.local` (see `.env.example`) to point at a local/staging API.
Default API is the live web proxy for read-only catalog browsing; use a local or
staging API for registration/favorites/hold testing — do not create holds on production.

## Checks

```powershell
npm run typecheck
npm test
npx expo export --platform android
```

## Known gap
Native sign-out returns 204 but the backend does not revoke the native refresh
family (Bearer principal has no session row). Device credentials are cleared;
server revocation needs the minimal backend fix documented in the Step 2–5 report.
