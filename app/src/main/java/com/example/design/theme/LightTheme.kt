package com.example.design.theme

import androidx.compose.material3.lightColorScheme
import com.example.design.tokens.ZaikoPalette
import com.example.design.tokens.ZaikoSemanticColors

/**
 * First-class Light Mode palette (Blueprint Section 3.5).
 * Porcelain background (#F4F5F7), Pure White cards (#FFFFFF), Graphite text (#17202D), Zaiko Red brand accent.
 */
val ZaikoLightColorScheme = lightColorScheme(
    primary = ZaikoPalette.ZaikoRed,
    onPrimary = ZaikoPalette.PureWhite,
    primaryContainer = ZaikoPalette.ZaikoRedLightContainer,
    onPrimaryContainer = ZaikoPalette.ZaikoRed,
    secondary = ZaikoPalette.Neutral800,
    onSecondary = ZaikoPalette.PureWhite,
    secondaryContainer = ZaikoPalette.Neutral200,
    onSecondaryContainer = ZaikoPalette.Neutral900,
    tertiary = ZaikoPalette.InfoLight,
    onTertiary = ZaikoPalette.PureWhite,
    tertiaryContainer = ZaikoPalette.InfoContainerLight,
    onTertiaryContainer = ZaikoPalette.OnInfoContainerLight,
    error = ZaikoPalette.CriticalLight,
    onError = ZaikoPalette.PureWhite,
    errorContainer = ZaikoPalette.CriticalContainerLight,
    onErrorContainer = ZaikoPalette.OnCriticalContainerLight,
    background = ZaikoPalette.Neutral100,
    onBackground = ZaikoPalette.PrimaryTextLight,
    surface = ZaikoPalette.PureWhite,
    onSurface = ZaikoPalette.PrimaryTextLight,
    surfaceVariant = ZaikoPalette.Neutral100,
    onSurfaceVariant = ZaikoPalette.SecondaryTextLight,
    outline = ZaikoPalette.Neutral400,
    outlineVariant = ZaikoPalette.Neutral200
)

val ZaikoLightSemanticPalette = ZaikoSemanticColors(
    brandPrimary = ZaikoPalette.ZaikoRed,
    actionPrimary = ZaikoPalette.ActionRed,
    success = ZaikoPalette.SuccessLight,
    successContainer = ZaikoPalette.SuccessContainerLight,
    onSuccessContainer = ZaikoPalette.OnSuccessContainerLight,
    warning = ZaikoPalette.WarningLight,
    warningContainer = ZaikoPalette.WarningContainerLight,
    onWarningContainer = ZaikoPalette.OnWarningContainerLight,
    critical = ZaikoPalette.CriticalLight,
    criticalContainer = ZaikoPalette.CriticalContainerLight,
    onCriticalContainer = ZaikoPalette.OnCriticalContainerLight,
    info = ZaikoPalette.InfoLight,
    infoContainer = ZaikoPalette.InfoContainerLight,
    onInfoContainer = ZaikoPalette.OnInfoContainerLight,
    neutralBadgeBg = ZaikoPalette.Neutral200,
    neutralBadgeFg = ZaikoPalette.Neutral700,
    elevatedSurface = ZaikoPalette.PureWhite,
    subtleBorder = ZaikoPalette.Neutral200,
    divider = ZaikoPalette.Neutral200,
    heroStart = ZaikoPalette.Neutral900,
    heroEnd = ZaikoPalette.Neutral800
)
