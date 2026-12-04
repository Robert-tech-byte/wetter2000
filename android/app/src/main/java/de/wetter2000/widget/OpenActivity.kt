package de.wetter2000.widget

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle

/** The app icon simply opens Wetter2000 in the browser; the value is in the widget. */
class OpenActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(WeatherData.APP_URL)))
        finish()
    }
}
