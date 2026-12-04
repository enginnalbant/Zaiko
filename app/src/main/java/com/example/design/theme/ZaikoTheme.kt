package com.example.design.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import com.example.design.tokens.ZaikoAdaptiveRules
import com.example.design.tokens.ZaikoBorderWidths
import com.example.design.tokens.ZaikoElevationTokens
import com.example.design.tokens.ZaikoMotionTokens
import com.example.design.tokens.ZaikoPrecisionTypography
import com.example.design.tokens.ZaikoSemanticColors
import com.example.design.tokens.ZaikoShapeTokens
import com.example.design.tokens.ZaikoSpacing

@Immutable
data class ZaikoDesignTokens(
    val isDark: Boolean,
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
 * Single centralized Zaiko Precision Commerce Theme Provider (Blueprint Section 30.1).
 * Uses fixed branded Material 3 color schemes (never wallpaper-based dynamic colors).
 */
@Composable
fun ZaikoPrecisionTheme(
    themeMode: ZaikoThemeMode = ZaikoThemeMode.FOLLOW_SYSTEM,
    reducedMotion: Boolean = false,
    listDensity: ZaikoListDensity = ZaikoListDensity.COMFORTABLE,
    content: @Composable () -> Unit
) {
    val useDark = when (themeMode) {
        ZaikoThemeMode.LIGHT -> false
        ZaikoThemeMode.DARK -> true
        ZaikoThemeMode.FOLLOW_SYSTEM -> isSystemInDarkTheme()
    }

    val colorScheme = if (useDark) ZaikoDarkColorScheme else ZaikoLightColorScheme
    val semantic = if (useDark) ZaikoDarkSemanticPalette else ZaikoLightSemanticPalette
    val shapeTokens = ZaikoShapeTokens()
    val tokens = ZaikoDesignTokens(
        isDark = useDark,
        semantic = semantic,
        shapes = shapeTokens,
        motion = ZaikoMotionTokens(reducedMotion = reducedMotion),
        listDensity = listDensity
    )

    CompositionLocalProvider(LocalZaikoTokens provides tokens) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = ZaikoPrecisionTypography,
            shapes = shapeTokens.toMaterialShapes(),
            content = content
        )
    }
}
