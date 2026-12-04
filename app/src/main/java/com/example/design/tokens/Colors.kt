package com.example.design.tokens

import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Color

/**
 * Zaiko "Precision Commerce" Color Architecture (UI/UX Blueprint Section 3).
 * Fixed branded palette — Android wallpaper-based dynamic colors must not override Zaiko's identity.
 * Strictly native Material 3 surfaces: no Liquid Glass, glassmorphism, or neon glows.
 */
object ZaikoPalette {
    // Primary Brand & Action Palette
    val ZaikoRed = Color(0xFF8E1823)
    val ActionRed = Color(0xFFB82A35)
    val ZaikoRedDarkAccent = Color(0xFFE04B56)
    val ZaikoRedLightContainer = Color(0xFFFCE8EA)
    val ZaikoRedDarkContainer = Color(0xFF4A1219)

    // Extended Neutral Scale (Section 3.2)
    val Neutral950 = Color(0xFF11151B)
    val Neutral900 = Color(0xFF171C25) // Graphite — Main dark background / card surface
    val Neutral800 = Color(0xFF252D39) // Slate — Elevated dark surface
    val Neutral700 = Color(0xFF394454) // Secondary dark surface / dark borders
    val Neutral600 = Color(0xFF596575) // Secondary text (light)
    val Neutral500 = Color(0xFF788392) // Disabled / muted text
    val Neutral400 = Color(0xFFA5AEB9) // Borders and inactive icons
    val Neutral300 = Color(0xFFD1D6DD) // Light borders
    val Neutral200 = Color(0xFFE2E6EB) // Dividers
    val Neutral100 = Color(0xFFF4F5F7) // Porcelain — Main light background
    val PureWhite = Color(0xFFFFFFFF)  // Light card surfaces

    // Primary Text Tokens (Section 3.5 & Master Spec)
    val PrimaryTextLight = Color(0xFF17202D)
    val SecondaryTextLight = Neutral600
    val PrimaryTextDark = Color(0xFFF5F7FA)
    val SecondaryTextDark = Color(0xFFB3BDCA)

    // Semantic Colors — Light Mode (Section 3.3, >= 4.5:1 contrast on light containers)
    val SuccessLight = Color(0xFF18794E)
    val SuccessContainerLight = Color(0xFFE3F5EC)
    val OnSuccessContainerLight = Color(0xFF0B462C)

    val WarningLight = Color(0xFFB7791F)
    val WarningContainerLight = Color(0xFFFEF3DC)
    val OnWarningContainerLight = Color(0xFF5C3A08)

    val CriticalLight = Color(0xFFB4232E)
    val CriticalContainerLight = Color(0xFFFDE8EA)
    val OnCriticalContainerLight = Color(0xFF5C0D14)

    val InfoLight = Color(0xFF2463A6)
    val InfoContainerLight = Color(0xFFE5F0FC)
    val OnInfoContainerLight = Color(0xFF10345B)

    // Semantic Colors — Dark Mode (dedicated dark contrast hierarchy, not naive inversion)
    val SuccessDark = Color(0xFF4AD295)
    val SuccessContainerDark = Color(0xFF113827)
    val OnSuccessContainerDark = Color(0xFFC5F2DC)

    val WarningDark = Color(0xFFF0B84B)
    val WarningContainerDark = Color(0xFF3E2C0D)
    val OnWarningContainerDark = Color(0xFFFCE7B8)

    val CriticalDark = Color(0xFFF56570)
    val CriticalContainerDark = Color(0xFF47141A)
    val OnCriticalContainerDark = Color(0xFFFFD8DC)

    val InfoDark = Color(0xFF6EAEEB)
    val InfoContainerDark = Color(0xFF132D49)
    val OnInfoContainerDark = Color(0xFFD5E9FC)
}

@Immutable
data class ZaikoSemanticColors(
    val brandPrimary: Color,
    val actionPrimary: Color,
    val success: Color,
    val successContainer: Color,
    val onSuccessContainer: Color,
    val warning: Color,
    val warningContainer: Color,
    val onWarningContainer: Color,
    val critical: Color,
    val criticalContainer: Color,
    val onCriticalContainer: Color,
    val info: Color,
    val infoContainer: Color,
    val onInfoContainer: Color,
    val neutralBadgeBg: Color,
    val neutralBadgeFg: Color,
    val elevatedSurface: Color,
    val subtleBorder: Color,
    val divider: Color,
    val heroStart: Color,
    val heroEnd: Color
)
