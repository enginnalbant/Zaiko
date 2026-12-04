package com.example.design.components.inputs

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.example.design.components.buttons.ZaikoIconButton
import com.example.design.icons.ZaikoIconSizes
import com.example.design.icons.ZaikoIcons
import com.example.design.theme.ZaikoThemeAccess
import com.example.design.tokens.ZaikoNumericTypography

/**
 * Standardized Form & Input Components (Blueprint Section 18).
 */
@Composable
fun ZaikoTextInput(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    placeholder: String? = null,
    errorMessage: String? = null,
    supportingMessage: String? = null,
    singleLine: Boolean = true,
    enabled: Boolean = true,
    inputModifier: Modifier = Modifier
) {
    val tokens = ZaikoThemeAccess.tokens
    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        OutlinedTextField(
            value = value,
            onValueChange = onValueChange,
            label = { Text(label) },
            placeholder = placeholder?.let { { Text(it) } },
            isError = errorMessage != null,
            singleLine = singleLine,
            enabled = enabled,
            shape = tokens.shapes.small,
            modifier = inputModifier.fillMaxWidth(),
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = tokens.semantic.brandPrimary,
                unfocusedBorderColor = tokens.semantic.subtleBorder,
                errorBorderColor = tokens.semantic.critical
            )
        )
        if (errorMessage != null) {
            ZaikoFormValidationMessage(message = errorMessage, isError = true)
        } else if (supportingMessage != null) {
            ZaikoFormValidationMessage(message = supportingMessage, isError = false)
        }
    }
}

@Composable
fun ZaikoNumericInput(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    unitLabel: String,
    modifier: Modifier = Modifier,
    allowDecimal: Boolean = false,
    errorMessage: String? = null
) {
    val tokens = ZaikoThemeAccess.tokens
    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        OutlinedTextField(
            value = value,
            onValueChange = { next ->
                val filtered = if (allowDecimal) {
                    next.filter { it.isDigit() || it == '.' || it == ',' }
                } else {
                    next.filter { it.isDigit() }
                }
                onValueChange(filtered)
            },
            label = { Text(label) },
            suffix = {
                Text(
                    text = unitLabel,
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            },
            textStyle = ZaikoNumericTypography.tableQuantity,
            keyboardOptions = KeyboardOptions(
                keyboardType = if (allowDecimal) KeyboardType.Decimal else KeyboardType.Number
            ),
            isError = errorMessage != null,
            singleLine = true,
            shape = tokens.shapes.small,
            modifier = Modifier.fillMaxWidth()
        )
        if (errorMessage != null) {
            ZaikoFormValidationMessage(message = errorMessage, isError = true)
        }
    }
}

@Composable
fun ZaikoSearchInput(
    query: String,
    onQueryChange: (String) -> Unit,
    placeholder: String,
    modifier: Modifier = Modifier,
    isLoading: Boolean = false,
    onBarcodeClick: (() -> Unit)? = null
) {
    val tokens = ZaikoThemeAccess.tokens
    OutlinedTextField(
        value = query,
        onValueChange = onQueryChange,
        placeholder = { Text(placeholder) },
        singleLine = true,
        shape = tokens.shapes.small,
        modifier = modifier.fillMaxWidth(),
        leadingIcon = {
            Icon(
                imageVector = ZaikoIcons.Search,
                contentDescription = null,
                modifier = Modifier.size(ZaikoIconSizes.md)
            )
        },
        trailingIcon = {
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (isLoading) {
                    CircularProgressIndicator(
                        modifier = Modifier
                            .padding(end = 8.dp)
                            .size(16.dp),
                        strokeWidth = 2.dp
                    )
                }
                if (query.isNotEmpty()) {
                    ZaikoIconButton(
                        icon = ZaikoIcons.Close,
                        contentDescriptionText = "Aramayı temizle",
                        onClick = { onQueryChange("") }
                    )
                }
                if (onBarcodeClick != null) {
                    ZaikoIconButton(
                        icon = ZaikoIcons.Barcode,
                        contentDescriptionText = "Barkod tara",
                        onClick = onBarcodeClick
                    )
                }
            }
        }
    )
}

/**
 * Quantity Stepper combining [-]/[+] controls with direct numeric input (Blueprint Section 18.2).
 */
@Composable
fun ZaikoQuantityStepper(
    quantity: Int,
    onQuantityChange: (Int) -> Unit,
    unitLabel: String,
    modifier: Modifier = Modifier,
    minValue: Int = 0,
    maxValue: Int = 999_999
) {
    val tokens = ZaikoThemeAccess.tokens
    Surface(
        modifier = modifier,
        shape = tokens.shapes.small,
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(tokens.borders.defaultCard, tokens.semantic.subtleBorder)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 6.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            ZaikoIconButton(
                icon = ZaikoIcons.Remove,
                contentDescriptionText = "Miktarı azalt",
                enabled = quantity > minValue,
                onClick = { onQuantityChange((quantity - 1).coerceAtLeast(minValue)) }
            )
            OutlinedTextField(
                value = quantity.toString(),
                onValueChange = { raw ->
                    val parsed = raw.filter { it.isDigit() }.toIntOrNull()
                    if (parsed != null) {
                        onQuantityChange(parsed.coerceIn(minValue, maxValue))
                    } else if (raw.isEmpty()) {
                        onQuantityChange(minValue)
                    }
                },
                singleLine = true,
                textStyle = ZaikoNumericTypography.tableQuantity.copy(textAlign = TextAlign.Center),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                suffix = { Text(unitLabel, style = MaterialTheme.typography.labelSmall) },
                modifier = Modifier.width(124.dp),
                shape = tokens.shapes.extraSmall
            )
            ZaikoIconButton(
                icon = ZaikoIcons.Add,
                contentDescriptionText = "Miktarı artır",
                enabled = quantity < maxValue,
                onClick = { onQuantityChange((quantity + 1).coerceAtMost(maxValue)) }
            )
        }
    }
}

@Composable
fun ZaikoDropdownSelector(
    label: String,
    selectedOption: String,
    options: List<String>,
    onOptionSelected: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    var expanded by remember { mutableStateOf(false) }
    val tokens = ZaikoThemeAccess.tokens

    Box(modifier = modifier.fillMaxWidth()) {
        Surface(
            onClick = { expanded = true },
            shape = tokens.shapes.small,
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(tokens.borders.defaultCard, tokens.semantic.subtleBorder),
            modifier = Modifier.fillMaxWidth()
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 14.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = label,
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Text(
                        text = selectedOption,
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                }
                Icon(
                    imageVector = ZaikoIcons.Dropdown,
                    contentDescription = "Seçenekleri aç",
                    modifier = Modifier.size(ZaikoIconSizes.md)
                )
            }
        }
        DropdownMenu(
            expanded = expanded,
            onDismissRequest = { expanded = false }
        ) {
            options.forEach { option ->
                DropdownMenuItem(
                    text = { Text(option) },
                    onClick = {
                        onOptionSelected(option)
                        expanded = false
                    }
                )
            }
        }
    }
}

@Composable
fun ZaikoToggleRow(
    title: String,
    subtitle: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(vertical = 4.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
            Text(
                text = title,
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.onSurface
            )
            Text(
                text = subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
        Switch(
            checked = checked,
            onCheckedChange = onCheckedChange
        )
    }
}

@Composable
fun ZaikoFormValidationMessage(
    message: String,
    isError: Boolean,
    modifier: Modifier = Modifier
) {
    val tokens = ZaikoThemeAccess.tokens
    Row(
        modifier = modifier.padding(horizontal = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (isError) {
            Icon(
                imageVector = ZaikoIcons.Critical,
                contentDescription = null,
                tint = tokens.semantic.critical,
                modifier = Modifier.size(14.dp)
            )
        }
        Text(
            text = message,
            style = MaterialTheme.typography.labelSmall,
            color = if (isError) tokens.semantic.critical else MaterialTheme.colorScheme.onSurfaceVariant
        )
    }
}
