package com.example.design.components.badges

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import com.example.design.icons.ZaikoIconSizes
import com.example.design.icons.ZaikoIcons
import com.example.design.theme.ZaikoThemeAccess

/**
 * Standardized 5-variant semantic badge system (Blueprint Sections 3.3, 28.5, 30.2).
 * Never relies on color alone: always pairs semantic color with an icon and concise Turkish text.
 */
enum class ZaikoBadgeVariant {
    NEUTRAL,
    SUCCESS,
    WARNING,
    CRITICAL,
    INFO
}

@Composable
fun ZaikoBadge(
    text: String,
    variant: ZaikoBadgeVariant = ZaikoBadgeVariant.NEUTRAL,
    modifier: Modifier = Modifier,
    icon: ImageVector? = defaultBadgeIcon(variant)
) {
    val tokens = ZaikoThemeAccess.tokens
    val semantic = tokens.semantic

    val (container, content) = when (variant) {
        ZaikoBadgeVariant.NEUTRAL -> semantic.neutralBadgeBg to semantic.neutralBadgeFg
        ZaikoBadgeVariant.SUCCESS -> semantic.successContainer to semantic.onSuccessContainer
        ZaikoBadgeVariant.WARNING -> semantic.warningContainer to semantic.onWarningContainer
        ZaikoBadgeVariant.CRITICAL -> semantic.criticalContainer to semantic.onCriticalContainer
        ZaikoBadgeVariant.INFO -> semantic.infoContainer to semantic.onInfoContainer
    }

    Surface(
        modifier = modifier,
        shape = tokens.shapes.extraSmall,
        color = container
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (icon != null) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = content,
                    modifier = Modifier.size(ZaikoIconSizes.xs)
                )
            }
            Text(
                text = text,
                style = MaterialTheme.typography.labelMedium,
                color = content,
                maxLines = 1
            )
        }
    }
}

private fun defaultBadgeIcon(variant: ZaikoBadgeVariant): ImageVector? = when (variant) {
    ZaikoBadgeVariant.NEUTRAL -> null
    ZaikoBadgeVariant.SUCCESS -> ZaikoIcons.Success
    ZaikoBadgeVariant.WARNING -> ZaikoIcons.Warning
    ZaikoBadgeVariant.CRITICAL -> ZaikoIcons.Critical
    ZaikoBadgeVariant.INFO -> ZaikoIcons.Info
}
