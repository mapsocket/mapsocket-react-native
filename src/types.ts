/** Any JSON value (metadata and free-form API fields). */
export type JSONValue =
  string | number | boolean | null | JSONValue[] | { [key: string]: JSONValue };

export type Metadata = { [key: string]: JSONValue };

export type LogLevel = 'none' | 'error' | 'warning' | 'info' | 'debug';

export interface MapSocketOptions {
  /** API origin without `/v1`. Default `https://api.mapsocket.com`. */
  baseUrl?: string;
  /** Native console verbosity. Default `warning`. */
  logLevel?: LogLevel;
  /** Per-request timeout in milliseconds. Default 10000. */
  timeoutMs?: number;
  /**
   * Device attestation for MapSocket's fraud checks. Default `false`: nothing changes until you turn it on.
   *
   * - iOS: Apple's App Attest. Add the **App Attest** capability in Xcode (entitlement
   *   `com.apple.developer.devicecheck.appattest-environment`) and set your Team ID and bundle ID in the MapSocket
   *   dashboard.
   * - Android: Google Play Integrity. Link a Google Cloud project to the app in the Play Console, upload that
   *   project's service account key and your package name in the MapSocket dashboard, and set `cloudProjectNumber`
   *   if the app is distributed outside Google Play. Needs Android 7.0 (API 24) or later.
   *
   * It isn't on the free Sandbox: it needs pay as you go. The native SDKs run it in the background, never delay
   * tracking, and skip it silently where it can't run (iOS Simulator, Android emulators without the Play Store, older
   * devices). The verdict comes back as `user.fraud.device` on track results.
   */
  attestation?: boolean;
  /**
   * Android only: the number of the Google Cloud project with the Play Integrity API, for apps distributed outside
   * Google Play. Apps on Google Play use the project linked in the Play Console and leave it out. iOS ignores it.
   */
  cloudProjectNumber?: number;
}

/** Location permission. Android reports `denied` both before asking and after a refusal. */
export type PermissionStatus =
  'notDetermined' | 'restricted' | 'denied' | 'foreground' | 'background';

export type TrackingPreset = 'efficient' | 'responsive' | 'continuous';

export type DesiredAccuracy = 'high' | 'medium' | 'low';

/**
 * Custom tracking options. Start from `preset` (default: none, i.e. custom) and override any field.
 * Without a preset, `desiredIntervalSeconds` is required.
 */
export interface TrackingOptions {
  preset?: TrackingPreset;
  /** Minimum time between two sent locations while moving. */
  desiredIntervalSeconds?: number;
  /** Minimum movement between fixes, meters. */
  distanceFilterMeters?: number;
  desiredAccuracy?: DesiredAccuracy;
  /** After one `stopped=true` location, send nothing until the device moves. */
  stopWhenStationary?: boolean;
  /** iOS only: use the significant-change service. */
  useSignificantLocationChanges?: boolean;
  /** Android only: run as a foreground service with a notification (the `continuous` preset does). */
  foregroundService?: boolean;
  /** Android only: foreground-service notification title. */
  notificationTitle?: string;
  /** Android only: foreground-service notification text. */
  notificationText?: string;
}

export interface Coordinate {
  latitude: number;
  longitude: number;
}

/** GeoJSON point: `coordinates` is `[longitude, latitude]`. */
export interface GeoPoint {
  type?: string;
  coordinates: [number, number] | number[];
}

/** Event types the API sends. Unknown future types arrive as plain strings. */
export type KnownEventType =
  | 'user.entered_geofence'
  | 'user.exited_geofence'
  | 'user.dwelled_in_geofence'
  | 'user.entered_place'
  | 'user.exited_place'
  | 'user.entered_region_country'
  | 'user.exited_region_country'
  | 'user.entered_region_state'
  | 'user.exited_region_state'
  | 'user.entered_beacon'
  | 'user.exited_beacon'
  | 'user.started_trip'
  | 'user.updated_trip'
  | 'user.approaching_trip_destination'
  | 'user.arrived_at_trip_destination'
  | 'user.arrived_at_wrong_trip_destination'
  /** Trips with stops: the current stop's ETA reached the approaching threshold. The stop is in `data`. */
  | 'user.approaching_trip_stop'
  /** Trips with stops: the user reached the current stop. For the last stop it comes with `arrived_at_trip_destination`. */
  | 'user.arrived_at_trip_stop'
  | 'user.stopped_trip'
  /** The fix failed the project's fraud checks. */
  | 'user.failed_fraud_check';

// `string & {}` keeps editor autocompletion for the known values while accepting any string.
export type EventType = KnownEventType | (string & {});

export interface Chain {
  slug?: string;
  name?: string;
}

/** The short form of a geofence that events, users and geofence checks carry. */
export interface GeofenceRef {
  id: string;
  tag?: string;
  externalId?: string;
  /** Your project id for the geofence's task; only there when it has one (set from your server). */
  externalProjectId?: string;
  /** Your task id; only there when the geofence has one. */
  externalTaskId?: string;
  description?: string;
  /** Not in geofence check results. */
  metadata?: Metadata;
}

export interface Geofence {
  id: string;
  type?: string;
  tag?: string;
  externalId?: string;
  description?: string | null;
  metadata?: Metadata;
  geometry?: JSONValue;
  radius?: number | null;
  center?: GeoPoint | null;
  minutes?: number | null;
  mode?: string | null;
  dwellThresholdMinutes?: number | null;
  enabled?: boolean;
  userIds?: string[] | null;
  stopDetection?: boolean;
  operatingHours?: JSONValue;
  timezone?: string | null;
  currentlyOperating?: boolean | null;
  disableAfter?: string | null;
  deleteAfter?: string | null;
  createdAt?: string;
  updatedAt?: string;
  /** Your project id for the geofence's task, or null. */
  externalProjectId?: string | null;
  /** Your task id, or null. */
  externalTaskId?: string | null;
  /** `searchGeofences` only: meters from the search point to the geofence's edge (0 inside). */
  distance?: number | null;
  [key: string]: unknown;
}

export interface PlaceRef {
  id?: string;
  name?: string;
  chain?: Chain | null;
  categories?: string[];
}

export interface Region {
  type?: string;
  code: string;
  name: string;
  flag?: string | null;
  allowed?: boolean | null;
}

export interface GeoEvent {
  id: string;
  type: EventType;
  userId: string;
  deviceId?: string | null;
  geofence?: GeofenceRef | null;
  place?: PlaceRef | null;
  region?: Region | null;
  beacon?: JSONValue;
  /** The trip a trip event is about (a short form of `Trip`; `currentStopIndex` and `stopCount` for trips with stops). */
  trip?: GeoEventTrip | null;
  location?: GeoPoint | null;
  accuracy?: number | null;
  /** 1 (low) – 3 (high). */
  confidence?: number | null;
  /** Seconds spent inside (exit / dwell events). */
  duration?: number | null;
  currentlyOperating?: boolean | null;
  verification?: string | null;
  createdAt?: string;
  actualCreatedAt?: string | null;
  /**
   * Extra facts for some event types; null for the others. `user.approaching_trip_stop`, `user.arrived_at_trip_stop`
   * and the `user.updated_trip` a skipped stop sends carry the stop (`TripStopEventData`).
   */
  data?: TripStopEventData | { [key: string]: JSONValue } | null;
  /**
   * `data` of `user.approaching_trip_stop`, `user.arrived_at_trip_stop` and the `user.updated_trip` a skipped stop
   * sends, typed; absent for other events. Set by this package from `data`.
   */
  tripStop?: TripStopEventData;
  [key: string]: unknown;
}

/** `GeoEvent.trip`: the short form of the trip a trip event is about. */
export interface GeoEventTrip {
  id: string;
  externalId?: string;
  status?: TripStatus | string;
  mode?: TripMode | string | null;
  destinationGeofenceTag?: string | null;
  destinationGeofenceExternalId?: string | null;
  eta?: TripEta | null;
  metadata?: Metadata | null;
  /** Only there when the trip has them. */
  externalProjectId?: string;
  externalTaskId?: string;
  /** Trips with stops only. */
  currentStopIndex?: number | null;
  stopCount?: number;
  [key: string]: unknown;
}

/** Which stop a trip stop event is about (`GeoEvent.tripStop`). */
export interface TripStopEventData {
  /** From 0. */
  stopIndex: number;
  stopCount: number;
  stop: TripStop;
}

export interface TrackedUser {
  userId: string;
  deviceId?: string | null;
  description?: string | null;
  location?: GeoPoint | null;
  accuracy?: number | null;
  stopped?: boolean | null;
  geofenceIds?: string[];
  geofences?: GeofenceRef[];
  place?: PlaceRef | null;
  country?: Region | null;
  state?: Region | null;
  metadata?: Metadata | null;
  /** ISO-8601. The stored location's own time (the `recordedAt` it was sent with). */
  recordedAt?: string | null;
  /** ISO-8601. When MapSocket last received a fix for this user, by the server's clock. */
  lastSeenAt?: string | null;
  updatedAt?: string | null;
  /** The user's active trip (started, approaching or arrived), or null. With a publishable key its stops have no `metadata`. */
  trip?: Trip | null;
  /** The fraud check on the user's last fix, when the API sends one. */
  fraud?: UserFraud | null;
  [key: string]: unknown;
}

/** Device attestation verdicts. Values the API adds later arrive as plain strings. */
export type AttestationVerdict =
  'passed' | 'failed' | 'unknown' | (string & {});

/** `user.fraud.device`: the server's verdict on the device's last attestation. */
export interface DeviceAttestation {
  /** `ios` or `android`. */
  platform?: 'ios' | 'android' | (string & {}) | null;
  verdict: AttestationVerdict;
  /** ISO-8601, when the verdict was made. */
  attestedAt?: string | null;
  /** ISO-8601, when the verdict stops counting; null when unknown. */
  expiresAt?: string | null;
  [key: string]: unknown;
}

/**
 * `user.fraud` in a track result. With the publishable key the app uses, the API sends only `passed` and `device`;
 * the score, signals and block state go to your server (secret key, webhooks). Both may be missing.
 */
export interface UserFraud {
  /** Whether the fix passed the project's fraud checks. */
  passed?: boolean | null;
  /** The device's last attestation; null or missing when the device hasn't attested. */
  device?: DeviceAttestation | null;
  [key: string]: unknown;
}

/** `POST /v1/track` response. */
export interface TrackResult {
  user: TrackedUser | null;
  events: GeoEvent[];
  geofences: Geofence[];
  place: PlaceRef | null;
  country: Region | null;
  state: Region | null;
}

/** `GET /v1/context` response. */
export interface ContextResult {
  geofences: Geofence[];
  place: PlaceRef | null;
  country: Region | null;
  state: Region | null;
}

export interface Place {
  id: string;
  name?: string;
  chain?: Chain | null;
  categories?: string[];
  geometry?: JSONValue;
  source?: string | null;
  /** Meters from the search point. */
  distance?: number | null;
  [key: string]: unknown;
}

export interface SearchPlacesOptions {
  /** Meters, default 1000, max 10000. */
  radius?: number;
  /** Default 10, max 100. */
  limit?: number;
  chains?: string[];
  categories?: string[];
}

export type ElevationUnits = 'm' | 'ft';

export interface Elevation {
  latitude: number;
  longitude: number;
  /** Null where there is no data (e.g. open sea). */
  elevation: number | null;
}

export interface ElevationResult {
  units: ElevationUnits | string;
  elevations: Elevation[];
}

/**
 * `getElevationProfile` options. Give at most one of `samples` and `spacing`; with neither, the API takes 100 samples.
 */
export interface ElevationProfileOptions {
  /** How many evenly spaced samples, 2–100 (the first at the start, the last at the end). */
  samples?: number;
  /** Meters between samples (at least 1), plus one at the end; at most 100 samples that way. */
  spacing?: number;
  /** Polyline only: the decimal places it was encoded with, 5 (the API's default) or 6. */
  precision?: 5 | 6;
  /** For elevations and totals. Distances and `length` are always meters. Default `m`. */
  units?: ElevationUnits;
}

/** One sample along an elevation profile. */
export interface ElevationProfilePoint {
  latitude: number;
  longitude: number;
  /** Meters along the line from its start. */
  distance: number;
  /** In the profile's units; null where there is no data. */
  elevation: number | null;
}

/** `POST /v1/elevation/profile` response. */
export interface ElevationProfile {
  /** `m` or `ft`: elevations, min/max, ascent and descent. */
  units: ElevationUnits | string;
  /** The line's length in meters. */
  length: number;
  /** The four totals skip samples without data, and are null when no sample has any. */
  minElevation: number | null;
  maxElevation: number | null;
  /** Rises of 2 m or more between counted samples, added up. */
  ascent: number | null;
  descent: number | null;
  elevations: ElevationProfilePoint[];
}

export interface SearchGeofencesOptions {
  /** Meters, 1–50,000. Default 1000. */
  radius?: number;
  /** Only geofences with one of these tags. */
  tags?: string[];
  /** 1–100. Default 50. */
  limit?: number;
}

/** A point for `checkPoints`. */
export interface CheckPoint {
  latitude: number;
  longitude: number;
  /** Yours (at most 128 characters), echoed back in the result. */
  id?: string;
}

/** One point's answer from `checkPoints`, in input order. */
export interface PointCheckResult {
  id: string | null;
  latitude: number;
  longitude: number;
  inside: boolean;
  /** The enabled geofences that contain the point, in their short form (no metadata). */
  geofences: GeofenceRef[];
}

/** The answer from `checkGeofence`. */
export interface GeofenceCheckResult {
  inside: boolean;
  /** Meters from the point to the geofence's edge; 0 inside. */
  distance: number | null;
  /** `id`, `tag`, `externalId`, `description`, and `externalProjectId` / `externalTaskId` when it has a task. */
  geofence: GeofenceRef | null;
}

export type TripMode = 'foot' | 'bike' | 'car' | 'truck' | 'motorbike';

export type TripStatus =
  'started' | 'approaching' | 'arrived' | 'completed' | 'canceled' | 'expired';

export type TripStopStatus = 'pending' | 'approaching' | 'arrived' | 'skipped';

/** Minutes and meters to a trip's destination or current stop. */
export interface TripEta {
  /** Minutes. */
  duration?: number | null;
  /** Meters. */
  distance?: number | null;
  /** `routing` or `estimate`. */
  source?: string | null;
}

/**
 * One of a trip's stops. Trips with stops are planned by your server with its secret key; the app only reads them
 * (`Trip.stops`). A publishable key's responses leave out the stop's `metadata`.
 */
export interface TripStop {
  /** The stop's place in the trip, from 0. */
  index: number;
  /** Yours, or null. */
  externalId?: string | null;
  /** A geofence stop's geofence; both null for a point stop. */
  geofenceTag?: string | null;
  geofenceExternalId?: string | null;
  /** The point given, a circle geofence's center, or a point on another geofence. */
  location?: GeoPoint | null;
  /** Point stops: meters from `location` that count as there. Null for geofence stops. */
  radius?: number | null;
  status: TripStopStatus | string;
  approachingAt?: string | null;
  arrivedAt?: string | null;
  skippedAt?: string | null;
  /** The current stop only: the ETA from the user's last location. */
  eta?: TripEta | null;
  metadata?: Metadata;
  [key: string]: unknown;
}

/**
 * Starts a single-destination trip. Trips with stops, and trips linked to your project and task ids, need a secret
 * key: start those from your server. The app sees their `stops`, `currentStopIndex`, `externalProjectId` and
 * `externalTaskId` in `Trip`.
 */
export interface TripOptions {
  /** Your id for the trip, e.g. an order number (1–128 characters). */
  externalId: string;
  destinationGeofenceTag?: string;
  destinationGeofenceExternalId?: string;
  /** Default `car` on the server. */
  mode?: TripMode;
  /** ETA in minutes at which the trip becomes approaching (1–120). */
  approachingThreshold?: number;
  /** ISO-8601 date-time (or a Date). Enables delay tracking. */
  scheduledArrivalAt?: string | Date;
  metadata?: Metadata;
}

export interface TripUpdate {
  status: Exclude<TripStatus, 'expired'>;
  mode?: TripMode;
  destinationGeofenceTag?: string;
  destinationGeofenceExternalId?: string;
  approachingThreshold?: number;
  scheduledArrivalAt?: string | Date;
  metadata?: Metadata;
}

export interface Trip {
  id: string;
  externalId: string;
  userId: string;
  mode?: TripMode | string | null;
  status: TripStatus | string;
  destinationGeofenceTag?: string | null;
  destinationGeofenceExternalId?: string | null;
  destinationLocation?: GeoPoint | null;
  approachingThreshold?: number | null;
  scheduledArrivalAt?: string | null;
  metadata?: Metadata | null;
  eta?: TripEta | null;
  delay?: {
    scheduledArrivalTimeDelay?: number | null;
    delayed?: boolean | null;
  } | null;
  startedAt?: string | null;
  approachingAt?: string | null;
  arrivedAt?: string | null;
  endedAt?: string | null;
  /** Your project id, when your server linked the trip to a task; else null. */
  externalProjectId?: string | null;
  /** Your task id, when your server linked the trip to a task; else null. */
  externalTaskId?: string | null;
  /**
   * Trips with stops only: the stops in order, the last being the destination (the trip's destination fields,
   * `status`, `eta` and `delay` are about it). Absent for a single-destination trip.
   */
  stops?: TripStop[];
  /** Trips with stops: the first stop still pending or approaching; null once every stop is done. */
  currentStopIndex?: number | null;
  [key: string]: unknown;
}

export interface TripResult {
  trip: Trip;
  events: GeoEvent[];
}

export type LocationUpdateStatus = 'sent' | 'queued' | 'skipped' | 'failed';

export interface LocationFix {
  latitude: number;
  longitude: number;
  /** Horizontal accuracy in meters, when the OS reported one. */
  accuracy: number | null;
  /** When the fix was taken, ISO-8601. */
  recordedAt: string;
  /** Meters per second, when the OS reported one. */
  speed: number | null;
  /** The OS flagged the fix as simulated / from a mock provider. */
  mocked: boolean;
}

/** Every fix the SDK handled, sent or not (`on('location')`). */
export interface LocationUpdate {
  location: LocationFix;
  stopped: boolean;
  status: LocationUpdateStatus;
  /** `too_old`, `too_inaccurate`, `throttled`, `stationary`, `invalid` when skipped. */
  skipReason: string | null;
}

/** `on('events')` payload: the events from one track call (or trip change), and the user after it. */
export interface EventsPayload {
  events: GeoEvent[];
  user: TrackedUser | null;
}
