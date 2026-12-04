package com.example

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.example.localization.TurkishLocalization
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ExampleRobolectricTest {

    @Test
    fun `application name and Turkish resources are properly localized`() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        assertEquals("Zaiko", context.getString(R.string.app_name))
        assertEquals("tr-TR", TurkishLocalization.primaryLocale.toLanguageTag())

        val subtitle = context.getString(R.string.host_subtitle)
        assertTrue(subtitle.contains("Çevrimdışı"))
        assertTrue(subtitle.contains("Çekirdek"))
    }

    @Test
    fun `Turkish locale formatting handles decimals megabytes and durations`() {
        assertEquals("1,50 GB", TurkishLocalization.formatMegabytes(1536L))
        assertEquals("512 MB", TurkishLocalization.formatMegabytes(512L))
        assertEquals("42 ms", TurkishLocalization.formatDurationMs(42L))
    }
}
