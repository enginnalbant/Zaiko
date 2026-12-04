package com.example.localization

import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Primary Turkish (tr-TR) locale formatting utility.
 * Internal database/enum identifiers stay English; user-facing formatting strictly uses tr-TR.
 */
object TurkishLocalization {
    val primaryLocale: Locale = Locale.forLanguageTag("tr-TR")

    fun formatInteger(value: Long): String =
        NumberFormat.getIntegerInstance(primaryLocale).format(value)

    fun formatDecimal(value: Double, fractionDigits: Int = 1): String {
        val formatter = NumberFormat.getNumberInstance(primaryLocale).apply {
            minimumFractionDigits = fractionDigits
            maximumFractionDigits = fractionDigits
        }
        return formatter.format(value)
    }

    fun formatMegabytes(megabytes: Long): String =
        if (megabytes >= 1024L) {
            "${formatDecimal(megabytes / 1024.0, 2)} GB"
        } else {
            "${formatInteger(megabytes)} MB"
        }

    fun formatBytes(bytes: Long): String = when {
        bytes >= 1024L * 1024L -> "${formatDecimal(bytes / (1024.0 * 1024.0), 2)} MB"
        bytes >= 1024L -> "${formatDecimal(bytes / 1024.0, 1)} KB"
        else -> "${formatInteger(bytes)} B"
    }

    fun formatDurationMs(durationMs: Long): String = "${formatInteger(durationMs)} ms"

    fun formatTimestamp(epochMs: Long): String {
        if (epochMs <= 0L) return "—"
        val formatter = SimpleDateFormat("dd.MM.yyyy HH:mm:ss", primaryLocale)
        return formatter.format(Date(epochMs))
    }
}
