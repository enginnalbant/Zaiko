package com.example.design.theme

import androidx.compose.material3.darkColorScheme
import com.example.design.tokens.ZaikoPalette
import com.example.design.tokens.ZaikoSemanticColors

/**
 * First-class Dark Mode palette (Blueprint Section 3.5).
 * Neutral 950 (#11151B) background, Graphite (#171C25) cards, Slate (#252D39) elevated cards,
 * brightened red brand accent (#E04B56) for crisp OLED contrast.
 */
val ZaikoDarkColorScheme = darkColorScheme(
    primary = ZaikoPalette.ZaikoRedDarkAccent,
    onPrimary = ZaikoPalette.PureWhite,
    primaryContainer = ZaikoPalette.ZaikoRedDarkContainer,
    onPrimaryContainer = ZaikoPalette.PrimaryTextDark,
    secondary = ZaikoPalette.Neutral400,
    onSecondary = ZaikoPalette.Neutral950,
    secondaryContainer = ZaikoPalette.Neutral800,
    onSecondaryContainer = ZaikoPalette.PrimaryTextDark,
    tertiary = ZaikoPalette.InfoDark,
    onTertiary = ZaikoPalette.Neutral950,
    tertiaryContainer = ZaikoPalette.InfoContainerDark,
    onTertiaryContainer = ZaikoPalette.OnInfoContainerDark,
    error = ZaikoPalette.CriticalDark,
    onError = ZaikoPalette.Neutral950,
    errorContainer = ZaikoPalette.CriticalContainerDark,
    onErrorContainer = ZaikoPalette.OnCriticalContainerDark,
    background = ZaikoPalette.Neutral950,
    onBackground = ZaikoPalette.PrimaryTextDark,
    surface = ZaikoPalette.Neutral900,
    onSurface = ZaikoPalette.PrimaryTextDark,
    surfaceVariant = ZaikoPalette.Neutral800,
    onSurfaceVariant = ZaikoPalette.SecondaryTextDark,
    outline = ZaikoPalette.Neutral600,
    outlineVariant = ZaikoPalette.Neutral700
)

val ZaikoDarkSemanticPalette = ZaikoSemanticColors(
    brandPrimary = ZaikoPalette.ZaikoRedDarkAccent,
    actionPrimary = ZaikoPalette.ActionRed,
    success = ZaikoPalette.SuccessDark,
    successContainer = ZaikoPalette.SuccessContainerDark,
    onSuccessContainer = ZaikoPalette.OnSuccessContainerDark,
    warning = ZaikoPalette.WarningDark,
    warningContainer = ZaikoPalette.WarningContainerDark,
    onWarningContainer = ZaikoPalette.OnWarningContainerDark,
    critical = ZaikoPalette.CriticalDark,
    criticalContainer = ZaikoPalette.CriticalContainerDark,
    onCriticalContainer = ZaikoPalette.OnCriticalContainerDark,
    info = ZaikoPalette.InfoDark,
    infoContainer = ZaikoPalette.InfoContainerDark,
    onInfoContainer = ZaikoPalette.OnInfoContainerDark,
    neutralBadgeBg = ZaikoPalette.Neutral800,
    neutralBadgeFg = ZaikoPalette.SecondaryTextDark,
    elevatedSurface = ZaikoPalette.Neutral800,
    subtleBorder = ZaikoPalette.Neutral700,
    divider = ZaikoPalette.Neutral700,
    heroStart = ZaikoPalette.Neutral900,
    heroEnd = ZaikoPalette.Neutral800
)

/**
 * True-Black OLED Color Scheme (#000000 pixel-off background, crisp hairline borders, >= 7:1 AAA contrast).
 */
val ZaikoOledTrueBlackColorScheme = darkColorScheme(
    primary = ZaikoPalette.ZaikoRedOledAccent,
    onPrimary = ZaikoPalette.PureWhite,
    primaryContainer = ZaikoPalette.ZaikoRedOledContainer,
    onPrimaryContainer = ZaikoPalette.PrimaryTextDark,
    secondary = ZaikoPalette.Neutral400,
    onSecondary = ZaikoPalette.OledTrueBlack,
    secondaryContainer = ZaikoPalette.OledSurface2,
    onSecondaryContainer = ZaikoPalette.PrimaryTextDark,
    tertiary = ZaikoPalette.InfoDark,
    onTertiary = ZaikoPalette.OledTrueBlack,
    tertiaryContainer = ZaikoPalette.InfoContainerDark,
    onTertiaryContainer = ZaikoPalette.OnInfoContainerDark,
    error = ZaikoPalette.CriticalDark,
    onError = ZaikoPalette.OledTrueBlack,
    errorContainer = ZaikoPalette.CriticalContainerDark,
    onErrorContainer = ZaikoPalette.OnCriticalContainerDark,
    background = ZaikoPalette.OledTrueBlack,
    onBackground = ZaikoPalette.PureWhite,
    surface = ZaikoPalette.OledSurface1,
    onSurface = ZaikoPalette.PureWhite,
    surfaceVariant = ZaikoPalette.OledSurface2,
    onSurfaceVariant = ZaikoPalette.SecondaryTextDark,
    outline = ZaikoPalette.Neutral500,
    outlineVariant = ZaikoPalette.OledBorder
)

val ZaikoOledSemanticPalette = ZaikoDarkSemanticPalette.copy(
    brandPrimary = ZaikoPalette.ZaikoRedOledAccent,
    neutralBadgeBg = ZaikoPalette.OledSurface2,
    elevatedSurface = ZaikoPalette.OledSurface2,
    subtleBorder = ZaikoPalette.OledBorder,
    divider = ZaikoPalette.OledBorder,
    heroStart = ZaikoPalette.OledSurface1,
    heroEnd = ZaikoPalette.OledSurface2
)

fun ZaikoSemanticColors.withDisplayP3Gamut(isDark: Boolean, isOled: Boolean): ZaikoSemanticColors =
    if (isDark) {
        copy(
            brandPrimary = if (isOled) ZaikoPalette.ZaikoRedOledAccentP3 else ZaikoPalette.ZaikoRedDarkAccentP3,
            actionPrimary = ZaikoPalette.ActionRedP3,
            success = ZaikoPalette.SuccessDarkP3,
            warning = ZaikoPalette.WarningDarkP3,
            critical = ZaikoPalette.CriticalDarkP3,
            info = ZaikoPalette.InfoDarkP3
        )
    } else {
        copy(
            brandPrimary = ZaikoPalette.ZaikoRedP3,
            actionPrimary = ZaikoPalette.ActionRedP3,
            success = ZaikoPalette.SuccessLightP3,
            warning = ZaikoPalette.WarningLightP3,
            critical = ZaikoPalette.CriticalLightP3,
            info = ZaikoPalette.InfoLightP3
        )
    }

