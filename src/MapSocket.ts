import {
  NativeEventEmitter,
  NativeModules,
  type EmitterSubscription,
} from 'react-native';
import NativeMapSocket, { type Spec } from './NativeMapSocket';
import {
  ErrorCodes,
  MapSocketError,
  SECRET_KEY_MESSAGE,
  toMapSocketError,
} from './errors';
import type {
  CheckPoint,
  ContextResult,
  Coordinate,
  ElevationProfile,
  ElevationProfileOptions,
  ElevationResult,
  ElevationUnits,
  EventsPayload,
  GeoEvent,
  Geofence,
  GeofenceCheckResult,
  LocationUpdate,
  MapSocketOptions,
  Metadata,
  PermissionStatus,
  Place,
  PointCheckResult,
  SearchGeofencesOptions,
  SearchPlacesOptions,
  TrackingOptions,
  TrackingPreset,
  TrackResult,
  TripOptions,
  TripResult,
  TripStopEventData,
  TripUpdate,
} from './types';

/** SDK version, sent as `User-Agent: mapsocket-react-native/<version>` where the native SDK allows it. */
export const VERSION = '0.2.0';
export const USER_AGENT = `mapsocket-react-native/${VERSION}`;

/** Native event names (internal). */
export const NativeEvents = {
  events: 'MapSocketEvents',
  location: 'MapSocketLocation',
  error: 'MapSocketError',
} as const;

const PRESETS: readonly TrackingPreset[] = [
  'efficient',
  'responsive',
  'continuous',
];

const LOG_LEVELS = ['none', 'error', 'warning', 'info', 'debug'];

const PERMISSION_STATUSES: readonly PermissionStatus[] = [
  'notDetermined',
  'restricted',
  'denied',
  'foreground',
  'background',
];

export type MapSocketEventName = 'events' | 'location' | 'error';

export interface MapSocketListeners {
  events: (payload: EventsPayload) => void;
  location: (update: LocationUpdate) => void;
  error: (error: MapSocketError) => void;
}

/** Call it to remove the listener. */
export type Unsubscribe = () => void;

function nativeModule(): Spec {
  // New Architecture: the TurboModule. Old Architecture: the bridge module of the same name.
  const mod: Spec | null | undefined =
    NativeMapSocket ?? (NativeModules.RNMapSocket as Spec | undefined);
  if (!mod) {
    throw new MapSocketError(
      0,
      ErrorCodes.notLinked,
      "The native module 'RNMapSocket' isn't linked. Run `pod install` (iOS), rebuild the app, " +
        'and make sure you are not running in Expo Go.'
    );
  }
  return mod;
}

function invalid(message: string): MapSocketError {
  return new MapSocketError(0, ErrorCodes.invalidRequest, message);
}

async function call<T>(fn: (native: Spec) => Promise<T>): Promise<T> {
  try {
    return await fn(nativeModule());
  } catch (e) {
    throw toMapSocketError(e);
  }
}

function parse<T>(json: string): T {
  try {
    return JSON.parse(json) as T;
  } catch {
    throw new MapSocketError(
      0,
      ErrorCodes.invalidResponse,
      'The native SDK returned invalid JSON.'
    );
  }
}

async function callJson<T>(fn: (native: Spec) => Promise<string>): Promise<T> {
  return parse<T>(await call(fn));
}

function isPlainObject(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Date)
  );
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function checkCoordinate(latitude: unknown, longitude: unknown): void {
  if (
    !isFiniteNumber(latitude) ||
    !isFiniteNumber(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  ) {
    throw invalid(
      'latitude must be -90…90 and longitude -180…180 (finite numbers).'
    );
  }
}

/** Drops undefined fields and turns Dates into ISO strings. */
function compact<T extends object>(value: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    if (v === undefined) continue;
    out[k] = v instanceof Date ? v.toISOString() : v;
  }
  return out;
}

/** Validates and normalises `startTracking`'s argument into what the native side expects. */
export function normalizeTrackingOptions(
  presetOrOptions: TrackingPreset | TrackingOptions = 'responsive'
): Record<string, unknown> {
  if (typeof presetOrOptions === 'string') {
    if (!PRESETS.includes(presetOrOptions)) {
      throw invalid(
        `Unknown tracking preset '${presetOrOptions}'. Use efficient, responsive or continuous.`
      );
    }
    return { preset: presetOrOptions };
  }
  if (!isPlainObject(presetOrOptions)) {
    throw invalid('startTracking takes a preset name or an options object.');
  }
  const o = presetOrOptions as TrackingOptions;
  if (o.preset !== undefined && !PRESETS.includes(o.preset)) {
    throw invalid(
      `Unknown tracking preset '${String(o.preset)}'. Use efficient, responsive or continuous.`
    );
  }
  if (o.preset === undefined && o.desiredIntervalSeconds === undefined) {
    throw invalid(
      'Custom tracking options need desiredIntervalSeconds (or start from a preset).'
    );
  }
  if (
    o.desiredIntervalSeconds !== undefined &&
    (!isFiniteNumber(o.desiredIntervalSeconds) || o.desiredIntervalSeconds <= 0)
  ) {
    throw invalid('desiredIntervalSeconds must be a positive number.');
  }
  if (
    o.distanceFilterMeters !== undefined &&
    (!isFiniteNumber(o.distanceFilterMeters) || o.distanceFilterMeters < 0)
  ) {
    throw invalid('distanceFilterMeters must be 0 or more.');
  }
  if (
    o.desiredAccuracy !== undefined &&
    !['high', 'medium', 'low'].includes(o.desiredAccuracy)
  ) {
    throw invalid('desiredAccuracy must be high, medium or low.');
  }
  return compact(o);
}

function checkMetadata(metadata: unknown, name = 'metadata'): void {
  if (!isPlainObject(metadata)) {
    throw invalid(`${name} must be a plain object.`);
  }
  if (Object.keys(metadata as object).length > 32) {
    throw invalid(`${name} can have at most 32 keys.`);
  }
}

function checkUnits(units: unknown): void {
  if (units !== 'm' && units !== 'ft')
    throw invalid("units must be 'm' or 'ft'.");
}

function checkStringList(value: unknown, name: string): void {
  if (
    value !== undefined &&
    (!Array.isArray(value) || value.some((v) => typeof v !== 'string'))
  ) {
    throw invalid(`${name} must be an array of strings.`);
  }
}

/** `GeoEvent.tripStop`: the typed `data` of trip stop events (the ones whose `data` has a `stop`). */
function withTripStop(event: GeoEvent): GeoEvent {
  const data = event?.data;
  if (!isPlainObject(data)) return event;
  const d = data as Record<string, unknown>;
  if (!isPlainObject(d.stop)) return event;
  const tripStop = {
    stopIndex: d.stopIndex,
    stopCount: d.stopCount,
    stop: d.stop,
  } as TripStopEventData;
  return { ...event, tripStop };
}

function normalizeEvents(list: GeoEvent[] | undefined | null): GeoEvent[] {
  return Array.isArray(list) ? list.map(withTripStop) : [];
}

let emitter: NativeEventEmitter | null = null;

function eventEmitter(): NativeEventEmitter {
  if (!emitter) {
    // The module implements addListener/removeListeners, which NativeEventEmitter calls on both platforms.
    emitter = new NativeEventEmitter(
      nativeModule() as unknown as ConstructorParameters<
        typeof NativeEventEmitter
      >[0]
    );
  }
  return emitter;
}

function payloadData(payload: unknown): unknown {
  // Native sends `{ data: "<json>" }`.
  const data =
    payload && typeof payload === 'object'
      ? (payload as { data?: unknown }).data
      : payload;
  return typeof data === 'string' ? JSON.parse(data) : data;
}

/**
 * MapSocket for React Native: wraps the MapSocket iOS and Android SDKs.
 *
 * ```ts
 * await MapSocket.initialize('pk_live_example');
 * await MapSocket.setUserId('courier-118');
 * await MapSocket.requestPermissions(true);
 * await MapSocket.startTracking('responsive');
 * const off = MapSocket.on('events', ({ events }) => console.log(events));
 * ```
 */
export const MapSocket = {
  /**
   * Sets the publishable key and options, and resumes tracking if it was on when the app last ran.
   * Rejects `secret_key_not_allowed` for an `sk_` key (checked in JS, before anything reaches native code).
   * With `options.attestation`, the native SDK also starts device attestation (App Attest / Play Integrity) in the
   * background; see `MapSocketOptions.attestation` for the setup it needs.
   */
  async initialize(
    publishableKey: string,
    options: MapSocketOptions = {}
  ): Promise<void> {
    const key = typeof publishableKey === 'string' ? publishableKey.trim() : '';
    if (key.toLowerCase().startsWith('sk_')) {
      throw new MapSocketError(
        0,
        ErrorCodes.secretKeyNotAllowed,
        SECRET_KEY_MESSAGE
      );
    }
    if (key === '') {
      throw new MapSocketError(
        0,
        ErrorCodes.invalidKey,
        'A publishable key (pk_live_…) is required.'
      );
    }
    if (!isPlainObject(options)) throw invalid('options must be an object.');
    if (
      options.baseUrl !== undefined &&
      !/^https?:\/\//.test(options.baseUrl)
    ) {
      throw invalid('baseUrl must be an http(s) URL.');
    }
    if (
      options.logLevel !== undefined &&
      !LOG_LEVELS.includes(options.logLevel)
    ) {
      throw invalid('logLevel must be none, error, warning, info or debug.');
    }
    if (
      options.timeoutMs !== undefined &&
      (!isFiniteNumber(options.timeoutMs) || options.timeoutMs <= 0)
    ) {
      throw invalid('timeoutMs must be a positive number.');
    }
    if (
      options.attestation !== undefined &&
      typeof options.attestation !== 'boolean'
    ) {
      throw invalid('attestation must be true or false.');
    }
    if (
      options.cloudProjectNumber !== undefined &&
      (!Number.isSafeInteger(options.cloudProjectNumber) ||
        options.cloudProjectNumber <= 0)
    ) {
      throw invalid(
        'cloudProjectNumber must be a positive Google Cloud project number.'
      );
    }
    const nativeOptions = compact({
      baseUrl: options.baseUrl?.replace(/\/+$/, ''),
      logLevel: options.logLevel,
      timeoutMs: options.timeoutMs,
      attestation: options.attestation,
      cloudProjectNumber: options.cloudProjectNumber,
      userAgent: USER_AGENT,
    });
    await call((n) => n.initializeSdk(key, JSON.stringify(nativeOptions)));
  },

  /** Your id for the person or device (1–128 characters). Required before tracking. Persisted. `null` clears it. */
  async setUserId(userId: string | null): Promise<void> {
    if (
      userId !== null &&
      (typeof userId !== 'string' || userId.length < 1 || userId.length > 128)
    ) {
      throw invalid('userId must be 1–128 characters.');
    }
    await call((n) => n.setUserId(userId));
  },

  async getUserId(): Promise<string | null> {
    return (await call((n) => n.getUserId())) ?? null;
  },

  /** Sent as `description` with every location (≤256 characters). Persisted. `null` clears it. */
  async setDescription(description: string | null): Promise<void> {
    if (
      description !== null &&
      (typeof description !== 'string' || description.length > 256)
    ) {
      throw invalid('description must be a string of at most 256 characters.');
    }
    await call((n) => n.setDescription(description));
  },

  /** Sent as `metadata` with every location (≤32 keys). Persisted. `null` clears it. */
  async setMetadata(metadata: Metadata | null): Promise<void> {
    if (metadata !== null) checkMetadata(metadata);
    await call((n) =>
      n.setMetadata(metadata === null ? null : JSON.stringify(metadata))
    );
  },

  /**
   * Asks for location permission: while-in-use, then (with `background`) Always / background location.
   * Resolves with the resulting status. Doesn't need `initialize`.
   */
  async requestPermissions(background = false): Promise<PermissionStatus> {
    const status = await call((n) => n.requestPermissions(!!background));
    return normalizePermission(status);
  },

  /** The current location permission, without asking. */
  async getPermissionStatus(): Promise<PermissionStatus> {
    return normalizePermission(await call((n) => n.getPermissionStatus()));
  },

  /** Gets one fresh location and sends it (one `POST /v1/track`). */
  async trackOnce(): Promise<TrackResult> {
    const r = await callJson<Partial<TrackResult>>((n) => n.trackOnce());
    return {
      user: r.user ?? null,
      events: normalizeEvents(r.events),
      geofences: r.geofences ?? [],
      place: r.place ?? null,
      country: r.country ?? null,
      state: r.state ?? null,
    };
  },

  /**
   * Starts background tracking with a preset (`efficient`, `responsive`, `continuous`) or custom options.
   * Persisted: tracking resumes after the app restarts, as far as the OS allows. Default `responsive`.
   */
  async startTracking(
    presetOrOptions: TrackingPreset | TrackingOptions = 'responsive'
  ): Promise<void> {
    const options = normalizeTrackingOptions(presetOrOptions);
    await call((n) => n.startTracking(JSON.stringify(options)));
  },

  async stopTracking(): Promise<void> {
    await call((n) => n.stopTracking());
  },

  async isTracking(): Promise<boolean> {
    return !!(await call((n) => n.isTracking()));
  },

  /**
   * Listens to geofence/place/region/trip events (`events`), every handled fix (`location`) or tracking errors
   * (`error`). Returns a function that removes the listener.
   */
  on<E extends MapSocketEventName>(
    event: E,
    listener: MapSocketListeners[E]
  ): Unsubscribe {
    if (typeof listener !== 'function') {
      throw invalid('listener must be a function.');
    }
    const nativeName = NativeEvents[event];
    if (!nativeName) {
      throw invalid(
        `Unknown event '${String(event)}'. Use events, location or error.`
      );
    }
    let subscription: EmitterSubscription | null = eventEmitter().addListener(
      nativeName,
      (payload: unknown) => {
        let value: unknown;
        try {
          value = payloadData(payload);
        } catch {
          return;
        }
        if (event === 'error') {
          (listener as MapSocketListeners['error'])(
            // Native sends { status, code, message, retryAfter }: the same shape as a rejection's userInfo.
            toMapSocketError({ userInfo: value })
          );
        } else if (event === 'events') {
          const p = (value ?? {}) as Partial<EventsPayload>;
          (listener as MapSocketListeners['events'])({
            events: normalizeEvents(p.events),
            user: p.user ?? null,
          });
        } else {
          (listener as MapSocketListeners['location'])(value as LocationUpdate);
        }
      }
    );
    return () => {
      subscription?.remove();
      subscription = null;
    };
  },

  /** The geofences, place, country and state at a point (`GET /v1/context`). */
  async getContext(
    latitude: number,
    longitude: number
  ): Promise<ContextResult> {
    checkCoordinate(latitude, longitude);
    const r = await callJson<Partial<ContextResult>>((n) =>
      n.getContext(latitude, longitude)
    );
    return {
      geofences: r.geofences ?? [],
      place: r.place ?? null,
      country: r.country ?? null,
      state: r.state ?? null,
    };
  },

  /** Places near a point, nearest first (`GET /v1/search/places`). */
  async searchPlaces(
    latitude: number,
    longitude: number,
    options: SearchPlacesOptions = {}
  ): Promise<Place[]> {
    checkCoordinate(latitude, longitude);
    if (!isPlainObject(options)) throw invalid('options must be an object.');
    if (
      options.radius !== undefined &&
      (!isFiniteNumber(options.radius) || options.radius <= 0)
    ) {
      throw invalid('radius must be a positive number of meters.');
    }
    if (
      options.limit !== undefined &&
      (!Number.isInteger(options.limit) || options.limit < 1)
    ) {
      throw invalid('limit must be a positive integer.');
    }
    const r = await callJson<Place[] | { places?: Place[] }>((n) =>
      n.searchPlaces(latitude, longitude, JSON.stringify(compact(options)))
    );
    return Array.isArray(r) ? r : (r.places ?? []);
  },

  /** Ground elevation for 1–100 points (`GET /v1/elevation`). */
  async getElevation(
    points: Coordinate[],
    units: ElevationUnits = 'm'
  ): Promise<ElevationResult> {
    if (!Array.isArray(points) || points.length < 1 || points.length > 100) {
      throw invalid('getElevation takes 1–100 points.');
    }
    points.forEach((p) => checkCoordinate(p?.latitude, p?.longitude));
    checkUnits(units);
    const plain = points.map((p) => ({
      latitude: p.latitude,
      longitude: p.longitude,
    }));
    return callJson<ElevationResult>((n) =>
      n.getElevation(JSON.stringify(plain), units)
    );
  },

  /**
   * The elevation profile along a line: evenly spaced samples, the line's length, the lowest and highest point, and
   * the total ascent and descent (`POST /v1/elevation/profile`; one API call, whatever the line's length).
   *
   * `line` is 2–1,000 points in order, or an encoded polyline (Google's encoding, such as a routing engine returns;
   * 2–1,000 points, at most 20,000 characters, `precision` 5 or 6). Give at most one of `samples` and `spacing`.
   */
  async getElevationProfile(
    line: Coordinate[] | string,
    options: ElevationProfileOptions = {}
  ): Promise<ElevationProfile> {
    if (!isPlainObject(options)) throw invalid('options must be an object.');
    const { samples, spacing, precision, units = 'm' } = options;
    const request: Record<string, unknown> = {};
    if (typeof line === 'string') {
      if (line.length < 1 || line.length > 20000) {
        throw invalid('polyline must be 1–20,000 characters.');
      }
      if (precision !== undefined && precision !== 5 && precision !== 6) {
        throw invalid('precision must be 5 or 6.');
      }
      request.polyline = line;
      if (precision !== undefined) request.precision = precision;
    } else {
      if (!Array.isArray(line) || line.length < 2 || line.length > 1000) {
        throw invalid(
          'getElevationProfile takes a line of 2–1,000 points or a polyline.'
        );
      }
      if (precision !== undefined) {
        throw invalid('precision is for a polyline only.');
      }
      line.forEach((p) => checkCoordinate(p?.latitude, p?.longitude));
      request.line = line.map((p) => ({
        latitude: p.latitude,
        longitude: p.longitude,
      }));
    }
    if (samples !== undefined && spacing !== undefined) {
      throw invalid('Give samples or spacing, not both.');
    }
    if (
      samples !== undefined &&
      (!Number.isInteger(samples) || samples < 2 || samples > 100)
    ) {
      throw invalid('samples must be an integer, 2–100.');
    }
    if (spacing !== undefined && (!isFiniteNumber(spacing) || spacing < 1)) {
      throw invalid('spacing must be at least 1 meter.');
    }
    checkUnits(units);
    if (samples !== undefined) request.samples = samples;
    if (spacing !== undefined) request.spacing = spacing;
    request.units = units;
    const r = await callJson<Partial<ElevationProfile>>((n) =>
      n.getElevationProfile(JSON.stringify(request))
    );
    return {
      units: r.units ?? units,
      length: r.length ?? 0,
      minElevation: r.minElevation ?? null,
      maxElevation: r.maxElevation ?? null,
      ascent: r.ascent ?? null,
      descent: r.descent ?? null,
      elevations: (r.elevations ?? []).map((e) => ({
        ...e,
        elevation: e.elevation ?? null,
      })),
    };
  },

  /**
   * The project's geofences near a point, nearest first, each with its `distance` (meters to its edge, 0 inside).
   * `GET /v1/search/geofences`. Doesn't track anyone or fire events.
   */
  async searchGeofences(
    latitude: number,
    longitude: number,
    options: SearchGeofencesOptions = {}
  ): Promise<Geofence[]> {
    checkCoordinate(latitude, longitude);
    if (!isPlainObject(options)) throw invalid('options must be an object.');
    if (
      options.radius !== undefined &&
      (!isFiniteNumber(options.radius) || options.radius <= 0)
    ) {
      throw invalid('radius must be a positive number of meters.');
    }
    if (
      options.limit !== undefined &&
      (!Number.isInteger(options.limit) || options.limit < 1)
    ) {
      throw invalid('limit must be a positive integer.');
    }
    checkStringList(options.tags, 'tags');
    const r = await callJson<Geofence[] | { geofences?: Geofence[] }>((n) =>
      n.searchGeofences(latitude, longitude, JSON.stringify(compact(options)))
    );
    return Array.isArray(r) ? r : (r.geofences ?? []);
  },

  /**
   * Which of the project's enabled geofences each of 1–1,000 points is inside (`POST /v1/geofences/check`), in the
   * order of `points`. `tag` keeps only geofences with that tag. Doesn't track anyone or fire events.
   */
  async checkPoints(
    points: CheckPoint[],
    tag?: string
  ): Promise<PointCheckResult[]> {
    if (!Array.isArray(points) || points.length < 1 || points.length > 1000) {
      throw invalid('checkPoints takes 1–1,000 points.');
    }
    const plain = points.map((p) => {
      checkCoordinate(p?.latitude, p?.longitude);
      if (
        p.id !== undefined &&
        p.id !== null &&
        (typeof p.id !== 'string' || p.id.length > 128)
      ) {
        throw invalid('A point id must be a string of at most 128 characters.');
      }
      return compact({
        id: p.id ?? undefined,
        latitude: p.latitude,
        longitude: p.longitude,
      });
    });
    if (tag !== undefined && (typeof tag !== 'string' || tag === '')) {
      throw invalid('tag must be a non-empty string.');
    }
    const r = await callJson<
      Partial<PointCheckResult>[] | { results?: Partial<PointCheckResult>[] }
    >((n) => n.checkPoints(JSON.stringify(plain), tag ?? null));
    const results = Array.isArray(r) ? r : (r.results ?? []);
    return results.map((p) => {
      const geofences = p.geofences ?? [];
      return {
        id: p.id ?? null,
        latitude: p.latitude as number,
        longitude: p.longitude as number,
        inside: p.inside ?? geofences.length > 0,
        geofences,
      };
    });
  },

  /**
   * Whether a point is inside one geofence, and how far it is from its edge
   * (`GET /v1/geofences/{tag}/{externalId}/check`). It checks a disabled geofence too. Rejects 404 `not_found` when
   * the project has no such geofence. Doesn't track anyone or fire events.
   */
  async checkGeofence(
    tag: string,
    externalId: string,
    latitude: number,
    longitude: number
  ): Promise<GeofenceCheckResult> {
    if (
      typeof tag !== 'string' ||
      tag === '' ||
      typeof externalId !== 'string' ||
      externalId === ''
    ) {
      throw invalid('tag and externalId are required.');
    }
    checkCoordinate(latitude, longitude);
    const r = await callJson<Partial<GeofenceCheckResult>>((n) =>
      n.checkGeofence(tag, externalId, latitude, longitude)
    );
    return {
      inside: !!r.inside,
      distance: r.distance ?? null,
      geofence: r.geofence ?? null,
    };
  },

  /** Starts a trip for the current user and remembers it as the active trip. */
  async startTrip(options: TripOptions): Promise<TripResult> {
    if (!isPlainObject(options))
      throw invalid('startTrip takes an options object.');
    if (
      typeof options.externalId !== 'string' ||
      options.externalId.length < 1 ||
      options.externalId.length > 128
    ) {
      throw invalid('externalId must be 1–128 characters.');
    }
    if (options.metadata !== undefined) checkMetadata(options.metadata);
    return tripResult(
      await callJson<Partial<TripResult>>((n) =>
        n.startTrip(JSON.stringify(compact(options)))
      )
    );
  },

  /** Updates a trip (default: the active one). */
  async updateTrip(update: TripUpdate, tripId?: string): Promise<TripResult> {
    if (!isPlainObject(update) || typeof update.status !== 'string') {
      throw invalid('updateTrip takes an update with a status.');
    }
    if (update.metadata !== undefined) checkMetadata(update.metadata);
    return tripResult(
      await callJson<Partial<TripResult>>((n) =>
        n.updateTrip(JSON.stringify(compact(update)), tripId ?? null)
      )
    );
  },

  /** Sets a trip (default: the active one) to `completed`. */
  async completeTrip(tripId?: string): Promise<TripResult> {
    return tripResult(
      await callJson<Partial<TripResult>>((n) => n.completeTrip(tripId ?? null))
    );
  },

  /** Sets a trip (default: the active one) to `canceled`. */
  async cancelTrip(tripId?: string): Promise<TripResult> {
    return tripResult(
      await callJson<Partial<TripResult>>((n) => n.cancelTrip(tripId ?? null))
    );
  },

  /** The trip started with `startTrip`, until it is completed or canceled. */
  async getActiveTripId(): Promise<string | null> {
    return (await call((n) => n.getActiveTripId())) ?? null;
  },
};

function tripResult(r: Partial<TripResult>): TripResult {
  if (!r.trip) {
    throw new MapSocketError(
      0,
      ErrorCodes.invalidResponse,
      'The trip response has no trip.'
    );
  }
  return { trip: r.trip, events: normalizeEvents(r.events) };
}

function normalizePermission(status: string): PermissionStatus {
  return (PERMISSION_STATUSES as readonly string[]).includes(status)
    ? (status as PermissionStatus)
    : 'denied';
}

/** Test hook: forget the cached NativeEventEmitter. */
export function __resetForTests(): void {
  emitter = null;
}
