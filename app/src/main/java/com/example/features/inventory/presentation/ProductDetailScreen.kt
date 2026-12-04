package com.example.features.inventory.presentation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import com.example.core.database.StockMovementEntity
import com.example.design.components.badges.ZaikoBadge
import com.example.design.components.badges.ZaikoBadgeVariant
import com.example.design.components.buttons.ZaikoButton
import com.example.design.components.buttons.ZaikoButtonSize
import com.example.design.components.buttons.ZaikoButtonVariant
import com.example.design.components.cards.ZaikoAiInsightCard
import com.example.design.components.cards.ZaikoCard
import com.example.design.components.charts.ZaikoStockHealthGauge
import com.example.design.components.navigation.ZaikoTopAppBar
import com.example.design.icons.ZaikoIconSizes
import com.example.design.icons.ZaikoIcons
import com.example.design.patterns.ZaikoSectionHeader
import com.example.design.theme.ZaikoThemeAccess
import com.example.design.tokens.ZaikoNumericTypography
import com.example.features.inventory.api.ProductDetailSnapshot
import com.example.features.inventory.api.StockMovementRecord
import com.example.features.inventory.api.StockStatus
import com.example.features.inventory.domain.FixedQuantity
import com.example.features.inventory.domain.MinorMoneyFormatter
import com.example.localization.TurkishLocalization

/**
 * INV-05: Comprehensive Product Details Screen (Blueprint Section 13 & Inventory Section 8.7).
 * Displays Product Identity, 4-Metric Stock Overview, Stock Health Gauge, Quick Operations,
 * Multi-Location Distribution, Immutable Movement Timeline, Suppliers, Attributes, and
 * Deterministic Stock Risk Analysis.
 */
@Composable
fun ProductDetailScreen(
    detail: ProductDetailSnapshot,
    onBack: () -> Unit,
    onOpenStockIn: () -> Unit,
    onOpenStockOut: () -> Unit,
    onOpenTransfer: () -> Unit,
    onOpenAdjustment: () -> Unit,
    modifier: Modifier = Modifier,
    onOpenAiAssistant: (() -> Unit)? = null
) {
    val tokens = ZaikoThemeAccess.tokens
    val summary = detail.summary
    val (statusLabel, statusVariant) = stockStatusBadge(summary.status)

    Column(
        modifier = modifier
            .fillMaxSize()
            .testTag("product_detail_screen")
    ) {
        ZaikoTopAppBar(
            title = summary.name,
            subtitle = "SKU: ${summary.sku}",
            onBackClick = onBack,
            actions = {
                if (onOpenAiAssistant != null) {
                    com.example.design.components.buttons.ZaikoIconButton(
                        icon = ZaikoIcons.Ai,
                        contentDescriptionText = "Zaiko AI ile bu ürünü incele",
                        onClick = onOpenAiAssistant,
                        tint = tokens.semantic.brandPrimary
                    )
                }
            }
        )

        Box(
            modifier = Modifier.fillMaxSize(),
            contentAlignment = Alignment.TopCenter
        ) {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .widthIn(max = tokens.adaptive.maxSingleColumnContentWidth)
                    .testTag("product_detail_lazy_column"),
                contentPadding = PaddingValues(
                    horizontal = tokens.spacing.screenHorizontal,
                    vertical = tokens.spacing.space4
                ),
                verticalArrangement = Arrangement.spacedBy(tokens.spacing.space4)
            ) {
                // 1. Product Identity & Overview Card
                item(key = "identity") {
                    ZaikoCard(elevated = true) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.Top
                        ) {
                            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(
                                    text = summary.name,
                                    style = MaterialTheme.typography.titleLarge,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = buildString {
                                        append(summary.sku)
                                        summary.categoryName?.let { append(" • $it") }
                                        if (summary.manufacturer.isNotBlank()) append(" • ${summary.manufacturer}")
                                    },
                                    style = ZaikoNumericTypography.skuCode,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            ZaikoBadge(text = statusLabel, variant = statusVariant)
                        }

                        if (summary.description.isNotBlank()) {
                            Text(
                                text = summary.description,
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }

                        HorizontalDivider(color = tokens.semantic.divider)
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column {
                                Text("Barkod", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text(
                                    text = summary.primaryBarcode ?: "Tanımlanmamış",
                                    style = ZaikoNumericTypography.skuCode,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }
                            Column(horizontalAlignment = Alignment.End) {
                                Text("Referans Birim Maliyet", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text(
                                    text = summary.referenceUnitCostMinor?.let {
                                        MinorMoneyFormatter.format(it, summary.currencyCode)
                                    } ?: "Girilmemiş",
                                    style = ZaikoNumericTypography.metricValue,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                            }
                        }
                    }
                }

                // 2. Four-Metric Stock Overview + Stock Health Gauge (Section 13.3)
                item(key = "stock_overview") {
                    ZaikoCard {
                        ZaikoSectionHeader(
                            title = "Stok Özeti ve Sağlık Göstergesi",
                            subtitle = "Birim: ${summary.unitNameTr}"
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
                        ) {
                            MetricTile(
                                label = "Kullanılabilir",
                                value = FixedQuantity.formatTurkish(summary.availableMilli),
                                emphasized = true,
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("detail_available_qty")
                            )
                            MetricTile(
                                label = "Fiziksel",
                                value = FixedQuantity.formatTurkish(summary.physicalMilli),
                                emphasized = false,
                                modifier = Modifier.weight(1f)
                            )
                            MetricTile(
                                label = "Rezerve",
                                value = FixedQuantity.formatTurkish(summary.reservedMilli),
                                emphasized = false,
                                modifier = Modifier.weight(1f)
                            )
                            MetricTile(
                                label = "Yoldaki",
                                value = FixedQuantity.formatTurkish(summary.incomingMilli),
                                emphasized = false,
                                modifier = Modifier.weight(1f)
                            )
                        }

                        val coverageText = if (detail.insight.hasSufficientDemandHistory && detail.insight.estimatedCoverageDays != null) {
                            "Tahmini kapsam: ${detail.insight.estimatedCoverageDays} gün"
                        } else {
                            "Kapsam: Yeterli veri yok"
                        }
                        ZaikoStockHealthGauge(
                            physical = (summary.physicalMilli / FixedQuantity.SCALE).toInt(),
                            reserved = (summary.reservedMilli / FixedQuantity.SCALE).toInt(),
                            available = (summary.availableMilli / FixedQuantity.SCALE).toInt(),
                            reorderPoint = (summary.reorderPointMilli / FixedQuantity.SCALE).toInt(),
                            targetStock = maxOf(
                                (summary.targetStockMilli / FixedQuantity.SCALE).toInt(),
                                (summary.physicalMilli / FixedQuantity.SCALE).toInt(),
                                10
                            ),
                            coverageLabel = coverageText,
                            unitLabel = summary.unitSymbol
                        )
                    }
                }

                // 3. Quick Operations (Section 13.1 & 5.3)
                item(key = "quick_ops") {
                    ZaikoCard {
                        ZaikoSectionHeader(
                            title = "Hızlı Stok İşlemleri",
                            subtitle = "Tüm değişiklikler atomik ve değiştirilemez hareket kaydı oluşturur"
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
                        ) {
                            ZaikoButton(
                                text = "Stok Girişi",
                                onClick = onOpenStockIn,
                                variant = ZaikoButtonVariant.PRIMARY,
                                size = ZaikoButtonSize.SMALL,
                                leadingIcon = ZaikoIcons.StockIn,
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("detail_stock_in_button")
                            )
                            ZaikoButton(
                                text = "Stok Çıkışı",
                                onClick = onOpenStockOut,
                                variant = ZaikoButtonVariant.SECONDARY,
                                size = ZaikoButtonSize.SMALL,
                                leadingIcon = ZaikoIcons.StockOut,
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("detail_stock_out_button")
                            )
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
                        ) {
                            ZaikoButton(
                                text = "Transfer",
                                onClick = onOpenTransfer,
                                variant = ZaikoButtonVariant.OUTLINED,
                                size = ZaikoButtonSize.SMALL,
                                leadingIcon = ZaikoIcons.Transfer,
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("detail_transfer_button")
                            )
                            ZaikoButton(
                                text = "Düzeltme",
                                onClick = onOpenAdjustment,
                                variant = ZaikoButtonVariant.OUTLINED,
                                size = ZaikoButtonSize.SMALL,
                                leadingIcon = ZaikoIcons.Edit,
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("detail_adjust_button")
                            )
                        }
                    }
                }

                // 4. Stock Distribution by Location
                item(key = "locations") {
                    ZaikoCard {
                        ZaikoSectionHeader(
                            title = "Lokasyon Bazlı Dağılım",
                            badgeText = "${detail.locations.size} lokasyon"
                        )
                        if (detail.locations.isEmpty()) {
                            Text(
                                text = "Bu ürün için henüz lokasyon bakiyesi kaydedilmemiş.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        } else {
                            detail.locations.forEachIndexed { idx, loc ->
                                if (idx > 0) HorizontalDivider(color = tokens.semantic.divider)
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(loc.locationName, style = MaterialTheme.typography.titleSmall)
                                        Text(loc.locationCode, style = ZaikoNumericTypography.skuCode, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    Column(horizontalAlignment = Alignment.End) {
                                        Text(
                                            text = FixedQuantity.formatWithUnit(loc.availableMilli, summary.unitSymbol),
                                            style = ZaikoNumericTypography.tableQuantity
                                        )
                                        Text(
                                            text = "Fiziksel: ${FixedQuantity.formatTurkish(loc.onHandMilli)} • Rezerve: ${FixedQuantity.formatTurkish(loc.reservedMilli)}",
                                            style = MaterialTheme.typography.labelSmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                // 5. Deterministic Stock Analysis Card (separates verified facts from recommendation)
                item(key = "analysis") {
                    val (riskLabel, riskVariant) = stockStatusBadge(detail.insight.riskLevel)
                    ZaikoAiInsightCard(
                        title = "Doğrulanmış Stok Risk Analizi",
                        summary = detail.insight.explanationTr,
                        freshnessLabel = "Deterministik hesaplama • ${TurkishLocalization.formatTimestamp(detail.insight.computedAtMs)}",
                        priorityLabel = riskLabel,
                        priorityVariant = riskVariant,
                        metrics = listOf(
                            FixedQuantity.formatTurkish(summary.availableMilli) to "Kullanılabilir",
                            FixedQuantity.formatTurkish(summary.reorderPointMilli) to "Sipariş Eşiği",
                            FixedQuantity.formatTurkish(detail.insight.suggestedOrderQtyMilli) to "Önerilen Alım"
                        ),
                        actionLabel = "Stok Girişi",
                        onActionClick = onOpenStockIn
                    )
                }

                // 6. Supplier Information & Technical Attributes
                item(key = "suppliers_attrs") {
                    ZaikoCard {
                        ZaikoSectionHeader(title = "Tedarikçi ve Teknik Özellikler")
                        if (detail.suppliers.isEmpty()) {
                            Text(
                                text = "Bu ürün için tedarikçi tanımlanmamış.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        } else {
                            detail.suppliers.forEach { sup ->
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(sup.companyName, style = MaterialTheme.typography.titleSmall)
                                        Text("Kod: ${sup.supplierSku.ifBlank { sup.supplierCode }} • Teslimat: ${sup.leadTimeDays} gün", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                    if (sup.isPreferred) {
                                        ZaikoBadge("Tercih Edilen", ZaikoBadgeVariant.INFO)
                                    }
                                }
                            }
                        }

                        if (detail.attributes.isNotEmpty()) {
                            HorizontalDivider(color = tokens.semantic.divider)
                            detail.attributes.forEach { attr ->
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text(attr.labelTr, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    Text("${attr.valueText} ${attr.unit}".trim(), style = ZaikoNumericTypography.metricValue)
                                }
                            }
                        }
                    }
                }

                // 7. Immutable Movement History Timeline
                item(key = "movements_header") {
                    ZaikoSectionHeader(
                        title = "Stok Hareket Geçmişi",
                        subtitle = "Değiştirilemez kronolojik hareket defteri (en yeni üstte)",
                        badgeText = "${detail.movements.size} kayıt"
                    )
                }

                if (detail.movements.isEmpty()) {
                    item(key = "movements_empty") {
                        ZaikoCard {
                            Text(
                                text = "Henüz stok hareketi bulunmuyor.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    }
                } else {
                    items(detail.movements, key = { it.id }) { movement ->
                        MovementTimelineRow(movement = movement)
                    }
                }

                item(key = "bottom_pad") { Spacer(modifier = Modifier.height(tokens.spacing.space6)) }
            }
        }
    }
}

@Composable
private fun MetricTile(
    label: String,
    value: String,
    emphasized: Boolean,
    modifier: Modifier = Modifier
) {
    val tokens = ZaikoThemeAccess.tokens
    Surface(
        modifier = modifier,
        shape = tokens.shapes.small,
        color = if (emphasized) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceVariant
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 10.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Text(
                text = value,
                style = ZaikoNumericTypography.kpiCompact,
                color = if (emphasized) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurface
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = if (emphasized) MaterialTheme.colorScheme.onPrimaryContainer else MaterialTheme.colorScheme.onSurfaceVariant
            )
        }
    }
}

@Composable
fun MovementTimelineRow(
    movement: StockMovementRecord,
    modifier: Modifier = Modifier
) {
    val tokens = ZaikoThemeAccess.tokens
    val isInbound = movement.movementType in setOf(
        StockMovementEntity.TYPE_OPENING_BALANCE,
        StockMovementEntity.TYPE_STOCK_RECEIVED,
        StockMovementEntity.TYPE_ADJUSTMENT_IN,
        StockMovementEntity.TYPE_TRANSFER_IN,
        StockMovementEntity.TYPE_RETURNED
    )
    val isTransfer = movement.movementType == StockMovementEntity.TYPE_TRANSFER_IN ||
        movement.movementType == StockMovementEntity.TYPE_TRANSFER_OUT

    val icon = when {
        isTransfer -> ZaikoIcons.Transfer
        isInbound -> ZaikoIcons.StockIn
        else -> ZaikoIcons.StockOut
    }
    val tint = when {
        isTransfer -> tokens.semantic.info
        isInbound -> tokens.semantic.success
        else -> tokens.semantic.brandPrimary
    }
    val signedQty = "${if (isInbound) "+" else "−"}${FixedQuantity.formatWithUnit(movement.quantityMilli, movement.unitSymbol)}"

    ZaikoCard(modifier = modifier) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space3),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = tint,
                modifier = Modifier.size(ZaikoIconSizes.md)
            )
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = movementTypeLabelTr(movement.movementType),
                    style = MaterialTheme.typography.titleSmall,
                    color = MaterialTheme.colorScheme.onSurface
                )
                val locationTrail = when {
                    movement.sourceLocationName != null && movement.destinationLocationName != null ->
                        "${movement.sourceLocationName} → ${movement.destinationLocationName}"
                    movement.destinationLocationName != null -> movement.destinationLocationName
                    movement.sourceLocationName != null -> movement.sourceLocationName
                    else -> null
                }
                Text(
                    text = listOfNotNull(locationTrail, movement.reason.takeIf { it.isNotBlank() }).joinToString(" • "),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                Text(
                    text = TurkishLocalization.formatTimestamp(movement.createdAtMs),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            Text(
                text = signedQty,
                style = ZaikoNumericTypography.tableQuantity,
                color = tint
            )
        }
    }
}

fun stockStatusBadge(status: StockStatus): Pair<String, ZaikoBadgeVariant> = when (status) {
    StockStatus.HEALTHY -> "Normal" to ZaikoBadgeVariant.SUCCESS
    StockStatus.LOW -> "Düşük Stok" to ZaikoBadgeVariant.WARNING
    StockStatus.CRITICAL -> "Kritik" to ZaikoBadgeVariant.CRITICAL
    StockStatus.OUT_OF_STOCK -> "Tükendi" to ZaikoBadgeVariant.CRITICAL
    StockStatus.EXCESS -> "Fazla Stok" to ZaikoBadgeVariant.INFO
    StockStatus.INCOMING -> "Yolda" to ZaikoBadgeVariant.INFO
}

fun movementTypeLabelTr(type: String): String = when (type) {
    StockMovementEntity.TYPE_OPENING_BALANCE -> "Açılış Stoğu"
    StockMovementEntity.TYPE_STOCK_RECEIVED -> "Stok Girişi"
    StockMovementEntity.TYPE_STOCK_ISSUED -> "Stok Çıkışı"
    StockMovementEntity.TYPE_ADJUSTMENT_IN -> "Düzeltme (+)"
    StockMovementEntity.TYPE_ADJUSTMENT_OUT -> "Düzeltme (−)"
    StockMovementEntity.TYPE_TRANSFER_IN -> "Transfer Giriş"
    StockMovementEntity.TYPE_TRANSFER_OUT -> "Transfer Çıkış"
    StockMovementEntity.TYPE_RESERVED -> "Rezervasyon"
    StockMovementEntity.TYPE_RELEASED -> "Rezervasyon İptal"
    StockMovementEntity.TYPE_RETURNED -> "İade Girişi"
    else -> type
}
