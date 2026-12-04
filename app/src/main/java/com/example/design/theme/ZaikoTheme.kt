package com.example.design.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.platform.LocalConfiguration
import com.example.design.tokens.ZaikoAdaptiveRules
import com.example.design.tokens.ZaikoBorderWidths
import com.example.design.tokens.ZaikoElevationTokens
import com.example.design.tokens.ZaikoFontTreePreset
import com.example.design.tokens.ZaikoMotionTokens
import com.example.design.tokens.ZaikoPalette
import com.example.design.tokens.ZaikoSemanticColors
import com.example.design.tokens.ZaikoShapeTokens
import com.example.design.tokens.ZaikoSpacing
import com.example.design.tokens.buildZaikoTypography

@Immutable
data class ZaikoDesignTokens(
    val isDark: Boolean,
    val isOledTrueBlack: Boolean = false,
    val isDisplayP3Active: Boolean = false,
    val highContrast: Boolean = false,
    val fontTreePreset: ZaikoFontTreePreset = ZaikoFontTreePreset.PRECISION_INTER,
    val semantic: ZaikoSemanticColors,
    val spacing: ZaikoSpacing = ZaikoSpacing(),
    val shapes: ZaikoShapeTokens = ZaikoShapeTokens(),
    val borders: ZaikoBorderWidths = ZaikoBorderWidths(),
    val elevations: ZaikoElevationTokens = ZaikoElevationTokens(),
    val motion: ZaikoMotionTokens = ZaikoMotionTokens(),
    val adaptive: ZaikoAdaptiveRules = ZaikoAdaptiveRules(),
    val listDensity: ZaikoListDensity = ZaikoListDensity.COMFORTABLE
)

val LocalZaikoTokens = staticCompositionLocalOf {
    ZaikoDesignTokens(
        isDark = false,
        semantic = ZaikoLightSemanticPalette
    )
}

object ZaikoThemeAccess {
    val tokens: ZaikoDesignTokens
        @Composable
        @ReadOnlyComposable
        get() = LocalZaikoTokens.current
}

/**
 * Centralized Zaiko Precision Commerce Ultra Theme Provider.
 * Supports Light, Dark Graphite, True-Black OLED (#000000), Display-P3 Wide Gamut,
 * High-Contrast WCAG AAA overrides, and the 6-branch Wide Font Tree.
 */
@Composable
fun ZaikoPrecisionTheme(
    themeMode: ZaikoThemeMode = ZaikoThemeMode.FOLLOW_SYSTEM,
    colorGamutMode: ZaikoColorGamutMode = ZaikoColorGamutMode.AUTO_DISPLAY_P3,
    highContrast: Boolean = false,
    fontTreePreset: ZaikoFontTreePreset = ZaikoFontTreePreset.PRECISION_INTER,
    fontScaleOverride: Float? = null,
    reducedMotion: Boolean = false,
    listDensity: ZaikoListDensity = ZaikoListDensity.COMFORTABLE,
    content: @Composable () -> Unit
) {
    val isOled = themeMode == ZaikoThemeMode.OLED_TRUE_BLACK
    val useDark = when (themeMode) {
        ZaikoThemeMode.LIGHT -> false
        ZaikoThemeMode.DARK, ZaikoThemeMode.OLED_TRUE_BLACK -> true
        ZaikoThemeMode.FOLLOW_SYSTEM -> isSystemInDarkTheme()
    }

    val config = LocalConfiguration.current
    val hardwareWideGamut = runCatching { config.isScreenWideColorGamut }.getOrDefault(false)
    val useP3 = when (colorGamutMode) {
        ZaikoColorGamutMode.FORCE_DISPLAY_P3 -> true
        ZaikoColorGamutMode.SRGB_STANDARD -> false
        ZaikoColorGamutMode.AUTO_DISPLAY_P3 -> hardwareWideGamut
    }

    val baseScheme = when {
        isOled -> ZaikoOledTrueBlackColorScheme
        useDark -> ZaikoDarkColorScheme
        else -> ZaikoLightColorScheme
    }
    val colorScheme = if (highContrast) {
        if (useDark) {
            baseScheme.copy(
                onBackground = ZaikoPalette.PureWhite,
                onSurface = ZaikoPalette.PureWhite,
                outline = ZaikoPalette.Neutral300
            )
        } else {
            baseScheme.copy(
                onBackground = ZaikoPalette.OledTrueBlack,
                onSurface = ZaikoPalette.OledTrueBlack,
                outline = ZaikoPalette.Neutral800
            )
        }
    } else {
        baseScheme
    }

    val baseSemantic = when {
        isOled -> ZaikoOledSemanticPalette
        useDark -> ZaikoDarkSemanticPalette
        else -> ZaikoLightSemanticPalette
    }
    val semantic = if (useP3) baseSemantic.withDisplayP3Gamut(isDark = useDark, isOled = isOled) else baseSemantic
    val shapeTokens = ZaikoShapeTokens()
    val typography = buildZaikoTypography(
        preset = fontTreePreset,
        scaleMultiplier = fontScaleOverride ?: 1.0f
    )

    val tokens = ZaikoDesignTokens(
        isDark = useDark,
        isOledTrueBlack = isOled,
        isDisplayP3Active = useP3,
        highContrast = highContrast,
        fontTreePreset = fontTreePreset,
        semantic = semantic,
        shapes = shapeTokens,
        motion = ZaikoMotionTokens(reducedMotion = reducedMotion),
        listDensity = listDensity
    )

    CompositionLocalProvider(LocalZaikoTokens provides tokens) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = typography,
            shapes = shapeTokens.toMaterialShapes(),
            content = content
        )
    }
}
