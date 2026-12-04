package com.example.design.tokens

import androidx.compose.runtime.Immutable

/**
 * Purposeful, battery-conscious Motion Timing Tokens (Blueprint Section 22.2).
 * Respects Reduced Motion preference and power-saving/thermal constraints.
 */
@Immutable
data class ZaikoMotionTokens(
    val buttonPressMs: Int = 100,
    val iconStateMs: Int = 140,
    val smallCardMs: Int = 180,
    val screenTransitionMs: Int = 240,
    val bottomSheetMs: Int = 260,
    val modalAppearanceMs: Int = 200,
    val chartRevealMs: Int = 420,
    val complexTransitionMs: Int = 340,
    val reducedMotion: Boolean = false
) {
    fun effectiveDuration(durationMs: Int): Int = if (reducedMotion) 0 else durationMs
}
