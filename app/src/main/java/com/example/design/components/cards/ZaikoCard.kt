package com.example.design.components.cards

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.design.components.badges.ZaikoBadge
import com.example.design.components.badges.ZaikoBadgeVariant
import com.example.design.components.buttons.ZaikoButton
import com.example.design.components.buttons.ZaikoButtonSize
import com.example.design.components.buttons.ZaikoButtonVariant
import com.example.design.icons.ZaikoIconSizes
import com.example.design.icons.ZaikoIcons
import com.example.design.theme.ZaikoListDensity
import com.example.design.theme.ZaikoThemeAccess
import com.example.design.tokens.ZaikoNumericTypography

/**
 * Standardized Card Family (Blueprint Section 17).
 * Restrained tonal elevation, 1dp subtle neutral borders, 14dp/18dp radii, and clear separation
 * between Informational, Navigational, and Action cards.
 */
@Composable
fun ZaikoCard(
    modifier: Modifier = Modifier,
    elevated: Boolean = false,
    selected: Boolean = false,
    onClick: (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit
) {
    val tokens = ZaikoThemeAccess.tokens
    val containerColor = if (elevated) tokens.semantic.elevatedSurface else MaterialTheme.colorScheme.surface
    val borderColor = if (selected) tokens.semantic.brandPrimary else tokens.semantic.subtleBorder
    val borderWidth = if (selected) tokens.borders.selectedCard else tokens.borders.defaultCard
    val elevation = if (elevated && !tokens.isDark) tokens.elevations.level1 else tokens.elevations.level0
    val shape = if (elevated) tokens.shapes.large else tokens.shapes.medium

    val cardModifier = modifier
        .fillMaxWidth()
        .semantics { this.selected = selected }

    if (onClick != null) {
        Surface(
            onClick = onClick,
            modifier = cardModifier,
            shape = shape,
            color = containerColor,
            shadowElevation = elevation,
            border = BorderStroke(borderWidth, borderColor)
        ) {
            Column(
                modifier = Modifier.padding(tokens.spacing.cardPadding),
                verticalArrangement = Arrangement.spacedBy(tokens.spacing.space3),
                content = content
            )
        }
    } else {
        Surface(
            modifier = cardModifier,
            shape = shape,
            color = containerColor,
            shadowElevation = elevation,
            border = BorderStroke(borderWidth, borderColor)
        ) {
            Column(
                modifier = Modifier.padding(tokens.spacing.cardPadding),
                verticalArrangement = Arrangement.spacedBy(tokens.spacing.space3),
                content = content
            )
        }
    }
}

/**
 * Interactive Dashboard KPI Card with tabular numerals and optional status badge (Section 9.4).
 */
@Composable
fun ZaikoKpiCard(
    label: String,
    value: String,
    icon: ImageVector,
    modifier: Modifier = Modifier,
    supportingText: String? = null,
    statusText: String? = null,
    statusVariant: ZaikoBadgeVariant = ZaikoBadgeVariant.NEUTRAL,
    onClick: (() -> Unit)? = null
) {
    val tokens = ZaikoThemeAccess.tokens
    ZaikoCard(
        modifier = modifier,
        elevated = true,
        onClick = onClick
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = tokens.semantic.brandPrimary,
                modifier = Modifier.size(ZaikoIconSizes.md)
            )
            if (statusText != null) {
                ZaikoBadge(text = statusText, variant = statusVariant)
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                text = value,
                style = ZaikoNumericTypography.kpiHero,
                color = MaterialTheme.colorScheme.onSurface,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            if (supportingText != null) {
                Text(
                    text = supportingText,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}

/**
 * AI Operational Insight Card distinguishing verified metrics from recommendations and displaying
 * explicit data freshness (Sections 9.5 & 13.5).
 */
@Composable
fun ZaikoAiInsightCard(
    title: String,
    summary: String,
    freshnessLabel: String,
    priorityLabel: String,
    priorityVariant: ZaikoBadgeVariant,
    metrics: List<Pair<String, String>>,
    actionLabel: String,
    onActionClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val tokens = ZaikoThemeAccess.tokens
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = tokens.shapes.large,
        color = tokens.semantic.elevatedSurface,
        border = BorderStroke(tokens.borders.defaultCard, tokens.semantic.info.copy(alpha = 0.35f))
    ) {
        Column(
            modifier = Modifier.padding(tokens.spacing.cardPadding),
            verticalArrangement = Arrangement.spacedBy(tokens.spacing.space3)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        imageVector = ZaikoIcons.Ai,
                        contentDescription = null,
                        tint = tokens.semantic.info,
                        modifier = Modifier.size(ZaikoIconSizes.md)
                    )
                    Text(
                        text = "Zaiko Intelligence",
                        style = MaterialTheme.typography.titleSmall,
                        color = tokens.semantic.info
                    )
                }
                ZaikoBadge(text = priorityLabel, variant = priorityVariant)
            }

            Text(
                text = title,
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onSurface
            )
            Text(
                text = summary,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )

            if (metrics.isNotEmpty()) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
                ) {
                    metrics.forEach { (metricVal, metricLabel) ->
                        Surface(
                            modifier = Modifier.weight(1f),
                            shape = tokens.shapes.small,
                            color = MaterialTheme.colorScheme.surfaceVariant
                        ) {
                            Column(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                verticalArrangement = Arrangement.spacedBy(2.dp)
                            ) {
                                Text(
                                    text = metricVal,
                                    style = ZaikoNumericTypography.kpiCompact,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = metricLabel,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }
                }
            }

            HorizontalDivider(color = tokens.semantic.divider)

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = freshnessLabel,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.weight(1f)
                )
                ZaikoButton(
                    text = actionLabel,
                    onClick = onActionClick,
                    variant = ZaikoButtonVariant.PRIMARY,
                    size = ZaikoButtonSize.SMALL
                )
            }
        }
    }
}

/**
 * Operational Alert Card with clear visual hierarchy across Critical / Warning / Info (Section 25.2).
 */
@Composable
fun ZaikoAlertCard(
    title: String,
    description: String,
    severityLabel: String,
    variant: ZaikoBadgeVariant,
    modifier: Modifier = Modifier,
    actionLabel: String? = null,
    onActionClick: (() -> Unit)? = null
) {
    val tokens = ZaikoThemeAccess.tokens
    val borderColor: Color = when (variant) {
        ZaikoBadgeVariant.CRITICAL -> tokens.semantic.critical
        ZaikoBadgeVariant.WARNING -> tokens.semantic.warning
        ZaikoBadgeVariant.SUCCESS -> tokens.semantic.success
        ZaikoBadgeVariant.INFO -> tokens.semantic.info
        ZaikoBadgeVariant.NEUTRAL -> tokens.semantic.subtleBorder
    }

    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = tokens.shapes.medium,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(
            width = if (variant == ZaikoBadgeVariant.CRITICAL) tokens.borders.criticalEmphasis else tokens.borders.defaultCard,
            color = borderColor.copy(alpha = 0.55f)
        )
    ) {
        Column(
            modifier = Modifier.padding(tokens.spacing.cardPadding),
            verticalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleSmall,
                    color = MaterialTheme.colorScheme.onSurface,
                    modifier = Modifier.weight(1f)
                )
                ZaikoBadge(text = severityLabel, variant = variant)
            }
            Text(
                text = description,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            if (actionLabel != null && onActionClick != null) {
                Spacer(modifier = Modifier.height(2.dp))
                ZaikoButton(
                    text = actionLabel,
                    onClick = onActionClick,
                    variant = ZaikoButtonVariant.TEXT,
                    size = ZaikoButtonSize.SMALL
                )
            }
        }
    }
}

/**
 * Reusable Stock List Row Card supporting Comfortable and Compact density modes (Sections 12.5 & 12.6).
 */
@Composable
fun ZaikoStockRowCard(
    productName: String,
    sku: String,
    category: String,
    availableText: String,
    physicalText: String,
    statusLabel: String,
    statusVariant: ZaikoBadgeVariant,
    modifier: Modifier = Modifier,
    selected: Boolean = false,
    density: ZaikoListDensity = ZaikoThemeAccess.tokens.listDensity,
    onClick: () -> Unit = {}
) {
    val tokens = ZaikoThemeAccess.tokens
    val verticalPad = if (density == ZaikoListDensity.COMPACT) 10.dp else 14.dp

    Surface(
        onClick = onClick,
        modifier = modifier
            .fillMaxWidth()
            .semantics { this.selected = selected },
        shape = tokens.shapes.medium,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(
            width = if (selected) tokens.borders.selectedCard else tokens.borders.defaultCard,
            color = if (selected) tokens.semantic.brandPrimary else tokens.semantic.subtleBorder
        )
    ) {
        Column(
            modifier = Modifier.padding(horizontal = tokens.spacing.cardPadding, vertical = verticalPad),
            verticalArrangement = Arrangement.spacedBy(if (density == ZaikoListDensity.COMPACT) 6.dp else 10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = productName,
                        style = if (density == ZaikoListDensity.COMPACT) {
                            MaterialTheme.typography.titleSmall
                        } else {
                            MaterialTheme.typography.titleMedium
                        },
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Text(
                        text = "$sku • $category",
                        style = ZaikoNumericTypography.skuCode,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
                ZaikoBadge(text = statusLabel, variant = statusVariant)
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text(
                        text = "Kullanılabilir",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Text(
                        text = availableText,
                        style = ZaikoNumericTypography.tableQuantity,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
                Column(horizontalAlignment = Alignment.End) {
                    Text(
                        text = "Fiziksel Stok",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Text(
                        text = physicalText,
                        style = ZaikoNumericTypography.metricValue,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }
    }
}
