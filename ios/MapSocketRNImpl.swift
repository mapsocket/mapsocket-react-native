import Foundation
import MapSocket

/// Swift side of the `RNMapSocket` module: converts JSON strings from JS into MapSocket iOS SDK calls and encodes the
/// results back to JSON strings. `RNMapSocket.mm` (the TurboModule / bridge module) forwards every call here.
@objc(MapSocketRNImpl)
public final class MapSocketRNImpl: NSObject {
    public typealias Resolve = (Any?) -> Void
    /// code, message, userInfo `{ status, code, message, retryAfter }`.
    public typealias Reject = (String, String, [String: Any]) -> Void

    /// Called with (event name, JSON payload) for every SDK event while observing.
    @objc public var onEvent: ((String, String) -> Void)?

    private var observeTask: Task<Void, Never>?

    @objc public static let eventsName = "MapSocketEvents"
    @objc public static let locationName = "MapSocketLocation"
    @objc public static let errorName = "MapSocketError"

    // MARK: Events

    @objc public func startObserving() {
        observeTask?.cancel()
        let stream = MapSocket.events
        observeTask = Task { [weak self] in
            for await event in stream {
                guard let self = self, !Task.isCancelled else { return }
                self.forward(event)
            }
        }
    }

    @objc public func stopObserving() {
        observeTask?.cancel()
        observeTask = nil
    }

    private func forward(_ event: MapSocketEvent) {
        let name: String
        let json: String?
        switch event {
        case .events(let events, let user):
            name = Self.eventsName
            json = Self.encode(EventsPayload(events: events, user: user))
        case .location(let update):
            name = Self.locationName
            json = Self.jsonString(Self.locationDict(update))
        case .error(let error):
            name = Self.errorName
            json = Self.jsonString(Self.errorInfo(error))
        }
        guard let payload = json else { return }
        DispatchQueue.main.async { [weak self] in self?.onEvent?(name, payload) }
    }

    // MARK: Setup

    @objc public func initialize(
        _ publishableKey: String,
        optionsJson: String,
        resolve: @escaping Resolve,
        reject: @escaping Reject
    ) {
        run(reject) {
            let input = try Self.decode(OptionsInput.self, optionsJson)
            var options = MapSocketOptions()
            if let base = input.baseUrl {
                guard let url = URL(string: base) else { throw Self.invalid("baseUrl isn't a valid URL.") }
                options.baseUrl = url
            }
            if let level = input.logLevel { options.logLevel = Self.logLevel(level) }
            if let ms = input.timeoutMs, ms > 0 { options.timeout = ms / 1000 }
            options.userAgent = input.userAgent
            // App Attest; skipped silently by the iOS SDK where unsupported (Simulator, Mac). `cloudProjectNumber`
            // is Android-only and not decoded here.
            options.attestation = input.attestation ?? false
            try MapSocket.initialize(publishableKey: publishableKey, options: options)
            resolve(nil)
        }
    }

    @objc public func setUserId(_ userId: String?, resolve: @escaping Resolve, reject: @escaping Reject) {
        run(reject) {
            try Self.requireInitialized()
            MapSocket.setUserId(userId)
            resolve(nil)
        }
    }

    @objc public func getUserId(_ resolve: @escaping Resolve, reject: @escaping Reject) {
        run(reject) {
            try Self.requireInitialized()
            resolve(MapSocket.getUserId())
        }
    }

    @objc public func setDescription(_ description: String?, resolve: @escaping Resolve, reject: @escaping Reject) {
        run(reject) {
            try Self.requireInitialized()
            MapSocket.setDescription(description)
            resolve(nil)
        }
    }

    @objc public func setMetadata(_ metadataJson: String?, resolve: @escaping Resolve, reject: @escaping Reject) {
        run(reject) {
            try Self.requireInitialized()
            let metadata = try metadataJson.map { try Self.decode([String: JSONValue].self, $0) }
            MapSocket.setMetadata(metadata)
            resolve(nil)
        }
    }

    // MARK: Permissions

    @objc public func requestPermissions(_ background: Bool, resolve: @escaping Resolve, reject: @escaping Reject) {
        MapSocket.requestPermissions(background: background) { status in
            resolve(status.rawValue)
        }
    }

    @objc public func getPermissionStatus(_ resolve: @escaping Resolve, reject: @escaping Reject) {
        resolve(MapSocket.permissionStatus.rawValue)
    }

    // MARK: Tracking

    @objc public func trackOnce(_ resolve: @escaping Resolve, reject: @escaping Reject) {
        runAsync(resolve, reject) { try Self.encodeOrThrow(try await MapSocket.trackOnce()) }
    }

    @objc public func startTracking(_ optionsJson: String, resolve: @escaping Resolve, reject: @escaping Reject) {
        run(reject) {
            let options = try Self.trackingOptions(try Self.decode(TrackingInput.self, optionsJson))
            try MapSocket.startTracking(options: options)
            resolve(nil)
        }
    }

    @objc public func stopTracking(_ resolve: @escaping Resolve, reject: @escaping Reject) {
        MapSocket.stopTracking()
        resolve(nil)
    }

    @objc public func isTracking(_ resolve: @escaping Resolve, reject: @escaping Reject) {
        resolve(MapSocket.isTracking)
    }

    // MARK: Context, places, elevation

    @objc public func getContext(
        _ latitude: Double,
        longitude: Double,
        resolve: @escaping Resolve,
        reject: @escaping Reject
    ) {
        runAsync(resolve, reject) {
            try Self.encodeOrThrow(try await MapSocket.getContext(latitude: latitude, longitude: longitude))
        }
    }

    @objc public func searchPlaces(
        _ latitude: Double,
        longitude: Double,
        optionsJson: String,
        resolve: @escaping Resolve,
        reject: @escaping Reject
    ) {
        runAsync(resolve, reject) {
            let o = try Self.decode(PlacesInput.self, optionsJson)
            let places = try await MapSocket.searchPlaces(
                latitude: latitude,
                longitude: longitude,
                radius: o.radius,
                limit: o.limit,
                chains: o.chains,
                categories: o.categories
            )
            return try Self.encodeOrThrow(places)
        }
    }

    @objc public func getElevation(
        _ pointsJson: String,
        units: String,
        resolve: @escaping Resolve,
        reject: @escaping Reject
    ) {
        runAsync(resolve, reject) {
            let points = try Self.decode([Coordinate].self, pointsJson)
            let u = ElevationUnits(rawValue: units) ?? .meters
            return try Self.encodeOrThrow(try await MapSocket.getElevation(points, units: u))
        }
    }

    @objc public func getElevationProfile(_ requestJson: String, resolve: @escaping Resolve, reject: @escaping Reject) {
        runAsync(resolve, reject) {
            let o = try Self.decode(ProfileInput.self, requestJson)
            let sampling: ElevationProfileSampling?
            switch (o.samples, o.spacing) {
            case (.some, .some): throw Self.invalid("Give samples or spacing, not both.")
            case (let n?, nil): sampling = .samples(n)
            case (nil, let m?): sampling = .spacing(m)
            case (nil, nil): sampling = nil
            }
            let u = ElevationUnits(rawValue: o.units ?? "m") ?? .meters
            let profile: ElevationProfile
            if let polyline = o.polyline {
                profile = try await MapSocket.getElevationProfile(
                    polyline: polyline,
                    precision: o.precision,
                    sampling: sampling,
                    units: u
                )
            } else {
                profile = try await MapSocket.getElevationProfile(o.line ?? [], sampling: sampling, units: u)
            }
            return try Self.encodeOrThrow(profile)
        }
    }

    // MARK: Geofence search and checks

    @objc public func searchGeofences(
        _ latitude: Double,
        longitude: Double,
        optionsJson: String,
        resolve: @escaping Resolve,
        reject: @escaping Reject
    ) {
        runAsync(resolve, reject) {
            let o = try Self.decode(GeofenceSearchInput.self, optionsJson)
            let geofences = try await MapSocket.searchGeofences(
                latitude: latitude,
                longitude: longitude,
                radius: o.radius,
                tags: o.tags,
                limit: o.limit
            )
            return try Self.encodeOrThrow(geofences)
        }
    }

    @objc public func checkPoints(
        _ pointsJson: String,
        tag: String?,
        resolve: @escaping Resolve,
        reject: @escaping Reject
    ) {
        runAsync(resolve, reject) {
            let points = try Self.decode([CheckPoint].self, pointsJson)
            return try Self.encodeOrThrow(try await MapSocket.checkPoints(points, tag: tag))
        }
    }

    @objc public func checkGeofence(
        _ tag: String,
        externalId: String,
        latitude: Double,
        longitude: Double,
        resolve: @escaping Resolve,
        reject: @escaping Reject
    ) {
        runAsync(resolve, reject) {
            try Self.encodeOrThrow(
                try await MapSocket.checkGeofence(tag: tag, externalId: externalId, latitude: latitude, longitude: longitude)
            )
        }
    }

    // MARK: Trips

    @objc public func startTrip(_ optionsJson: String, resolve: @escaping Resolve, reject: @escaping Reject) {
        runAsync(resolve, reject) {
            let o = try Self.decode(TripInput.self, optionsJson)
            guard let externalId = o.externalId else { throw Self.invalid("externalId is required.") }
            let options = TripOptions(
                externalId: externalId,
                destinationGeofenceTag: o.destinationGeofenceTag,
                destinationGeofenceExternalId: o.destinationGeofenceExternalId,
                mode: try o.tripMode(),
                approachingThreshold: o.approachingThreshold,
                scheduledArrivalAt: try o.scheduledDate(),
                metadata: o.metadata
            )
            return try Self.encodeOrThrow(try await MapSocket.startTrip(options))
        }
    }

    @objc public func updateTrip(
        _ updateJson: String,
        tripId: String?,
        resolve: @escaping Resolve,
        reject: @escaping Reject
    ) {
        runAsync(resolve, reject) {
            let o = try Self.decode(TripInput.self, updateJson)
            guard let statusName = o.status, let status = TripStatus(rawValue: statusName) else {
                throw Self.invalid("Unknown trip status '\(o.status ?? "")'.")
            }
            let update = TripUpdate(
                status: status,
                mode: try o.tripMode(),
                destinationGeofenceTag: o.destinationGeofenceTag,
                destinationGeofenceExternalId: o.destinationGeofenceExternalId,
                approachingThreshold: o.approachingThreshold,
                scheduledArrivalAt: try o.scheduledDate(),
                metadata: o.metadata
            )
            return try Self.encodeOrThrow(try await MapSocket.updateTrip(update, tripId: tripId))
        }
    }

    @objc public func completeTrip(_ tripId: String?, resolve: @escaping Resolve, reject: @escaping Reject) {
        runAsync(resolve, reject) { try Self.encodeOrThrow(try await MapSocket.completeTrip(tripId: tripId)) }
    }

    @objc public func cancelTrip(_ tripId: String?, resolve: @escaping Resolve, reject: @escaping Reject) {
        runAsync(resolve, reject) { try Self.encodeOrThrow(try await MapSocket.cancelTrip(tripId: tripId)) }
    }

    @objc public func getActiveTripId(_ resolve: @escaping Resolve, reject: @escaping Reject) {
        resolve(MapSocket.activeTripId)
    }

    // MARK: Plumbing

    private func run(_ reject: @escaping Reject, _ body: () throws -> Void) {
        do {
            try body()
        } catch {
            Self.rejectWith(reject, error)
        }
    }

    private func runAsync(
        _ resolve: @escaping Resolve,
        _ reject: @escaping Reject,
        _ body: @escaping () async throws -> String
    ) {
        Task {
            do {
                let json = try await body()
                resolve(json)
            } catch {
                Self.rejectWith(reject, error)
            }
        }
    }

    private static func rejectWith(_ reject: Reject, _ error: Error) {
        let e: MapSocketError
        if error is DecodingError {
            e = invalid("Invalid arguments: \(error.localizedDescription)")
        } else {
            e = MapSocketError.from(error)
        }
        reject(e.code, e.message, errorInfo(e))
    }

    static func errorInfo(_ e: MapSocketError) -> [String: Any] {
        var info: [String: Any] = ["status": e.status, "code": e.code, "message": e.message]
        if let retryAfter = e.retryAfter { info["retryAfter"] = retryAfter }
        return info
    }

    private static func invalid(_ message: String) -> MapSocketError {
        MapSocketError(status: 0, code: MapSocketError.Code.invalidRequest, message: message)
    }

    private static func requireInitialized() throws {
        guard MapSocket.isInitialized else {
            throw MapSocketError(
                status: 0,
                code: MapSocketError.Code.notInitialized,
                message: "Call MapSocket.initialize(publishableKey, options) first."
            )
        }
    }

    private static func logLevel(_ name: String) -> LogLevel {
        switch name.lowercased() {
        case "none": return .none
        case "error": return .error
        case "info": return .info
        case "debug": return .debug
        default: return .warning
        }
    }

    private static func trackingOptions(_ input: TrackingInput) throws -> TrackingOptions {
        let base: TrackingOptions?
        if let name = input.preset {
            guard let preset = TrackingOptions.preset(named: name) else {
                throw invalid("Unknown tracking preset '\(name)'.")
            }
            base = preset
        } else {
            base = nil
        }
        // Android-only fields (foregroundService, notification*) are accepted and ignored here.
        let overrides = input.desiredIntervalSeconds != nil || input.distanceFilterMeters != nil
            || input.desiredAccuracy != nil || input.stopWhenStationary != nil
            || input.useSignificantLocationChanges != nil
        if let base = base, !overrides { return base }
        guard var options = base ?? input.desiredIntervalSeconds.map({ TrackingOptions(desiredIntervalSeconds: $0) })
        else {
            throw invalid("Custom tracking options need desiredIntervalSeconds.")
        }
        if let v = input.desiredIntervalSeconds { options.desiredIntervalSeconds = max(0, v) }
        if let v = input.distanceFilterMeters { options.distanceFilterMeters = max(0, v) }
        if let v = input.desiredAccuracy {
            guard let accuracy = TrackingOptions.Accuracy(rawValue: v) else {
                throw invalid("desiredAccuracy must be high, medium or low.")
            }
            options.desiredAccuracy = accuracy
        }
        if let v = input.stopWhenStationary { options.stopWhenStationary = v }
        if let v = input.useSignificantLocationChanges { options.useSignificantLocationChanges = v }
        options.preset = TrackingOptions.customName
        return options
    }

    // MARK: JSON

    private static func decode<T: Decodable>(_ type: T.Type, _ json: String) throws -> T {
        try JSONDecoder().decode(type, from: Data(json.utf8))
    }

    private static func encode<T: Encodable>(_ value: T) -> String? {
        guard let data = try? JSONEncoder().encode(value) else { return nil }
        return String(data: data, encoding: .utf8)
    }

    private static func encodeOrThrow<T: Encodable>(_ value: T) throws -> String {
        guard let json = encode(value) else {
            throw MapSocketError(
                status: 0,
                code: MapSocketError.Code.invalidResponse,
                message: "Couldn't encode the result."
            )
        }
        return json
    }

    private static func jsonString(_ object: [String: Any]) -> String? {
        guard JSONSerialization.isValidJSONObject(object),
              let data = try? JSONSerialization.data(withJSONObject: object) else { return nil }
        return String(data: data, encoding: .utf8)
    }

    private static let isoFormatter: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f
    }()

    static func locationDict(_ update: LocationUpdate) -> [String: Any] {
        let fix = update.location
        return [
            "location": [
                "latitude": fix.latitude,
                "longitude": fix.longitude,
                "accuracy": fix.accuracy,
                "recordedAt": isoFormatter.string(from: fix.timestamp),
                "speed": fix.speed ?? NSNull(),
                "mocked": fix.isSimulated ?? false,
            ] as [String: Any],
            "stopped": update.stopped,
            "status": update.status.rawValue,
            "skipReason": update.skipReason?.rawValue ?? NSNull(),
        ]
    }

    private struct EventsPayload: Encodable {
        let events: [GeoEvent]
        let user: TrackedUser?
    }

    private struct OptionsInput: Decodable {
        let baseUrl: String?
        let logLevel: String?
        let timeoutMs: Double?
        let userAgent: String?
        let attestation: Bool?
    }

    private struct TrackingInput: Decodable {
        let preset: String?
        let desiredIntervalSeconds: Double?
        let distanceFilterMeters: Double?
        let desiredAccuracy: String?
        let stopWhenStationary: Bool?
        let useSignificantLocationChanges: Bool?
    }

    private struct PlacesInput: Decodable {
        let radius: Double?
        let limit: Int?
        let chains: [String]?
        let categories: [String]?
    }

    private struct ProfileInput: Decodable {
        let line: [Coordinate]?
        let polyline: String?
        let precision: Int?
        let samples: Int?
        let spacing: Double?
        let units: String?
    }

    private struct GeofenceSearchInput: Decodable {
        let radius: Double?
        let tags: [String]?
        let limit: Int?
    }

    private struct TripInput: Decodable {
        let externalId: String?
        let status: String?
        let mode: String?
        let destinationGeofenceTag: String?
        let destinationGeofenceExternalId: String?
        let approachingThreshold: Int?
        let scheduledArrivalAt: String?
        let metadata: [String: JSONValue]?

        func tripMode() throws -> TripMode? {
            guard let mode = mode else { return nil }
            guard let m = TripMode(rawValue: mode) else { throw MapSocketRNImpl.invalid("Unknown trip mode '\(mode)'.") }
            return m
        }

        func scheduledDate() throws -> Date? {
            guard let s = scheduledArrivalAt else { return nil }
            if let d = MapSocketRNImpl.isoFormatter.date(from: s) ?? ISO8601DateFormatter().date(from: s) {
                return d
            }
            throw MapSocketRNImpl.invalid("scheduledArrivalAt must be an ISO-8601 date-time.")
        }
    }
}
