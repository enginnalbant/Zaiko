package com.example.design.theme

import com.example.design.tokens.ZaikoFontTreePreset
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

enum class ZaikoThemeMode {
    LIGHT,
    DARK,
    OLED_TRUE_BLACK,
    FOLLOW_SYSTEM
}

enum class ZaikoColorGamutMode(val labelTr: String) {
    AUTO_DISPLAY_P3("Otomatik Display-P3"),
    FORCE_DISPLAY_P3("Zorunlu DCI-P3"),
    SRGB_STANDARD("Standart sRGB")
}

enum class ZaikoListDensity {
    COMFORTABLE,
    COMPACT
}

data class ZaikoUiPreferences(
    val themeMode: ZaikoThemeMode = ZaikoThemeMode.FOLLOW_SYSTEM,
    val colorGamutMode: ZaikoColorGamutMode = ZaikoColorGamutMode.AUTO_DISPLAY_P3,
    val highContrast: Boolean = false,
    val oledPixelShiftGuard: Boolean = true,
    val fontTreePreset: ZaikoFontTreePreset = ZaikoFontTreePreset.PRECISION_INTER,
    val reducedMotion: Boolean = false,
    val listDensity: ZaikoListDensity = ZaikoListDensity.COMFORTABLE,
    val fontScaleOverride: Float? = null
)

/**
 * Centralized UI Theme, Display-P3 Gamut, OLED True-Black, Wide Font Tree & Accessibility Controller.
 */
class ThemeController(
    initial: ZaikoUiPreferences = ZaikoUiPreferences()
) {
    private val _preferences = MutableStateFlow(initial)
    val preferences: StateFlow<ZaikoUiPreferences> = _preferences.asStateFlow()

    fun setThemeMode(mode: ZaikoThemeMode) {
        _preferences.update { it.copy(themeMode = mode) }
    }

    fun setColorGamutMode(gamutMode: ZaikoColorGamutMode) {
        _preferences.update { it.copy(colorGamutMode = gamutMode) }
    }

    fun setHighContrast(enabled: Boolean) {
        _preferences.update { it.copy(highContrast = enabled) }
    }

    fun setOledPixelShiftGuard(enabled: Boolean) {
        _preferences.update { it.copy(oledPixelShiftGuard = enabled) }
    }

    fun setFontTreePreset(preset: ZaikoFontTreePreset) {
        _preferences.update { it.copy(fontTreePreset = preset) }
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
