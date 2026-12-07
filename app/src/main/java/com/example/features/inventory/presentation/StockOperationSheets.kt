package com.example.features.inventory.presentation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import com.example.design.components.buttons.ZaikoButton
import com.example.design.components.buttons.ZaikoButtonState
import com.example.design.components.buttons.ZaikoButtonVariant
import com.example.design.components.dialogs.ZaikoModalBottomSheet
import com.example.design.components.inputs.ZaikoDropdownSelector
import com.example.design.components.inputs.ZaikoNumericInput
import com.example.design.components.inputs.ZaikoTextInput
import com.example.design.components.inputs.ZaikoToggleRow
import com.example.design.theme.ZaikoThemeAccess
import com.example.design.tokens.ZaikoNumericTypography
import com.example.features.inventory.api.CategoryOption
import com.example.features.inventory.api.InventoryFilter
import com.example.features.inventory.api.InventorySortOrder
import com.example.features.inventory.api.LocationOption
import com.example.features.inventory.api.ProductDetailSnapshot
import com.example.features.inventory.api.ProductStockSummary
import com.example.features.inventory.api.StockStatus
import com.example.features.inventory.api.UnitOption
import com.example.features.inventory.data.CreateProductCommand
import com.example.features.inventory.data.StockAdjustmentCommand
import com.example.features.inventory.data.StockInCommand
import com.example.features.inventory.data.StockOutCommand
import com.example.features.inventory.data.StockTransferCommand
import com.example.features.inventory.domain.FixedQuantity
import com.example.features.inventory.domain.MinorMoneyFormatter

/**
 * Transactional Bottom Sheets for Product Creation, Stock In/Out/Adjustment/Transfer,
 * and Advanced Multi-Criteria Inventory Filtering — built strictly with Precision Commerce components.
 */

@Composable
fun AddProductBottomSheet(
    categories: List<CategoryOption>,
    units: List<UnitOption>,
    locations: List<LocationOption>,
    isSubmitting: Boolean,
    onDismiss: () -> Unit,
    onSubmit: (CreateProductCommand) -> Unit
) {
    val tokens = ZaikoThemeAccess.tokens
    var name by remember { mutableStateOf("") }
    var sku by remember { mutableStateOf("") }
    var barcode by remember { mutableStateOf("") }
    var manufacturer by remember { mutableStateOf("") }
    var description by remember { mutableStateOf("") }
    var selectedCategory by remember(categories) { mutableStateOf(categories.firstOrNull()) }
    var selectedUnit by remember(units) { mutableStateOf(units.firstOrNull()) }
    var selectedLocation by remember(locations) { mutableStateOf(locations.firstOrNull()) }
    var openingQtyText by remember { mutableStateOf("0") }
    var minStockText by remember { mutableStateOf("5") }
    var reorderPointText by remember { mutableStateOf("10") }
    var targetStockText by remember { mutableStateOf("25") }
    var unitCostText by remember { mutableStateOf("") }
    var validationError by remember { mutableStateOf<String?>(null) }

    ZaikoModalBottomSheet(
        title = "Yeni Ürün Ekle",
        subtitle = "Ürün tanımı ve isteğe bağlı açılış stoğu atomik olarak kaydedilir",
        onDismiss = onDismiss
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(tokens.spacing.space3)
        ) {
            ZaikoTextInput(
                value = name,
                onValueChange = { name = it; validationError = null },
                label = "Ürün Adı *",
                placeholder = "Örn. 12V Endüstriyel Röle",
                modifier = Modifier.testTag("add_product_name_input")
            )
            ZaikoTextInput(
                value = sku,
                onValueChange = { sku = it.uppercase(); validationError = null },
                label = "Stok Kodu (SKU) *",
                placeholder = "Örn. ELE-0001",
                modifier = Modifier.testTag("add_product_sku_input")
            )

            if (categories.isNotEmpty()) {
                ZaikoDropdownSelector(
                    label = "Kategori",
                    selectedOption = selectedCategory?.name ?: "Seçiniz",
                    options = categories.map { it.name },
                    onOptionSelected = { chosen ->
                        selectedCategory = categories.firstOrNull { it.name == chosen }
                    }
                )
            }

            if (units.isNotEmpty()) {
                ZaikoDropdownSelector(
                    label = "Ölçü Birimi",
                    selectedOption = selectedUnit?.nameTr ?: "Adet",
                    options = units.map { it.nameTr },
                    onOptionSelected = { chosen ->
                        selectedUnit = units.firstOrNull { it.nameTr == chosen }
                    }
                )
            }

            ZaikoTextInput(
                value = barcode,
                onValueChange = { barcode = it },
                label = "Barkod (İsteğe bağlı)",
                placeholder = "Mevcut üretici barkodu"
            )
            ZaikoTextInput(
                value = manufacturer,
                onValueChange = { manufacturer = it },
                label = "Üretici / Marka (İsteğe bağlı)"
            )

            HorizontalDivider(color = tokens.semantic.divider)
            Text(
                text = "Açılış Stoğu ve Planlama Eşikleri",
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.onSurface
            )

            val unitSymbol = selectedUnit?.symbol ?: "adet"
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
            ) {
                ZaikoNumericInput(
                    value = openingQtyText,
                    onValueChange = { openingQtyText = it },
                    label = "Açılış Miktarı",
                    unitLabel = unitSymbol,
                    allowDecimal = selectedUnit?.allowsDecimal ?: false,
                    modifier = Modifier
                        .weight(1f)
                        .testTag("add_product_opening_qty_input")
                )
                ZaikoNumericInput(
                    value = unitCostText,
                    onValueChange = { unitCostText = it },
                    label = "Birim Maliyet",
                    unitLabel = "₺",
                    allowDecimal = true,
                    modifier = Modifier.weight(1f)
                )
            }

            if (locations.isNotEmpty()) {
                ZaikoDropdownSelector(
                    label = "Açılış Lokasyonu",
                    selectedOption = selectedLocation?.let { "${it.name} (${it.locationCode})" } ?: "Ana Depo",
                    options = locations.map { "${it.name} (${it.locationCode})" },
                    onOptionSelected = { chosen ->
                        selectedLocation = locations.firstOrNull { "${it.name} (${it.locationCode})" == chosen }
                    }
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
            ) {
                ZaikoNumericInput(
                    value = minStockText,
                    onValueChange = { minStockText = it },
                    label = "Min. Stok",
                    unitLabel = unitSymbol,
                    modifier = Modifier.weight(1f)
                )
                ZaikoNumericInput(
                    value = reorderPointText,
                    onValueChange = { reorderPointText = it },
                    label = "Sipariş Eşiği",
                    unitLabel = unitSymbol,
                    modifier = Modifier.weight(1f)
                )
            }

            ZaikoNumericInput(
                value = targetStockText,
                onValueChange = { targetStockText = it },
                label = "Hedef Stok Seviyesi",
                unitLabel = unitSymbol
            )

            ZaikoTextInput(
                value = description,
                onValueChange = { description = it },
                label = "Açıklama (İsteğe bağlı)",
                singleLine = false
            )

            if (validationError != null) {
                Text(
                    text = validationError!!,
                    style = MaterialTheme.typography.labelMedium,
                    color = tokens.semantic.critical
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
            ) {
                ZaikoButton(
                    text = "Vazgeç",
                    onClick = onDismiss,
                    variant = ZaikoButtonVariant.OUTLINED,
                    modifier = Modifier.weight(1f)
                )
                ZaikoButton(
                    text = "Ürünü Kaydet",
                    onClick = {
                        val openingMilli = FixedQuantity.fromDecimalString(openingQtyText.ifBlank { "0" }) ?: -1L
                        val minMilli = FixedQuantity.fromDecimalString(minStockText.ifBlank { "0" }) ?: 0L
                        val reorderMilli = FixedQuantity.fromDecimalString(reorderPointText.ifBlank { "0" }) ?: 0L
                        val targetMilli = FixedQuantity.fromDecimalString(targetStockText.ifBlank { "0" }) ?: 0L
                        val costMinor = if (unitCostText.isBlank()) null else MinorMoneyFormatter.parseTurkishMajorToMinor(unitCostText)

                        when {
                            name.isBlank() -> validationError = "Ürün adı zorunludur."
                            sku.trim().length < 2 -> validationError = "Geçerli bir stok kodu (SKU) girin."
                            openingMilli < 0L -> validationError = "Açılış miktarı negatif olamaz."
                            unitCostText.isNotBlank() && costMinor == null -> validationError = "Geçerli bir birim maliyet girin."
                            else -> onSubmit(
                                CreateProductCommand(
                                    name = name.trim(),
                                    sku = sku.trim(),
                                    description = description.trim(),
                                    categoryId = selectedCategory?.id,
                                    unitId = selectedUnit?.id ?: com.example.features.inventory.data.InventoryRepository.DEFAULT_UNIT_PIECE_ID,
                                    primaryBarcode = barcode.trim().takeIf { it.isNotEmpty() },
                                    manufacturer = manufacturer.trim(),
                                    minimumStockMilli = minMilli,
                                    reorderPointMilli = reorderMilli,
                                    targetStockMilli = targetMilli,
                                    referenceUnitCostMinor = costMinor,
                                    openingQuantityMilli = openingMilli,
                                    openingLocationId = selectedLocation?.id
                                )
                            )
                        }
                    },
                    variant = ZaikoButtonVariant.PRIMARY,
                    state = if (isSubmitting) ZaikoButtonState.LOADING else ZaikoButtonState.DEFAULT,
                    modifier = Modifier
                        .weight(1f)
                        .testTag("submit_add_product_button")
                )
            }
        }
    }
}

@Composable
fun StockInBottomSheet(
    products: List<ProductStockSummary>,
    locations: List<LocationOption>,
    preselectedPartId: String?,
    isSubmitting: Boolean,
    onDismiss: () -> Unit,
    onSubmit: (StockInCommand) -> Unit
) {
    val tokens = ZaikoThemeAccess.tokens
    var selectedProduct by remember(products, preselectedPartId) {
        mutableStateOf(products.firstOrNull { it.partId == preselectedPartId } ?: products.firstOrNull())
    }
    var selectedLocation by remember(locations) { mutableStateOf(locations.firstOrNull()) }
    var quantityText by remember { mutableStateOf("10") }
    var unitCostText by remember { mutableStateOf("") }
    var reason by remember { mutableStateOf("Tedarik / depo girişi") }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    val qtyMilli = FixedQuantity.fromDecimalString(quantityText) ?: 0L
    val currentAvailable = selectedProduct?.availableMilli ?: 0L
    val expectedAfter = currentAvailable + qtyMilli.coerceAtLeast(0L)
    val unitSymbol = selectedProduct?.unitSymbol ?: "adet"

    ZaikoModalBottomSheet(
        title = "Stok Girişi",
        subtitle = "İşlem değiştirilemez hareket defterine atomik olarak yazılır",
        onDismiss = onDismiss
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(tokens.spacing.space3)
        ) {
            if (products.isNotEmpty()) {
                com.example.features.systems.presentation.SmartIdentifierInput(
                    catalog = products.map {
                        com.example.core.systems.BarcodeCandidateItem(
                            partId = it.partId,
                            sku = it.sku,
                            name = it.name,
                            barcode = it.primaryBarcode
                        )
                    },
                    onCandidateSelected = { cand, _ ->
                        selectedProduct = products.firstOrNull { it.partId == cand.partId } ?: selectedProduct
                    }
                )
                ZaikoDropdownSelector(
                    label = "Ürün",
                    selectedOption = selectedProduct?.let { "${it.name} (${it.sku})" } ?: "Seçiniz",
                    options = products.map { "${it.name} (${it.sku})" },
                    onOptionSelected = { chosen ->
                        selectedProduct = products.firstOrNull { "${it.name} (${it.sku})" == chosen }
                    }
                )
            }
            if (locations.isNotEmpty()) {
                ZaikoDropdownSelector(
                    label = "Hedef Lokasyon",
                    selectedOption = selectedLocation?.let { "${it.name} (${it.locationCode})" } ?: "Ana Depo",
                    options = locations.map { "${it.name} (${it.locationCode})" },
                    onOptionSelected = { chosen ->
                        selectedLocation = locations.firstOrNull { "${it.name} (${it.locationCode})" == chosen }
                    }
                )
            }
            ZaikoNumericInput(
                value = quantityText,
                onValueChange = { quantityText = it; errorMsg = null },
                label = "Giriş Miktarı *",
                unitLabel = unitSymbol,
                allowDecimal = true,
                modifier = Modifier.testTag("stock_in_qty_input")
            )
            ZaikoNumericInput(
                value = unitCostText,
                onValueChange = { unitCostText = it },
                label = "Birim Alış Maliyeti (İsteğe bağlı)",
                unitLabel = "₺",
                allowDecimal = true
            )
            ZaikoTextInput(
                value = reason,
                onValueChange = { reason = it },
                label = "Açıklama / Referans"
            )

            OperationBalancePreviewCard(
                beforeText = FixedQuantity.formatWithUnit(currentAvailable, unitSymbol),
                afterText = FixedQuantity.formatWithUnit(expectedAfter, unitSymbol),
                positiveChange = true
            )

            if (errorMsg != null) {
                Text(errorMsg!!, style = MaterialTheme.typography.labelMedium, color = tokens.semantic.critical)
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
            ) {
                ZaikoButton("Vazgeç", onDismiss, Modifier.weight(1f), ZaikoButtonVariant.OUTLINED)
                ZaikoButton(
                    text = "Girişi Onayla",
                    onClick = {
                        val prod = selectedProduct
                        val loc = selectedLocation
                        val cost = if (unitCostText.isBlank()) null else MinorMoneyFormatter.parseTurkishMajorToMinor(unitCostText)
                        when {
                            prod == null || loc == null -> errorMsg = "Ürün ve lokasyon seçilmelidir."
                            qtyMilli <= 0L -> errorMsg = "Giriş miktarı sıfırdan büyük olmalıdır."
                            else -> onSubmit(
                                StockInCommand(
                                    partId = prod.partId,
                                    locationId = loc.id,
                                    quantityMilli = qtyMilli,
                                    unitCostMinor = cost,
                                    reason = reason
                                )
                            )
                        }
                    },
                    variant = ZaikoButtonVariant.PRIMARY,
                    state = if (isSubmitting) ZaikoButtonState.LOADING else ZaikoButtonState.DEFAULT,
                    modifier = Modifier
                        .weight(1f)
                        .testTag("confirm_stock_in_button")
                )
            }
        }
    }
}

@Composable
fun StockOutBottomSheet(
    products: List<ProductStockSummary>,
    locations: List<LocationOption>,
    preselectedPartId: String?,
    detailSnapshot: ProductDetailSnapshot?,
    isSubmitting: Boolean,
    onDismiss: () -> Unit,
    onSubmit: (StockOutCommand) -> Unit
) {
    val tokens = ZaikoThemeAccess.tokens
    var selectedProduct by remember(products, preselectedPartId) {
        mutableStateOf(products.firstOrNull { it.partId == preselectedPartId } ?: products.firstOrNull())
    }
    var selectedLocation by remember(locations, detailSnapshot) {
        val preferredLocId = detailSnapshot?.locations?.firstOrNull { it.availableMilli > 0L }?.locationId
        mutableStateOf(locations.firstOrNull { it.id == preferredLocId } ?: locations.firstOrNull())
    }
    var quantityText by remember { mutableStateOf("1") }
    var reason by remember { mutableStateOf("Operasyonel tüketim") }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    val qtyMilli = FixedQuantity.fromDecimalString(quantityText) ?: 0L
    val availableHere = if (detailSnapshot != null && detailSnapshot.summary.partId == selectedProduct?.partId) {
        detailSnapshot.locations.firstOrNull { it.locationId == selectedLocation?.id }?.availableMilli
            ?: selectedProduct?.availableMilli ?: 0L
    } else {
        selectedProduct?.availableMilli ?: 0L
    }
    val exceedsAvailability = qtyMilli > availableHere
    val unitSymbol = selectedProduct?.unitSymbol ?: "adet"

    ZaikoModalBottomSheet(
        title = "Stok Çıkışı",
        subtitle = "Yalnızca kullanılabilir stok miktarı kadar çıkış yapılabilir",
        onDismiss = onDismiss
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(tokens.spacing.space3)
        ) {
            if (products.isNotEmpty()) {
                com.example.features.systems.presentation.SmartIdentifierInput(
                    catalog = products.map {
                        com.example.core.systems.BarcodeCandidateItem(
                            partId = it.partId,
                            sku = it.sku,
                            name = it.name,
                            barcode = it.primaryBarcode
                        )
                    },
                    onCandidateSelected = { cand, _ ->
                        selectedProduct = products.firstOrNull { it.partId == cand.partId } ?: selectedProduct
                    }
                )
                ZaikoDropdownSelector(
                    label = "Ürün",
                    selectedOption = selectedProduct?.let { "${it.name} (${it.sku})" } ?: "Seçiniz",
                    options = products.map { "${it.name} (${it.sku})" },
                    onOptionSelected = { chosen ->
                        selectedProduct = products.firstOrNull { "${it.name} (${it.sku})" == chosen }
                    }
                )
            }
            if (locations.isNotEmpty()) {
                ZaikoDropdownSelector(
                    label = "Kaynak Lokasyon",
                    selectedOption = selectedLocation?.let { "${it.name} (${it.locationCode})" } ?: "Ana Depo",
                    options = locations.map { "${it.name} (${it.locationCode})" },
                    onOptionSelected = { chosen ->
                        selectedLocation = locations.firstOrNull { "${it.name} (${it.locationCode})" == chosen }
                    }
                )
            }
            ZaikoNumericInput(
                value = quantityText,
                onValueChange = { quantityText = it; errorMsg = null },
                label = "Çıkış Miktarı *",
                unitLabel = unitSymbol,
                allowDecimal = true,
                errorMessage = if (exceedsAvailability) {
                    "Kullanılabilir stok yetersiz (Mevcut: ${FixedQuantity.formatWithUnit(availableHere, unitSymbol)})"
                } else null,
                modifier = Modifier.testTag("stock_out_qty_input")
            )
            ZaikoTextInput(
                value = reason,
                onValueChange = { reason = it; errorMsg = null },
                label = "Çıkış Gerekçesi *"
            )

            OperationBalancePreviewCard(
                beforeText = FixedQuantity.formatWithUnit(availableHere, unitSymbol),
                afterText = FixedQuantity.formatWithUnit((availableHere - qtyMilli).coerceAtLeast(0L), unitSymbol),
                positiveChange = false
            )

            if (errorMsg != null) {
                Text(errorMsg!!, style = MaterialTheme.typography.labelMedium, color = tokens.semantic.critical)
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
            ) {
                ZaikoButton("Vazgeç", onDismiss, Modifier.weight(1f), ZaikoButtonVariant.OUTLINED)
                ZaikoButton(
                    text = "Çıkışı Onayla",
                    onClick = {
                        val prod = selectedProduct
                        val loc = selectedLocation
                        when {
                            prod == null || loc == null -> errorMsg = "Ürün ve lokasyon seçilmelidir."
                            qtyMilli <= 0L -> errorMsg = "Çıkış miktarı sıfırdan büyük olmalıdır."
                            exceedsAvailability -> errorMsg = "Kullanılabilir stoktan fazla çıkış yapılamaz."
                            reason.isBlank() -> errorMsg = "Çıkış gerekçesi zorunludur."
                            else -> onSubmit(
                                StockOutCommand(
                                    partId = prod.partId,
                                    locationId = loc.id,
                                    quantityMilli = qtyMilli,
                                    reason = reason.trim()
                                )
                            )
                        }
                    },
                    enabled = !exceedsAvailability && qtyMilli > 0L,
                    variant = ZaikoButtonVariant.PRIMARY,
                    state = if (isSubmitting) ZaikoButtonState.LOADING else ZaikoButtonState.DEFAULT,
                    modifier = Modifier
                        .weight(1f)
                        .testTag("confirm_stock_out_button")
                )
            }
        }
    }
}

@Composable
fun StockAdjustmentBottomSheet(
    detail: ProductDetailSnapshot,
    locations: List<LocationOption>,
    isSubmitting: Boolean,
    onDismiss: () -> Unit,
    onSubmit: (StockAdjustmentCommand) -> Unit
) {
    val tokens = ZaikoThemeAccess.tokens
    var selectedLocation by remember(locations, detail) {
        val firstLoc = detail.locations.firstOrNull()?.locationId
        mutableStateOf(locations.firstOrNull { it.id == firstLoc } ?: locations.firstOrNull())
    }
    val currentOnHand = detail.locations.firstOrNull { it.locationId == selectedLocation?.id }?.onHandMilli ?: 0L
    var countedText by remember(selectedLocation) { mutableStateOf(FixedQuantity.formatTurkish(currentOnHand).replace(".", "")) }
    var reason by remember { mutableStateOf("") }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    val countedMilli = FixedQuantity.fromDecimalString(countedText) ?: -1L
    val deltaMilli = if (countedMilli >= 0L) countedMilli - currentOnHand else 0L
    val unitSymbol = detail.summary.unitSymbol

    ZaikoModalBottomSheet(
        title = "Stok Düzeltme",
        subtitle = "${detail.summary.name} • Orijinal hareket geçmişi korunarak düzeltme kaydı oluşturulur",
        onDismiss = onDismiss
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(tokens.spacing.space3)
        ) {
            if (locations.isNotEmpty()) {
                ZaikoDropdownSelector(
                    label = "Lokasyon",
                    selectedOption = selectedLocation?.let { "${it.name} (${it.locationCode})" } ?: "Ana Depo",
                    options = locations.map { "${it.name} (${it.locationCode})" },
                    onOptionSelected = { chosen ->
                        selectedLocation = locations.firstOrNull { "${it.name} (${it.locationCode})" == chosen }
                    }
                )
            }
            ZaikoNumericInput(
                value = countedText,
                onValueChange = { countedText = it; errorMsg = null },
                label = "Sayılan Fiziksel Miktar *",
                unitLabel = unitSymbol,
                allowDecimal = true
            )
            ZaikoTextInput(
                value = reason,
                onValueChange = { reason = it; errorMsg = null },
                label = "Düzeltme Gerekçesi *",
                placeholder = "Örn. Fiziksel depo sayım farkı"
            )

            OperationBalancePreviewCard(
                beforeText = FixedQuantity.formatWithUnit(currentOnHand, unitSymbol),
                afterText = if (countedMilli >= 0L) {
                    val sign = if (deltaMilli > 0L) "+" else ""
                    "${FixedQuantity.formatWithUnit(countedMilli, unitSymbol)} ($sign${FixedQuantity.formatTurkish(deltaMilli)})"
                } else "—",
                positiveChange = deltaMilli >= 0L
            )

            if (errorMsg != null) {
                Text(errorMsg!!, style = MaterialTheme.typography.labelMedium, color = tokens.semantic.critical)
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
            ) {
                ZaikoButton("Vazgeç", onDismiss, Modifier.weight(1f), ZaikoButtonVariant.OUTLINED)
                ZaikoButton(
                    text = "Düzeltmeyi Kaydet",
                    onClick = {
                        val loc = selectedLocation
                        when {
                            loc == null -> errorMsg = "Lokasyon seçilmelidir."
                            countedMilli < 0L -> errorMsg = "Geçerli bir miktar girin."
                            deltaMilli == 0L -> errorMsg = "Mevcut miktarla fark bulunmuyor."
                            reason.isBlank() -> errorMsg = "Düzeltme gerekçesi zorunludur."
                            else -> onSubmit(
                                StockAdjustmentCommand(
                                    partId = detail.summary.partId,
                                    locationId = loc.id,
                                    countedPhysicalMilli = countedMilli,
                                    reason = reason.trim()
                                )
                            )
                        }
                    },
                    variant = ZaikoButtonVariant.DESTRUCTIVE,
                    state = if (isSubmitting) ZaikoButtonState.LOADING else ZaikoButtonState.DEFAULT,
                    modifier = Modifier.weight(1f)
                )
            }
        }
    }
}

@Composable
fun StockTransferBottomSheet(
    detail: ProductDetailSnapshot,
    locations: List<LocationOption>,
    isSubmitting: Boolean,
    onDismiss: () -> Unit,
    onSubmit: (StockTransferCommand) -> Unit
) {
    val tokens = ZaikoThemeAccess.tokens
    var sourceLoc by remember(locations, detail) {
        val activeSrcId = detail.locations.firstOrNull { it.availableMilli > 0L }?.locationId
        mutableStateOf(locations.firstOrNull { it.id == activeSrcId } ?: locations.firstOrNull())
    }
    var destLoc by remember(locations, sourceLoc) {
        mutableStateOf(locations.firstOrNull { it.id != sourceLoc?.id } ?: locations.lastOrNull())
    }
    var qtyText by remember { mutableStateOf("1") }
    var reason by remember { mutableStateOf("Raf düzenleme transferi") }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    val availableAtSource = detail.locations.firstOrNull { it.locationId == sourceLoc?.id }?.availableMilli ?: 0L
    val qtyMilli = FixedQuantity.fromDecimalString(qtyText) ?: 0L
    val sameLocation = sourceLoc != null && sourceLoc?.id == destLoc?.id
    val unitSymbol = detail.summary.unitSymbol

    ZaikoModalBottomSheet(
        title = "Lokasyon Transferi",
        subtitle = "${detail.summary.name} • Toplam envanter korunur, her iki yön kaydedilir",
        onDismiss = onDismiss
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(tokens.spacing.space3)
        ) {
            if (locations.isNotEmpty()) {
                ZaikoDropdownSelector(
                    label = "Kaynak Lokasyon (Mevcut: ${FixedQuantity.formatWithUnit(availableAtSource, unitSymbol)})",
                    selectedOption = sourceLoc?.let { "${it.name} (${it.locationCode})" } ?: "Seçiniz",
                    options = locations.map { "${it.name} (${it.locationCode})" },
                    onOptionSelected = { chosen ->
                        sourceLoc = locations.firstOrNull { "${it.name} (${it.locationCode})" == chosen }
                        errorMsg = null
                    }
                )
                ZaikoDropdownSelector(
                    label = "Hedef Lokasyon",
                    selectedOption = destLoc?.let { "${it.name} (${it.locationCode})" } ?: "Seçiniz",
                    options = locations.map { "${it.name} (${it.locationCode})" },
                    onOptionSelected = { chosen ->
                        destLoc = locations.firstOrNull { "${it.name} (${it.locationCode})" == chosen }
                        errorMsg = null
                    }
                )
            }
            ZaikoNumericInput(
                value = qtyText,
                onValueChange = { qtyText = it; errorMsg = null },
                label = "Transfer Miktarı *",
                unitLabel = unitSymbol,
                allowDecimal = true,
                errorMessage = when {
                    sameLocation -> "Kaynak ve hedef lokasyon aynı olamaz."
                    qtyMilli > availableAtSource -> "Kaynak lokasyonda yeterli stok yok."
                    else -> null
                }
            )
            ZaikoTextInput(
                value = reason,
                onValueChange = { reason = it },
                label = "Transfer Notu"
            )

            if (errorMsg != null) {
                Text(errorMsg!!, style = MaterialTheme.typography.labelMedium, color = tokens.semantic.critical)
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
            ) {
                ZaikoButton("Vazgeç", onDismiss, Modifier.weight(1f), ZaikoButtonVariant.OUTLINED)
                ZaikoButton(
                    text = "Transferi Onayla",
                    onClick = {
                        val src = sourceLoc
                        val dst = destLoc
                        when {
                            src == null || dst == null -> errorMsg = "Kaynak ve hedef lokasyon seçin."
                            sameLocation -> errorMsg = "Kaynak ve hedef lokasyon farklı olmalıdır."
                            qtyMilli <= 0L || qtyMilli > availableAtSource -> errorMsg = "Geçerli transfer miktarı girin."
                            else -> onSubmit(
                                StockTransferCommand(
                                    partId = detail.summary.partId,
                                    sourceLocationId = src.id,
                                    destinationLocationId = dst.id,
                                    quantityMilli = qtyMilli,
                                    reason = reason
                                )
                            )
                        }
                    },
                    enabled = !sameLocation && qtyMilli > 0L && qtyMilli <= availableAtSource,
                    variant = ZaikoButtonVariant.PRIMARY,
                    state = if (isSubmitting) ZaikoButtonState.LOADING else ZaikoButtonState.DEFAULT,
                    modifier = Modifier.weight(1f)
                )
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun InventoryFilterBottomSheet(
    currentFilter: InventoryFilter,
    categories: List<CategoryOption>,
    onDismiss: () -> Unit,
    onReset: () -> Unit,
    onApply: (InventoryFilter) -> Unit
) {
    val tokens = ZaikoThemeAccess.tokens
    var draft by remember(currentFilter) { mutableStateOf(currentFilter) }

    ZaikoModalBottomSheet(
        title = "Filtrele ve Sırala",
        subtitle = "${draft.activeFilterCount} etkin filtre",
        onDismiss = onDismiss
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(tokens.spacing.space3)
        ) {
            Text("Stok Durumu", style = MaterialTheme.typography.titleSmall)
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                listOf(
                    StockStatus.HEALTHY to "Normal",
                    StockStatus.LOW to "Düşük",
                    StockStatus.CRITICAL to "Kritik",
                    StockStatus.OUT_OF_STOCK to "Tükendi",
                    StockStatus.EXCESS to "Fazla"
                ).forEach { (st, label) ->
                    val selected = st in draft.statuses
                    FilterChip(
                        selected = selected,
                        onClick = {
                            val next = if (selected) draft.statuses - st else draft.statuses + st
                            draft = draft.copy(statuses = next)
                        },
                        label = { Text(label) }
                    )
                }
            }

            if (categories.isNotEmpty()) {
                Text("Kategori", style = MaterialTheme.typography.titleSmall)
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    categories.forEach { cat ->
                        val selected = cat.id in draft.categoryIds
                        FilterChip(
                            selected = selected,
                            onClick = {
                                val next = if (selected) draft.categoryIds - cat.id else draft.categoryIds + cat.id
                                draft = draft.copy(categoryIds = next)
                            },
                            label = { Text(cat.name) }
                        )
                    }
                }
            }

            Text("Sıralama", style = MaterialTheme.typography.titleSmall)
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                listOf(
                    InventorySortOrder.NAME_ASC to "Ad (A–Z)",
                    InventorySortOrder.SKU_ASC to "SKU",
                    InventorySortOrder.AVAILABLE_ASC to "En Az Stok",
                    InventorySortOrder.AVAILABLE_DESC to "En Çok Stok",
                    InventorySortOrder.VALUE_DESC to "Stok Değeri",
                    InventorySortOrder.RECENT_MOVEMENT to "Son Hareket"
                ).forEach { (ord, label) ->
                    FilterChip(
                        selected = draft.sortOrder == ord,
                        onClick = { draft = draft.copy(sortOrder = ord) },
                        label = { Text(label) }
                    )
                }
            }

            HorizontalDivider(color = tokens.semantic.divider)
            ZaikoToggleRow(
                title = "Yalnızca minimum stok altındakiler",
                subtitle = "Kullanılabilir miktarı minimum eşiğin altında olan ürünler",
                checked = draft.onlyBelowMinimum,
                onCheckedChange = { draft = draft.copy(onlyBelowMinimum = it) }
            )
            ZaikoToggleRow(
                title = "Tedarikçisi tanımlanmamış ürünler",
                subtitle = "Tedarikçi bağlantısı bulunmayan ürünler",
                checked = draft.onlyWithoutSupplier,
                onCheckedChange = { draft = draft.copy(onlyWithoutSupplier = it) }
            )
            ZaikoToggleRow(
                title = "Barkodu eksik ürünler",
                subtitle = "Henüz birincil barkod atanmamış ürünler",
                checked = draft.onlyMissingBarcode,
                onCheckedChange = { draft = draft.copy(onlyMissingBarcode = it) }
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
            ) {
                ZaikoButton("Sıfırla", onReset, Modifier.weight(1f), ZaikoButtonVariant.OUTLINED)
                ZaikoButton("Uygula", { onApply(draft) }, Modifier.weight(1f), ZaikoButtonVariant.PRIMARY)
            }
        }
    }
}

@Composable
private fun OperationBalancePreviewCard(
    beforeText: String,
    afterText: String,
    positiveChange: Boolean
) {
    val tokens = ZaikoThemeAccess.tokens
    Surface(
        shape = tokens.shapes.small,
        color = MaterialTheme.colorScheme.surfaceVariant,
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column {
                Text("Mevcut Bakiye", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(beforeText, style = ZaikoNumericTypography.metricValue, color = MaterialTheme.colorScheme.onSurface)
            }
            Column {
                Text("İşlem Sonrası", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(
                    text = afterText,
                    style = ZaikoNumericTypography.metricValue,
                    color = if (positiveChange) tokens.semantic.success else tokens.semantic.brandPrimary
                )
            }
        }
    }
}
