package com.example.design.tokens

import androidx.compose.runtime.Immutable
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * Subtle tonal elevation levels (Blueprint Section 5.3).
 * Dark mode relies primarily on distinct surface tones rather than heavy shadows.
 */
@Immutable
data class ZaikoElevationTokens(
    val level0: Dp = 0.dp,  // Background
    val level1: Dp = 1.dp,  // Standard cards
    val level2: Dp = 3.dp,  // Floating controls
    val level3: Dp = 6.dp,  // Menus and dialogs
    val level4: Dp = 12.dp  // Modal overlays
)
