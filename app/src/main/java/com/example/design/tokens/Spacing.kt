package com.example.design.tokens

import androidx.compose.runtime.Immutable
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * 4dp / 8dp Spacing Scale matching UI/UX Blueprint Section 5.1.
 */
@Immutable
data class ZaikoSpacing(
    val space1: Dp = 4.dp,
    val space2: Dp = 8.dp,
    val space3: Dp = 12.dp,
    val space4: Dp = 16.dp,
    val space5: Dp = 20.dp,
    val space6: Dp = 24.dp,
    val space7: Dp = 28.dp,
    val space8: Dp = 32.dp,
    val space10: Dp = 40.dp,
    val space12: Dp = 48.dp
) {
    val screenHorizontal: Dp get() = space4
    val cardPadding: Dp get() = space4
    val compactCardGap: Dp get() = space3
    val sectionGap: Dp get() = space6
    val majorSectionGap: Dp get() = space8
}

enum class ZaikoWindowWidthClass {
    COMPACT,  // < 600dp
    MEDIUM,   // 600dp .. 839dp
    EXPANDED  // >= 840dp
}

/**
 * Adaptive Android Window Size Class breakpoints (Blueprint Section 26).
 */
@Immutable
data class ZaikoAdaptiveRules(
    val compactMaxWidth: Dp = 600.dp,
    val mediumMaxWidth: Dp = 840.dp,
    val maxSingleColumnContentWidth: Dp = 760.dp,
    val minTouchTarget: Dp = 48.dp
) {
    fun widthClassFor(availableWidth: Dp): ZaikoWindowWidthClass = when {
        availableWidth < compactMaxWidth -> ZaikoWindowWidthClass.COMPACT
        availableWidth < mediumMaxWidth -> ZaikoWindowWidthClass.MEDIUM
        else -> ZaikoWindowWidthClass.EXPANDED
    }
}
