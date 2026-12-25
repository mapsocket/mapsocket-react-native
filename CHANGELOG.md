# Changelog

## Unreleased

Waits for the MapSocket iOS SDK 0.2.0 and Android SDK 0.2.0, which aren't released yet.

- Uses the MapSocket iOS SDK 0.2.0 (`:tag => '0.2.0'`; the pod dependency is now `~> 0.2.0`) and the MapSocket
  Android SDK 0.2.0 (`com.github.mapsocket:mapsocket-android:v0.2.0`). Older native SDKs no longer build with this
  package.
- Device attestation, opt-in: `initialize(key, { attestation: true })` turns on App Attest (iOS) or Play Integrity
  (Android) in the native SDK. Default off. `cloudProjectNumber` (Android only) is for apps distributed outside Google
  Play. The host app needs the App Attest capability (iOS) or a linked Google Cloud project and service account
  (Android), plus the dashboard setup in the README. It's skipped silently where unsupported (iOS Simulator, Android
  emulators without Play, Android below 7.0) and never delays tracking.
- Types: `TrackedUser.fraud` (`UserFraud`: `passed`, `device`), `DeviceAttestation` (`platform`, `verdict`,
  `attestedAt`, `expiresAt`), `AttestationVerdict`, and `TrackedUser.recordedAt`. On Android, `on('events')` users now
  carry `fraud` and `recordedAt` too (`trackOnce` already passed the API's JSON through).
- Track calls send `timeZone`, the device's IANA time zone. The native SDKs add it; there is no option.

## 0.1.2 (2026-12-24)

- Uses the MapSocket iOS SDK 0.1.2 (`:tag => '0.1.2'`; the pod dependency is now `~> 0.1.2`) and the MapSocket
  Android SDK 0.1.1 (`com.github.mapsocket:mapsocket-android:v0.1.1`). Track calls now also send the device-reported
  `speed`, `course`, `emulator` and `rooted` fields for MapSocket's fraud score. The native SDKs build the track body
  (in the background too), so this package has no code change for them.
- README: lists the fields every track call sends.
- 0.1.1 was never published to npm; this release includes its changes.

## 0.1.1 (2026-12-11)

- Uses the MapSocket iOS SDK 0.1.1, which needs iOS 15 or later. Install it from GitHub with `:tag => '0.1.1'`;
  CocoaPods trunk no longer accepts new pods.

## 0.1.0 (2026-12-11)

First release.

- `MapSocket` API matching the other MapSocket client SDKs: `initialize`, `setUserId` / `getUserId`,
  `setDescription`, `setMetadata`, `requestPermissions`, `getPermissionStatus`, `trackOnce`, `startTracking`
  (`efficient`, `responsive`, `continuous` or custom options), `stopTracking`, `isTracking`,
  `on('events' | 'location' | 'error')`, `getContext`, `searchPlaces`, `getElevation`, `startTrip`, `updateTrip`,
  `completeTrip`, `cancelTrip`, `getActiveTripId`.
- Wraps the MapSocket iOS SDK 0.1.0 (CocoaPods, from the GitHub tag) and the MapSocket Android SDK 0.1.0 (JitPack).
- TurboModule (New Architecture) with an Old Architecture fallback.
- Secret keys (`sk_…`) are refused in JavaScript before reaching native code.
- Every failure is a `MapSocketError { status, code, message, retryAfter? }`.
- TypeScript types for every result.
