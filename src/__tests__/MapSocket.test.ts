import { DeviceEventEmitter } from 'react-native';

const mockNative = {
  initializeSdk: jest.fn(),
  setUserId: jest.fn(),
  getUserId: jest.fn(),
  setDescription: jest.fn(),
  setMetadata: jest.fn(),
  requestPermissions: jest.fn(),
  getPermissionStatus: jest.fn(),
  trackOnce: jest.fn(),
  startTracking: jest.fn(),
  stopTracking: jest.fn(),
  isTracking: jest.fn(),
  getContext: jest.fn(),
  searchPlaces: jest.fn(),
  getElevation: jest.fn(),
  startTrip: jest.fn(),
  updateTrip: jest.fn(),
  completeTrip: jest.fn(),
  cancelTrip: jest.fn(),
  getActiveTripId: jest.fn(),
  addListener: jest.fn(),
  removeListeners: jest.fn(),
};

// A getter: jest.mock is hoisted above `mockNative`'s initialisation.
jest.mock('../NativeMapSocket', () => ({
  __esModule: true,
  get default() {
    return mockNative;
  },
}));

import MapSocket, {
  MapSocketError,
  SECRET_KEY_MESSAGE,
  USER_AGENT,
  type EventsPayload,
  type LocationUpdate,
} from '../index';
import { __resetForTests } from '../MapSocket';

/** What the native modules reject with: RN's promise error, code + userInfo. */
function nativeError(
  code: string,
  message: string,
  userInfo: Record<string, unknown>
) {
  return Object.assign(new Error(message), { code, userInfo });
}

const trackJson = JSON.stringify({
  user: { userId: 'courier-118', stopped: false },
  events: [
    {
      id: 'evt_1',
      type: 'user.entered_geofence',
      userId: 'courier-118',
      geofence: { id: 'geo_1', tag: 'store', externalId: '42' },
    },
  ],
  geofences: [{ id: 'geo_1', tag: 'store', externalId: '42' }],
  place: null,
  country: { code: 'JP', name: 'Japan' },
  state: null,
});

const tripJson = JSON.stringify({
  trip: { id: 'trp_1', externalId: 'order-7', userId: 'u', status: 'started' },
  events: [],
});

beforeEach(() => {
  jest.clearAllMocks();
  for (const fn of Object.values(mockNative)) {
    fn.mockResolvedValue(undefined);
  }
  mockNative.addListener.mockReturnValue(undefined);
  mockNative.removeListeners.mockReturnValue(undefined);
  __resetForTests();
});

describe('initialize', () => {
  it('passes the key and options as JSON, with the React Native user agent', async () => {
    await MapSocket.initialize('  pk_live_example ', {
      baseUrl: 'https://api.example.test/',
      logLevel: 'debug',
      timeoutMs: 5000,
    });
    expect(mockNative.initializeSdk).toHaveBeenCalledTimes(1);
    const [key, json] = mockNative.initializeSdk.mock.calls[0];
    expect(key).toBe('pk_live_example');
    expect(JSON.parse(json)).toEqual({
      baseUrl: 'https://api.example.test',
      logLevel: 'debug',
      timeoutMs: 5000,
      userAgent: 'mapsocket-react-native/0.1.2',
    });
    expect(USER_AGENT).toBe('mapsocket-react-native/0.1.2');
  });

  it('sends only the user agent when no options are given', async () => {
    await MapSocket.initialize('pk_live_example');
    expect(JSON.parse(mockNative.initializeSdk.mock.calls[0][1])).toEqual({
      userAgent: USER_AGENT,
    });
  });

  it.each(['sk_live_example', ' sk_test_example', 'SK_LIVE_EXAMPLE'])(
    'refuses secret key %p without calling native code',
    async (key) => {
      const err = await MapSocket.initialize(key).catch((e) => e);
      expect(err).toBeInstanceOf(MapSocketError);
      expect(err.code).toBe('secret_key_not_allowed');
      expect(err.status).toBe(0);
      expect(err.message).toBe(SECRET_KEY_MESSAGE);
      expect(mockNative.initializeSdk).not.toHaveBeenCalled();
    }
  );

  it('refuses an empty key', async () => {
    await expect(MapSocket.initialize('')).rejects.toMatchObject({
      code: 'invalid_key',
    });
    expect(mockNative.initializeSdk).not.toHaveBeenCalled();
  });

  it('validates options', async () => {
    await expect(
      MapSocket.initialize('pk_live_example', { baseUrl: 'ftp://x' })
    ).rejects.toMatchObject({ code: 'invalid_request' });
    await expect(
      MapSocket.initialize('pk_live_example', { logLevel: 'loud' as any })
    ).rejects.toMatchObject({ code: 'invalid_request' });
    await expect(
      MapSocket.initialize('pk_live_example', { timeoutMs: 0 })
    ).rejects.toMatchObject({ code: 'invalid_request' });
    expect(mockNative.initializeSdk).not.toHaveBeenCalled();
  });

  it('passes attestation and cloudProjectNumber through, off unless set', async () => {
    await MapSocket.initialize('pk_live_example', {
      attestation: true,
      cloudProjectNumber: 123456789012,
    });
    expect(JSON.parse(mockNative.initializeSdk.mock.calls[0][1])).toEqual({
      attestation: true,
      cloudProjectNumber: 123456789012,
      userAgent: USER_AGENT,
    });

    await MapSocket.initialize('pk_live_example', { attestation: false });
    expect(JSON.parse(mockNative.initializeSdk.mock.calls[1][1])).toEqual({
      attestation: false,
      userAgent: USER_AGENT,
    });
  });

  it('validates the attestation options', async () => {
    await expect(
      MapSocket.initialize('pk_live_example', { attestation: 'yes' as any })
    ).rejects.toMatchObject({ code: 'invalid_request' });
    for (const cloudProjectNumber of [0, -1, 1.5, NaN, 2 ** 60]) {
      await expect(
        MapSocket.initialize('pk_live_example', { cloudProjectNumber })
      ).rejects.toMatchObject({ code: 'invalid_request' });
    }
    expect(mockNative.initializeSdk).not.toHaveBeenCalled();
  });

  it('maps a native rejection to MapSocketError', async () => {
    mockNative.initializeSdk.mockRejectedValue(
      nativeError('invalid_key', 'Bad key', { status: 0, code: 'invalid_key' })
    );
    const err = await MapSocket.initialize('pk_live_example').catch((e) => e);
    expect(err).toBeInstanceOf(MapSocketError);
    expect(err).toMatchObject({
      status: 0,
      code: 'invalid_key',
      message: 'Bad key',
    });
  });
});

describe('user, description, metadata', () => {
  it('passes userId and null through', async () => {
    await MapSocket.setUserId('courier-118');
    await MapSocket.setUserId(null);
    expect(mockNative.setUserId.mock.calls).toEqual([['courier-118'], [null]]);
  });

  it('rejects bad user ids in JS', async () => {
    await expect(MapSocket.setUserId('')).rejects.toMatchObject({
      code: 'invalid_request',
    });
    await expect(MapSocket.setUserId('x'.repeat(129))).rejects.toMatchObject({
      code: 'invalid_request',
    });
    expect(mockNative.setUserId).not.toHaveBeenCalled();
  });

  it('getUserId returns null when unset', async () => {
    mockNative.getUserId.mockResolvedValue(null);
    expect(await MapSocket.getUserId()).toBeNull();
    mockNative.getUserId.mockResolvedValue('u1');
    expect(await MapSocket.getUserId()).toBe('u1');
  });

  it('checks description length', async () => {
    await MapSocket.setDescription('Courier 118');
    expect(mockNative.setDescription).toHaveBeenCalledWith('Courier 118');
    await expect(
      MapSocket.setDescription('x'.repeat(257))
    ).rejects.toMatchObject({ code: 'invalid_request' });
  });

  it('serialises metadata and checks the 32-key limit', async () => {
    await MapSocket.setMetadata({ vehicle: 'bike', shift: 2, tags: ['a'] });
    expect(JSON.parse(mockNative.setMetadata.mock.calls[0][0])).toEqual({
      vehicle: 'bike',
      shift: 2,
      tags: ['a'],
    });
    await MapSocket.setMetadata(null);
    expect(mockNative.setMetadata).toHaveBeenLastCalledWith(null);

    const tooMany: Record<string, number> = {};
    for (let i = 0; i < 33; i++) tooMany[`k${i}`] = i;
    await expect(MapSocket.setMetadata(tooMany)).rejects.toMatchObject({
      code: 'invalid_request',
    });
    await expect(MapSocket.setMetadata([] as any)).rejects.toMatchObject({
      code: 'invalid_request',
    });
  });
});

describe('permissions', () => {
  it('passes background and returns the status', async () => {
    mockNative.requestPermissions.mockResolvedValue('background');
    expect(await MapSocket.requestPermissions(true)).toBe('background');
    expect(mockNative.requestPermissions).toHaveBeenCalledWith(true);
    mockNative.requestPermissions.mockResolvedValue('foreground');
    expect(await MapSocket.requestPermissions()).toBe('foreground');
    expect(mockNative.requestPermissions).toHaveBeenLastCalledWith(false);
  });

  it('maps unknown statuses to denied', async () => {
    mockNative.getPermissionStatus.mockResolvedValue('weird');
    expect(await MapSocket.getPermissionStatus()).toBe('denied');
  });
});

describe('tracking', () => {
  it('trackOnce parses the track response', async () => {
    mockNative.trackOnce.mockResolvedValue(trackJson);
    const r = await MapSocket.trackOnce();
    expect(r.user?.userId).toBe('courier-118');
    expect(r.events).toHaveLength(1);
    expect(r.events[0]!.type).toBe('user.entered_geofence');
    expect(r.country?.code).toBe('JP');
    expect(r.place).toBeNull();
  });

  it('trackOnce returns user.fraud.device and recordedAt as the API sends them', async () => {
    mockNative.trackOnce.mockResolvedValue(
      JSON.stringify({
        user: {
          userId: 'courier-118',
          recordedAt: '2026-12-25T10:00:00.000Z',
          lastSeenAt: '2026-12-25T10:00:02.000Z',
          fraud: {
            passed: true,
            device: {
              platform: 'ios',
              verdict: 'passed',
              attestedAt: '2026-12-25T09:00:00.000Z',
              expiresAt: '2026-12-26T09:00:00.000Z',
            },
          },
        },
        events: [],
      })
    );
    const r = await MapSocket.trackOnce();
    expect(r.user?.recordedAt).toBe('2026-12-25T10:00:00.000Z');
    expect(r.user?.fraud?.passed).toBe(true);
    expect(r.user?.fraud?.device).toEqual({
      platform: 'ios',
      verdict: 'passed',
      attestedAt: '2026-12-25T09:00:00.000Z',
      expiresAt: '2026-12-26T09:00:00.000Z',
    });
  });

  it('trackOnce accepts a user without fraud or a fraud object without device', async () => {
    mockNative.trackOnce.mockResolvedValue(
      JSON.stringify({ user: { userId: 'a' } })
    );
    expect((await MapSocket.trackOnce()).user?.fraud).toBeUndefined();
    mockNative.trackOnce.mockResolvedValue(
      JSON.stringify({ user: { userId: 'a', fraud: { passed: false } } })
    );
    const fraud = (await MapSocket.trackOnce()).user?.fraud;
    expect(fraud?.passed).toBe(false);
    expect(fraud?.device ?? null).toBeNull();
  });

  it('trackOnce fills missing arrays and nulls', async () => {
    mockNative.trackOnce.mockResolvedValue('{}');
    expect(await MapSocket.trackOnce()).toEqual({
      user: null,
      events: [],
      geofences: [],
      place: null,
      country: null,
      state: null,
    });
  });

  it('trackOnce maps errors including retryAfter', async () => {
    mockNative.trackOnce.mockRejectedValue(
      nativeError('rate_limited', 'Slow down', {
        status: 429,
        code: 'rate_limited',
        retryAfter: 30,
      })
    );
    const err = await MapSocket.trackOnce().catch((e) => e);
    expect(err).toBeInstanceOf(MapSocketError);
    expect(err).toMatchObject({
      status: 429,
      code: 'rate_limited',
      message: 'Slow down',
      retryAfter: 30,
    });
    expect(err.isRetryable).toBe(true);
  });

  it('maps errors without userInfo (falls back to the promise code)', async () => {
    mockNative.trackOnce.mockRejectedValue(
      Object.assign(new Error('No permission'), { code: 'permission_denied' })
    );
    const err = await MapSocket.trackOnce().catch((e) => e);
    expect(err).toMatchObject({ status: 0, code: 'permission_denied' });
    expect(err.isRetryable).toBe(false);
  });

  it('rejects invalid JSON from native as invalid_response', async () => {
    mockNative.trackOnce.mockResolvedValue('not json');
    await expect(MapSocket.trackOnce()).rejects.toMatchObject({
      code: 'invalid_response',
    });
  });

  it('startTracking defaults to responsive', async () => {
    await MapSocket.startTracking();
    expect(JSON.parse(mockNative.startTracking.mock.calls[0][0])).toEqual({
      preset: 'responsive',
    });
  });

  it.each(['efficient', 'responsive', 'continuous'] as const)(
    'startTracking accepts preset %p',
    async (preset) => {
      await MapSocket.startTracking(preset);
      expect(JSON.parse(mockNative.startTracking.mock.calls[0][0])).toEqual({
        preset,
      });
    }
  );

  it('startTracking passes custom options and preset overrides', async () => {
    await MapSocket.startTracking({
      preset: 'continuous',
      desiredIntervalSeconds: 60,
      notificationTitle: 'Delivering',
    });
    expect(JSON.parse(mockNative.startTracking.mock.calls[0][0])).toEqual({
      preset: 'continuous',
      desiredIntervalSeconds: 60,
      notificationTitle: 'Delivering',
    });
    await MapSocket.startTracking({
      desiredIntervalSeconds: 300,
      distanceFilterMeters: 100,
      desiredAccuracy: 'low',
    });
    expect(JSON.parse(mockNative.startTracking.mock.calls[1][0])).toEqual({
      desiredIntervalSeconds: 300,
      distanceFilterMeters: 100,
      desiredAccuracy: 'low',
    });
  });

  it('startTracking validates options', async () => {
    await expect(MapSocket.startTracking('turbo' as any)).rejects.toMatchObject(
      { code: 'invalid_request' }
    );
    await expect(MapSocket.startTracking({})).rejects.toMatchObject({
      code: 'invalid_request',
    });
    await expect(
      MapSocket.startTracking({ desiredIntervalSeconds: -1 })
    ).rejects.toMatchObject({ code: 'invalid_request' });
    await expect(
      MapSocket.startTracking({
        desiredIntervalSeconds: 10,
        desiredAccuracy: 'best' as any,
      })
    ).rejects.toMatchObject({ code: 'invalid_request' });
    expect(mockNative.startTracking).not.toHaveBeenCalled();
  });

  it('startTracking maps missing_user_id', async () => {
    mockNative.startTracking.mockRejectedValue(
      nativeError('missing_user_id', 'Call setUserId first', {
        status: 0,
        code: 'missing_user_id',
      })
    );
    await expect(MapSocket.startTracking('efficient')).rejects.toMatchObject({
      code: 'missing_user_id',
    });
  });

  it('stopTracking and isTracking', async () => {
    await MapSocket.stopTracking();
    expect(mockNative.stopTracking).toHaveBeenCalled();
    mockNative.isTracking.mockResolvedValue(true);
    expect(await MapSocket.isTracking()).toBe(true);
  });
});

describe('on()', () => {
  it('delivers parsed events and unsubscribes', () => {
    const listener = jest.fn<void, [EventsPayload]>();
    const off = MapSocket.on('events', listener);
    const payload = JSON.parse(trackJson);
    DeviceEventEmitter.emit('MapSocketEvents', {
      data: JSON.stringify({ events: payload.events, user: payload.user }),
    });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0]![0].events[0]!.id).toBe('evt_1');
    expect(listener.mock.calls[0]![0].user?.userId).toBe('courier-118');

    off();
    DeviceEventEmitter.emit('MapSocketEvents', {
      data: JSON.stringify({ events: [], user: null }),
    });
    expect(listener).toHaveBeenCalledTimes(1);
    off(); // idempotent
  });

  it('fills defaults for an events payload without a user', () => {
    const listener = jest.fn();
    const off = MapSocket.on('events', listener);
    DeviceEventEmitter.emit('MapSocketEvents', { data: '{"events":[]}' });
    expect(listener).toHaveBeenCalledWith({ events: [], user: null });
    off();
  });

  it('delivers location updates', () => {
    const listener = jest.fn<void, [LocationUpdate]>();
    const off = MapSocket.on('location', listener);
    const update: LocationUpdate = {
      location: {
        latitude: 35.68,
        longitude: 139.76,
        accuracy: 12,
        recordedAt: '2026-12-11T00:00:00.000Z',
        speed: null,
        mocked: false,
      },
      stopped: false,
      status: 'sent',
      skipReason: null,
    };
    DeviceEventEmitter.emit('MapSocketLocation', {
      data: JSON.stringify(update),
    });
    expect(listener).toHaveBeenCalledWith(update);
    off();
  });

  it('delivers errors as MapSocketError', () => {
    const listener = jest.fn<void, [MapSocketError]>();
    const off = MapSocket.on('error', listener);
    DeviceEventEmitter.emit('MapSocketError', {
      data: JSON.stringify({
        status: 503,
        code: 'server_error',
        message: 'Unavailable',
      }),
    });
    const err = listener.mock.calls[0]![0];
    expect(err).toBeInstanceOf(MapSocketError);
    expect(err).toMatchObject({ status: 503, code: 'server_error' });
    expect(err.isRetryable).toBe(true);
    off();
  });

  it('keeps listeners separate per event and ignores malformed payloads', () => {
    const events = jest.fn();
    const location = jest.fn();
    const off1 = MapSocket.on('events', events);
    const off2 = MapSocket.on('location', location);
    DeviceEventEmitter.emit('MapSocketLocation', { data: '{not json' });
    DeviceEventEmitter.emit('MapSocketLocation', { data: '{"stopped":true}' });
    expect(events).not.toHaveBeenCalled();
    expect(location).toHaveBeenCalledTimes(1);
    off1();
    off2();
  });

  it('rejects unknown events and non-function listeners', () => {
    expect(() => MapSocket.on('nope' as any, () => {})).toThrow(MapSocketError);
    expect(() => MapSocket.on('events', null as any)).toThrow(MapSocketError);
  });
});

describe('context, places, elevation', () => {
  it('getContext passes coordinates and parses', async () => {
    mockNative.getContext.mockResolvedValue(
      JSON.stringify({ geofences: [], place: { id: 'plc_1', name: 'Cafe' } })
    );
    const r = await MapSocket.getContext(35.68, 139.76);
    expect(mockNative.getContext).toHaveBeenCalledWith(35.68, 139.76);
    expect(r).toEqual({
      geofences: [],
      place: { id: 'plc_1', name: 'Cafe' },
      country: null,
      state: null,
    });
  });

  it('getContext validates coordinates', async () => {
    await expect(MapSocket.getContext(91, 0)).rejects.toMatchObject({
      code: 'invalid_request',
    });
    await expect(MapSocket.getContext(NaN, 0)).rejects.toMatchObject({
      code: 'invalid_request',
    });
    expect(mockNative.getContext).not.toHaveBeenCalled();
  });

  it('searchPlaces passes options and returns the list', async () => {
    mockNative.searchPlaces.mockResolvedValue(
      JSON.stringify([{ id: 'plc_1', name: 'Cafe', distance: 12 }])
    );
    const places = await MapSocket.searchPlaces(35.68, 139.76, {
      radius: 500,
      limit: 5,
      chains: ['starbucks'],
      categories: undefined,
    });
    const [lat, lng, json] = mockNative.searchPlaces.mock.calls[0];
    expect([lat, lng]).toEqual([35.68, 139.76]);
    expect(JSON.parse(json)).toEqual({
      radius: 500,
      limit: 5,
      chains: ['starbucks'],
    });
    expect(places[0]!.distance).toBe(12);
  });

  it('searchPlaces accepts a { places } envelope and validates', async () => {
    mockNative.searchPlaces.mockResolvedValue('{"places":[{"id":"p"}]}');
    expect(await MapSocket.searchPlaces(0, 0)).toEqual([{ id: 'p' }]);
    await expect(
      MapSocket.searchPlaces(0, 0, { limit: 0 })
    ).rejects.toMatchObject({ code: 'invalid_request' });
  });

  it('getElevation passes points and units', async () => {
    mockNative.getElevation.mockResolvedValue(
      JSON.stringify({
        units: 'ft',
        elevations: [{ latitude: 1, longitude: 2, elevation: 30 }],
      })
    );
    const r = await MapSocket.getElevation(
      [{ latitude: 1, longitude: 2, extra: true } as any],
      'ft'
    );
    const [pointsJson, units] = mockNative.getElevation.mock.calls[0];
    expect(JSON.parse(pointsJson)).toEqual([{ latitude: 1, longitude: 2 }]);
    expect(units).toBe('ft');
    expect(r.elevations[0]!.elevation).toBe(30);
  });

  it('getElevation defaults to meters and checks 1–100 points', async () => {
    mockNative.getElevation.mockResolvedValue('{"units":"m","elevations":[]}');
    await MapSocket.getElevation([{ latitude: 0, longitude: 0 }]);
    expect(mockNative.getElevation.mock.calls[0][1]).toBe('m');
    await expect(MapSocket.getElevation([])).rejects.toMatchObject({
      code: 'invalid_request',
    });
    const many = Array.from({ length: 101 }, () => ({
      latitude: 0,
      longitude: 0,
    }));
    await expect(MapSocket.getElevation(many)).rejects.toMatchObject({
      code: 'invalid_request',
    });
    await expect(
      MapSocket.getElevation([{ latitude: 0, longitude: 0 }], 'km' as any)
    ).rejects.toMatchObject({ code: 'invalid_request' });
  });
});

describe('trips', () => {
  it('startTrip serialises options (Date to ISO) and parses the result', async () => {
    mockNative.startTrip.mockResolvedValue(tripJson);
    const r = await MapSocket.startTrip({
      externalId: 'order-7',
      destinationGeofenceTag: 'store',
      destinationGeofenceExternalId: '42',
      mode: 'bike',
      scheduledArrivalAt: new Date('2026-12-11T10:00:00Z'),
      metadata: { priority: true },
    });
    expect(JSON.parse(mockNative.startTrip.mock.calls[0][0])).toEqual({
      externalId: 'order-7',
      destinationGeofenceTag: 'store',
      destinationGeofenceExternalId: '42',
      mode: 'bike',
      scheduledArrivalAt: '2026-12-11T10:00:00.000Z',
      metadata: { priority: true },
    });
    expect(r.trip.id).toBe('trp_1');
    expect(r.events).toEqual([]);
  });

  it('startTrip requires externalId', async () => {
    await expect(MapSocket.startTrip({} as any)).rejects.toMatchObject({
      code: 'invalid_request',
    });
    expect(mockNative.startTrip).not.toHaveBeenCalled();
  });

  it('updateTrip passes the update and optional id', async () => {
    mockNative.updateTrip.mockResolvedValue(tripJson);
    await MapSocket.updateTrip({ status: 'approaching' });
    await MapSocket.updateTrip({ status: 'arrived', mode: 'foot' }, 'trp_9');
    expect(
      mockNative.updateTrip.mock.calls.map(([j, id]) => [JSON.parse(j), id])
    ).toEqual([
      [{ status: 'approaching' }, null],
      [{ status: 'arrived', mode: 'foot' }, 'trp_9'],
    ]);
    await expect(MapSocket.updateTrip({} as any)).rejects.toMatchObject({
      code: 'invalid_request',
    });
  });

  it('completeTrip / cancelTrip default to the active trip', async () => {
    mockNative.completeTrip.mockResolvedValue(tripJson);
    mockNative.cancelTrip.mockResolvedValue(tripJson);
    await MapSocket.completeTrip();
    await MapSocket.cancelTrip('trp_2');
    expect(mockNative.completeTrip).toHaveBeenCalledWith(null);
    expect(mockNative.cancelTrip).toHaveBeenCalledWith('trp_2');
  });

  it('maps trip errors and missing trips', async () => {
    mockNative.completeTrip.mockRejectedValue(
      nativeError('not_found', 'Trip not found', {
        status: 404,
        code: 'not_found',
      })
    );
    await expect(MapSocket.completeTrip('x')).rejects.toMatchObject({
      status: 404,
      code: 'not_found',
    });
    mockNative.cancelTrip.mockResolvedValue('{"events":[]}');
    await expect(MapSocket.cancelTrip()).rejects.toMatchObject({
      code: 'invalid_response',
    });
  });

  it('getActiveTripId', async () => {
    mockNative.getActiveTripId.mockResolvedValue(null);
    expect(await MapSocket.getActiveTripId()).toBeNull();
  });
});

describe('MapSocketError', () => {
  it('is an Error with status, code, retryAfter', () => {
    const e = new MapSocketError(429, 'rate_limited', 'Slow', 5);
    expect(e).toBeInstanceOf(Error);
    expect(e.name).toBe('MapSocketError');
    expect(e.retryAfter).toBe(5);
    expect(
      new MapSocketError(429, 'monthly_quota_exceeded', 'x').isRetryable
    ).toBe(false);
    expect(new MapSocketError(0, 'network_error', 'x').isRetryable).toBe(true);
    expect(new MapSocketError(400, 'invalid_request', 'x').isRetryable).toBe(
      false
    );
  });

  it('maps string statuses from userInfo', async () => {
    mockNative.getContext.mockRejectedValue(
      nativeError('plan_limit', 'Upgrade', {
        status: '402',
        code: 'plan_limit',
      })
    );
    await expect(MapSocket.getContext(0, 0)).rejects.toMatchObject({
      status: 402,
      code: 'plan_limit',
    });
  });
});
