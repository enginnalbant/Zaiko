package com.example.design.tokens

import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Shapes
import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/**
 * Controlled Shape & Corner Radius System (Blueprint Section 5.2).
 */
@Immutable
data class ZaikoShapeTokens(
    val extraSmall: RoundedCornerShape = RoundedCornerShape(6.dp),
    val small: RoundedCornerShape = RoundedCornerShape(10.dp),
    val button: RoundedCornerShape = RoundedCornerShape(12.dp),
    val medium: RoundedCornerShape = RoundedCornerShape(14.dp),
    val large: RoundedCornerShape = RoundedCornerShape(18.dp),
    val extraLarge: RoundedCornerShape = RoundedCornerShape(24.dp),
    val full: Shape = CircleShape
) {
    fun toMaterialShapes(): Shapes = Shapes(
        extraSmall = extraSmall,
        small = small,
        medium = medium,
        large = large,
        extraLarge = extraLarge
    )
}

/**
 * Standardized border thickness tokens (Blueprint Section 5.3).
 */
@Immutable
data class ZaikoBorderWidths(
    val defaultCard: Dp = 1.dp,
    val selectedCard: Dp = 1.5.dp,
    val focusedInput: Dp = 2.dp,
    val criticalEmphasis: Dp = 1.5.dp
)
