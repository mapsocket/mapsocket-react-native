import { TurboModuleRegistry, type TurboModule } from 'react-native';

/**
 * Codegen spec for the native module (`RNMapSocket`). Internal: use the `MapSocket` object from the package root.
 *
 * Structured values cross the bridge as JSON strings (requests and results), so both architectures and both
 * platforms share one shape: the API's JSON, which the iOS and Android SDKs already hold.
 */
export interface Spec extends TurboModule {
  initializeSdk(publishableKey: string, optionsJson: string): Promise<void>;

  setUserId(userId: string | null): Promise<void>;
  getUserId(): Promise<string | null>;
  setDescription(description: string | null): Promise<void>;
  setMetadata(metadataJson: string | null): Promise<void>;

  requestPermissions(background: boolean): Promise<string>;
  getPermissionStatus(): Promise<string>;

  /** Resolves with the `POST /v1/track` response JSON. */
  trackOnce(): Promise<string>;
  startTracking(optionsJson: string): Promise<void>;
  stopTracking(): Promise<void>;
  isTracking(): Promise<boolean>;

  getContext(latitude: number, longitude: number): Promise<string>;
  searchPlaces(
    latitude: number,
    longitude: number,
    optionsJson: string
  ): Promise<string>;
  getElevation(pointsJson: string, units: string): Promise<string>;
  /** `requestJson`: `{ line?: Coordinate[], polyline?, precision?, samples?, spacing?, units }`. */
  getElevationProfile(requestJson: string): Promise<string>;

  searchGeofences(
    latitude: number,
    longitude: number,
    optionsJson: string
  ): Promise<string>;
  checkPoints(pointsJson: string, tag: string | null): Promise<string>;
  checkGeofence(
    tag: string,
    externalId: string,
    latitude: number,
    longitude: number
  ): Promise<string>;

  startTrip(optionsJson: string): Promise<string>;
  updateTrip(updateJson: string, tripId: string | null): Promise<string>;
  completeTrip(tripId: string | null): Promise<string>;
  cancelTrip(tripId: string | null): Promise<string>;
  getActiveTripId(): Promise<string | null>;

  // NativeEventEmitter plumbing.
  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

export default TurboModuleRegistry.get<Spec>('RNMapSocket');
