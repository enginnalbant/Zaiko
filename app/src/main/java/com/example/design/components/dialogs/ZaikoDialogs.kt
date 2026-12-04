package com.example.design.components.dialogs

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import com.example.design.components.buttons.ZaikoButton
import com.example.design.components.buttons.ZaikoButtonSize
import com.example.design.components.buttons.ZaikoButtonVariant
import com.example.design.components.buttons.ZaikoIconButton
import com.example.design.icons.ZaikoIcons
import com.example.design.theme.ZaikoThemeAccess

/**
 * Standardized Focused Confirmation Dialog (Blueprint Section 24.2).
 */
@Composable
fun ZaikoConfirmationDialog(
    title: String,
    message: String,
    confirmLabel: String,
    dismissLabel: String,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
    destructive: Boolean = false,
    icon: ImageVector? = if (destructive) ZaikoIcons.Warning else ZaikoIcons.Info
) {
    val tokens = ZaikoThemeAccess.tokens
    AlertDialog(
        onDismissRequest = onDismiss,
        shape = tokens.shapes.extraLarge,
        containerColor = MaterialTheme.colorScheme.surface,
        icon = icon?.let {
            {
                Icon(
                    imageVector = it,
                    contentDescription = null,
                    tint = if (destructive) tokens.semantic.critical else tokens.semantic.brandPrimary
                )
            }
        },
        title = {
            Text(
                text = title,
                style = MaterialTheme.typography.headlineSmall,
                color = MaterialTheme.colorScheme.onSurface
            )
        },
        text = {
            Text(
                text = message,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        },
        confirmButton = {
            ZaikoButton(
                text = confirmLabel,
                onClick = onConfirm,
                variant = if (destructive) ZaikoButtonVariant.DESTRUCTIVE else ZaikoButtonVariant.PRIMARY,
                size = ZaikoButtonSize.SMALL
            )
        },
        dismissButton = {
            ZaikoButton(
                text = dismissLabel,
                onClick = onDismiss,
                variant = ZaikoButtonVariant.TEXT,
                size = ZaikoButtonSize.SMALL
            )
        }
    )
}

/**
 * Standardized Adaptive Modal Bottom Sheet (Blueprint Section 24.1).
 * Handles system navigation-bar insets cleanly and avoids nested bottom sheets.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ZaikoModalBottomSheet(
    title: String,
    onDismiss: () -> Unit,
    subtitle: String? = null,
    content: @Composable ColumnScope.() -> Unit
) {
    val tokens = ZaikoThemeAccess.tokens
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = false)

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        shape = tokens.shapes.extraLarge,
        containerColor = MaterialTheme.colorScheme.surface
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(horizontal = tokens.spacing.screenHorizontal)
                .padding(bottom = tokens.spacing.space6),
            verticalArrangement = Arrangement.spacedBy(tokens.spacing.space3)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = title,
                        style = MaterialTheme.typography.titleLarge,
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
                ZaikoIconButton(
                    icon = ZaikoIcons.Close,
                    contentDescriptionText = "Paneli kapat",
                    onClick = onDismiss
                )
            }
            HorizontalDivider(color = tokens.semantic.divider)
            content()
        }
    }
}
