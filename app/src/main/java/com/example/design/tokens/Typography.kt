package com.example.design.tokens

import androidx.compose.material3.Typography
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import com.example.R

/**
 * Primary Inter font family with full Latin-Extended Turkish glyph coverage (İ/I, ı/i, Ş/ş, Ğ/ğ, Ç/ç, Ö/ö, Ü/ü).
 */
val ZaikoInterFontFamily = FontFamily(
    Font(R.font.inter_400, FontWeight.Normal),
    Font(R.font.inter_500, FontWeight.Medium),
    Font(R.font.inter_600, FontWeight.SemiBold),
    Font(R.font.inter_700, FontWeight.Bold)
)

/**
 * Roboto Mono font family for SKU codes, numeric identifiers, barcodes, and tabular technical metrics.
 */
val ZaikoRobotoMonoFontFamily = FontFamily(
    Font(R.font.roboto_mono_400, FontWeight.Normal),
    Font(R.font.roboto_mono_500, FontWeight.Medium),
    Font(R.font.roboto_mono_600, FontWeight.SemiBold)
)

/**
 * Complete Material 3 Typography Scale matching UI/UX Blueprint Section 4.1.
 * All sizes strictly use scalable pixels (sp) to honor Android accessibility font scaling.
 */
val ZaikoPrecisionTypography = Typography(
    displayLarge = TextStyle(
        fontFamily = ZaikoInterFontFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 32.sp,
        lineHeight = 40.sp,
        letterSpacing = (-0.4).sp,
        fontFeatureSettings = "tnum"
    ),
    displayMedium = TextStyle(
        fontFamily = ZaikoInterFontFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 28.sp,
        lineHeight = 36.sp,
        letterSpacing = (-0.3).sp,
        fontFeatureSettings = "tnum"
    ),
    headlineLarge = TextStyle(
        fontFamily = ZaikoInterFontFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 26.sp,
        lineHeight = 32.sp,
        letterSpacing = (-0.25).sp
    ),
    headlineMedium = TextStyle(
        fontFamily = ZaikoInterFontFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 22.sp,
        lineHeight = 28.sp,
        letterSpacing = (-0.2).sp
    ),
    headlineSmall = TextStyle(
        fontFamily = ZaikoInterFontFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 20.sp,
        lineHeight = 26.sp,
        letterSpacing = (-0.1).sp
    ),
    titleLarge = TextStyle(
        fontFamily = ZaikoInterFontFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 18.sp,
        lineHeight = 24.sp
    ),
    titleMedium = TextStyle(
        fontFamily = ZaikoInterFontFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 16.sp,
        lineHeight = 22.sp,
        letterSpacing = 0.05.sp
    ),
    titleSmall = TextStyle(
        fontFamily = ZaikoInterFontFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 14.sp,
        lineHeight = 20.sp,
        letterSpacing = 0.05.sp
    ),
    bodyLarge = TextStyle(
        fontFamily = ZaikoInterFontFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 16.sp,
        lineHeight = 24.sp
    ),
    bodyMedium = TextStyle(
        fontFamily = ZaikoInterFontFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp
    ),
    bodySmall = TextStyle(
        fontFamily = ZaikoInterFontFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 12.sp,
        lineHeight = 18.sp
    ),
    labelLarge = TextStyle(
        fontFamily = ZaikoInterFontFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 14.sp,
        lineHeight = 20.sp,
        letterSpacing = 0.1.sp
    ),
    labelMedium = TextStyle(
        fontFamily = ZaikoInterFontFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 12.sp,
        lineHeight = 16.sp,
        letterSpacing = 0.2.sp
    ),
    labelSmall = TextStyle(
        fontFamily = ZaikoInterFontFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 11.sp,
        lineHeight = 15.sp,
        letterSpacing = 0.25.sp
    )
)

/**
 * Tabular numeral & monospace styles for KPI values, prices, stock counts, SKU codes, and JSON blocks.
 */
object ZaikoNumericTypography {
    val kpiHero = TextStyle(
        fontFamily = ZaikoInterFontFamily,
        fontWeight = FontWeight.Bold,
        fontSize = 28.sp,
        lineHeight = 34.sp,
        letterSpacing = (-0.4).sp,
        fontFeatureSettings = "tnum"
    )
    val kpiCompact = TextStyle(
        fontFamily = ZaikoInterFontFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 20.sp,
        lineHeight = 26.sp,
        letterSpacing = (-0.2).sp,
        fontFeatureSettings = "tnum"
    )
    val tableQuantity = TextStyle(
        fontFamily = ZaikoInterFontFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 15.sp,
        lineHeight = 20.sp,
        fontFeatureSettings = "tnum"
    )
    val skuCode = TextStyle(
        fontFamily = ZaikoRobotoMonoFontFamily,
        fontWeight = FontWeight.Medium,
        fontSize = 12.sp,
        lineHeight = 16.sp,
        letterSpacing = 0.3.sp,
        fontFeatureSettings = "tnum"
    )
    val metricValue = TextStyle(
        fontFamily = ZaikoRobotoMonoFontFamily,
        fontWeight = FontWeight.SemiBold,
        fontSize = 14.sp,
        lineHeight = 20.sp,
        fontFeatureSettings = "tnum"
    )
    val codeBlock = TextStyle(
        fontFamily = ZaikoRobotoMonoFontFamily,
        fontWeight = FontWeight.Normal,
        fontSize = 11.sp,
        lineHeight = 16.sp
    )
}

/**
 * 6-Branch Wide Font Tree matching shared/design-tokens/tokens.json across Android, Web, and Windows.
 */
enum class ZaikoFontTreePreset(val id: String, val labelTr: String, val categoryTr: String) {
    PRECISION_INTER("PRECISION_INTER", "Precision Inter (Varsayılan)", "Hassas Ticari Sans"),
    EXECUTIVE_JAKARTA("EXECUTIVE_JAKARTA", "Executive Geometrik Sans", "Yönetici Kokpiti"),
    TECHNICAL_GROTESK("TECHNICAL_GROTESK", "Technical Grotesk", "Endüstriyel Mühendislik & Depo"),
    ACCESSIBLE_LEXEND("ACCESSIBLE_LEXEND", "Ergonomik Yüksek Okunabilirlik", "Geniş Harf Aralıklı Erişilebilir"),
    EDITORIAL_DMSANS("EDITORIAL_DMSANS", "Analitik Raporlama", "Dengeli Analitik Sans"),
    SYSTEM_NATIVE("SYSTEM_NATIVE", "Yerel Sistem (Roboto)", "Sıfır Gecikme Donanım Yerel")
}

fun buildZaikoTypography(
    preset: ZaikoFontTreePreset = ZaikoFontTreePreset.PRECISION_INTER,
    scaleMultiplier: Float = 1.0f
): Typography {
    val safeScale = scaleMultiplier.coerceIn(0.85f, 2.0f)
    val baseFamily: FontFamily = when (preset) {
        ZaikoFontTreePreset.PRECISION_INTER -> ZaikoInterFontFamily
        ZaikoFontTreePreset.EXECUTIVE_JAKARTA -> ZaikoInterFontFamily
        ZaikoFontTreePreset.TECHNICAL_GROTESK -> FontFamily.SansSerif
        ZaikoFontTreePreset.ACCESSIBLE_LEXEND -> ZaikoInterFontFamily
        ZaikoFontTreePreset.EDITORIAL_DMSANS -> FontFamily.SansSerif
        ZaikoFontTreePreset.SYSTEM_NATIVE -> FontFamily.Default
    }
    val headingFamily: FontFamily = when (preset) {
        ZaikoFontTreePreset.TECHNICAL_GROTESK -> ZaikoRobotoMonoFontFamily
        else -> baseFamily
    }
    val extraTracking = if (preset == ZaikoFontTreePreset.ACCESSIBLE_LEXEND) 0.25f else 0f

    fun TextStyle.adapt(isHeading: Boolean = false): TextStyle = copy(
        fontFamily = if (isHeading) headingFamily else baseFamily,
        fontSize = (fontSize.value * safeScale).sp,
        lineHeight = (lineHeight.value * safeScale).sp,
        letterSpacing = ((if (letterSpacing.isSp) letterSpacing.value else 0f) + extraTracking).sp
    )

    return Typography(
        displayLarge = ZaikoPrecisionTypography.displayLarge.adapt(isHeading = true),
        displayMedium = ZaikoPrecisionTypography.displayMedium.adapt(isHeading = true),
        headlineLarge = ZaikoPrecisionTypography.headlineLarge.adapt(isHeading = true),
        headlineMedium = ZaikoPrecisionTypography.headlineMedium.adapt(isHeading = true),
        headlineSmall = ZaikoPrecisionTypography.headlineSmall.adapt(isHeading = true),
        titleLarge = ZaikoPrecisionTypography.titleLarge.adapt(isHeading = true),
        titleMedium = ZaikoPrecisionTypography.titleMedium.adapt(),
        titleSmall = ZaikoPrecisionTypography.titleSmall.adapt(),
        bodyLarge = ZaikoPrecisionTypography.bodyLarge.adapt(),
        bodyMedium = ZaikoPrecisionTypography.bodyMedium.adapt(),
        bodySmall = ZaikoPrecisionTypography.bodySmall.adapt(),
        labelLarge = ZaikoPrecisionTypography.labelLarge.adapt(),
        labelMedium = ZaikoPrecisionTypography.labelMedium.adapt(),
        labelSmall = ZaikoPrecisionTypography.labelSmall.adapt()
    )
}

