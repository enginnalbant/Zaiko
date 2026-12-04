package com.example.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider

private val ZaikoLightColorScheme = lightColorScheme(
    primary = ZaikoColorTokens.LightPrimary,
    onPrimary = ZaikoColorTokens.LightOnPrimary,
    primaryContainer = ZaikoColorTokens.LightPrimaryContainer,
    onPrimaryContainer = ZaikoColorTokens.LightOnPrimaryContainer,
    secondary = ZaikoColorTokens.LightSecondary,
    onSecondary = ZaikoColorTokens.LightOnSecondary,
    secondaryContainer = ZaikoColorTokens.LightSecondaryContainer,
    onSecondaryContainer = ZaikoColorTokens.LightOnSecondaryContainer,
    tertiary = ZaikoColorTokens.LightTertiary,
    onTertiary = ZaikoColorTokens.LightOnTertiary,
    tertiaryContainer = ZaikoColorTokens.LightTertiaryContainer,
    onTertiaryContainer = ZaikoColorTokens.LightOnTertiaryContainer,
    error = ZaikoColorTokens.LightError,
    onError = ZaikoColorTokens.LightOnError,
    errorContainer = ZaikoColorTokens.LightErrorContainer,
    onErrorContainer = ZaikoColorTokens.LightOnErrorContainer,
    background = ZaikoColorTokens.LightBackground,
    onBackground = ZaikoColorTokens.LightOnBackground,
    surface = ZaikoColorTokens.LightSurface,
    onSurface = ZaikoColorTokens.LightOnSurface,
    surfaceVariant = ZaikoColorTokens.LightSurfaceVariant,
    onSurfaceVariant = ZaikoColorTokens.LightOnSurfaceVariant,
    outline = ZaikoColorTokens.LightOutline,
    outlineVariant = ZaikoColorTokens.LightOutlineVariant
)

private val ZaikoDarkColorScheme = darkColorScheme(
    primary = ZaikoColorTokens.DarkPrimary,
    onPrimary = ZaikoColorTokens.DarkOnPrimary,
    primaryContainer = ZaikoColorTokens.DarkPrimaryContainer,
    onPrimaryContainer = ZaikoColorTokens.DarkOnPrimaryContainer,
    secondary = ZaikoColorTokens.DarkSecondary,
    onSecondary = ZaikoColorTokens.DarkOnSecondary,
    secondaryContainer = ZaikoColorTokens.DarkSecondaryContainer,
    onSecondaryContainer = ZaikoColorTokens.DarkOnSecondaryContainer,
    tertiary = ZaikoColorTokens.DarkTertiary,
    onTertiary = ZaikoColorTokens.DarkOnTertiary,
    tertiaryContainer = ZaikoColorTokens.DarkTertiaryContainer,
    onTertiaryContainer = ZaikoColorTokens.DarkOnTertiaryContainer,
    error = ZaikoColorTokens.DarkError,
    onError = ZaikoColorTokens.DarkOnError,
    errorContainer = ZaikoColorTokens.DarkErrorContainer,
    onErrorContainer = ZaikoColorTokens.DarkOnErrorContainer,
    background = ZaikoColorTokens.DarkBackground,
    onBackground = ZaikoColorTokens.DarkOnBackground,
    surface = ZaikoColorTokens.DarkSurface,
    onSurface = ZaikoColorTokens.DarkOnSurface,
    surfaceVariant = ZaikoColorTokens.DarkSurfaceVariant,
    onSurfaceVariant = ZaikoColorTokens.DarkOnSurfaceVariant,
    outline = ZaikoColorTokens.DarkOutline,
    outlineVariant = ZaikoColorTokens.DarkOutlineVariant
)

@Composable
fun ZaikoTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    val colorScheme = if (darkTheme) ZaikoDarkColorScheme else ZaikoLightColorScheme
    val designSystem = ZaikoDesignSystem(
        semantic = if (darkTheme) {
            ZaikoSemanticColors(
                healthy = ZaikoColorTokens.DarkSecondary,
                healthyContainer = ZaikoColorTokens.DarkSecondaryContainer,
                warning = ZaikoColorTokens.DarkTertiary,
                warningContainer = ZaikoColorTokens.DarkTertiaryContainer,
                critical = ZaikoColorTokens.DarkError,
                criticalContainer = ZaikoColorTokens.DarkErrorContainer,
                heroGradientStart = ZaikoColorTokens.HeroStartDark,
                heroGradientEnd = ZaikoColorTokens.HeroEndDark
            )
        } else {
            ZaikoSemanticColors(
                healthy = ZaikoColorTokens.LightSecondary,
                healthyContainer = ZaikoColorTokens.LightSecondaryContainer,
                warning = ZaikoColorTokens.LightTertiary,
                warningContainer = ZaikoColorTokens.LightTertiaryContainer,
                critical = ZaikoColorTokens.LightError,
                criticalContainer = ZaikoColorTokens.LightErrorContainer,
                heroGradientStart = ZaikoColorTokens.HeroStartLight,
                heroGradientEnd = ZaikoColorTokens.HeroEndLight
            )
        }
    )

    CompositionLocalProvider(LocalZaikoDesignSystem provides designSystem) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = ZaikoTypography,
            shapes = ZaikoShapes,
            content = content
        )
    }
}
