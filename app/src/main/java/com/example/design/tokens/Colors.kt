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

    // OLED True-Black Hierarchy (#000000 zero-emission background, crisp hairlines, >= 7:1 AAA contrast)
    val OledTrueBlack = Color(0xFF000000)
    val OledSurface1 = Color(0xFF080B10)
    val OledSurface2 = Color(0xFF10151E)
    val OledBorder = Color(0xFF1F2735)
    val ZaikoRedOledAccent = Color(0xFFEB5763)
    val ZaikoRedOledContainer = Color(0xFF2E0A0F)

    // Wide-Gamut Display-P3 / DCI-P3 Brand & Semantic Tokens (Android 13+ ColorSpaces.DisplayP3)
    val ZaikoRedP3 = Color(0.525f, 0.112f, 0.148f, 1f, androidx.compose.ui.graphics.colorspace.ColorSpaces.DisplayP3)
    val ActionRedP3 = Color(0.685f, 0.192f, 0.224f, 1f, androidx.compose.ui.graphics.colorspace.ColorSpaces.DisplayP3)
    val ZaikoRedDarkAccentP3 = Color(0.848f, 0.322f, 0.355f, 1f, androidx.compose.ui.graphics.colorspace.ColorSpaces.DisplayP3)
    val ZaikoRedOledAccentP3 = Color(0.892f, 0.365f, 0.398f, 1f, androidx.compose.ui.graphics.colorspace.ColorSpaces.DisplayP3)
    val SuccessLightP3 = Color(0.145f, 0.468f, 0.318f, 1f, androidx.compose.ui.graphics.colorspace.ColorSpaces.DisplayP3)
    val WarningLightP3 = Color(0.692f, 0.482f, 0.165f, 1f, androidx.compose.ui.graphics.colorspace.ColorSpaces.DisplayP3)
    val CriticalLightP3 = Color(0.675f, 0.168f, 0.205f, 1f, androidx.compose.ui.graphics.colorspace.ColorSpaces.DisplayP3)
    val InfoLightP3 = Color(0.175f, 0.388f, 0.635f, 1f, androidx.compose.ui.graphics.colorspace.ColorSpaces.DisplayP3)
    val SuccessDarkP3 = Color(0.352f, 0.816f, 0.596f, 1f, androidx.compose.ui.graphics.colorspace.ColorSpaces.DisplayP3)
    val WarningDarkP3 = Color(0.922f, 0.726f, 0.332f, 1f, androidx.compose.ui.graphics.colorspace.ColorSpaces.DisplayP3)
    val CriticalDarkP3 = Color(0.935f, 0.418f, 0.452f, 1f, androidx.compose.ui.graphics.colorspace.ColorSpaces.DisplayP3)
    val InfoDarkP3 = Color(0.458f, 0.682f, 0.912f, 1f, androidx.compose.ui.graphics.colorspace.ColorSpaces.DisplayP3)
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
