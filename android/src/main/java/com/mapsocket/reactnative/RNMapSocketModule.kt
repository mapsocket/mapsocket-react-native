package com.mapsocket.reactnative

import android.app.Activity
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.module.annotations.ReactModule
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.modules.core.PermissionAwareActivity
import com.facebook.react.modules.core.PermissionListener
import com.mapsocket.CheckPoint
import com.mapsocket.Coordinate
import com.mapsocket.DesiredAccuracy
import com.mapsocket.ElevationUnits
import com.mapsocket.GeoEvent
import com.mapsocket.LocationUpdate
import com.mapsocket.LogLevel
import com.mapsocket.MapSocket
import com.mapsocket.MapSocketError
import com.mapsocket.MapSocketListener
import com.mapsocket.MapSocketOptions
import com.mapsocket.MapSocketPermissions
import com.mapsocket.TrackedUser
import com.mapsocket.TrackingOptions
import com.mapsocket.TripMode
import com.mapsocket.TripOptions
import com.mapsocket.TripStatus
import com.mapsocket.TripUpdate
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject

/**
 * The `RNMapSocket` native module: a thin bridge to `com.mapsocket.MapSocket`.
 *
 * Structured values cross the bridge as JSON strings (see src/NativeMapSocket.ts). Errors reject with the MapSocket
 * error code and `userInfo = { status, code, message, retryAfter }`.
 */
@ReactModule(name = RNMapSocketModule.NAME)
class RNMapSocketModule(reactContext: ReactApplicationContext) :
  NativeMapSocketSpec(reactContext),
  MapSocketListener {

  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
  private var listenerCount = 0
  private var registered = false

  override fun getName(): String = NAME

  override fun invalidate() {
    MapSocket.removeListener(this)
    registered = false
    scope.cancel()
    super.invalidate()
  }

  /* ---------------- setup ---------------- */

  @ReactMethod
  override fun initializeSdk(publishableKey: String, optionsJson: String, promise: Promise) = guard(promise) {
    val o = JSONObject(optionsJson)
    val defaults = MapSocketOptions()
    val options = MapSocketOptions(
      baseUrl = o.optStringOrNull("baseUrl") ?: defaults.baseUrl,
      logLevel = o.optStringOrNull("logLevel")
        ?.let { name -> LogLevel.entries.firstOrNull { it.name.equals(name, ignoreCase = true) } }
        ?: defaults.logLevel,
      timeoutMillis = if (o.has("timeoutMs")) o.getDouble("timeoutMs").toInt() else defaults.timeoutMillis,
      // Play Integrity; the Android SDK skips it on API < 24 and where Play Integrity can't run.
      attestation = o.optBoolean("attestation", defaults.attestation),
      cloudProjectNumber = if (o.has("cloudProjectNumber")) o.getLong("cloudProjectNumber") else defaults.cloudProjectNumber,
      // `userAgent` is not configurable in the Android SDK: requests go out as mapsocket-android/<version>.
    )
    MapSocket.initialize(reactApplicationContext, publishableKey, options)
    promise.resolve(null)
  }

  @ReactMethod
  override fun setUserId(userId: String?, promise: Promise) = guard(promise) {
    MapSocket.setUserId(userId)
    promise.resolve(null)
  }

  @ReactMethod
  override fun getUserId(promise: Promise) = guard(promise) {
    promise.resolve(MapSocket.getUserId())
  }

  @ReactMethod
  override fun setDescription(description: String?, promise: Promise) = guard(promise) {
    MapSocket.setDescription(description)
    promise.resolve(null)
  }

  @ReactMethod
  override fun setMetadata(metadataJson: String?, promise: Promise) = guard(promise) {
    MapSocket.setMetadata(metadataJson?.let { jsonObjectToMap(JSONObject(it)) })
    promise.resolve(null)
  }

  /* ---------------- permissions ---------------- */

  @ReactMethod
  override fun getPermissionStatus(promise: Promise) {
    promise.resolve(permissionStatus())
  }

  @ReactMethod
  override fun requestPermissions(background: Boolean, promise: Promise) {
    val activity: Activity? = reactApplicationContext.currentActivity
    if (activity == null) {
      reject(promise, MapSocketError(0, MapSocketError.PERMISSION_DENIED, "No foreground activity to ask from."))
      return
    }
    val needed = MapSocketPermissions.permissionsToRequest(activity, background)
    if (needed.isEmpty()) {
      promise.resolve(permissionStatus())
      return
    }
    val aware = activity as? PermissionAwareActivity
    if (aware == null) {
      // Not a ReactActivity: ask without a result callback and report the current status.
      MapSocketPermissions.request(activity, background)
      promise.resolve(permissionStatus())
      return
    }
    // Android 10+ grants background location only after foreground, in a second request; this listener
    // chains the two (the second one opens the system settings page on Android 11+).
    var round = 0
    lateinit var listener: PermissionListener
    listener = PermissionListener { requestCode, _, _ ->
      if (requestCode != REQUEST_CODE) return@PermissionListener false
      round += 1
      val next = MapSocketPermissions.permissionsToRequest(activity, background)
      val foregroundGranted = MapSocketPermissions.hasLocationPermission(activity)
      if (round == 1 && background && foregroundGranted &&
        next.contains("android.permission.ACCESS_BACKGROUND_LOCATION")
      ) {
        aware.requestPermissions(next, REQUEST_CODE, listener)
      } else {
        promise.resolve(permissionStatus())
      }
      true
    }
    aware.requestPermissions(needed, REQUEST_CODE, listener)
  }

  private fun permissionStatus(): String {
    val ctx = reactApplicationContext
    return when {
      !MapSocketPermissions.hasLocationPermission(ctx) -> "denied"
      MapSocketPermissions.hasBackgroundLocationPermission(ctx) -> "background"
      else -> "foreground"
    }
  }

  /* ---------------- tracking ---------------- */

  @ReactMethod
  override fun trackOnce(promise: Promise) = launch(promise) {
    promise.resolve(MapSocket.trackOnce().rawJson)
  }

  @ReactMethod
  override fun startTracking(optionsJson: String, promise: Promise) = guard(promise) {
    MapSocket.startTracking(trackingOptions(JSONObject(optionsJson)))
    promise.resolve(null)
  }

  @ReactMethod
  override fun stopTracking(promise: Promise) = guard(promise) {
    MapSocket.stopTracking()
    promise.resolve(null)
  }

  @ReactMethod
  override fun isTracking(promise: Promise) = guard(promise) {
    promise.resolve(MapSocket.isTracking())
  }

  /* ---------------- context, places, elevation ---------------- */

  @ReactMethod
  override fun getContext(latitude: Double, longitude: Double, promise: Promise) = launch(promise) {
    promise.resolve(MapSocket.getContext(latitude, longitude).rawJson)
  }

  @ReactMethod
  override fun searchPlaces(latitude: Double, longitude: Double, optionsJson: String, promise: Promise) =
    launch(promise) {
      val o = JSONObject(optionsJson)
      val places = MapSocket.searchPlaces(
        latitude = latitude,
        longitude = longitude,
        radius = if (o.has("radius")) o.getDouble("radius") else null,
        limit = if (o.has("limit")) o.getInt("limit") else null,
        chains = o.optJSONArray("chains")?.toStringList(),
        categories = o.optJSONArray("categories")?.toStringList(),
      )
      promise.resolve(places.joinToString(",", "[", "]") { it.rawJson })
    }

  @ReactMethod
  override fun getElevation(pointsJson: String, units: String, promise: Promise) = launch(promise) {
    val points = coordinates(JSONArray(pointsJson))
    val u = if (units == ElevationUnits.FEET.value) ElevationUnits.FEET else ElevationUnits.METERS
    val result = MapSocket.getElevation(points, u)
    val out = JSONObject()
      .put("units", result.units.value)
      .put(
        "elevations",
        JSONArray(
          result.elevations.map {
            JSONObject()
              .put("latitude", it.latitude)
              .put("longitude", it.longitude)
              .put("elevation", it.elevation ?: JSONObject.NULL)
          },
        ),
      )
    promise.resolve(out.toString())
  }

  @ReactMethod
  override fun getElevationProfile(requestJson: String, promise: Promise) = launch(promise) {
    val o = JSONObject(requestJson)
    val samples = if (o.has("samples")) o.getInt("samples") else null
    val spacing = if (o.has("spacing")) o.getDouble("spacing") else null
    val u = if (o.optStringOrNull("units") == ElevationUnits.FEET.value) ElevationUnits.FEET else ElevationUnits.METERS
    val polyline = o.optStringOrNull("polyline")
    val profile = if (polyline != null) {
      MapSocket.getElevationProfile(
        polyline = polyline,
        precision = if (o.has("precision")) o.getInt("precision") else null,
        samples = samples,
        spacing = spacing,
        units = u,
      )
    } else {
      MapSocket.getElevationProfile(
        line = coordinates(o.optJSONArray("line") ?: JSONArray()),
        samples = samples,
        spacing = spacing,
        units = u,
      )
    }
    promise.resolve(JsonOut.elevationProfile(profile).toString())
  }

  /* ---------------- geofence search and checks ---------------- */

  @ReactMethod
  override fun searchGeofences(latitude: Double, longitude: Double, optionsJson: String, promise: Promise) =
    launch(promise) {
      val o = JSONObject(optionsJson)
      val geofences = MapSocket.searchGeofences(
        latitude = latitude,
        longitude = longitude,
        radius = if (o.has("radius")) o.getDouble("radius") else null,
        tags = o.optJSONArray("tags")?.toStringList(),
        limit = if (o.has("limit")) o.getInt("limit") else null,
      )
      promise.resolve(geofences.joinToString(",", "[", "]") { it.rawJson })
    }

  @ReactMethod
  override fun checkPoints(pointsJson: String, tag: String?, promise: Promise) = launch(promise) {
    val arr = JSONArray(pointsJson)
    val points = (0 until arr.length()).map {
      val p = arr.getJSONObject(it)
      CheckPoint(p.getDouble("latitude"), p.getDouble("longitude"), p.optStringOrNull("id"))
    }
    val results = MapSocket.checkPoints(points, tag)
    promise.resolve(JSONArray(results.map(JsonOut::pointCheck)).toString())
  }

  @ReactMethod
  override fun checkGeofence(
    tag: String,
    externalId: String,
    latitude: Double,
    longitude: Double,
    promise: Promise,
  ) = launch(promise) {
    promise.resolve(JsonOut.geofenceCheck(MapSocket.checkGeofence(tag, externalId, latitude, longitude)).toString())
  }

  /* ---------------- trips ---------------- */

  @ReactMethod
  override fun startTrip(optionsJson: String, promise: Promise) = launch(promise) {
    val o = JSONObject(optionsJson)
    val options = TripOptions(
      externalId = o.getString("externalId"),
      mode = o.optStringOrNull("mode")?.let { TripMode.fromValue(it) ?: throw invalid("Unknown trip mode '$it'.") },
      destinationGeofenceTag = o.optStringOrNull("destinationGeofenceTag"),
      destinationGeofenceExternalId = o.optStringOrNull("destinationGeofenceExternalId"),
      approachingThreshold = if (o.has("approachingThreshold")) o.getInt("approachingThreshold") else null,
      scheduledArrivalAt = o.optStringOrNull("scheduledArrivalAt"),
      metadata = o.optJSONObject("metadata")?.let { jsonObjectToMap(it) },
    )
    promise.resolve(MapSocket.startTrip(options).rawJson)
  }

  @ReactMethod
  override fun updateTrip(updateJson: String, tripId: String?, promise: Promise) = launch(promise) {
    val o = JSONObject(updateJson)
    val statusName = o.getString("status")
    val update = TripUpdate(
      status = TripStatus.fromValue(statusName) ?: throw invalid("Unknown trip status '$statusName'."),
      mode = o.optStringOrNull("mode")?.let { TripMode.fromValue(it) ?: throw invalid("Unknown trip mode '$it'.") },
      destinationGeofenceTag = o.optStringOrNull("destinationGeofenceTag"),
      destinationGeofenceExternalId = o.optStringOrNull("destinationGeofenceExternalId"),
      approachingThreshold = if (o.has("approachingThreshold")) o.getInt("approachingThreshold") else null,
      scheduledArrivalAt = o.optStringOrNull("scheduledArrivalAt"),
      metadata = o.optJSONObject("metadata")?.let { jsonObjectToMap(it) },
    )
    promise.resolve(MapSocket.updateTrip(update, tripId).rawJson)
  }

  @ReactMethod
  override fun completeTrip(tripId: String?, promise: Promise) = launch(promise) {
    promise.resolve(MapSocket.completeTrip(tripId).rawJson)
  }

  @ReactMethod
  override fun cancelTrip(tripId: String?, promise: Promise) = launch(promise) {
    promise.resolve(MapSocket.cancelTrip(tripId).rawJson)
  }

  @ReactMethod
  override fun getActiveTripId(promise: Promise) = guard(promise) {
    promise.resolve(MapSocket.getActiveTripId())
  }

  /* ---------------- events ---------------- */

  @ReactMethod
  override fun addListener(eventName: String) {
    listenerCount += 1
    if (!registered) {
      MapSocket.addListener(this)
      registered = true
    }
  }

  @ReactMethod
  override fun removeListeners(count: Double) {
    listenerCount = maxOf(0, listenerCount - count.toInt())
    if (listenerCount == 0 && registered) {
      MapSocket.removeListener(this)
      registered = false
    }
  }

  override fun onEvents(events: List<GeoEvent>, user: TrackedUser?) {
    val payload = JSONObject()
      .put("events", JSONArray(events.map { JSONObject(it.rawJson) }))
      .put("user", user?.let { JsonOut.user(it) } ?: JSONObject.NULL)
    emit(EVENT_EVENTS, payload)
  }

  override fun onLocationUpdated(update: LocationUpdate) {
    emit(EVENT_LOCATION, JsonOut.locationUpdate(update))
  }

  override fun onError(error: MapSocketError) {
    emit(EVENT_ERROR, JsonOut.error(error))
  }

  private fun emit(name: String, payload: JSONObject) {
    val ctx = reactApplicationContext
    if (!ctx.hasActiveReactInstance()) return
    val body = Arguments.createMap().apply { putString("data", payload.toString()) }
    ctx.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java).emit(name, body)
  }

  /* ---------------- helpers ---------------- */

  private fun trackingOptions(o: JSONObject): TrackingOptions {
    val presetName = o.optStringOrNull("preset")
    val base = presetName?.let {
      TrackingOptions.fromPreset(it) ?: throw invalid("Unknown tracking preset '$it'.")
    }
    val overrides = o.keys().asSequence().any { it != "preset" && it != "useSignificantLocationChanges" }
    if (base != null && !overrides) return base
    val interval = if (o.has("desiredIntervalSeconds")) {
      o.getDouble("desiredIntervalSeconds").toLong().coerceAtLeast(1)
    } else {
      base?.desiredIntervalSeconds ?: throw invalid("Custom tracking options need desiredIntervalSeconds.")
    }
    val start = base ?: TrackingOptions(desiredIntervalSeconds = interval)
    return start.copy(
      desiredIntervalSeconds = interval,
      distanceFilterMeters = if (o.has("distanceFilterMeters")) {
        o.getDouble("distanceFilterMeters").toFloat()
      } else {
        start.distanceFilterMeters
      },
      desiredAccuracy = o.optStringOrNull("desiredAccuracy")?.let { DesiredAccuracy.fromValue(it) }
        ?: start.desiredAccuracy,
      stopWhenStationary = if (o.has("stopWhenStationary")) o.getBoolean("stopWhenStationary") else start.stopWhenStationary,
      foregroundService = if (o.has("foregroundService")) o.getBoolean("foregroundService") else start.foregroundService,
      notificationTitle = o.optStringOrNull("notificationTitle") ?: start.notificationTitle,
      notificationText = o.optStringOrNull("notificationText") ?: start.notificationText,
      preset = TrackingOptions.CUSTOM,
    )
  }

  /** Runs a synchronous call, rejecting the promise with a MapSocketError on failure. */
  private inline fun guard(promise: Promise, block: () -> Unit) {
    try {
      block()
    } catch (e: Throwable) {
      reject(promise, e)
    }
  }

  /** Runs a suspending SDK call off the JS thread. */
  private fun launch(promise: Promise, block: suspend () -> Unit) {
    scope.launch {
      try {
        block()
      } catch (e: Throwable) {
        reject(promise, e)
      }
    }
  }

  private fun reject(promise: Promise, e: Throwable) {
    val error = when (e) {
      is MapSocketError -> e
      is org.json.JSONException -> MapSocketError(0, MapSocketError.INVALID_REQUEST, e.message ?: "Invalid JSON.", cause = e)
      is IllegalArgumentException -> MapSocketError(0, MapSocketError.INVALID_REQUEST, e.message ?: "Invalid argument.", cause = e)
      is kotlinx.coroutines.CancellationException -> MapSocketError(0, "cancelled", "The call was cancelled.", cause = e)
      else -> MapSocketError(0, "unknown", e.message ?: e.javaClass.simpleName, cause = e)
    }
    val info = Arguments.createMap().apply {
      putInt("status", error.status)
      putString("code", error.code)
      putString("message", error.message)
      error.retryAfter?.let { putDouble("retryAfter", it.toDouble()) }
    }
    promise.reject(error.code, error.message, error, info)
  }

  private fun invalid(message: String) = MapSocketError(0, MapSocketError.INVALID_REQUEST, message)

  private fun coordinates(arr: JSONArray): List<Coordinate> = (0 until arr.length()).map {
    val p = arr.getJSONObject(it)
    Coordinate(p.getDouble("latitude"), p.getDouble("longitude"))
  }

  companion object {
    const val NAME = NativeMapSocketSpec.NAME
    const val EVENT_EVENTS = "MapSocketEvents"
    const val EVENT_LOCATION = "MapSocketLocation"
    const val EVENT_ERROR = "MapSocketError"
    private const val REQUEST_CODE = 0x4D53
  }
}

private fun JSONObject.optStringOrNull(key: String): String? =
  if (!has(key) || isNull(key)) null else optString(key)

private fun JSONArray.toStringList(): List<String> = (0 until length()).map { getString(it) }

private fun jsonToKotlin(value: Any?): Any? = when (value) {
  null, JSONObject.NULL -> null
  is JSONObject -> jsonObjectToMap(value)
  is JSONArray -> (0 until value.length()).map { jsonToKotlin(value.get(it)) }
  else -> value
}

internal fun jsonObjectToMap(o: JSONObject): Map<String, Any?> =
  o.keys().asSequence().associateWith { jsonToKotlin(o.get(it)) }
