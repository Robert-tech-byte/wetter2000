package de.wetter2000.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.RemoteViews
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Home-screen widget. Android refreshes it every 30 minutes (the shortest allowed period);
 * the last answer is kept so the widget still shows something without network.
 */
class WeatherWidget : AppWidgetProvider() {

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        val pending = goAsync()
        Thread {
            val prefs = context.getSharedPreferences("wetter2000", Context.MODE_PRIVATE)
            var offline = false
            val data = try {
                WeatherData.load().also { prefs.edit().putString("last", it.toJson()).apply() }
            } catch (e: Exception) {
                offline = true
                prefs.getString("last", null)?.let { runCatching { WeatherData.fromJson(it) }.getOrNull() }
            }
            try {
                ids.forEach { manager.updateAppWidget(it, render(context, data, offline)) }
            } finally {
                pending.finish()
            }
        }.start()
    }

    private fun render(context: Context, d: WeatherData?, offline: Boolean): RemoteViews {
        val v = RemoteViews(context.packageName, R.layout.widget)
        val open = PendingIntent.getActivity(
            context, 0, Intent(Intent.ACTION_VIEW, Uri.parse(WeatherData.APP_URL)),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        v.setOnClickPendingIntent(R.id.root, open)
        if (d == null) {
            v.setTextViewText(R.id.temp, "–")
            v.setTextViewText(R.id.rain, "Keine Verbindung")
            return v
        }
        v.setTextViewText(R.id.symbol, d.symbol)
        v.setTextViewText(R.id.temp, WeatherData.deg(d.temp))
        val hl = if (d.hi != null) " · H ${WeatherData.deg(d.hi)} T ${WeatherData.deg(d.lo)}" else ""
        v.setTextViewText(R.id.condition, d.condition + hl)
        v.setTextViewText(R.id.rain, d.rain)
        v.setTextColor(R.id.rain, if (d.rainNow) 0xFF6EA8FF.toInt() else 0xFFF3F6F8.toInt())
        val stamp = SimpleDateFormat("HH:mm", Locale.GERMANY).format(Date(d.at))
        v.setTextViewText(R.id.stamp, (if (offline) "Offline · " else "") + "Stand $stamp")
        return v
    }
}
