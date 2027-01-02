# Changelog

## Unreleased

Waits for the MapSocket iOS SDK 0.3.0 and Android SDK 0.3.0, which aren't released yet.

- Uses the MapSocket iOS SDK 0.3.0 (`:tag => 'v0.3.0'`; the pod dependency is now `~> 0.3.0`) and the MapSocket
  Android SDK 0.3.0 (`com.github.mapsocket:mapsocket-android:v0.3.0`). Older native SDKs no longer build with this
  package.
- The iOS install line uses the SDK's real tag name, `v0.3.0` (it said `0.2.0`, which isn't a tag).
- Device attestation, opt-in: `initialize(key, { attestation: true })` turns on App Attest (iOS) or Play Integrity
  (Android) in the native SDK. Default off. `cloudProjectNumber` (Android only) is for apps distributed outside Google
  Play. The host app needs the App Attest capability (iOS) or a linked Google Cloud project and service account
  (Android), plus the dashboard setup in the README. It's skipped silently where unsupported (iOS Simulator, Android
  emulators without Play, Android below 7.0) and never delays tracking.
- Types: `TrackedUser.fraud` (`UserFraud`: `passed`, `device`), `DeviceAttestation` (`platform`, `verdict`,
  `attestedAt`, `expiresAt`), `AttestationVerdict`, and `TrackedUser.recordedAt`. On Android, `on('events')` users now
  carry `fraud` and `recordedAt` too (`trackOnce` already passed the API's JSON through).
- Track calls send `timeZone`, the device's IANA time zone. The native SDKs add it; there is no option.
- Android: `user.fraud` in `events` batches is the API's own JSON, as on `trackOnce()` and iOS, so verdicts and
  fields this package doesn't know arrive unchanged.

## 0.2.0 (unreleased)

- Uses the MapSocket iOS SDK 0.2.0 (`:tag => '0.2.0'`; the pod dependency is now `~> 0.2.0`) and the MapSocket
  Android SDK 0.2.0 (`com.github.mapsocket:mapsocket-android:v0.2.0`). Both are required: this release calls APIs
  the 0.1.x native SDKs don't have, so a Podfile tag or `mapsocketAndroidSdk` override older than 0.2.0 no longer
  builds.
- `getElevationProfile(line | polyline, { samples?, spacing?, precision?, units? })`: elevations at evenly spaced
  points along a line or an encoded polyline, with its length, min/max, ascent and descent
  (`POST /v1/elevation/profile`).
- `searchGeofences(lat, lng, { radius?, tags?, limit? })`: the project's geofences near a point, nearest first, each
  with `distance` (`GET /v1/search/geofences`).
- `checkPoints(points, tag?)`: which geofences contain each of 1–1,000 points (`POST /v1/geofences/check`).
- `checkGeofence(tag, externalId, lat, lng)`: whether a point is inside one geofence, and its distance to the edge
  (`GET /v1/geofences/{tag}/{externalId}/check`).
- Types: `Trip.stops` (`TripStop`), `currentStopIndex`, `externalProjectId` and `externalTaskId`; `TrackedUser.trip`;
  `GeoEvent.data`, a typed `GeoEvent.trip`, and `GeoEvent.tripStop` (`{ stopIndex, stopCount, stop }`, set by this
  package on trip stop events); `Geofence.distance`; `externalProjectId` and `externalTaskId` on `Geofence` and
  `GeofenceRef`; the event types `user.approaching_trip_stop`, `user.arrived_at_trip_stop` and
  `user.failed_fraud_check`.
- Android: `user.trip` is now included in the `on('events')` payload's user, and geofence refs there carry
  `externalProjectId` / `externalTaskId`, matching iOS.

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
