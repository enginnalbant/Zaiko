package com.example.design.components.navigation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.NavigationRailItemDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.design.components.buttons.ZaikoIconButton
import com.example.design.icons.ZaikoBrandMark
import com.example.design.icons.ZaikoIconSizes
import com.example.design.icons.ZaikoIcons
import com.example.design.icons.ZaikoNavIconPair
import com.example.design.theme.ZaikoThemeAccess

/**
 * Primary mobile navigation destinations (Blueprint Section 7.1):
 * Ana Sayfa • Stoklar • Satın Alma • Diğer
 */
enum class ZaikoPrimaryDestination(
    val routeId: String,
    val labelTr: String,
    val iconPair: ZaikoNavIconPair
) {
    ANA_SAYFA("dashboard", "Ana Sayfa", ZaikoIcons.NavDashboard),
    STOKLAR("inventory", "Stoklar", ZaikoIcons.NavInventory),
    SATIN_ALMA("procurement", "Satın Alma", ZaikoIcons.NavProcurement),
    DIGER("more", "Diğer", ZaikoIcons.NavMore)
}

/**
 * One-handed Bottom Navigation Bar for compact & medium Android phones (Section 7.1).
 */
@Composable
fun ZaikoBottomNavigationBar(
    selected: ZaikoPrimaryDestination,
    onSelect: (ZaikoPrimaryDestination) -> Unit,
    modifier: Modifier = Modifier,
    badgeCounts: Map<ZaikoPrimaryDestination, Int> = emptyMap()
) {
    val tokens = ZaikoThemeAccess.tokens
    Column(modifier = modifier.fillMaxWidth()) {
        HorizontalDivider(color = tokens.semantic.divider)
        NavigationBar(
            containerColor = MaterialTheme.colorScheme.surface,
            tonalElevation = tokens.elevations.level0
        ) {
            ZaikoPrimaryDestination.entries.forEach { destination ->
                val isSelected = destination == selected
                val badge = badgeCounts[destination] ?: 0
                NavigationBarItem(
                    selected = isSelected,
                    onClick = { onSelect(destination) },
                    icon = {
                        BadgedBox(
                            badge = {
                                if (badge > 0) {
                                    Badge(
                                        containerColor = tokens.semantic.brandPrimary,
                                        contentColor = MaterialTheme.colorScheme.onPrimary
                                    ) {
                                        Text(if (badge > 99) "99+" else badge.toString())
                                    }
                                }
                            }
                        ) {
                            Icon(
                                imageVector = if (isSelected) destination.iconPair.active else destination.iconPair.inactive,
                                contentDescription = destination.labelTr,
                                modifier = Modifier.size(ZaikoIconSizes.nav)
                            )
                        }
                    },
                    label = {
                        Text(
                            text = destination.labelTr,
                            style = MaterialTheme.typography.labelMedium,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    },
                    colors = NavigationBarItemDefaults.colors(
                        selectedIconColor = tokens.semantic.brandPrimary,
                        selectedTextColor = tokens.semantic.brandPrimary,
                        indicatorColor = MaterialTheme.colorScheme.primaryContainer,
                        unselectedIconColor = MaterialTheme.colorScheme.onSurfaceVariant,
                        unselectedTextColor = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                )
            }
        }
    }
}

/**
 * Adaptive Navigation Rail for expanded/tablet/foldable widths >= 840dp (Section 7.2 & 26.1).
 */
@Composable
fun ZaikoNavigationRail(
    selected: ZaikoPrimaryDestination,
    onSelect: (ZaikoPrimaryDestination) -> Unit,
    modifier: Modifier = Modifier
) {
    val tokens = ZaikoThemeAccess.tokens
    NavigationRail(
        modifier = modifier,
        containerColor = MaterialTheme.colorScheme.surface,
        header = {
            ZaikoBrandMark(
                size = 32.dp,
                modifier = Modifier.padding(vertical = tokens.spacing.space2)
            )
        }
    ) {
        ZaikoPrimaryDestination.entries.forEach { destination ->
            val isSelected = destination == selected
            NavigationRailItem(
                selected = isSelected,
                onClick = { onSelect(destination) },
                icon = {
                    Icon(
                        imageVector = if (isSelected) destination.iconPair.active else destination.iconPair.inactive,
                        contentDescription = destination.labelTr,
                        modifier = Modifier.size(ZaikoIconSizes.nav)
                    )
                },
                label = {
                    Text(
                        text = destination.labelTr,
                        style = MaterialTheme.typography.labelMedium
                    )
                },
                colors = NavigationRailItemDefaults.colors(
                    selectedIconColor = tokens.semantic.brandPrimary,
                    selectedTextColor = tokens.semantic.brandPrimary,
                    indicatorColor = MaterialTheme.colorScheme.primaryContainer
                )
            )
        }
    }
}

/**
 * Standardized Contextual Top App Bar (Blueprint Section 7.3 & 9.3).
 */
@Composable
fun ZaikoTopAppBar(
    title: String,
    modifier: Modifier = Modifier,
    subtitle: String? = null,
    showBrandMark: Boolean = false,
    onBackClick: (() -> Unit)? = null,
    actions: @Composable RowScope.() -> Unit = {}
) {
    val tokens = ZaikoThemeAccess.tokens
    Surface(
        modifier = modifier.fillMaxWidth(),
        color = MaterialTheme.colorScheme.surface
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = tokens.spacing.screenHorizontal, vertical = tokens.spacing.space3),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
            ) {
                if (onBackClick != null) {
                    ZaikoIconButton(
                        icon = ZaikoIcons.Back,
                        contentDescriptionText = "Geri dön",
                        onClick = onBackClick
                    )
                } else if (showBrandMark) {
                    ZaikoBrandMark(size = 28.dp)
                }

                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = title,
                        style = MaterialTheme.typography.headlineSmall,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    if (subtitle != null) {
                        Text(
                            text = subtitle,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    content = actions
                )
            }
            HorizontalDivider(color = tokens.semantic.divider)
        }
    }
}
