package com.example.design.theme

import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

enum class ZaikoThemeMode {
    LIGHT,
    DARK,
    FOLLOW_SYSTEM
}

enum class ZaikoListDensity {
    COMFORTABLE,
    COMPACT
}

data class ZaikoUiPreferences(
    val themeMode: ZaikoThemeMode = ZaikoThemeMode.FOLLOW_SYSTEM,
    val reducedMotion: Boolean = false,
    val listDensity: ZaikoListDensity = ZaikoListDensity.COMFORTABLE,
    val fontScaleOverride: Float? = null
)

/**
 * Centralized UI Theme & Accessibility Preference Controller (Blueprint Section 30.1).
 * Single source of truth for Light/Dark/System theme, Reduced Motion, and List Density.
 */
class ThemeController(
    initial: ZaikoUiPreferences = ZaikoUiPreferences()
) {
    private val _preferences = MutableStateFlow(initial)
    val preferences: StateFlow<ZaikoUiPreferences> = _preferences.asStateFlow()

    fun setThemeMode(mode: ZaikoThemeMode) {
        _preferences.update { it.copy(themeMode = mode) }
    }

    fun setReducedMotion(enabled: Boolean) {
        _preferences.update { it.copy(reducedMotion = enabled) }
    }

    fun setListDensity(density: ZaikoListDensity) {
        _preferences.update { it.copy(listDensity = density) }
    }

    fun setFontScaleOverride(scale: Float?) {
        _preferences.update { it.copy(fontScaleOverride = scale?.coerceIn(0.85f, 2.0f)) }
    }
}
