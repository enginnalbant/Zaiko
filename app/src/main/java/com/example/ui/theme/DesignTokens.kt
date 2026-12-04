package com.example.ui.theme

import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Shapes
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * Centralized Design System Tokens required by Blueprint Section 14:
 * Spacing, Shape, Elevation, Motion, Accessibility, and Adaptive Layout rules.
 */
@Immutable
data class ZaikoSpacingTokens(
    val xxs: Dp = 4.dp,
    val xs: Dp = 8.dp,
    val sm: Dp = 12.dp,
    val md: Dp = 16.dp,
    val lg: Dp = 24.dp,
    val xl: Dp = 32.dp
)

@Immutable
data class ZaikoElevationTokens(
    val flat: Dp = 0.dp,
    val card: Dp = 1.dp,
    val raised: Dp = 3.dp
)

@Immutable
data class ZaikoMotionTokens(
    val fastDurationMs: Int = 180,
    val standardDurationMs: Int = 260
)

@Immutable
data class ZaikoAccessibilityRules(
    val minTouchTarget: Dp = 48.dp
)

@Immutable
data class ZaikoAdaptiveLayoutRules(
    val compactBreakpoint: Dp = 600.dp,
    val mediumBreakpoint: Dp = 840.dp,
    val maxSingleColumnWidth: Dp = 720.dp
)

@Immutable
data class ZaikoSemanticColors(
    val healthy: Color,
    val healthyContainer: Color,
    val warning: Color,
    val warningContainer: Color,
    val critical: Color,
    val criticalContainer: Color,
    val heroGradientStart: Color,
    val heroGradientEnd: Color
)

@Immutable
data class ZaikoDesignSystem(
    val spacing: ZaikoSpacingTokens = ZaikoSpacingTokens(),
    val elevation: ZaikoElevationTokens = ZaikoElevationTokens(),
    val motion: ZaikoMotionTokens = ZaikoMotionTokens(),
    val accessibility: ZaikoAccessibilityRules = ZaikoAccessibilityRules(),
    val adaptive: ZaikoAdaptiveLayoutRules = ZaikoAdaptiveLayoutRules(),
    val semantic: ZaikoSemanticColors
)

val ZaikoShapes = Shapes(
    extraSmall = RoundedCornerShape(6.dp),
    small = RoundedCornerShape(10.dp),
    medium = RoundedCornerShape(14.dp),
    large = RoundedCornerShape(18.dp),
    extraLarge = RoundedCornerShape(24.dp)
)

val LocalZaikoDesignSystem = staticCompositionLocalOf {
    ZaikoDesignSystem(
        semantic = ZaikoSemanticColors(
            healthy = ZaikoColorTokens.LightSecondary,
            healthyContainer = ZaikoColorTokens.LightSecondaryContainer,
            warning = ZaikoColorTokens.LightTertiary,
            warningContainer = ZaikoColorTokens.LightTertiaryContainer,
            critical = ZaikoColorTokens.LightError,
            criticalContainer = ZaikoColorTokens.LightErrorContainer,
            heroGradientStart = ZaikoColorTokens.HeroStartLight,
            heroGradientEnd = ZaikoColorTokens.HeroEndLight
        )
    )
}
