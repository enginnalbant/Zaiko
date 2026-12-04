package com.example.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import com.example.design.theme.ZaikoColorGamutMode
import com.example.design.theme.ZaikoListDensity
import com.example.design.theme.ZaikoPrecisionTheme
import com.example.design.theme.ZaikoThemeAccess
import com.example.design.theme.ZaikoThemeMode
import com.example.design.tokens.ZaikoFontTreePreset

/**
 * Unified Zaiko Theme bridge.
 * Delegates directly to Precision Commerce Ultra ZaikoPrecisionTheme while keeping LocalZaikoDesignSystem
 * synchronized for existing Phase 1/2 Core Infrastructure Console screens.
 */
@Composable
fun ZaikoTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    themeMode: ZaikoThemeMode = if (darkTheme) ZaikoThemeMode.DARK else ZaikoThemeMode.LIGHT,
    colorGamutMode: ZaikoColorGamutMode = ZaikoColorGamutMode.AUTO_DISPLAY_P3,
    highContrast: Boolean = false,
    fontTreePreset: ZaikoFontTreePreset = ZaikoFontTreePreset.PRECISION_INTER,
    fontScaleOverride: Float? = null,
    reducedMotion: Boolean = false,
    listDensity: ZaikoListDensity = ZaikoListDensity.COMFORTABLE,
    content: @Composable () -> Unit
) {
    ZaikoPrecisionTheme(
        themeMode = themeMode,
        colorGamutMode = colorGamutMode,
        highContrast = highContrast,
        fontTreePreset = fontTreePreset,
        fontScaleOverride = fontScaleOverride,
        reducedMotion = reducedMotion,
        listDensity = listDensity
    ) {
        val precisionTokens = ZaikoThemeAccess.tokens
        val legacyBridge = ZaikoDesignSystem(
            semantic = ZaikoSemanticColors(
                healthy = precisionTokens.semantic.success,
                healthyContainer = precisionTokens.semantic.successContainer,
                warning = precisionTokens.semantic.warning,
                warningContainer = precisionTokens.semantic.warningContainer,
                critical = precisionTokens.semantic.critical,
                criticalContainer = precisionTokens.semantic.criticalContainer,
                heroGradientStart = precisionTokens.semantic.heroStart,
                heroGradientEnd = precisionTokens.semantic.heroEnd
            )
        )
        CompositionLocalProvider(LocalZaikoDesignSystem provides legacyBridge) {
            content()
        }
    }
}
