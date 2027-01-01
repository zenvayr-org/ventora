# VENTORA Mobile (Expo)

Steps 2–7: Expo Router navigation, native auth/API, discovery/details, seat selection + holds,
checkout + ticket wallet (Step 6), staff scanner + notifications (Step 7).
Acceptance report: docs/MOBILE_STEPS_6-9_ACCEPTANCE.md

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

## Notes
- Native sign-out revocation is fixed in backend code (family-bound access
  tokens + test); live server needs the deploy in the acceptance report.
- Remote push does not work in Expo Go; it activates in an installed build
  with an EAS project. The app says so honestly instead of claiming delivery.
- Staff scanning needs an organizer staff assignment for the occurrence.
