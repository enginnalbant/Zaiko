package com.example.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import com.example.design.theme.ZaikoListDensity
import com.example.design.theme.ZaikoPrecisionTheme
import com.example.design.theme.ZaikoThemeAccess
import com.example.design.theme.ZaikoThemeMode

/**
 * Unified Zaiko Theme bridge.
 * Delegates directly to Precision Commerce ZaikoPrecisionTheme while keeping LocalZaikoDesignSystem
 * synchronized for existing Phase 1/2 Core Infrastructure Console screens.
 */
@Composable
fun ZaikoTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    themeMode: ZaikoThemeMode = if (darkTheme) ZaikoThemeMode.DARK else ZaikoThemeMode.LIGHT,
    reducedMotion: Boolean = false,
    listDensity: ZaikoListDensity = ZaikoListDensity.COMFORTABLE,
    content: @Composable () -> Unit
) {
    ZaikoPrecisionTheme(
        themeMode = themeMode,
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
