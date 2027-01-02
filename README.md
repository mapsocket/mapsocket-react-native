# MapSocket React Native SDK

Location tracking, geofence events, trips, places and elevation for React Native apps, on the
[MapSocket API](https://mapsocket.com/docs/api/).

This package is a thin TypeScript layer over the native MapSocket SDKs. The native SDKs handle the tracking itself:

- iOS: [`mapsocket-ios`](https://github.com/mapsocket/mapsocket-ios) (CoreLocation, significant-change service, offline queue)
- Android: [`mapsocket-android`](https://github.com/mapsocket/mapsocket-android) (fused location, foreground service, boot resume, offline queue)

Features:

- Background tracking with battery-aware presets: `efficient`, `responsive`, `continuous`
- Geofence, place, country/state and trip events through `MapSocket.on('events', …)`
- `trackOnce`, `getContext`, `searchPlaces`, `getElevation`, `getElevationProfile`, trips (including trips with stops
  planned by your server)
- Stateless geofence lookups: `searchGeofences`, `checkPoints`, `checkGeofence`
- Optional device attestation (App Attest on iOS, Play Integrity on Android) for MapSocket's fraud checks
- One error type, `MapSocketError { status, code, message, retryAfter? }`
- New Architecture (TurboModule) with an Old Architecture fallback. React Native 0.76+

## Install

```sh
npm install @mapsocket/react-native
# or
yarn add @mapsocket/react-native
```

### iOS

Requires iOS 15 or later. The MapSocket iOS SDK is distributed from GitHub (CocoaPods trunk stopped accepting new
pods in December 2026), so tell your `ios/Podfile` where it comes from. Put this inside your app target, next to
`use_native_modules!`:

```ruby
pod 'MapSocket', :git => 'https://github.com/mapsocket/mapsocket-ios.git', :tag => 'v0.3.0'
```

This package needs the iOS SDK 0.3.0 or later (its podspec depends on `MapSocket ~> 0.3.0`). Then run `cd ios && pod install`.

Add these keys to `ios/<YourApp>/Info.plist`:

| Key | Why |
|---|---|
| `NSLocationWhenInUseUsageDescription` | Shown when asking for location while the app is in use. Required. |
| `NSLocationAlwaysAndWhenInUseUsageDescription` | Shown when asking for Always (background) access. Required for background tracking. |
| `UIBackgroundModes` → `location` | Lets `responsive` and `continuous` keep tracking in the background (Xcode: Signing & Capabilities → Background Modes → Location updates). |

```xml
<key>NSLocationWhenInUseUsageDescription</key>
<string>We use your location to tell you when you arrive at a store.</string>
<key>NSLocationAlwaysAndWhenInUseUsageDescription</key>
<string>We use your location in the background to tell you when you arrive at a store.</string>
<key>UIBackgroundModes</key>
<array>
  <string>location</string>
</array>
```

### Android

The MapSocket Android SDK isn't on Maven Central yet. It is consumed through [JitPack](https://jitpack.io), built
from the GitHub tag (`com.github.mapsocket:mapsocket-android:v0.3.0`). Add the JitPack repository to your app's
`android/build.gradle`:

```groovy
allprojects {
    repositories {
        maven { url "https://jitpack.io" }
    }
}
```

If your project declares repositories in `android/settings.gradle` (`dependencyResolutionManagement`), add
`maven { url "https://jitpack.io" }` there instead.

To use a different build of the Android SDK, for example a local one published with
`./gradlew :mapsocket:publishToMavenLocal`, set it in `android/gradle.properties` and add `mavenLocal()` to the
repositories:

```properties
mapsocketAndroidSdk=com.mapsocket:mapsocket-android:0.3.0
```

An override must be the Android SDK 0.3.0 or later: this package calls its elevation profile, geofence search
and geofence check APIs, its `attestation` options and `user.fraud`; older builds don't compile with it.

**Permissions.** The SDK's manifest already declares `INTERNET`, `ACCESS_FINE_LOCATION`,
`ACCESS_COARSE_LOCATION`, `RECEIVE_BOOT_COMPLETED`, `FOREGROUND_SERVICE` and `FOREGROUND_SERVICE_LOCATION`. Add
these two to `android/app/src/main/AndroidManifest.xml` when you need them:

```xml
<!-- Tracking while the app is in the background or closed. Google Play reviews this permission. -->
<uses-permission android:name="android.permission.ACCESS_BACKGROUND_LOCATION" />
<!-- Shows the continuous preset's foreground-service notification on Android 13+. -->
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
```

Expo: this package has native code, so it needs a development build (`npx expo prebuild`). It doesn't run in Expo Go.

## Quick start

Use your **publishable** key (`pk_live_…`). Secret keys (`sk_…`) are refused in JavaScript before anything reaches
native code: `initialize` rejects with `secret_key_not_allowed` ("Secret keys must never ship in apps; use a
publishable key (pk_live_…)").

```tsx
import { useEffect } from 'react';
import { MapSocket, MapSocketError } from '@mapsocket/react-native';

export default function App() {
  useEffect(() => {
    // Call this on every launch: it also resumes tracking that was on when the app last ran.
    MapSocket.initialize('pk_live_example').then(() =>
      MapSocket.setUserId('courier-118') // required before tracking; persisted
    );

    const offEvents = MapSocket.on('events', ({ events, user }) => {
      for (const event of events) {
        if (event.type === 'user.entered_geofence') {
          console.log('Entered', event.geofence?.externalId);
        }
      }
    });
    const offLocation = MapSocket.on('location', (update) =>
      console.log(update.status, update.location.latitude, update.location.longitude)
    );
    const offError = MapSocket.on('error', (error) => console.warn(error.code, error.message));

    return () => {
      offEvents();
      offLocation();
      offError();
    };
  }, []);

  // …
}
```

```ts
await MapSocket.setDescription('Courier 118');
await MapSocket.setMetadata({ vehicle: 'bike', shift: 2 });

const status = await MapSocket.requestPermissions(true); // 'foreground' | 'background' | 'denied' | …

// One location now (one POST /v1/track)
const result = await MapSocket.trackOnce();
console.log(result.events, result.geofences, result.place, result.country);

// Background tracking (persisted: resumes after an app restart, as far as the OS allows)
await MapSocket.startTracking('responsive');
await MapSocket.isTracking(); // true
await MapSocket.stopTracking();

// Custom options: start from a preset and override fields, or give desiredIntervalSeconds
await MapSocket.startTracking({ preset: 'continuous', notificationTitle: 'Delivering your order' });
await MapSocket.startTracking({ desiredIntervalSeconds: 300, distanceFilterMeters: 100, desiredAccuracy: 'medium' });

// Context, places, elevation
const context = await MapSocket.getContext(35.6812, 139.7671);
const places = await MapSocket.searchPlaces(35.6812, 139.7671, { radius: 500, limit: 5 });
const elevation = await MapSocket.getElevation([{ latitude: 35.3606, longitude: 138.7274 }], 'm');

// Elevation profile along a line (or an encoded polyline, such as a routing engine returns)
const profile = await MapSocket.getElevationProfile(
  [
    { latitude: 35.3606, longitude: 138.7274 },
    { latitude: 35.3651, longitude: 138.7315 },
  ],
  { samples: 50 } // or { spacing: 25 } meters; default 100 samples. units: 'm' (default) or 'ft'
);
console.log(profile.length, profile.ascent, profile.descent, profile.elevations);
await MapSocket.getElevationProfile('_p~iF~ps|U_ulLnnqC_mqNvxq`@', { precision: 5 });

// Geofences near a point, nearest first, each with its distance (meters to its edge, 0 inside)
const nearby = await MapSocket.searchGeofences(35.6812, 139.7671, { radius: 2000, tags: ['store'] });

// Which geofences contain each point (1–1,000 points, one API call), and one geofence's check.
// Neither tracks anyone or fires events.
const results = await MapSocket.checkPoints(
  [{ id: 'pickup', latitude: 35.6812, longitude: 139.7671 }, { latitude: 35.6586, longitude: 139.7454 }],
  'zone' // optional tag
);
const { inside, distance } = await MapSocket.checkGeofence('store', '42', 35.6812, 139.7671);

// Trips
const { trip } = await MapSocket.startTrip({
  externalId: 'order-7',
  destinationGeofenceTag: 'store',
  destinationGeofenceExternalId: '42',
  mode: 'car',
});
await MapSocket.updateTrip({ status: 'arrived' });
await MapSocket.completeTrip(); // or cancelTrip(); both default to the active trip

// Trips with stops are planned by your server (secret key); the app reads them
const user = (await MapSocket.trackOnce()).user;
const stops = user?.trip?.stops ?? [];
const current = user?.trip?.currentStopIndex; // first stop still pending or approaching
MapSocket.on('events', ({ events }) => {
  for (const event of events) {
    if (event.type === 'user.arrived_at_trip_stop') {
      console.log(event.tripStop?.stopIndex, event.tripStop?.stopCount, event.tripStop?.stop.externalId);
    }
  }
});

// Errors
try {
  await MapSocket.trackOnce();
} catch (e) {
  const error = e as MapSocketError;
  console.log(error.status, error.code, error.message, error.retryAfter);
}
```

## API

| Call | Returns |
|---|---|
| `initialize(publishableKey, { baseUrl?, logLevel?, timeoutMs?, attestation?, cloudProjectNumber? })` | `Promise<void>` |
| `setUserId(id \| null)` / `getUserId()` | `Promise<void>` / `Promise<string \| null>` |
| `setDescription(text \| null)` / `setMetadata(object \| null)` | `Promise<void>` |
| `requestPermissions(background)` / `getPermissionStatus()` | `Promise<'notDetermined' \| 'restricted' \| 'denied' \| 'foreground' \| 'background'>` |
| `trackOnce()` | `Promise<TrackResult>` (`user`, `events`, `geofences`, `place`, `country`, `state`) |
| `startTracking(preset \| options)` / `stopTracking()` / `isTracking()` | `Promise<void>` / `Promise<void>` / `Promise<boolean>` |
| `on('events' \| 'location' \| 'error', listener)` | an unsubscribe function |
| `getContext(lat, lng)` | `Promise<ContextResult>` |
| `searchPlaces(lat, lng, { radius?, limit?, chains?, categories? })` | `Promise<Place[]>` |
| `getElevation(points, units = 'm')` | `Promise<ElevationResult>` |
| `getElevationProfile(line \| polyline, { samples?, spacing?, precision?, units? })` | `Promise<ElevationProfile>` |
| `searchGeofences(lat, lng, { radius?, tags?, limit? })` | `Promise<Geofence[]>` (each with `distance`) |
| `checkPoints(points, tag?)` | `Promise<PointCheckResult[]>` (`id`, `latitude`, `longitude`, `inside`, `geofences`) |
| `checkGeofence(tag, externalId, lat, lng)` | `Promise<GeofenceCheckResult>` (`inside`, `distance`, `geofence`) |
| `startTrip(options)` / `updateTrip(update, tripId?)` / `completeTrip(tripId?)` / `cancelTrip(tripId?)` | `Promise<TripResult>` |
| `getActiveTripId()` | `Promise<string \| null>` |

Every call rejects with a `MapSocketError`. `status` is the HTTP status, or 0 for errors raised on the device:
`secret_key_not_allowed`, `invalid_key`, `not_initialized`, `missing_user_id`, `permission_denied`,
`location_unavailable`, `location_skipped`, `network_error`, `invalid_request`, `not_linked` (the native module
isn't installed). The native SDKs retry 429 `rate_limited`, 502/503/504 and network errors themselves.

Event types are strings such as `user.entered_geofence`, `user.exited_geofence`, `user.dwelled_in_geofence`,
`user.entered_place`, `user.entered_region_country`, `user.approaching_trip_destination`,
`user.arrived_at_trip_destination`, `user.approaching_trip_stop`, `user.arrived_at_trip_stop` and
`user.failed_fraud_check`. New types the API adds later arrive as plain strings. Some events carry extra facts in
`data`; for the trip stop events (and the `user.updated_trip` a skipped stop sends) this package also sets
`event.tripStop` to `{ stopIndex, stopCount, stop }`.

### Trips with stops and task ids

A trip with stops, or one linked to your own project and task ids (`externalProjectId`, `externalTaskId`), needs a
secret key, so start it from your server. The app sees it in `Trip` (from `updateTrip`, the trip events and
`user.trip` after a track call): `stops` (each a `TripStop` with `index`, `externalId`, `location`, `status`, `eta`
for the current stop…), `currentStopIndex`, `externalProjectId` and `externalTaskId`. With the app's publishable
key, stops come without their `metadata`. Geofences linked to a task carry `externalProjectId` and `externalTaskId`
too.

### Presets

| Preset | iOS | Android |
|---|---|---|
| `efficient` | Significant-change service (~500 m / ~15 min); survives termination | ~every 15 min, balanced power |
| `responsive` | ~every 2.5 min while moving, quiet while stationary | same |
| `continuous` | ~every 30 s at GPS accuracy | ~every 30 s, in a foreground service with a notification |

Platform-only fields in custom options: `useSignificantLocationChanges` (iOS); `foregroundService`,
`notificationTitle`, `notificationText` (Android). The other platform ignores them.

### Platform differences

- **User-Agent.** iOS requests are sent as `mapsocket-react-native/<version>`. The Android SDK has no user-agent
  option, so Android requests go out as `mapsocket-android/<version>`.
- **Permission status.** Android can't tell "not asked yet" from "denied": both report `denied`. On Android 11+
  asking for background location opens the system settings page, and the promise resolves when the user returns.
- **Background events.** While the JS runtime isn't running (the app was killed and the OS woke it for a location),
  the native SDKs keep tracking and sending, but `on(...)` listeners only receive what happens while JS is alive.
  Use MapSocket webhooks for server-side delivery.

### What gets sent with each location

The native SDKs build every `POST /v1/track` call, including the background ones sent while JS isn't running. Each
call carries `latitude`, `longitude`, `accuracy`, `recordedAt`, `stopped` (stationary detection), `foreground` (app
state), `mocked` (the OS's mock / simulated-location flag), `deviceType`, `deviceOS`, `deviceMake`, `deviceModel`, a
per-install `deviceId`, and your `description` and `metadata`.

The native SDKs this package uses by default (iOS 0.3.0, Android 0.3.0) also send these device-reported fields:

- `speed` (m/s) and `course` (degrees, 0–360) from the fix, left out when the OS reports them as unknown;
- `emulator`: the iOS Simulator, or an Android emulator detected from `Build` fingerprint/model/hardware checks;
- `rooted`: a best-effort jailbreak / root check;
- `timeZone`: the device's IANA time zone (e.g. `Europe/Lisbon`), which the server compares with the location for
  its time-zone mismatch check. The native SDKs send it on every call; there is no option for it.

They only add to MapSocket's server-side fraud score. Nothing on the device is blocked or changes because of them,
and they need no extra permissions. `speed`, `course`, `emulator` and `rooted` came with iOS 0.1.2 and Android
0.1.1, `timeZone` with iOS 0.3.0 and Android 0.3.0.

### Device attestation

Off by default. With `attestation: true`, the native SDKs prove to MapSocket that track calls come from your genuine
app on a real device: Apple's App Attest on iOS, Google Play Integrity on Android. The verdict feeds MapSocket's fraud
checks. It isn't on the free Sandbox: it needs pay as you go.

```ts
await MapSocket.initialize('pk_live_example', { attestation: true });

// Android app distributed only outside Google Play: also pass its Google Cloud project number.
await MapSocket.initialize('pk_live_example', {
  attestation: true,
  cloudProjectNumber: 123456789012,
});
```

Set up, once:

- **iOS:** in Xcode, Signing & Capabilities → + Capability → **App Attest** (entitlement
  `com.apple.developer.devicecheck.appattest-environment`). In the MapSocket dashboard, set your **Team ID** and
  **bundle ID** under the fraud checks' device attestation setup.
- **Android:** in the Google Play Console, link a Google Cloud project to the app for the Play Integrity API (Protected
  with Play → Play Integrity API → Link Cloud project). Create a service account in that project and download a JSON
  key. In the MapSocket dashboard, turn on device integrity checks and set the **package name** and the **service
  account key**. `cloudProjectNumber` is only for apps not on Google Play. Needs Android 7.0 (API 24) or later; read
  Google's Play Integrity terms before turning it on. The native SDK's README has the details.

What happens:

- The native SDK attests at start-up (once a user id is set) and again shortly before the verdict expires, with
  backoff after errors. It runs in the background: track calls never wait for it.
- It is skipped silently where it can't run: the iOS Simulator, Macs, Android devices and emulators without the Play
  Store, Android below 7.0.
- No new permissions or Info.plist keys.

The verdict comes back on track results as `user.fraud.device`:

```ts
const { user } = await MapSocket.trackOnce();
user?.fraud?.device?.verdict; // 'passed' | 'failed' | 'unknown'
user?.fraud?.device?.expiresAt; // ISO-8601
```

With the publishable key the app uses, `user.fraud` holds only `passed` and `device`; the score, signals and block
state are for your server (secret key, webhooks). Both fields may be missing. Like the device fields above, the
verdict only feeds MapSocket's server-side checks; the SDK doesn't change anything on the device because of it.

`user.recordedAt` is the stored location's own time (the `recordedAt` it was sent with); `user.lastSeenAt` is when
MapSocket received it, by the server's clock.

## Example app

[`example/`](example/) is a minimal app that initializes the SDK, asks for permissions, tracks once, starts and
stops tracking and shows events. Put your publishable key in `example/src/App.tsx`, then:

```sh
yarn
yarn example ios       # MAPSOCKET_IOS_PATH=/path/to/mapsocket-ios to use a local iOS SDK checkout
yarn example android
```

## Development

```sh
yarn            # install
yarn lint
yarn typecheck
yarn test       # jest, with the native module mocked
yarn prepare    # builder-bob build into lib/
```

## Links

- API reference: https://mapsocket.com/docs/api/
- iOS SDK: https://github.com/mapsocket/mapsocket-ios
- Android SDK: https://github.com/mapsocket/mapsocket-android

## License

MIT, see [LICENSE](LICENSE).
