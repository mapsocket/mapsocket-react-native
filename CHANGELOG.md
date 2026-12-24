# Changelog

## Unreleased

- README: lists the fields every track call sends, including the device-reported `speed`, `course`, `emulator` and
  `rooted` that the next native MapSocket SDK releases add for the fraud score. The native SDKs build the track body
  (in the background too), so this package needs no code change. It still pins iOS SDK 0.1.1 and Android SDK 0.1.0.
  Apps get the fields by raising the Podfile tag and `mapsocketAndroidSdk` once those native releases are out.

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
