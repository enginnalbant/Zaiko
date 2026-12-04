package com.example.design.patterns

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.example.design.components.badges.ZaikoBadge
import com.example.design.components.badges.ZaikoBadgeVariant
import com.example.design.components.buttons.ZaikoButton
import com.example.design.components.buttons.ZaikoButtonSize
import com.example.design.components.buttons.ZaikoButtonVariant
import com.example.design.icons.ZaikoIconSizes
import com.example.design.icons.ZaikoIcons
import com.example.design.theme.ZaikoThemeAccess

/**
 * Universal UI State Patterns (Blueprint Section 23):
 * Loading Skeletons, Non-Error Empty States, Clear Turkish Error States, Offline Normal Badge,
 * and Data Freshness Indicators.
 */
@Composable
fun ZaikoSectionHeader(
    title: String,
    modifier: Modifier = Modifier,
    subtitle: String? = null,
    badgeText: String? = null
) {
    val tokens = ZaikoThemeAccess.tokens
    Row(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = title,
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onSurface
            )
            if (subtitle != null) {
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
        if (badgeText != null) {
            ZaikoBadge(text = badgeText, variant = ZaikoBadgeVariant.NEUTRAL)
        }
    }
}

/**
 * Structured skeleton placeholder resembling final card geometry without continuous heavy animation.
 */
@Composable
fun ZaikoLoadingSkeletonCard(
    modifier: Modifier = Modifier
) {
    val tokens = ZaikoThemeAccess.tokens
    val shimmerBase = tokens.semantic.divider.copy(alpha = 0.7f)

    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = tokens.shapes.medium,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(tokens.borders.defaultCard, tokens.semantic.subtleBorder)
    ) {
        Column(
            modifier = Modifier.padding(tokens.spacing.cardPadding),
            verticalArrangement = Arrangement.spacedBy(tokens.spacing.space3)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth(0.55f)
                        .height(16.dp)
                        .clip(tokens.shapes.extraSmall)
                        .background(shimmerBase)
                )
                Box(
                    modifier = Modifier
                        .width(64.dp)
                        .height(16.dp)
                        .clip(tokens.shapes.extraSmall)
                        .background(shimmerBase)
                )
            }
            Box(
                modifier = Modifier
                    .fillMaxWidth(0.35f)
                    .height(12.dp)
                    .clip(tokens.shapes.extraSmall)
                    .background(shimmerBase.copy(alpha = 0.6f))
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Box(
                    modifier = Modifier
                        .width(88.dp)
                        .height(22.dp)
                        .clip(tokens.shapes.extraSmall)
                        .background(shimmerBase)
                )
                Box(
                    modifier = Modifier
                        .width(72.dp)
                        .height(22.dp)
                        .clip(tokens.shapes.extraSmall)
                        .background(shimmerBase.copy(alpha = 0.6f))
                )
            }
        }
    }
}

/**
 * Non-error Empty State with clear Turkish guidance and contextual CTA (Section 23.2).
 */
@Composable
fun ZaikoEmptyState(
    title: String,
    description: String,
    actionLabel: String,
    onActionClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: ImageVector = ZaikoIcons.Inventory
) {
    val tokens = ZaikoThemeAccess.tokens
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = tokens.shapes.medium,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(tokens.borders.defaultCard, tokens.semantic.subtleBorder)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(tokens.spacing.space6),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.size(ZaikoIconSizes.xl)
            )
            Text(
                text = title,
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onSurface,
                textAlign = TextAlign.Center
            )
            Text(
                text = description,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center
            )
            Spacer(modifier = Modifier.height(4.dp))
            ZaikoButton(
                text = actionLabel,
                onClick = onActionClick,
                variant = ZaikoButtonVariant.PRIMARY,
                size = ZaikoButtonSize.SMALL
            )
        }
    }
}

/**
 * Clear Turkish Error State stating what failed, confirming data safety, and providing retry (Section 23.3).
 */
@Composable
fun ZaikoErrorState(
    title: String,
    message: String,
    retryLabel: String,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier
) {
    val tokens = ZaikoThemeAccess.tokens
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = tokens.shapes.medium,
        color = tokens.semantic.criticalContainer,
        border = BorderStroke(tokens.borders.criticalEmphasis, tokens.semantic.critical)
    ) {
        Column(
            modifier = Modifier.padding(tokens.spacing.cardPadding),
            verticalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    imageVector = ZaikoIcons.Critical,
                    contentDescription = null,
                    tint = tokens.semantic.critical,
                    modifier = Modifier.size(ZaikoIconSizes.md)
                )
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleSmall,
                    color = tokens.semantic.onCriticalContainer
                )
            }
            Text(
                text = message,
                style = MaterialTheme.typography.bodySmall,
                color = tokens.semantic.onCriticalContainer
            )
            ZaikoButton(
                text = retryLabel,
                onClick = onRetry,
                variant = ZaikoButtonVariant.OUTLINED,
                size = ZaikoButtonSize.SMALL,
                leadingIcon = ZaikoIcons.Refresh
            )
        }
    }
}

/**
 * Informational offline badge treating offline mode as a normal operational state (Section 23.5).
 */
@Composable
fun ZaikoOfflineStatusChip(
    label: String = "Çevrimdışı Çalışıyor",
    modifier: Modifier = Modifier
) {
    ZaikoBadge(
        text = label,
        variant = ZaikoBadgeVariant.INFO,
        icon = ZaikoIcons.Offline,
        modifier = modifier
    )
}
