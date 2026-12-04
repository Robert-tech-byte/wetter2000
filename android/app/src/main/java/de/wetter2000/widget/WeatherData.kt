package de.wetter2000.widget

import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import kotlin.math.roundToInt

/** What the widget shows. Same rules as the iOS widget (public/widget/Wetter2000.js). */
data class WeatherData(
    val temp: Double?,
    val condition: String,
    val symbol: String,
    val hi: Double?,
    val lo: Double?,
    val rain: String,
    val rainNow: Boolean,
    val at: Long,
) {
    fun toJson(): String = JSONObject().apply {
        put("temp", temp ?: JSONObject.NULL); put("condition", condition); put("symbol", symbol)
        put("hi", hi ?: JSONObject.NULL); put("lo", lo ?: JSONObject.NULL)
        put("rain", rain); put("rainNow", rainNow); put("at", at)
    }.toString()

    companion object {
        const val APP_URL = "https://robert-tech-byte.github.io/wetter2000/"
        private const val LAT = 48.137
        private const val LON = 11.575
        private const val RAIN = 0.1 // mm/h
        private val ZONE: ZoneId = ZoneId.of("Europe/Berlin")
        private val CLOCK: DateTimeFormatter = DateTimeFormatter.ofPattern("HH:mm")

        private val CONDITIONS = mapOf(
            "clear-day" to ("Klar" to "☀️"), "clear-night" to ("Klar" to "🌙"),
            "partly-cloudy-day" to ("Teils bewölkt" to "⛅"), "partly-cloudy-night" to ("Teils bewölkt" to "☁️"),
            "cloudy" to ("Bedeckt" to "☁️"), "fog" to ("Nebel" to "🌫️"), "wind" to ("Windig" to "💨"),
            "rain" to ("Regen" to "🌧️"), "sleet" to ("Schneeregen" to "🌨️"), "snow" to ("Schnee" to "❄️"),
            "hail" to ("Hagel" to "🌨️"), "thunderstorm" to ("Gewitter" to "⛈️"),
        )

        fun fromJson(s: String): WeatherData = JSONObject(s).let {
            WeatherData(
                it.optDouble("temp").takeUnless(Double::isNaN), it.getString("condition"), it.getString("symbol"),
                it.optDouble("hi").takeUnless(Double::isNaN), it.optDouble("lo").takeUnless(Double::isNaN),
                it.getString("rain"), it.getBoolean("rainNow"), it.getLong("at"),
            )
        }

        /** Typographic minus, never "−0". */
        fun deg(v: Double?): String {
            if (v == null) return "–"
            val r = v.roundToInt()
            return if (r == 0) "0°" else "${r.toString().replace("-", "−")}°"
        }

        private fun get(url: String): JSONObject {
            val c = URL(url).openConnection() as HttpURLConnection
            c.connectTimeout = 10_000
            c.readTimeout = 15_000
            c.setRequestProperty("User-Agent", "Wetter2000-Widget")
            try {
                if (c.responseCode !in 200..299) throw IllegalStateException("HTTP ${c.responseCode}")
                return JSONObject(c.inputStream.bufferedReader().use { it.readText() })
            } finally {
                c.disconnect()
            }
        }

        /** Rain rate (mm/h, 3×3 mean at the centre) for the next 60 minutes. */
        fun radarSeries(radar: JSONObject, now: OffsetDateTime = OffsetDateTime.now()): List<Pair<OffsetDateTime, Double>> {
            val frames = radar.getJSONArray("radar")
            val pos = radar.getJSONObject("latlon_position")
            val y = pos.getDouble("y").roundToInt()
            val x = pos.getDouble("x").roundToInt()
            var latest = 0
            for (i in 0 until frames.length()) {
                if (!OffsetDateTime.parse(frames.getJSONObject(i).getString("timestamp")).isAfter(now)) latest = i
            }
            return (latest until minOf(frames.length(), latest + 13)).map { i ->
                val f = frames.getJSONObject(i)
                val g = f.getJSONArray("precipitation_5")
                var sum = 0.0
                var n = 0
                for (dy in -1..1) for (dx in -1..1) {
                    val row = g.optJSONArray(y + dy) ?: continue
                    if (x + dx in 0 until row.length()) { sum += row.getDouble(x + dx); n++ }
                }
                OffsetDateTime.parse(f.getString("timestamp")) to (if (n > 0) sum / n / 100.0 * 12.0 else 0.0)
            }
        }

        fun rainText(series: List<Pair<OffsetDateTime, Double>>): String {
            if (series.isEmpty()) return "Radar nicht verfügbar"
            val wet = { p: Pair<OffsetDateTime, Double> -> p.second >= RAIN }
            fun clock(t: OffsetDateTime) = t.atZoneSameInstant(ZONE).format(CLOCK)
            if (series.none(wet)) return "Nächste Stunde trocken"
            if (wet(series[0])) {
                val dry = series.firstOrNull { !wet(it) }
                return if (dry != null) "Regen, trocken ab ${clock(dry.first)}" else "Regen hält an"
            }
            return "Regen ab ${clock(series.first(wet).first)}"
        }

        /** Loads current reading, today's high/low and the radar nowcast. */
        fun load(): WeatherData {
            val current = get("https://api.brightsky.dev/current_weather?lat=$LAT&lon=$LON&tz=Europe/Berlin")
            val forecast = runCatching {
                get("https://api.open-meteo.com/v1/forecast?latitude=$LAT&longitude=$LON&models=ecmwf_ifs&daily=temperature_2m_max,temperature_2m_min&forecast_days=1&timezone=Europe%2FBerlin")
            }.getOrNull()
            val radar = runCatching { get("https://api.brightsky.dev/radar?lat=$LAT&lon=$LON&distance=3000&format=plain") }.getOrNull()
            val w = current.getJSONObject("weather")
            val (cond, sym) = CONDITIONS[w.optString("icon")] ?: ("" to "☁️")
            val daily = forecast?.optJSONObject("daily")
            val series = radar?.let { radarSeries(it) } ?: emptyList()
            return WeatherData(
                temp = w.optDouble("temperature").takeUnless(Double::isNaN),
                condition = cond,
                symbol = sym,
                hi = daily?.getJSONArray("temperature_2m_max")?.optDouble(0)?.takeUnless(Double::isNaN),
                lo = daily?.getJSONArray("temperature_2m_min")?.optDouble(0)?.takeUnless(Double::isNaN),
                rain = if (radar == null) "Radar nicht verfügbar" else rainText(series),
                rainNow = series.any { it.second >= RAIN },
                at = System.currentTimeMillis(),
            )
        }
    }
}
