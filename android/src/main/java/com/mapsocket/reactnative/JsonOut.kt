package com.mapsocket.reactnative

import com.mapsocket.Coordinate
import com.mapsocket.DeviceAttestation
import com.mapsocket.GeofenceRef
import com.mapsocket.LocationUpdate
import com.mapsocket.MapSocketError
import com.mapsocket.PlaceRef
import com.mapsocket.RegionRef
import com.mapsocket.TrackedUser
import com.mapsocket.UserFraud
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/** SDK objects without `rawJson`, back to the API's JSON shape (the same shape iOS sends). */
internal object JsonOut {
  private fun orNull(v: Any?): Any = v ?: JSONObject.NULL

  fun iso(millis: Long): String =
    SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
      .apply { timeZone = TimeZone.getTimeZone("UTC") }
      .format(Date(millis))

  /** GeoJSON point: [longitude, latitude]. */
  fun point(c: Coordinate?): Any =
    c?.let { JSONObject().put("type", "Point").put("coordinates", JSONArray(listOf(it.longitude, it.latitude))) }
      ?: JSONObject.NULL

  fun geofenceRef(g: GeofenceRef): JSONObject = JSONObject()
    .put("id", g.id)
    .put("tag", g.tag)
    .put("externalId", g.externalId)
    .put("description", g.description)
    .put("metadata", JSONObject(g.metadata))

  fun placeRef(p: PlaceRef?): Any = p?.let {
    JSONObject()
      .put("id", orNull(it.id))
      .put("name", orNull(it.name))
      .put("chain", it.chain?.let { c -> JSONObject(c) } ?: JSONObject.NULL)
      .put("categories", JSONArray(it.categories))
  } ?: JSONObject.NULL

  fun region(r: RegionRef?): Any = r?.let {
    JSONObject()
      .put("type", it.type)
      .put("code", it.code)
      .put("name", it.name)
      .put("flag", orNull(it.flag))
      .put("allowed", orNull(it.allowed))
  } ?: JSONObject.NULL

  fun user(u: TrackedUser): JSONObject = JSONObject()
    .put("userId", u.userId)
    .put("deviceId", orNull(u.deviceId))
    .put("description", orNull(u.description))
    .put("location", point(u.location))
    .put("accuracy", orNull(u.accuracy))
    .put("stopped", orNull(u.stopped))
    .put("geofenceIds", JSONArray(u.geofenceIds))
    .put("geofences", JSONArray(u.geofences.map(::geofenceRef)))
    .put("place", placeRef(u.place))
    .put("country", region(u.country))
    .put("state", region(u.state))
    .put("metadata", JSONObject(u.metadata))
    .put("recordedAt", orNull(u.recordedAt))
    .put("lastSeenAt", orNull(u.lastSeenAt))
    .put("updatedAt", orNull(u.updatedAt))
    .put("fraud", fraud(u.fraud))

  /** `user.fraud` as the API sends it to a publishable key: `passed` and `device` (the same shape iOS sends). */
  fun fraud(f: UserFraud?): Any = f?.let {
    JSONObject()
      .put("passed", orNull(it.passed))
      .put("device", device(it.device))
  } ?: JSONObject.NULL

  fun device(d: DeviceAttestation?): Any = d?.let {
    JSONObject()
      .put("platform", it.platform)
      .put("verdict", it.verdict.value)
      .put("attestedAt", orNull(it.attestedAt))
      .put("expiresAt", orNull(it.expiresAt))
  } ?: JSONObject.NULL

  fun locationUpdate(u: LocationUpdate): JSONObject = JSONObject()
    .put(
      "location",
      JSONObject()
        .put("latitude", u.location.latitude)
        .put("longitude", u.location.longitude)
        .put("accuracy", orNull(u.location.accuracy))
        .put("recordedAt", iso(u.location.recordedAtMillis))
        .put("speed", orNull(u.location.speed))
        .put("mocked", u.location.mocked),
    )
    .put("stopped", u.stopped)
    .put("status", u.status.name.lowercase(Locale.US))
    .put("skipReason", orNull(u.skipReason))

  fun error(e: MapSocketError): JSONObject = JSONObject()
    .put("status", e.status)
    .put("code", e.code)
    .put("message", e.message)
    .put("retryAfter", orNull(e.retryAfter))
}
