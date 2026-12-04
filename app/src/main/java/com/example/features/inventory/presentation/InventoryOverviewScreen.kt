package com.example.features.inventory.presentation

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.design.components.badges.ZaikoBadge
import com.example.design.components.badges.ZaikoBadgeVariant
import com.example.design.components.buttons.ZaikoButton
import com.example.design.components.buttons.ZaikoButtonSize
import com.example.design.components.buttons.ZaikoButtonVariant
import com.example.design.components.buttons.ZaikoIconButton
import com.example.design.components.cards.ZaikoAiInsightCard
import com.example.design.components.cards.ZaikoCard
import com.example.design.components.cards.ZaikoKpiCard
import com.example.design.components.cards.ZaikoStockRowCard
import com.example.design.components.charts.StatusSegment
import com.example.design.components.charts.ZaikoStockStatusDonutChart
import com.example.design.components.inputs.ZaikoSearchInput
import com.example.design.components.navigation.ZaikoTopAppBar
import com.example.design.icons.ZaikoIconSizes
import com.example.design.icons.ZaikoIcons
import com.example.design.patterns.ZaikoEmptyState
import com.example.design.patterns.ZaikoLoadingSkeletonCard
import com.example.design.patterns.ZaikoSectionHeader
import com.example.design.theme.ZaikoListDensity
import com.example.design.theme.ZaikoThemeAccess
import com.example.design.tokens.ZaikoPalette
import com.example.features.inventory.api.QuickActionAvailability
import com.example.features.inventory.api.QuickActionDefinition
import com.example.features.inventory.api.StockStatus
import com.example.features.inventory.domain.FixedQuantity
import com.example.features.inventory.domain.MinorMoneyFormatter
import com.example.features.inventory.domain.QuickActionRegistry
import com.example.localization.TurkishLocalization

/**
 * Inventory Stage 1 Workspace:
 * INV-01 Smart Stock Overview + INV-02 Advanced Stock List + Quick Action Center + INV-05 Product Details.
 * 100% live Room SQLite data with zero fabricated records.
 */
@Composable
fun InventoryWorkspaceScreen(
    viewModel: InventoryViewModel,
    snackbarHostState: SnackbarHostState,
    listDensity: ZaikoListDensity,
    onToggleDensity: () -> Unit,
    modifier: Modifier = Modifier,
    onOpenAiAssistant: (() -> Unit)? = null
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()

    LaunchedEffect(viewModel) {
        viewModel.feedback.collect { event ->
            val msg = when (event) {
                is InventoryFeedback.ProductCreated ->
                    "Ürün kaydedildi: ${event.name} (${event.sku})."
                is InventoryFeedback.StockOperationSucceeded ->
                    "${movementTypeLabelTr(event.movementType)} tamamlandı (${event.formattedQty})."
                is InventoryFeedback.OperationError -> mapErrorCodeToTurkish(event.errorCode)
                is InventoryFeedback.StagedFeatureInfo ->
                    "${event.featureNameTr} sonraki stok modülü aşamasında etkinleşecektir."
                is InventoryFeedback.LedgerVerified ->
                    if (event.isConsistent) {
                        "Stok defteri bütünlüğü doğrulandı (${event.checkedCount} bakiye uyumlu)."
                    } else {
                        "Stok defteri tutarsızlığı tespit edildi; inceleme gerekiyor."
                    }
            }
            snackbarHostState.showSnackbar(msg)
        }
    }

    val activeDetail = uiState.selectedProductDetail
    if (uiState.selectedPartId != null && activeDetail != null) {
        ProductDetailScreen(
            detail = activeDetail,
            onBack = viewModel::closeProductDetails,
            onOpenStockIn = { viewModel.openSheet(InventorySheetState.StockInSheet(activeDetail.summary.partId)) },
            onOpenStockOut = { viewModel.openSheet(InventorySheetState.StockOutSheet(activeDetail.summary.partId)) },
            onOpenTransfer = { viewModel.openSheet(InventorySheetState.StockTransferSheet(activeDetail.summary.partId)) },
            onOpenAdjustment = { viewModel.openSheet(InventorySheetState.StockAdjustmentSheet(activeDetail.summary.partId)) },
            onOpenAiAssistant = onOpenAiAssistant,
            modifier = modifier
        )
    } else {
        InventoryOverviewContent(
            uiState = uiState,
            listDensity = listDensity,
            onToggleDensity = onToggleDensity,
            onSearchChange = viewModel::updateSearchQuery,
            onQuickStatusSelect = viewModel::toggleStatusQuickFilter,
            onCriticalKpiClick = viewModel::applyCriticalKpiFilter,
            onLowKpiClick = viewModel::applyBelowMinimumKpiFilter,
            onOpenFilterSheet = { viewModel.openSheet(InventorySheetState.FilterSheet) },
            onQuickActionClick = { action -> viewModel.triggerQuickAction(action) },
            onToggleSecondaryActions = viewModel::toggleSecondaryActions,
            onOpenProductDetails = viewModel::openProductDetails,
            onOpenAddProduct = { viewModel.openSheet(InventorySheetState.AddProductSheet) },
            onResetFilters = viewModel::resetFilters,
            onOpenAiAssistant = onOpenAiAssistant,
            modifier = modifier
        )
    }

    // Active Transactional Bottom Sheets
    when (val sheet = uiState.activeSheet) {
        InventorySheetState.FilterSheet -> {
            InventoryFilterBottomSheet(
                currentFilter = uiState.filter,
                categories = uiState.categories,
                onDismiss = viewModel::dismissSheet,
                onReset = viewModel::resetFilters,
                onApply = viewModel::applyFilter
            )
        }
        InventorySheetState.AddProductSheet -> {
            AddProductBottomSheet(
                categories = uiState.categories,
                units = uiState.units,
                locations = uiState.locations,
                isSubmitting = uiState.isSubmitting,
                onDismiss = viewModel::dismissSheet,
                onSubmit = viewModel::createProduct
            )
        }
        is InventorySheetState.StockInSheet -> {
            StockInBottomSheet(
                products = uiState.products,
                locations = uiState.locations,
                preselectedPartId = sheet.preselectedPartId,
                isSubmitting = uiState.isSubmitting,
                onDismiss = viewModel::dismissSheet,
                onSubmit = viewModel::submitStockIn
            )
        }
        is InventorySheetState.StockOutSheet -> {
            StockOutBottomSheet(
                products = uiState.products,
                locations = uiState.locations,
                preselectedPartId = sheet.preselectedPartId,
                detailSnapshot = uiState.selectedProductDetail,
                isSubmitting = uiState.isSubmitting,
                onDismiss = viewModel::dismissSheet,
                onSubmit = viewModel::submitStockOut
            )
        }
        is InventorySheetState.StockAdjustmentSheet -> {
            val detail = uiState.selectedProductDetail
            if (detail != null && detail.summary.partId == sheet.partId) {
                StockAdjustmentBottomSheet(
                    detail = detail,
                    locations = uiState.locations,
                    isSubmitting = uiState.isSubmitting,
                    onDismiss = viewModel::dismissSheet,
                    onSubmit = viewModel::submitStockAdjustment
                )
            }
        }
        is InventorySheetState.StockTransferSheet -> {
            val detail = uiState.selectedProductDetail
            if (detail != null && detail.summary.partId == sheet.partId) {
                StockTransferBottomSheet(
                    detail = detail,
                    locations = uiState.locations,
                    isSubmitting = uiState.isSubmitting,
                    onDismiss = viewModel::dismissSheet,
                    onSubmit = viewModel::submitStockTransfer
                )
            }
        }
        null -> Unit
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun InventoryOverviewContent(
    uiState: InventoryUiState,
    listDensity: ZaikoListDensity,
    onToggleDensity: () -> Unit,
    onSearchChange: (String) -> Unit,
    onQuickStatusSelect: (StockStatus?) -> Unit,
    onCriticalKpiClick: () -> Unit,
    onLowKpiClick: () -> Unit,
    onOpenFilterSheet: () -> Unit,
    onQuickActionClick: (QuickActionDefinition) -> Unit,
    onToggleSecondaryActions: () -> Unit,
    onOpenProductDetails: (String) -> Unit,
    onOpenAddProduct: () -> Unit,
    onResetFilters: () -> Unit,
    onOpenAiAssistant: (() -> Unit)? = null,
    modifier: Modifier = Modifier
) {
    val tokens = ZaikoThemeAccess.tokens
    val kpis = uiState.kpis

    Column(
        modifier = modifier
            .fillMaxSize()
            .testTag("inventory_overview_screen")
    ) {
        val subtitleText = if (kpis != null) {
            "${kpis.totalActiveProducts} aktif ürün • Çevrimdışı hazır"
        } else {
            "Çevrimdışı stok yönetimi"
        }

        ZaikoTopAppBar(
            title = "Stok Yönetimi",
            subtitle = subtitleText,
            showBrandMark = true,
            actions = {
                if (onOpenAiAssistant != null) {
                    ZaikoIconButton(
                        icon = ZaikoIcons.Ai,
                        contentDescriptionText = "Zaiko AI Asistanı aç",
                        onClick = onOpenAiAssistant,
                        tint = tokens.semantic.brandPrimary,
                        modifier = Modifier.testTag("top_open_ai_button")
                    )
                }
                ZaikoIconButton(
                    icon = ZaikoIcons.Tune,
                    contentDescriptionText = if (listDensity == ZaikoListDensity.COMPACT) "Rahat görünüme geç" else "Kompakt görünüme geç",
                    onClick = onToggleDensity
                )
                ZaikoIconButton(
                    icon = ZaikoIcons.Filter,
                    contentDescriptionText = "Stok filtrelerini aç",
                    onClick = onOpenFilterSheet,
                    modifier = Modifier.testTag("open_inventory_filter_button")
                )
                ZaikoIconButton(
                    icon = ZaikoIcons.Add,
                    contentDescriptionText = "Yeni ürün ekle",
                    onClick = onOpenAddProduct,
                    tint = tokens.semantic.brandPrimary,
                    modifier = Modifier.testTag("top_add_product_button")
                )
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
                    .testTag("inventory_lazy_column"),
                contentPadding = PaddingValues(
                    horizontal = tokens.spacing.screenHorizontal,
                    vertical = tokens.spacing.space4
                ),
                verticalArrangement = Arrangement.spacedBy(tokens.spacing.space4)
            ) {
                // 1. Offline Search Bar
                item(key = "search") {
                    ZaikoSearchInput(
                        query = uiState.filter.searchQuery,
                        onQueryChange = onSearchChange,
                        placeholder = "Ürün adı, SKU, barkod veya üretici ara…",
                        onBarcodeClick = {
                            uiState.primaryQuickActions
                                .firstOrNull { it.actionId == QuickActionRegistry.ACTION_SCAN_BARCODE }
                                ?.let(onQuickActionClick)
                        },
                        modifier = Modifier.testTag("inventory_search_input")
                    )
                }

                // 2. Interactive Stock Summary KPI Grid (Section 4.3 & 4.4)
                item(key = "kpis") {
                    if (uiState.isLoading || kpis == null) {
                        ZaikoLoadingSkeletonCard()
                    } else {
                        Column(verticalArrangement = Arrangement.spacedBy(tokens.spacing.space2)) {
                            ZaikoSectionHeader(
                                title = "Stok Özeti",
                                subtitle = "Her kart dokunulabilir ve listeyi doğrudan filtreler"
                            )
                            val valuationLabel = when {
                                kpis.totalActiveProducts == 0 -> "Henüz değerleme yok"
                                kpis.valuation.hasMixedCurrencies -> "Karma para birimi"
                                kpis.valuation.hasIncompleteValuation ->
                                    "${MinorMoneyFormatter.format(kpis.valuation.totalMinorUnits, kpis.valuation.currencyCode)} (eksik maliyetli ürün var)"
                                else -> MinorMoneyFormatter.format(kpis.valuation.totalMinorUnits, kpis.valuation.currencyCode)
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space3)
                            ) {
                                ZaikoKpiCard(
                                    label = "Toplam Stok",
                                    value = FixedQuantity.formatTurkish(kpis.totalPhysicalMilli),
                                    supportingText = valuationLabel,
                                    icon = ZaikoIcons.Inventory,
                                    statusText = "${kpis.totalActiveProducts} ürün",
                                    statusVariant = ZaikoBadgeVariant.NEUTRAL,
                                    onClick = { onQuickStatusSelect(null) },
                                    modifier = Modifier
                                        .weight(1f)
                                        .testTag("kpi_total_stock")
                                )
                                val criticalTotal = kpis.criticalStockCount + kpis.outOfStockCount
                                ZaikoKpiCard(
                                    label = "Kritik / Tükenen",
                                    value = criticalTotal.toString(),
                                    supportingText = if (kpis.outOfStockCount > 0) "${kpis.outOfStockCount} stoksuz" else "Acil takip",
                                    icon = ZaikoIcons.Warning,
                                    statusText = if (criticalTotal > 0) "Öncelikli" else "Güvenli",
                                    statusVariant = if (criticalTotal > 0) ZaikoBadgeVariant.CRITICAL else ZaikoBadgeVariant.SUCCESS,
                                    onClick = onCriticalKpiClick,
                                    modifier = Modifier
                                        .weight(1f)
                                        .testTag("kpi_critical_stock")
                                )
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space3)
                            ) {
                                ZaikoKpiCard(
                                    label = "Düşük / Min. Altı",
                                    value = kpis.lowStockCount.toString(),
                                    supportingText = "${kpis.belowMinimumCount} ürün min. altında",
                                    icon = ZaikoIcons.Analytics,
                                    statusText = if (kpis.lowStockCount > 0) "İzle" else "Normal",
                                    statusVariant = if (kpis.lowStockCount > 0) ZaikoBadgeVariant.WARNING else ZaikoBadgeVariant.SUCCESS,
                                    onClick = onLowKpiClick,
                                    modifier = Modifier.weight(1f)
                                )
                                ZaikoKpiCard(
                                    label = "Bugünkü Hareket",
                                    value = "+${FixedQuantity.formatTurkish(kpis.todayIncomingMilli)}",
                                    supportingText = "Çıkış: −${FixedQuantity.formatTurkish(kpis.todayOutgoingMilli)}",
                                    icon = ZaikoIcons.SwapIconsFallback,
                                    statusText = "Canlı",
                                    statusVariant = ZaikoBadgeVariant.INFO,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        }
                    }
                }

                // 3. Smart Stock Quick Action Center (Section 5.2)
                item(key = "quick_actions") {
                    ZaikoCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            ZaikoSectionHeader(
                                title = "Hızlı İşlemler",
                                subtitle = "Sık kullanılan stok operasyonları",
                                modifier = Modifier.weight(1f)
                            )
                            ZaikoButton(
                                text = if (uiState.showSecondaryActions) "Daralt" else "Tümü",
                                onClick = onToggleSecondaryActions,
                                variant = ZaikoButtonVariant.TEXT,
                                size = ZaikoButtonSize.SMALL
                            )
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
                        ) {
                            uiState.primaryQuickActions.forEach { action ->
                                QuickActionTile(
                                    action = action,
                                    onClick = { onQuickActionClick(action) },
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        }

                        if (uiState.showSecondaryActions) {
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2),
                                verticalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
                            ) {
                                uiState.secondaryQuickActions.forEach { action ->
                                    FilterChip(
                                        selected = action.availability == QuickActionAvailability.AVAILABLE_NOW,
                                        onClick = { onQuickActionClick(action) },
                                        label = { Text(action.displayNameTr) }
                                    )
                                }
                            }
                        }
                    }
                }

                // 4. Deterministic Operational Insight & Health Distribution (only when real products exist)
                if (kpis != null && kpis.totalActiveProducts > 0) {
                    val attentionCount = kpis.criticalStockCount + kpis.outOfStockCount + kpis.lowStockCount
                    item(key = "insight_and_chart") {
                        Column(verticalArrangement = Arrangement.spacedBy(tokens.spacing.space3)) {
                            ZaikoAiInsightCard(
                                title = if (attentionCount > 0) {
                                    "$attentionCount ürün için stok değerlendirmesi gerekli"
                                } else {
                                    "Tüm aktif ürünler sağlıklı stok bandında"
                                },
                                summary = if (attentionCount > 0) {
                                    "Mevcut kullanılabilir bakiyeler ve tanımlı sipariş eşiklerine göre kritik/düşük stoklu ürünleri inceleyin."
                                } else {
                                    "Kayıtlı ürünlerin kullanılabilir miktarları tanımlı eşiklerin üzerindedir."
                                },
                                freshnessLabel = "Canlı veritabanı • ${TurkishLocalization.formatTimestamp(kpis.computedAtMs)}",
                                priorityLabel = if (attentionCount > 0) "Öncelikli" else "Sağlıklı",
                                priorityVariant = if (attentionCount > 0) ZaikoBadgeVariant.WARNING else ZaikoBadgeVariant.SUCCESS,
                                metrics = listOf(
                                    kpis.criticalStockCount.toString() to "Kritik",
                                    kpis.lowStockCount.toString() to "Düşük",
                                    kpis.outOfStockCount.toString() to "Tükendi"
                                ),
                                actionLabel = if (attentionCount > 0) "Kritikleri Gör" else "Tümünü Gör",
                                onActionClick = { if (attentionCount > 0) onCriticalKpiClick() else onQuickStatusSelect(null) }
                            )

                            ZaikoCard {
                                ZaikoSectionHeader(title = "Stok Durumu Dağılımı")
                                ZaikoStockStatusDonutChart(
                                    segments = listOf(
                                        StatusSegment("Normal", kpis.healthyCount, tokens.semantic.success),
                                        StatusSegment("Düşük", kpis.lowStockCount, tokens.semantic.warning),
                                        StatusSegment("Kritik", kpis.criticalStockCount, tokens.semantic.critical),
                                        StatusSegment("Tükendi", kpis.outOfStockCount, ZaikoPalette.Neutral500),
                                        StatusSegment("Fazla", kpis.excessStockCount, tokens.semantic.info)
                                    ).filter { it.count > 0 },
                                    centerValue = kpis.totalActiveProducts.toString(),
                                    centerLabel = "aktif ürün"
                                )
                            }
                        }
                    }
                }

                // 5. Status Filter Strip & Active Filter Summary (Section 6 & 7)
                item(key = "filter_strip") {
                    Column(verticalArrangement = Arrangement.spacedBy(tokens.spacing.space2)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            ZaikoSectionHeader(
                                title = "Stok Listesi",
                                badgeText = "${uiState.products.size} kayıt",
                                modifier = Modifier.weight(1f)
                            )
                            if (uiState.filter.activeFilterCount > 0 || uiState.filter.searchQuery.isNotBlank()) {
                                ZaikoButton(
                                    text = "Temizle",
                                    onClick = onResetFilters,
                                    variant = ZaikoButtonVariant.TEXT,
                                    size = ZaikoButtonSize.SMALL
                                )
                            }
                        }

                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            FilterChip(
                                selected = uiState.filter.statuses.isEmpty(),
                                onClick = { onQuickStatusSelect(null) },
                                label = { Text("Tümü") }
                            )
                            FilterChip(
                                selected = StockStatus.HEALTHY in uiState.filter.statuses,
                                onClick = { onQuickStatusSelect(StockStatus.HEALTHY) },
                                label = { Text("Normal") }
                            )
                            FilterChip(
                                selected = StockStatus.LOW in uiState.filter.statuses,
                                onClick = { onQuickStatusSelect(StockStatus.LOW) },
                                label = { Text("Düşük") }
                            )
                            FilterChip(
                                selected = StockStatus.CRITICAL in uiState.filter.statuses,
                                onClick = { onQuickStatusSelect(StockStatus.CRITICAL) },
                                label = { Text("Kritik") }
                            )
                            FilterChip(
                                selected = StockStatus.OUT_OF_STOCK in uiState.filter.statuses,
                                onClick = { onQuickStatusSelect(StockStatus.OUT_OF_STOCK) },
                                label = { Text("Tükendi") }
                            )
                        }
                    }
                }

                // 6. Stock Product Rows (Lazy with stable keys) or Empty States
                if (!uiState.isLoading && uiState.products.isEmpty()) {
                    item(key = "empty_state") {
                        val hasActiveQuery = uiState.filter.searchQuery.isNotBlank() || uiState.filter.activeFilterCount > 0
                        if (hasActiveQuery) {
                            ZaikoEmptyState(
                                title = "Aramanızla eşleşen ürün bulunamadı.",
                                description = "Farklı bir arama terimi deneyin veya seçili filtreleri temizleyin.",
                                actionLabel = "Filtreleri Temizle",
                                onActionClick = onResetFilters,
                                icon = ZaikoIcons.Search
                            )
                        } else {
                            ZaikoEmptyState(
                                title = "Henüz stok kaydı bulunmuyor.",
                                description = "İlk ürününüzü tanımlayarak çevrimdışı stok ve hareket takibini başlatın.",
                                actionLabel = "İlk Ürünü Ekle",
                                onActionClick = onOpenAddProduct,
                                icon = ZaikoIcons.Inventory,
                                modifier = Modifier.testTag("empty_add_first_product")
                            )
                        }
                    }
                } else {
                    items(uiState.products, key = { it.partId }) { item ->
                        val (badgeText, badgeVariant) = stockStatusBadge(item.status)
                        ZaikoStockRowCard(
                            productName = item.name,
                            sku = item.sku,
                            category = listOfNotNull(item.categoryName, item.primaryLocationName).joinToString(" • ").ifEmpty { "Kategorisiz" },
                            availableText = FixedQuantity.formatWithUnit(item.availableMilli, item.unitSymbol),
                            physicalText = FixedQuantity.formatWithUnit(item.physicalMilli, item.unitSymbol),
                            statusLabel = badgeText,
                            statusVariant = badgeVariant,
                            density = listDensity,
                            onClick = { onOpenProductDetails(item.partId) },
                            modifier = Modifier.testTag("stock_row_${item.sku}")
                        )
                    }
                }

                // 7. Recent Movements Feed
                if (uiState.recentMovements.isNotEmpty()) {
                    item(key = "recent_movements_title") {
                        ZaikoSectionHeader(
                            title = "Son Stok Hareketleri",
                            badgeText = "${uiState.recentMovements.size}"
                        )
                    }
                    items(uiState.recentMovements.take(5), key = { "recent_${it.id}" }) { movement ->
                        MovementTimelineRow(movement = movement)
                    }
                }

                item(key = "footer_space") { Spacer(modifier = Modifier.height(tokens.spacing.space8)) }
            }
        }
    }
}

@Composable
private fun QuickActionTile(
    action: QuickActionDefinition,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val tokens = ZaikoThemeAccess.tokens
    val icon: ImageVector = when (action.actionId) {
        QuickActionRegistry.ACTION_STOCK_IN -> ZaikoIcons.StockIn
        QuickActionRegistry.ACTION_STOCK_OUT -> ZaikoIcons.StockOut
        QuickActionRegistry.ACTION_ADD_PRODUCT -> ZaikoIcons.Add
        QuickActionRegistry.ACTION_SCAN_BARCODE -> ZaikoIcons.Barcode
        else -> ZaikoIcons.Tune
    }
    val available = action.availability == QuickActionAvailability.AVAILABLE_NOW

    Surface(
        onClick = onClick,
        modifier = modifier.testTag("quick_action_${action.actionId}"),
        shape = tokens.shapes.small,
        color = if (available) MaterialTheme.colorScheme.surfaceVariant else MaterialTheme.colorScheme.surface,
        border = BorderStroke(tokens.borders.defaultCard, tokens.semantic.subtleBorder)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 6.dp, vertical = 10.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Icon(
                imageVector = icon,
                contentDescription = action.displayNameTr,
                tint = if (available) tokens.semantic.brandPrimary else MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.size(ZaikoIconSizes.md)
            )
            Text(
                text = action.displayNameTr,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurface,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

private val ZaikoIcons.SwapIconsFallback: ImageVector
    get() = ZaikoIcons.Transfer

private fun mapErrorCodeToTurkish(code: String): String = when (code) {
    "DUPLICATE_SKU" -> "İşlem tamamlanamadı. Bu stok kodu (SKU) zaten kayıtlı."
    "DUPLICATE_BARCODE" -> "İşlem tamamlanamadı. Bu barkod başka bir ürüne atanmış."
    "INSUFFICIENT_AVAILABLE_STOCK" -> "İşlem tamamlanamadı. Kullanılabilir stok miktarı yetersiz, bakiye değiştirilmedi."
    "TRANSFER_SAME_LOCATION" -> "Kaynak ve hedef lokasyon aynı olamaz. Transfer gerçekleştirilmedi."
    "ADJUSTMENT_BELOW_RESERVED" -> "Sayılan miktar rezerve stoktan küçük olamaz. Stok değiştirilmedi."
    "ADJUSTMENT_NO_DIFFERENCE" -> "Girilen miktar mevcut fiziksel stokla aynı; düzeltme kaydı oluşturulmadı."
    "NO_PRODUCTS_FOR_OPERATION" -> "Bu işlemi başlatmak için önce en az bir ürün ekleyin."
    else -> "İşlem tamamlanamadı ($code). Stok miktarı değiştirilmedi; lütfen verileri kontrol edip tekrar deneyin."
}
