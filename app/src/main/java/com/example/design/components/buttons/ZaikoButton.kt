package com.example.design.components.buttons

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.FloatingActionButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.example.design.icons.ZaikoIconSizes
import com.example.design.icons.ZaikoIcons
import com.example.design.theme.ZaikoThemeAccess
import com.example.design.tokens.ZaikoPalette

/**
 * Standardized Zaiko Button System (Blueprint Section 16).
 * Preserves width during loading, enforces >= 48dp accessible touch targets, and separates
 * Primary (Action Red #B82A35) from Destructive actions cleanly.
 */
enum class ZaikoButtonVariant {
    PRIMARY,
    SECONDARY,
    OUTLINED,
    TEXT,
    DESTRUCTIVE
}

enum class ZaikoButtonSize(val visualHeight: Dp, val horizontalPadding: Dp) {
    SMALL(36.dp, 12.dp),
    MEDIUM(44.dp, 16.dp),
    LARGE(52.dp, 20.dp),
    EXTENDED(56.dp, 20.dp)
}

enum class ZaikoButtonState {
    DEFAULT,
    LOADING,
    SUCCESS,
    ERROR
}

@Composable
fun ZaikoButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    variant: ZaikoButtonVariant = ZaikoButtonVariant.PRIMARY,
    size: ZaikoButtonSize = ZaikoButtonSize.MEDIUM,
    state: ZaikoButtonState = ZaikoButtonState.DEFAULT,
    enabled: Boolean = true,
    leadingIcon: ImageVector? = null
) {
    val tokens = ZaikoThemeAccess.tokens
    val isClickable = enabled && state != ZaikoButtonState.LOADING
    val contentPadding = PaddingValues(horizontal = size.horizontalPadding, vertical = 0.dp)
    val baseModifier = modifier
        .minimumInteractiveComponentSize()
        .defaultMinSize(minHeight = size.visualHeight)

    when (variant) {
        ZaikoButtonVariant.PRIMARY -> {
            val container = when (state) {
                ZaikoButtonState.SUCCESS -> tokens.semantic.success
                ZaikoButtonState.ERROR -> tokens.semantic.critical
                else -> tokens.semantic.actionPrimary
            }
            Button(
                onClick = onClick,
                enabled = isClickable,
                modifier = baseModifier,
                shape = tokens.shapes.button,
                contentPadding = contentPadding,
                colors = ButtonDefaults.buttonColors(
                    containerColor = container,
                    contentColor = ZaikoPalette.PureWhite,
                    disabledContainerColor = container.copy(alpha = 0.38f),
                    disabledContentColor = ZaikoPalette.PureWhite.copy(alpha = 0.7f)
                )
            ) {
                ButtonBody(text = text, state = state, leadingIcon = leadingIcon, contentColor = ZaikoPalette.PureWhite)
            }
        }

        ZaikoButtonVariant.SECONDARY -> {
            val container = if (tokens.isDark) ZaikoPalette.Neutral800 else ZaikoPalette.Neutral200
            val content = MaterialTheme.colorScheme.onSurface
            Button(
                onClick = onClick,
                enabled = isClickable,
                modifier = baseModifier,
                shape = tokens.shapes.button,
                contentPadding = contentPadding,
                border = BorderStroke(tokens.borders.defaultCard, tokens.semantic.subtleBorder),
                colors = ButtonDefaults.buttonColors(
                    containerColor = container,
                    contentColor = content,
                    disabledContainerColor = container.copy(alpha = 0.45f),
                    disabledContentColor = content.copy(alpha = 0.45f)
                )
            ) {
                ButtonBody(text = text, state = state, leadingIcon = leadingIcon, contentColor = content)
            }
        }

        ZaikoButtonVariant.OUTLINED -> {
            val content = MaterialTheme.colorScheme.onSurface
            OutlinedButton(
                onClick = onClick,
                enabled = isClickable,
                modifier = baseModifier,
                shape = tokens.shapes.button,
                contentPadding = contentPadding,
                border = BorderStroke(tokens.borders.defaultCard, MaterialTheme.colorScheme.outline)
            ) {
                ButtonBody(text = text, state = state, leadingIcon = leadingIcon, contentColor = content)
            }
        }

        ZaikoButtonVariant.TEXT -> {
            val content = tokens.semantic.brandPrimary
            TextButton(
                onClick = onClick,
                enabled = isClickable,
                modifier = baseModifier,
                shape = tokens.shapes.button,
                contentPadding = contentPadding
            ) {
                ButtonBody(text = text, state = state, leadingIcon = leadingIcon, contentColor = content)
            }
        }

        ZaikoButtonVariant.DESTRUCTIVE -> {
            val container = tokens.semantic.criticalContainer
            val content = tokens.semantic.onCriticalContainer
            OutlinedButton(
                onClick = onClick,
                enabled = isClickable,
                modifier = baseModifier,
                shape = tokens.shapes.button,
                contentPadding = contentPadding,
                border = BorderStroke(tokens.borders.criticalEmphasis, tokens.semantic.critical),
                colors = ButtonDefaults.outlinedButtonColors(
                    containerColor = container,
                    contentColor = content
                )
            ) {
                ButtonBody(text = text, state = state, leadingIcon = leadingIcon, contentColor = content)
            }
        }
    }
}

@Composable
private fun ButtonBody(
    text: String,
    state: ZaikoButtonState,
    leadingIcon: ImageVector?,
    contentColor: Color
) {
    // Box keeps button width stable when transitioning into LOADING state (Section 16.6)
    Box(contentAlignment = Alignment.Center) {
        Row(
            modifier = Modifier.alpha(if (state == ZaikoButtonState.LOADING) 0f else 1f),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically
        ) {
            val effectiveIcon = when (state) {
                ZaikoButtonState.SUCCESS -> ZaikoIcons.Success
                ZaikoButtonState.ERROR -> ZaikoIcons.Critical
                else -> leadingIcon
            }
            if (effectiveIcon != null) {
                Icon(
                    imageVector = effectiveIcon,
                    contentDescription = null,
                    modifier = Modifier.size(ZaikoIconSizes.sm)
                )
                Spacer(modifier = Modifier.width(6.dp))
            }
            Text(
                text = text,
                style = MaterialTheme.typography.labelLarge,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }

        if (state == ZaikoButtonState.LOADING) {
            CircularProgressIndicator(
                modifier = Modifier.size(18.dp),
                strokeWidth = 2.dp,
                color = contentColor
            )
        }
    }
}

@Composable
fun ZaikoIconButton(
    icon: ImageVector,
    contentDescriptionText: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    tint: Color = MaterialTheme.colorScheme.onSurface
) {
    IconButton(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier
            .minimumInteractiveComponentSize()
            .semantics { contentDescription = contentDescriptionText }
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = if (enabled) tint else tint.copy(alpha = 0.38f),
            modifier = Modifier.size(ZaikoIconSizes.md)
        )
    }
}

@Composable
fun ZaikoFab(
    icon: ImageVector,
    contentDescriptionText: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val tokens = ZaikoThemeAccess.tokens
    FloatingActionButton(
        onClick = onClick,
        modifier = modifier,
        shape = tokens.shapes.large,
        containerColor = tokens.semantic.actionPrimary,
        contentColor = ZaikoPalette.PureWhite,
        elevation = FloatingActionButtonDefaults.elevation(
            defaultElevation = tokens.elevations.level2
        )
    ) {
        Icon(
            imageVector = icon,
            contentDescription = contentDescriptionText,
            modifier = Modifier.size(ZaikoIconSizes.nav)
        )
    }
}
