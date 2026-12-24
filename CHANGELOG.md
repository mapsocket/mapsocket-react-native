# Changelog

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
