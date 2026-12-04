package com.example.features.inventory.integration

import com.example.core.ai.access.AIModuleProvider
import com.example.core.ai.access.AiActionDraftPreview
import com.example.core.ai.access.AiActionExecutionOutcome
import com.example.core.ai.access.AiActionRequest
import com.example.core.ai.access.AiCapabilitySpec
import com.example.core.ai.access.AiCapabilityType
import com.example.core.ai.access.AiContextRequest
import com.example.core.ai.access.AiContextResult
import com.example.core.ai.access.AiIndexableEntityRecord
import com.example.core.ai.access.AiIndexableRelation
import com.example.core.ai.access.AiToolRequest
import com.example.core.ai.access.AiToolResult
import com.example.core.ai.access.AiToolSpec
import com.example.core.ai.database.GraphEdgeEntity
import com.example.core.ai.database.GraphNodeEntity
import com.example.core.ai.database.TurkishTextNormalizer
import com.example.core.ai.governance.AiDataScope
import com.example.core.ai.governance.AiRiskLevel
import com.example.core.ai.governance.PromptInjectionGuard
import com.example.core.common.AppError
import com.example.core.common.AppResult
import com.example.features.inventory.api.InventoryFilter
import com.example.features.inventory.api.InventoryOverviewSnapshot
import com.example.features.inventory.api.InventoryQueryContract
import com.example.features.inventory.api.ProductStockSummary
import com.example.features.inventory.api.StockStatus
import com.example.features.inventory.data.CreateProductCommand
import com.example.features.inventory.data.StockAdjustmentCommand
import com.example.features.inventory.data.StockInCommand
import com.example.features.inventory.data.StockOutCommand
import com.example.features.inventory.data.StockTransferCommand
import com.example.features.inventory.data.UpdateMinimumStockCommand
import com.example.features.inventory.domain.CreateProductWithOpeningStockUseCase
import com.example.features.inventory.domain.ExecuteStockAdjustmentUseCase
import com.example.features.inventory.domain.ExecuteStockInUseCase
import com.example.features.inventory.domain.ExecuteStockOutUseCase
import com.example.features.inventory.domain.ExecuteStockTransferUseCase
import com.example.features.inventory.domain.FixedQuantity
import com.example.features.inventory.domain.MinorMoneyFormatter
import com.example.features.inventory.domain.UpdateMinimumStockUseCase
import kotlinx.coroutines.flow.first

/**
 * Inventory Module's standardized `AIModuleProvider` implementation.
 * Connects `InventoryQueryContract` and existing Inventory Use Cases to Zaiko Operational AI
 * without ever exposing raw SQL or bypassing transactional domain logic.
 */
class InventoryAiModuleProvider(
    private val queryContract: InventoryQueryContract,
    private val createProductUseCase: CreateProductWithOpeningStockUseCase,
    private val stockInUseCase: ExecuteStockInUseCase,
    private val stockOutUseCase: ExecuteStockOutUseCase,
    private val stockAdjustmentUseCase: ExecuteStockAdjustmentUseCase,
    private val stockTransferUseCase: ExecuteStockTransferUseCase,
    private val updateMinimumStockUseCase: UpdateMinimumStockUseCase? = null
) : AIModuleProvider {

    override val moduleId: String = InventoryModule.MODULE_ID
    override val moduleDisplayNameTr: String = "Stok Yönetimi"
    override val providerVersion: String = "1.1.0"

    override fun capabilities(): List<AiCapabilitySpec> = listOf(
        AiCapabilitySpec(
            capabilityId = "inventory.cap.read_overview",
            moduleId = moduleId,
            type = AiCapabilityType.READ,
            riskLevel = AiRiskLevel.R0_READ,
            dataScope = AiDataScope.INVENTORY_CATALOG,
            description = "Read authoritative inventory KPIs, product catalog, balances, and categories"
        ),
        AiCapabilitySpec(
            capabilityId = "inventory.cap.read_movements",
            moduleId = moduleId,
            type = AiCapabilityType.READ,
            riskLevel = AiRiskLevel.R0_READ,
            dataScope = AiDataScope.STOCK_MOVEMENTS,
            description = "Read immutable stock movement history and temporal movement windows"
        ),
        AiCapabilitySpec(
            capabilityId = "inventory.cap.analyze_risk",
            moduleId = moduleId,
            type = AiCapabilityType.ANALYZE,
            riskLevel = AiRiskLevel.R1_ADVISORY,
            dataScope = AiDataScope.INVENTORY_CATALOG,
            description = "Analyze critical/low stock risk, supplier pricing, coverage days, and data quality anomalies"
        ),
        AiCapabilitySpec(
            capabilityId = "inventory.cap.mutate_stock_approved",
            moduleId = moduleId,
            type = AiCapabilityType.WRITE,
            riskLevel = AiRiskLevel.R3_OPERATIONAL_MUTATION,
            dataScope = AiDataScope.INVENTORY_CATALOG,
            description = "Prepare and execute user-approved stock in/out/adjustment/transfer and product drafts via Use Cases"
        ),
        AiCapabilitySpec(
            capabilityId = "inventory.cap.correct_data_approved",
            moduleId = moduleId,
            type = AiCapabilityType.CORRECT,
            riskLevel = AiRiskLevel.R2_LOW_IMPACT_WRITE,
            dataScope = AiDataScope.INVENTORY_CATALOG,
            description = "Detect inventory anomalies and prepare validated threshold/record correction drafts"
        )
    )

    override fun tools(): List<AiToolSpec> = listOf(
        AiToolSpec(
            toolId = "tool.inventory.get_summary",
            moduleId = moduleId,
            toolName = TOOL_GET_SUMMARY,
            riskLevel = AiRiskLevel.R0_READ,
            dataScope = AiDataScope.INVENTORY_CATALOG,
            requiresApproval = false,
            description = "Returns live inventory KPI summary and valuation status"
        ),
        AiToolSpec(
            toolId = "tool.inventory.search_products",
            moduleId = moduleId,
            toolName = TOOL_SEARCH_PRODUCTS,
            riskLevel = AiRiskLevel.R0_READ,
            dataScope = AiDataScope.INVENTORY_CATALOG,
            requiresApproval = false,
            description = "Searches products by Turkish name, SKU, barcode, category, or numeric threshold"
        ),
        AiToolSpec(
            toolId = "tool.inventory.get_product_details",
            moduleId = moduleId,
            toolName = TOOL_GET_PRODUCT_DETAILS,
            riskLevel = AiRiskLevel.R0_READ,
            dataScope = AiDataScope.INVENTORY_CATALOG,
            requiresApproval = false,
            requiredParams = setOf("partId"),
            description = "Returns complete authoritative product detail snapshot including balances, locations, suppliers, and deterministic insight"
        ),
        AiToolSpec(
            toolId = "tool.inventory.get_critical_stock",
            moduleId = moduleId,
            toolName = TOOL_GET_CRITICAL_OR_LOW_STOCK,
            riskLevel = AiRiskLevel.R0_READ,
            dataScope = AiDataScope.INVENTORY_CATALOG,
            requiresApproval = false,
            description = "Lists out-of-stock, critical, and low stock products sorted by urgency"
        ),
        AiToolSpec(
            toolId = "tool.inventory.get_recent_movements",
            moduleId = moduleId,
            toolName = TOOL_GET_RECENT_MOVEMENTS,
            riskLevel = AiRiskLevel.R0_READ,
            dataScope = AiDataScope.STOCK_MOVEMENTS,
            requiresApproval = false,
            description = "Returns immutable stock movement records optionally filtered by product or time window"
        ),
        AiToolSpec(
            toolId = "tool.inventory.analyze_stock_risk",
            moduleId = moduleId,
            toolName = TOOL_ANALYZE_STOCK_RISK,
            riskLevel = AiRiskLevel.R1_ADVISORY,
            dataScope = AiDataScope.INVENTORY_CATALOG,
            requiresApproval = false,
            description = "Computes deterministic stock risk breakdown and recommended replenishment quantities"
        ),
        AiToolSpec(
            toolId = "tool.inventory.detect_data_issues",
            moduleId = moduleId,
            toolName = TOOL_DETECT_DATA_ISSUES,
            riskLevel = AiRiskLevel.R1_ADVISORY,
            dataScope = AiDataScope.INVENTORY_CATALOG,
            requiresApproval = false,
            description = "Detects missing barcodes, unpriced items, missing supplier links, and threshold mismatches"
        ),
        AiToolSpec(
            toolId = "tool.inventory.low_stock_suppliers",
            moduleId = moduleId,
            toolName = TOOL_GET_LOW_STOCK_SUPPLIERS,
            riskLevel = AiRiskLevel.R1_ADVISORY,
            dataScope = AiDataScope.SUPPLIER_RELATIONS,
            requiresApproval = false,
            description = "Resolves supplier links, lead times, and last purchase prices for low/critical products with explicit missing-data disclosure"
        ),
        // Approval-gated write actions
        AiToolSpec(
            toolId = "action.inventory.stock_in",
            moduleId = moduleId,
            toolName = ACTION_STOCK_IN,
            riskLevel = AiRiskLevel.R2_LOW_IMPACT_WRITE,
            dataScope = AiDataScope.INVENTORY_CATALOG,
            requiresApproval = true,
            requiredParams = setOf("partId", "quantityMilli"),
            description = "Prepares a stock-in draft executed via ExecuteStockInUseCase upon approval"
        ),
        AiToolSpec(
            toolId = "action.inventory.stock_out",
            moduleId = moduleId,
            toolName = ACTION_STOCK_OUT,
            riskLevel = AiRiskLevel.R3_OPERATIONAL_MUTATION,
            dataScope = AiDataScope.INVENTORY_CATALOG,
            requiresApproval = true,
            requiredParams = setOf("partId", "quantityMilli"),
            description = "Prepares a stock-out draft executed via ExecuteStockOutUseCase upon approval"
        ),
        AiToolSpec(
            toolId = "action.inventory.stock_adjustment",
            moduleId = moduleId,
            toolName = ACTION_STOCK_ADJUSTMENT,
            riskLevel = AiRiskLevel.R3_OPERATIONAL_MUTATION,
            dataScope = AiDataScope.INVENTORY_CATALOG,
            requiresApproval = true,
            requiredParams = setOf("partId", "countedPhysicalMilli"),
            description = "Prepares a physical stock count adjustment draft executed via ExecuteStockAdjustmentUseCase upon approval"
        ),
        AiToolSpec(
            toolId = "action.inventory.stock_transfer",
            moduleId = moduleId,
            toolName = ACTION_STOCK_TRANSFER,
            riskLevel = AiRiskLevel.R2_LOW_IMPACT_WRITE,
            dataScope = AiDataScope.INVENTORY_CATALOG,
            requiresApproval = true,
            requiredParams = setOf("partId", "quantityMilli", "destinationLocationId"),
            description = "Prepares a warehouse location transfer draft executed via ExecuteStockTransferUseCase upon approval"
        ),
        AiToolSpec(
            toolId = "action.inventory.create_product",
            moduleId = moduleId,
            toolName = ACTION_CREATE_PRODUCT,
            riskLevel = AiRiskLevel.R2_LOW_IMPACT_WRITE,
            dataScope = AiDataScope.INVENTORY_CATALOG,
            requiresApproval = true,
            requiredParams = setOf("name", "sku"),
            description = "Prepares a new product creation draft executed via CreateProductWithOpeningStockUseCase upon approval"
        ),
        AiToolSpec(
            toolId = "action.inventory.update_minimum_stock",
            moduleId = moduleId,
            toolName = ACTION_UPDATE_MINIMUM_STOCK,
            riskLevel = AiRiskLevel.R2_LOW_IMPACT_WRITE,
            dataScope = AiDataScope.INVENTORY_CATALOG,
            requiresApproval = true,
            requiredParams = setOf("partId", "newMinimumStockMilli"),
            description = "Prepares a validated minimum-stock threshold correction draft executed via UpdateMinimumStockUseCase upon approval"
        )
    )

    override suspend fun provideLiveContext(request: AiContextRequest): AppResult<AiContextResult> {
        val overview = queryContract.observeOverview(InventoryFilter()).first()
        val kpis = overview.kpis
        val focusId = request.focusEntityId ?: request.screenContext.selectedEntityId
        if (!focusId.isNullOrBlank()) {
            val detail = queryContract.observeProductDetail(focusId).first()
            if (detail != null) {
                val p = detail.summary
                return AppResult.Success(
                    AiContextResult(
                        moduleId = moduleId,
                        summaryTr = "Seçili ürün: ${p.name} (${p.sku}) • Kullanılabilir: ${FixedQuantity.formatTurkish(p.availableMilli)} ${p.unitSymbol} • Durum: ${statusLabelTr(p.status)}",
                        metrics = mapOf(
                            "partId" to p.partId,
                            "sku" to p.sku,
                            "available" to "${FixedQuantity.formatTurkish(p.availableMilli)} ${p.unitSymbol}",
                            "physical" to "${FixedQuantity.formatTurkish(p.physicalMilli)} ${p.unitSymbol}",
                            "status" to p.status.code
                        ),
                        highlightedEntityIds = listOf(p.partId)
                    )
                )
            }
        }
        return AppResult.Success(
            AiContextResult(
                moduleId = moduleId,
                summaryTr = "Stok özeti: ${kpis.totalActiveProducts} aktif ürün, ${kpis.criticalStockCount + kpis.outOfStockCount} kritik/tükenen, ${kpis.lowStockCount} düşük stok.",
                metrics = mapOf(
                    "totalActiveProducts" to kpis.totalActiveProducts.toString(),
                    "criticalAndOut" to (kpis.criticalStockCount + kpis.outOfStockCount).toString(),
                    "lowStock" to kpis.lowStockCount.toString(),
                    "totalPhysical" to FixedQuantity.formatTurkish(kpis.totalPhysicalMilli)
                ),
                highlightedEntityIds = overview.products.take(5).map { it.partId }
            )
        )
    }

    override suspend fun executeReadTool(request: AiToolRequest): AppResult<AiToolResult> {
        val overview = queryContract.observeOverview(InventoryFilter()).first()
        return when (request.toolName) {
            TOOL_GET_SUMMARY -> handleGetSummary(overview)
            TOOL_SEARCH_PRODUCTS -> handleSearchProducts(overview, request.parameters)
            TOOL_GET_PRODUCT_DETAILS -> handleGetProductDetails(request.parameters["partId"].orEmpty())
            TOOL_GET_CRITICAL_OR_LOW_STOCK -> handleCriticalOrLowStock(overview, request.parameters)
            TOOL_GET_RECENT_MOVEMENTS -> handleRecentMovements(overview, request.parameters)
            TOOL_ANALYZE_STOCK_RISK -> handleAnalyzeStockRisk(overview, request.parameters)
            TOOL_DETECT_DATA_ISSUES -> handleDetectDataIssues(overview)
            TOOL_GET_LOW_STOCK_SUPPLIERS -> handleLowStockSuppliers(overview)
            else -> AppResult.Failure(
                AppError(
                    code = "UNKNOWN_INVENTORY_TOOL",
                    component = "InventoryAiModuleProvider",
                    technicalMessage = "Bilinmeyen stok okuma aracı: ${request.toolName}"
                )
            )
        }
    }

    private fun handleGetSummary(overview: InventoryOverviewSnapshot): AppResult<AiToolResult> {
        val k = overview.kpis
        val valuationText = if (k.valuation.hasMixedCurrencies) {
            "Karma para birimi (${k.valuation.unpricedProductCount} fiyatsız ürün)"
        } else {
            MinorMoneyFormatter.format(k.valuation.totalMinorUnits, k.valuation.currencyCode)
        }
        val summaryTr = buildString {
            append("Toplam ${k.totalActiveProducts} aktif ürün bulunuyor. ")
            append("Kullanılabilir stok toplamı ${FixedQuantity.formatTurkish(k.totalAvailableMilli)} birim, ")
            append("${k.outOfStockCount} tükenen, ${k.criticalStockCount} kritik, ${k.lowStockCount} düşük stoklu ürün mevcut. ")
            append("Stok değeri: $valuationText.")
        }
        return AppResult.Success(
            AiToolResult(
                toolName = TOOL_GET_SUMMARY,
                moduleId = moduleId,
                summaryTr = summaryTr,
                structuredData = mapOf(
                    "totalActiveProducts" to k.totalActiveProducts,
                    "totalPhysicalMilli" to k.totalPhysicalMilli,
                    "totalAvailableMilli" to k.totalAvailableMilli,
                    "outOfStockCount" to k.outOfStockCount,
                    "criticalStockCount" to k.criticalStockCount,
                    "lowStockCount" to k.lowStockCount,
                    "healthyCount" to k.healthyCount,
                    "valuationDisplay" to valuationText,
                    "products" to overview.products
                ),
                evidenceSources = listOf("zaiko_foundation.db:part", "zaiko_foundation.db:stock_balance"),
                dataTimestampMs = k.computedAtMs
            )
        )
    }

    private fun handleSearchProducts(
        overview: InventoryOverviewSnapshot,
        params: Map<String, String>
    ): AppResult<AiToolResult> {
        val rawQuery = params["query"].orEmpty().trim()
        val maxThresholdMilli = params["maxAvailableMilli"]?.toLongOrNull()
        val minThresholdMilli = params["minAvailableMilli"]?.toLongOrNull()
        val limit = params["limit"]?.toIntOrNull()?.coerceIn(1, 30) ?: 15

        val foldedQuery = TurkishTextNormalizer.foldTurkish(rawQuery)
        val filtered = overview.products.filter { p ->
            val matchesQuery = if (foldedQuery.isBlank()) {
                true
            } else {
                val hay = TurkishTextNormalizer.foldTurkish(
                    listOfNotNull(p.name, p.sku, p.primaryBarcode, p.categoryName, p.manufacturer, p.primaryLocationName).joinToString(" ")
                )
                foldedQuery.split(Regex("\\s+")).filter { it.length >= 2 }.all { token -> hay.contains(token) } ||
                    hay.contains(foldedQuery)
            }
            val matchesMax = maxThresholdMilli == null || p.availableMilli < maxThresholdMilli
            val matchesMin = minThresholdMilli == null || p.availableMilli > minThresholdMilli
            matchesQuery && matchesMax && matchesMin
        }.take(limit)

        val summaryTr = if (filtered.isEmpty()) {
            "Arama kriterlerinize uygun aktif ürün bulunamadı."
        } else {
            "${filtered.size} ürün bulundu: " + filtered.take(3).joinToString(", ") {
                "${it.name} (${FixedQuantity.formatTurkish(it.availableMilli)} ${it.unitSymbol})"
            }
        }
        return AppResult.Success(
            AiToolResult(
                toolName = TOOL_SEARCH_PRODUCTS,
                moduleId = moduleId,
                summaryTr = summaryTr,
                structuredData = mapOf(
                    "products" to filtered,
                    "count" to filtered.size
                ),
                evidenceSources = listOf("zaiko_foundation.db:part", "zaiko_foundation.db:stock_balance"),
                dataTimestampMs = overview.kpis.computedAtMs
            )
        )
    }

    private suspend fun handleGetProductDetails(partId: String): AppResult<AiToolResult> {
        val detail = queryContract.observeProductDetail(partId).first()
            ?: return AppResult.Failure(
                AppError(
                    code = "PRODUCT_NOT_FOUND",
                    component = "InventoryAiModuleProvider",
                    technicalMessage = "Ürün bulunamadı: $partId"
                )
            )
        val p = detail.summary
        val safeDescription = PromptInjectionGuard.wrapUntrustedData("part.description", p.description)
        val summaryTr = buildString {
            append("${p.name} (${p.sku}): ")
            append("Kullanılabilir ${FixedQuantity.formatTurkish(p.availableMilli)} ${p.unitSymbol}, ")
            append("Fiziksel ${FixedQuantity.formatTurkish(p.physicalMilli)} ${p.unitSymbol}, ")
            append("Durum: ${statusLabelTr(p.status)}. ")
            if (p.minimumStockMilli > 0L) {
                append("Minimum eşik: ${FixedQuantity.formatTurkish(p.minimumStockMilli)} ${p.unitSymbol}. ")
            }
            append(detail.insight.explanationTr)
        }
        return AppResult.Success(
            AiToolResult(
                toolName = TOOL_GET_PRODUCT_DETAILS,
                moduleId = moduleId,
                summaryTr = summaryTr,
                structuredData = mapOf(
                    "product" to p,
                    "detail" to detail,
                    "products" to listOf(p),
                    "untrustedDescription" to safeDescription
                ),
                evidenceSources = listOf(
                    "zaiko_foundation.db:part:${p.partId}",
                    "zaiko_foundation.db:stock_balance:${p.partId}",
                    "zaiko_foundation.db:stock_movement"
                ),
                dataTimestampMs = detail.insight.computedAtMs
            )
        )
    }

    private fun handleCriticalOrLowStock(
        overview: InventoryOverviewSnapshot,
        params: Map<String, String>
    ): AppResult<AiToolResult> {
        val onlyOut = params["onlyOutOfStock"]?.toBooleanStrictOrNull() == true
        val limit = params["limit"]?.toIntOrNull()?.coerceIn(1, 30) ?: 20
        val matched = overview.products.filter { p ->
            if (onlyOut) {
                p.status == StockStatus.OUT_OF_STOCK
            } else {
                p.status == StockStatus.OUT_OF_STOCK ||
                    p.status == StockStatus.CRITICAL ||
                    p.status == StockStatus.LOW
            }
        }.sortedWith(
            compareBy<ProductStockSummary>(
                { statusUrgencyRank(it.status) },
                { it.availableMilli }
            )
        ).take(limit)

        val summaryTr = if (matched.isEmpty()) {
            if (onlyOut) "Şu anda stoğu tamamen tükenen ürün yok." else "Şu anda kritik veya düşük stok seviyesinde ürün bulunmuyor."
        } else {
            val label = if (onlyOut) "tükenen" else "kritik/düşük stoklu"
            "Toplam ${matched.size} $label ürün tespit edildi."
        }
        return AppResult.Success(
            AiToolResult(
                toolName = TOOL_GET_CRITICAL_OR_LOW_STOCK,
                moduleId = moduleId,
                summaryTr = summaryTr,
                structuredData = mapOf(
                    "products" to matched,
                    "count" to matched.size
                ),
                evidenceSources = listOf("zaiko_foundation.db:stock_balance", "StockStatusEngine"),
                dataTimestampMs = overview.kpis.computedAtMs
            )
        )
    }

    private fun handleRecentMovements(
        overview: InventoryOverviewSnapshot,
        params: Map<String, String>
    ): AppResult<AiToolResult> {
        val partId = params["partId"]
        val startMs = params["startMs"]?.toLongOrNull()
        val endMs = params["endMs"]?.toLongOrNull()
        val limit = params["limit"]?.toIntOrNull()?.coerceIn(1, 50) ?: 20

        val filtered = overview.recentMovements.filter { m ->
            val okPart = partId.isNullOrBlank() || m.partId == partId
            val okStart = startMs == null || m.createdAtMs >= startMs
            val okEnd = endMs == null || m.createdAtMs <= endMs
            okPart && okStart && okEnd
        }.take(limit)

        val summaryTr = if (filtered.isEmpty()) {
            "Belirtilen kriterlerde stok hareketi kaydı bulunamadı."
        } else {
            "${filtered.size} stok hareketi listelendi."
        }
        return AppResult.Success(
            AiToolResult(
                toolName = TOOL_GET_RECENT_MOVEMENTS,
                moduleId = moduleId,
                summaryTr = summaryTr,
                structuredData = mapOf(
                    "movements" to filtered,
                    "count" to filtered.size
                ),
                evidenceSources = listOf("zaiko_foundation.db:stock_movement"),
                dataTimestampMs = System.currentTimeMillis()
            )
        )
    }

    private fun handleAnalyzeStockRisk(
        overview: InventoryOverviewSnapshot,
        params: Map<String, String>
    ): AppResult<AiToolResult> {
        val partId = params["partId"]
        val targets = if (!partId.isNullOrBlank()) {
            overview.products.filter { it.partId == partId }
        } else {
            overview.products.filter {
                it.status == StockStatus.OUT_OF_STOCK ||
                    it.status == StockStatus.CRITICAL ||
                    it.status == StockStatus.LOW
            }.sortedBy { statusUrgencyRank(it.status) }.take(10)
        }

        val alerts = targets.map { p ->
            val neededMilli = (maxOf(p.targetStockMilli, p.minimumStockMilli) - p.availableMilli).coerceAtLeast(0L)
            val severity = when (p.status) {
                StockStatus.OUT_OF_STOCK, StockStatus.CRITICAL -> "CRITICAL"
                StockStatus.LOW -> "WARNING"
                else -> "INFO"
            }
            mapOf(
                "partId" to p.partId,
                "sku" to p.sku,
                "titleTr" to "${p.name} (${statusLabelTr(p.status)})",
                "detailTr" to "Kullanılabilir: ${FixedQuantity.formatTurkish(p.availableMilli)} ${p.unitSymbol} • Minimum: ${FixedQuantity.formatTurkish(p.minimumStockMilli)} ${p.unitSymbol}" +
                    if (neededMilli > 0L) " • Önerilen ikmal: ${FixedQuantity.formatTurkish(neededMilli)} ${p.unitSymbol}" else "",
                "severity" to severity,
                "patternKey" to "stock_risk:${p.status.code}",
                "suggestedOrderMilli" to neededMilli.toString()
            )
        }
        val summaryTr = if (alerts.isEmpty()) {
            "Tüm incelenen ürünlerde stok riski normal düzeyde."
        } else {
            "${alerts.size} ürün için deterministik stok risk analizi tamamlandı."
        }
        return AppResult.Success(
            AiToolResult(
                toolName = TOOL_ANALYZE_STOCK_RISK,
                moduleId = moduleId,
                summaryTr = summaryTr,
                structuredData = mapOf(
                    "alerts" to alerts,
                    "products" to targets
                ),
                evidenceSources = listOf("zaiko_foundation.db:stock_balance", "StockStatusEngine"),
                dataTimestampMs = overview.kpis.computedAtMs
            )
        )
    }

    private fun handleDetectDataIssues(overview: InventoryOverviewSnapshot): AppResult<AiToolResult> {
        val issues = mutableListOf<Map<String, String>>()
        overview.products.forEach { p ->
            if (p.primaryBarcode.isNullOrBlank()) {
                issues.add(
                    mapOf(
                        "partId" to p.partId,
                        "sku" to p.sku,
                        "titleTr" to "Eksik Barkod: ${p.name}",
                        "detailTr" to "${p.sku} kodlu üründe birincil barkod tanımlı değil. Hızlı sayım ve tarama için barkod eklenmesi önerilir.",
                        "severity" to "WARNING",
                        "patternKey" to "data_quality:missing_barcode"
                    )
                )
            }
            if (p.referenceUnitCostMinor == null) {
                issues.add(
                    mapOf(
                        "partId" to p.partId,
                        "sku" to p.sku,
                        "titleTr" to "Eksik Birim Maliyet: ${p.name}",
                        "detailTr" to "${p.sku} ürünü için referans birim maliyet girilmemiş; toplam envanter değerlemesi eksik hesaplanabilir.",
                        "severity" to "WARNING",
                        "patternKey" to "data_quality:missing_unit_cost"
                    )
                )
            }
            if (p.maximumStockMilli > 0L && p.minimumStockMilli > p.maximumStockMilli) {
                issues.add(
                    mapOf(
                        "partId" to p.partId,
                        "sku" to p.sku,
                        "titleTr" to "Eşik Tutarsızlığı: ${p.name}",
                        "detailTr" to "Minimum stok eşiği (${FixedQuantity.formatTurkish(p.minimumStockMilli)}) maksimum stoktan (${FixedQuantity.formatTurkish(p.maximumStockMilli)}) büyük.",
                        "severity" to "CRITICAL",
                        "patternKey" to "data_quality:threshold_inversion"
                    )
                )
            }
        }
        val summaryTr = if (issues.isEmpty()) {
            "Stok kayıtlarında veri tutarsızlığı veya eksik temel alan tespit edilmedi."
        } else {
            "${issues.size} adet veri kalitesi / tutarsızlık bulgusu tespit edildi."
        }
        return AppResult.Success(
            AiToolResult(
                toolName = TOOL_DETECT_DATA_ISSUES,
                moduleId = moduleId,
                summaryTr = summaryTr,
                structuredData = mapOf(
                    "alerts" to issues,
                    "issueCount" to issues.size
                ),
                evidenceSources = listOf("zaiko_foundation.db:part", "zaiko_foundation.db:stock_item"),
                dataTimestampMs = overview.kpis.computedAtMs
            )
        )
    }

    private suspend fun handleLowStockSuppliers(overview: InventoryOverviewSnapshot): AppResult<AiToolResult> {
        val lowProducts = overview.products.filter {
            it.status == StockStatus.OUT_OF_STOCK || it.status == StockStatus.CRITICAL || it.status == StockStatus.LOW
        }.sortedBy { statusUrgencyRank(it.status) }.take(10)

        val rows = mutableListOf<Map<String, String>>()
        var missingSupplierCount = 0
        var missingPriceCount = 0

        for (p in lowProducts) {
            val detail = queryContract.observeProductDetail(p.partId).first()
            val bestSupplier = detail?.suppliers?.firstOrNull { it.isPreferred } ?: detail?.suppliers?.firstOrNull()
            val supplierName = bestSupplier?.companyName ?: p.preferredSupplierName
            val lastPriceMinor = bestSupplier?.lastPurchasePriceMinor ?: p.referenceUnitCostMinor
            val currency = bestSupplier?.currencyCode ?: p.currencyCode
            if (supplierName.isNullOrBlank()) missingSupplierCount++
            if (lastPriceMinor == null) missingPriceCount++

            val neededMilli = (maxOf(p.targetStockMilli, p.minimumStockMilli) - p.availableMilli).coerceAtLeast(0L)
            val priceText = lastPriceMinor?.let { MinorMoneyFormatter.format(it, currency) } ?: "Kayıtlı satın alma fiyatı yok (eksik veri)"
            val supplierText = supplierName ?: "Tedarikçi atanmamış (eksik veri)"
            val leadText = bestSupplier?.let { " • Teslim süresi: ${it.leadTimeDays} gün" } ?: ""

            rows.add(
                mapOf(
                    "partId" to p.partId,
                    "sku" to p.sku,
                    "titleTr" to "${p.name} (${statusLabelTr(p.status)})",
                    "detailTr" to "Tedarikçi: $supplierText • Son Fiyat: $priceText$leadText • Önerilen ikmal: ${FixedQuantity.formatTurkish(neededMilli)} ${p.unitSymbol}",
                    "severity" to if (p.status == StockStatus.CRITICAL || p.status == StockStatus.OUT_OF_STOCK) "CRITICAL" else "WARNING",
                    "patternKey" to "supplier_replenishment:${p.sku}"
                )
            )
        }

        val summaryTr = if (lowProducts.isEmpty()) {
            "Stoku azalan veya kritik düzeyde ürün bulunmuyor."
        } else {
            buildString {
                append("${lowProducts.size} düşük/kritik stoklu ürünün tedarikçi ve son fiyat bilgileri analiz edildi. ")
                if (missingSupplierCount > 0 || missingPriceCount > 0) {
                    append("Eksik veri bildirimi: $missingSupplierCount üründe tedarikçi bağlantısı, $missingPriceCount üründe son fiyat kaydı bulunmuyor.")
                }
            }
        }

        return AppResult.Success(
            AiToolResult(
                toolName = TOOL_GET_LOW_STOCK_SUPPLIERS,
                moduleId = moduleId,
                summaryTr = summaryTr,
                structuredData = mapOf(
                    "alerts" to rows,
                    "products" to lowProducts,
                    "missingSupplierCount" to missingSupplierCount,
                    "missingPriceCount" to missingPriceCount
                ),
                evidenceSources = listOf(
                    "zaiko_foundation.db:stock_balance",
                    "zaiko_foundation.db:supplier",
                    "zaiko_foundation.db:supplier_part"
                ),
                dataTimestampMs = overview.kpis.computedAtMs
            )
        )
    }

    override suspend fun prepareActionDraft(request: AiActionRequest): AppResult<AiActionDraftPreview> {
        val overview = queryContract.observeOverview(InventoryFilter()).first()
        val defaultLocation = overview.locations.firstOrNull()
        val defaultUnit = overview.units.firstOrNull()

        return when (request.actionType) {
            ACTION_STOCK_IN -> {
                val partId = request.targetEntityId ?: request.parameters["partId"].orEmpty()
                val qtyMilli = request.parameters["quantityMilli"]?.toLongOrNull() ?: 0L
                if (partId.isBlank() || qtyMilli <= 0L) {
                    return invalidParamError("Stok girişi için geçerli ürün ve pozitif miktar gerekli.")
                }
                val detail = queryContract.observeProductDetail(partId).first()
                    ?: return invalidParamError("Ürün bulunamadı: $partId")
                val locId = request.parameters["locationId"]
                    ?: detail.locations.firstOrNull()?.locationId
                    ?: defaultLocation?.id
                    ?: return invalidParamError("Geçerli depo lokasyonu bulunamadı.")
                val locName = overview.locations.firstOrNull { it.id == locId }?.name ?: locId
                val p = detail.summary
                val reason = request.parameters["reason"]?.ifBlank { null } ?: "Zaiko AI onaylı stok girişi"
                val newAvailable = p.availableMilli + qtyMilli
                val newPhysical = p.physicalMilli + qtyMilli

                AppResult.Success(
                    AiActionDraftPreview(
                        moduleId = moduleId,
                        actionType = ACTION_STOCK_IN,
                        targetEntityId = p.partId,
                        riskLevel = AiRiskLevel.R2_LOW_IMPACT_WRITE,
                        titleTr = "Stok Girişi Taslağı: ${p.name}",
                        summaryTr = "${p.name} (${p.sku}) ürününe $locName lokasyonunda +${FixedQuantity.formatTurkish(qtyMilli)} ${p.unitSymbol} giriş yapılacak.",
                        beforeState = mapOf(
                            "Ürün" to "${p.name} (${p.sku})",
                            "Lokasyon" to locName,
                            "Mevcut Fiziksel" to "${FixedQuantity.formatTurkish(p.physicalMilli)} ${p.unitSymbol}",
                            "Mevcut Kullanılabilir" to "${FixedQuantity.formatTurkish(p.availableMilli)} ${p.unitSymbol}"
                        ),
                        afterState = mapOf(
                            "İşlem" to "+${FixedQuantity.formatTurkish(qtyMilli)} ${p.unitSymbol} Giriş",
                            "Tahmini Fiziksel" to "${FixedQuantity.formatTurkish(newPhysical)} ${p.unitSymbol}",
                            "Tahmini Kullanılabilir" to "${FixedQuantity.formatTurkish(newAvailable)} ${p.unitSymbol}",
                            "Gerekçe" to reason
                        ),
                        commandPayload = mapOf(
                            "partId" to p.partId,
                            "locationId" to locId,
                            "quantityMilli" to qtyMilli.toString(),
                            "reason" to reason
                        )
                    )
                )
            }

            ACTION_STOCK_OUT -> {
                val partId = request.targetEntityId ?: request.parameters["partId"].orEmpty()
                val qtyMilli = request.parameters["quantityMilli"]?.toLongOrNull() ?: 0L
                if (partId.isBlank() || qtyMilli <= 0L) {
                    return invalidParamError("Stok çıkışı için geçerli ürün ve pozitif miktar gerekli.")
                }
                val detail = queryContract.observeProductDetail(partId).first()
                    ?: return invalidParamError("Ürün bulunamadı: $partId")
                val p = detail.summary
                if (qtyMilli > p.availableMilli) {
                    return invalidParamError("Yetersiz kullanılabilir stok (Mevcut: ${FixedQuantity.formatTurkish(p.availableMilli)} ${p.unitSymbol}).")
                }
                val locId = request.parameters["locationId"]
                    ?: detail.locations.firstOrNull { it.availableMilli >= qtyMilli }?.locationId
                    ?: detail.locations.firstOrNull()?.locationId
                    ?: defaultLocation?.id
                    ?: return invalidParamError("Stok çıkışı için lokasyon bulunamadı.")
                val locName = overview.locations.firstOrNull { it.id == locId }?.name ?: locId
                val reason = request.parameters["reason"]?.ifBlank { null } ?: "Zaiko AI onaylı stok çıkışı"

                AppResult.Success(
                    AiActionDraftPreview(
                        moduleId = moduleId,
                        actionType = ACTION_STOCK_OUT,
                        targetEntityId = p.partId,
                        riskLevel = AiRiskLevel.R3_OPERATIONAL_MUTATION,
                        titleTr = "Stok Çıkışı Taslağı: ${p.name}",
                        summaryTr = "${p.name} (${p.sku}) ürününden $locName lokasyonunda -${FixedQuantity.formatTurkish(qtyMilli)} ${p.unitSymbol} çıkış yapılacak.",
                        beforeState = mapOf(
                            "Ürün" to "${p.name} (${p.sku})",
                            "Lokasyon" to locName,
                            "Mevcut Kullanılabilir" to "${FixedQuantity.formatTurkish(p.availableMilli)} ${p.unitSymbol}"
                        ),
                        afterState = mapOf(
                            "İşlem" to "-${FixedQuantity.formatTurkish(qtyMilli)} ${p.unitSymbol} Çıkış",
                            "Tahmini Kullanılabilir" to "${FixedQuantity.formatTurkish(p.availableMilli - qtyMilli)} ${p.unitSymbol}",
                            "Gerekçe" to reason
                        ),
                        commandPayload = mapOf(
                            "partId" to p.partId,
                            "locationId" to locId,
                            "quantityMilli" to qtyMilli.toString(),
                            "reason" to reason
                        )
                    )
                )
            }

            ACTION_STOCK_ADJUSTMENT -> {
                val partId = request.targetEntityId ?: request.parameters["partId"].orEmpty()
                val countedMilli = request.parameters["countedPhysicalMilli"]?.toLongOrNull()
                if (partId.isBlank() || countedMilli == null || countedMilli < 0L) {
                    return invalidParamError("Stok düzeltme için geçerli ürün ve sayım miktarı gerekli.")
                }
                val detail = queryContract.observeProductDetail(partId).first()
                    ?: return invalidParamError("Ürün bulunamadı: $partId")
                val p = detail.summary
                val locId = request.parameters["locationId"]
                    ?: detail.locations.firstOrNull()?.locationId
                    ?: defaultLocation?.id
                    ?: return invalidParamError("Lokasyon bulunamadı.")
                val locName = overview.locations.firstOrNull { it.id == locId }?.name ?: locId
                val reason = request.parameters["reason"]?.ifBlank { null } ?: "Zaiko AI onaylı sayım düzeltmesi"
                val delta = countedMilli - p.physicalMilli

                AppResult.Success(
                    AiActionDraftPreview(
                        moduleId = moduleId,
                        actionType = ACTION_STOCK_ADJUSTMENT,
                        targetEntityId = p.partId,
                        riskLevel = AiRiskLevel.R3_OPERATIONAL_MUTATION,
                        titleTr = "Stok Düzeltme Taslağı: ${p.name}",
                        summaryTr = "${p.name} fiziksel stoğu ${FixedQuantity.formatTurkish(p.physicalMilli)} -> ${FixedQuantity.formatTurkish(countedMilli)} ${p.unitSymbol} olarak düzeltilecek.",
                        beforeState = mapOf(
                            "Ürün" to "${p.name} (${p.sku})",
                            "Lokasyon" to locName,
                            "Mevcut Fiziksel" to "${FixedQuantity.formatTurkish(p.physicalMilli)} ${p.unitSymbol}"
                        ),
                        afterState = mapOf(
                            "Yeni Sayım" to "${FixedQuantity.formatTurkish(countedMilli)} ${p.unitSymbol}",
                            "Fark" to "${if (delta >= 0) "+" else ""}${FixedQuantity.formatTurkish(delta)} ${p.unitSymbol}",
                            "Gerekçe" to reason
                        ),
                        commandPayload = mapOf(
                            "partId" to p.partId,
                            "locationId" to locId,
                            "countedPhysicalMilli" to countedMilli.toString(),
                            "reason" to reason
                        )
                    )
                )
            }

            ACTION_STOCK_TRANSFER -> {
                val partId = request.targetEntityId ?: request.parameters["partId"].orEmpty()
                val qtyMilli = request.parameters["quantityMilli"]?.toLongOrNull() ?: 0L
                val destId = request.parameters["destinationLocationId"].orEmpty()
                if (partId.isBlank() || qtyMilli <= 0L || destId.isBlank()) {
                    return invalidParamError("Transfer taslağı için ürün, miktar ve hedef lokasyon gerekli.")
                }
                val detail = queryContract.observeProductDetail(partId).first()
                    ?: return invalidParamError("Ürün bulunamadı: $partId")
                val sourceLoc = request.parameters["sourceLocationId"]
                    ?: detail.locations.firstOrNull { it.locationId != destId && it.availableMilli >= qtyMilli }?.locationId
                    ?: detail.locations.firstOrNull { it.locationId != destId }?.locationId
                    ?: return invalidParamError("Kaynak lokasyon belirlenemedi.")
                val srcName = overview.locations.firstOrNull { it.id == sourceLoc }?.name ?: sourceLoc
                val dstName = overview.locations.firstOrNull { it.id == destId }?.name ?: destId
                val p = detail.summary
                val reason = request.parameters["reason"]?.ifBlank { null } ?: "Zaiko AI onaylı depo transferi"

                AppResult.Success(
                    AiActionDraftPreview(
                        moduleId = moduleId,
                        actionType = ACTION_STOCK_TRANSFER,
                        targetEntityId = p.partId,
                        riskLevel = AiRiskLevel.R2_LOW_IMPACT_WRITE,
                        titleTr = "Transfer Taslağı: ${p.name}",
                        summaryTr = "${p.name} ürününden ${FixedQuantity.formatTurkish(qtyMilli)} ${p.unitSymbol}, $srcName -> $dstName lokasyonuna aktarılacak.",
                        beforeState = mapOf(
                            "Kaynak Lokasyon" to srcName,
                            "Toplam Kullanılabilir" to "${FixedQuantity.formatTurkish(p.availableMilli)} ${p.unitSymbol}"
                        ),
                        afterState = mapOf(
                            "Hedef Lokasyon" to dstName,
                            "Transfer Miktarı" to "${FixedQuantity.formatTurkish(qtyMilli)} ${p.unitSymbol}",
                            "Gerekçe" to reason
                        ),
                        commandPayload = mapOf(
                            "partId" to p.partId,
                            "sourceLocationId" to sourceLoc,
                            "destinationLocationId" to destId,
                            "quantityMilli" to qtyMilli.toString(),
                            "reason" to reason
                        )
                    )
                )
            }

            ACTION_CREATE_PRODUCT -> {
                val name = request.parameters["name"].orEmpty().trim()
                val sku = request.parameters["sku"].orEmpty().trim().uppercase()
                val openingMilli = request.parameters["openingQuantityMilli"]?.toLongOrNull() ?: 0L
                val minMilli = request.parameters["minimumStockMilli"]?.toLongOrNull() ?: 0L
                val unitId = request.parameters["unitId"] ?: defaultUnit?.id
                    ?: return invalidParamError("Varsayılan ölçü birimi bulunamadı.")
                val locId = request.parameters["openingLocationId"] ?: defaultLocation?.id
                if (name.isBlank() || sku.isBlank()) {
                    return invalidParamError("Yeni ürün taslağı için ürün adı ve SKU kodu gerekli.")
                }

                AppResult.Success(
                    AiActionDraftPreview(
                        moduleId = moduleId,
                        actionType = ACTION_CREATE_PRODUCT,
                        targetEntityId = null,
                        riskLevel = AiRiskLevel.R2_LOW_IMPACT_WRITE,
                        titleTr = "Yeni Ürün Taslağı: $name",
                        summaryTr = "$name ($sku) ürünü açılış stoğu ${FixedQuantity.formatTurkish(openingMilli)} ile oluşturulacak.",
                        beforeState = mapOf("Durum" to "Katalogda kayıt yok"),
                        afterState = mapOf(
                            "Ürün Adı" to name,
                            "SKU" to sku,
                            "Açılış Stoğu" to FixedQuantity.formatTurkish(openingMilli),
                            "Minimum Stok" to FixedQuantity.formatTurkish(minMilli)
                        ),
                        commandPayload = mapOf(
                            "name" to name,
                            "sku" to sku,
                            "unitId" to unitId,
                            "openingQuantityMilli" to openingMilli.toString(),
                            "minimumStockMilli" to minMilli.toString(),
                            "openingLocationId" to (locId ?: "")
                        )
                    )
                )
            }

            ACTION_UPDATE_MINIMUM_STOCK -> {
                val partId = request.targetEntityId ?: request.parameters["partId"].orEmpty()
                val newMinMilli = request.parameters["newMinimumStockMilli"]?.toLongOrNull()
                if (partId.isBlank() || newMinMilli == null || newMinMilli < 0L) {
                    return invalidParamError("Minimum stok düzeltme taslağı için seçili ürün ve geçerli yeni eşik değeri gerekli.")
                }
                val detail = queryContract.observeProductDetail(partId).first()
                    ?: return invalidParamError("Ürün bulunamadı: $partId")
                val p = detail.summary
                val reason = request.parameters["reason"]?.ifBlank { null } ?: "Zaiko AI onaylı minimum stok düzeltmesi"
                AppResult.Success(
                    AiActionDraftPreview(
                        moduleId = moduleId,
                        actionType = ACTION_UPDATE_MINIMUM_STOCK,
                        targetEntityId = p.partId,
                        riskLevel = AiRiskLevel.R2_LOW_IMPACT_WRITE,
                        titleTr = "Minimum Stok Düzeltme Taslağı: ${p.name}",
                        summaryTr = "${p.name} (${p.sku}) minimum stok değeri ${FixedQuantity.formatTurkish(p.minimumStockMilli)} -> ${FixedQuantity.formatTurkish(newMinMilli)} ${p.unitSymbol} olarak düzeltilecek.",
                        beforeState = mapOf(
                            "Ürün" to "${p.name} (${p.sku})",
                            "Mevcut Minimum Stok" to "${FixedQuantity.formatTurkish(p.minimumStockMilli)} ${p.unitSymbol}",
                            "Kullanılabilir Stok" to "${FixedQuantity.formatTurkish(p.availableMilli)} ${p.unitSymbol}"
                        ),
                        afterState = mapOf(
                            "Yeni Minimum Stok" to "${FixedQuantity.formatTurkish(newMinMilli)} ${p.unitSymbol}",
                            "Gerekçe" to reason
                        ),
                        commandPayload = mapOf(
                            "partId" to p.partId,
                            "newMinimumStockMilli" to newMinMilli.toString(),
                            "reason" to reason
                        )
                    )
                )
            }

            else -> invalidParamError("Desteklenmeyen stok işlem tipi: ${request.actionType}")
        }
    }

    override suspend fun executeApprovedDraft(
        draftId: String,
        actionType: String,
        commandPayload: Map<String, String>
    ): AppResult<AiActionExecutionOutcome> {
        return when (actionType) {
            ACTION_STOCK_IN -> {
                val partId = commandPayload["partId"].orEmpty()
                val locId = commandPayload["locationId"].orEmpty()
                val qtyMilli = commandPayload["quantityMilli"]?.toLongOrNull() ?: 0L
                val reason = commandPayload["reason"] ?: "Zaiko AI onaylı stok girişi"
                when (
                    val res = stockInUseCase(
                        StockInCommand(
                            partId = partId,
                            locationId = locId,
                            quantityMilli = qtyMilli,
                            reason = reason,
                            idempotencyKey = "ai-$draftId"
                        )
                    )
                ) {
                    is AppResult.Success -> {
                        val updated = queryContract.observeProductDetail(partId).first()?.summary
                        AppResult.Success(
                            AiActionExecutionOutcome(
                                draftId = draftId,
                                moduleId = moduleId,
                                actionType = actionType,
                                targetEntityId = partId,
                                receiptId = res.value.movementId,
                                summaryTr = "Stok girişi onaylanarak uygulandı (+${FixedQuantity.formatTurkish(qtyMilli)} ${updated?.unitSymbol ?: "adet"}).",
                                verifiedPostState = mapOf(
                                    "Hareket No" to res.value.movementId,
                                    "Doğrulanan Fiziksel" to FixedQuantity.formatTurkish(updated?.physicalMilli ?: res.value.resultingPhysicalMilli),
                                    "Doğrulanan Kullanılabilir" to FixedQuantity.formatTurkish(updated?.availableMilli ?: res.value.resultingAvailableMilli)
                                )
                            )
                        )
                    }
                    is AppResult.Failure -> res
                }
            }

            ACTION_STOCK_OUT -> {
                val partId = commandPayload["partId"].orEmpty()
                val locId = commandPayload["locationId"].orEmpty()
                val qtyMilli = commandPayload["quantityMilli"]?.toLongOrNull() ?: 0L
                val reason = commandPayload["reason"] ?: "Zaiko AI onaylı stok çıkışı"
                when (
                    val res = stockOutUseCase(
                        StockOutCommand(
                            partId = partId,
                            locationId = locId,
                            quantityMilli = qtyMilli,
                            reason = reason,
                            idempotencyKey = "ai-$draftId"
                        )
                    )
                ) {
                    is AppResult.Success -> {
                        val updated = queryContract.observeProductDetail(partId).first()?.summary
                        AppResult.Success(
                            AiActionExecutionOutcome(
                                draftId = draftId,
                                moduleId = moduleId,
                                actionType = actionType,
                                targetEntityId = partId,
                                receiptId = res.value.movementId,
                                summaryTr = "Stok çıkışı onaylanarak uygulandı (-${FixedQuantity.formatTurkish(qtyMilli)} ${updated?.unitSymbol ?: "adet"}).",
                                verifiedPostState = mapOf(
                                    "Hareket No" to res.value.movementId,
                                    "Doğrulanan Kullanılabilir" to FixedQuantity.formatTurkish(updated?.availableMilli ?: res.value.resultingAvailableMilli)
                                )
                            )
                        )
                    }
                    is AppResult.Failure -> res
                }
            }

            ACTION_STOCK_ADJUSTMENT -> {
                val partId = commandPayload["partId"].orEmpty()
                val locId = commandPayload["locationId"].orEmpty()
                val countedMilli = commandPayload["countedPhysicalMilli"]?.toLongOrNull() ?: 0L
                val reason = commandPayload["reason"] ?: "Zaiko AI onaylı sayım düzeltmesi"
                when (
                    val res = stockAdjustmentUseCase(
                        StockAdjustmentCommand(
                            partId = partId,
                            locationId = locId,
                            countedPhysicalMilli = countedMilli,
                            reason = reason,
                            idempotencyKey = "ai-$draftId"
                        )
                    )
                ) {
                    is AppResult.Success -> {
                        val updated = queryContract.observeProductDetail(partId).first()?.summary
                        AppResult.Success(
                            AiActionExecutionOutcome(
                                draftId = draftId,
                                moduleId = moduleId,
                                actionType = actionType,
                                targetEntityId = partId,
                                receiptId = res.value.movementId,
                                summaryTr = "Stok düzeltmesi uygulandı (Yeni fiziksel: ${FixedQuantity.formatTurkish(updated?.physicalMilli ?: countedMilli)}).",
                                verifiedPostState = mapOf(
                                    "Hareket No" to res.value.movementId,
                                    "Doğrulanan Fiziksel" to FixedQuantity.formatTurkish(updated?.physicalMilli ?: res.value.resultingPhysicalMilli)
                                )
                            )
                        )
                    }
                    is AppResult.Failure -> res
                }
            }

            ACTION_STOCK_TRANSFER -> {
                val partId = commandPayload["partId"].orEmpty()
                val srcId = commandPayload["sourceLocationId"].orEmpty()
                val dstId = commandPayload["destinationLocationId"].orEmpty()
                val qtyMilli = commandPayload["quantityMilli"]?.toLongOrNull() ?: 0L
                val reason = commandPayload["reason"] ?: "Zaiko AI onaylı transfer"
                when (
                    val res = stockTransferUseCase(
                        StockTransferCommand(
                            partId = partId,
                            sourceLocationId = srcId,
                            destinationLocationId = dstId,
                            quantityMilli = qtyMilli,
                            reason = reason,
                            idempotencyKey = "ai-$draftId"
                        )
                    )
                ) {
                    is AppResult.Success -> AppResult.Success(
                        AiActionExecutionOutcome(
                            draftId = draftId,
                            moduleId = moduleId,
                            actionType = actionType,
                            targetEntityId = partId,
                            receiptId = res.value.movementId,
                            summaryTr = "Lokasyon transferi uygulandı (${FixedQuantity.formatTurkish(qtyMilli)} birim).",
                            verifiedPostState = mapOf("Hareket No" to res.value.movementId)
                        )
                    )
                    is AppResult.Failure -> res
                }
            }

            ACTION_CREATE_PRODUCT -> {
                val name = commandPayload["name"].orEmpty()
                val sku = commandPayload["sku"].orEmpty()
                val unitId = commandPayload["unitId"].orEmpty()
                val openingMilli = commandPayload["openingQuantityMilli"]?.toLongOrNull() ?: 0L
                val minMilli = commandPayload["minimumStockMilli"]?.toLongOrNull() ?: 0L
                val locId = commandPayload["openingLocationId"]?.ifBlank { null }
                when (
                    val res = createProductUseCase(
                        CreateProductCommand(
                            name = name,
                            sku = sku,
                            unitId = unitId,
                            minimumStockMilli = minMilli,
                            openingQuantityMilli = openingMilli,
                            openingLocationId = locId,
                            idempotencyKey = "ai-$draftId"
                        )
                    )
                ) {
                    is AppResult.Success -> AppResult.Success(
                        AiActionExecutionOutcome(
                            draftId = draftId,
                            moduleId = moduleId,
                            actionType = actionType,
                            targetEntityId = res.value.partId,
                            receiptId = res.value.partId,
                            summaryTr = "Yeni ürün kaydedildi: ${res.value.name} (${res.value.sku}).",
                            verifiedPostState = mapOf(
                                "Ürün ID" to res.value.partId,
                                "SKU" to res.value.sku,
                                "Kullanılabilir" to FixedQuantity.formatTurkish(res.value.availableMilli)
                            )
                        )
                    )
                    is AppResult.Failure -> res
                }
            }

            ACTION_UPDATE_MINIMUM_STOCK -> {
                val useCase = updateMinimumStockUseCase
                    ?: return invalidParamError("Minimum stok güncelleme Use Case servisi bağlı değil.")
                val partId = commandPayload["partId"].orEmpty()
                val newMinMilli = commandPayload["newMinimumStockMilli"]?.toLongOrNull()
                    ?: return invalidParamError("Geçerli minimum stok miktarı bulunamadı.")
                val reason = commandPayload["reason"] ?: "Zaiko AI onaylı minimum stok düzeltmesi"
                when (
                    val res = useCase(
                        UpdateMinimumStockCommand(
                            partId = partId,
                            newMinimumStockMilli = newMinMilli,
                            reason = reason,
                            idempotencyKey = "ai-$draftId"
                        )
                    )
                ) {
                    is AppResult.Success -> {
                        val updated = queryContract.observeProductDetail(partId).first()?.summary
                        AppResult.Success(
                            AiActionExecutionOutcome(
                                draftId = draftId,
                                moduleId = moduleId,
                                actionType = actionType,
                                targetEntityId = partId,
                                receiptId = "min-${res.value.updatedAtMs}",
                                summaryTr = "${res.value.sku} minimum stok eşiği ${FixedQuantity.formatTurkish(res.value.previousMinimumStockMilli)} -> ${FixedQuantity.formatTurkish(res.value.newMinimumStockMilli)} olarak güncellendi.",
                                verifiedPostState = mapOf(
                                    "SKU" to res.value.sku,
                                    "Önceki Minimum" to FixedQuantity.formatTurkish(res.value.previousMinimumStockMilli),
                                    "Doğrulanan Yeni Minimum" to FixedQuantity.formatTurkish(updated?.minimumStockMilli ?: res.value.newMinimumStockMilli)
                                )
                            )
                        )
                    }
                    is AppResult.Failure -> res
                }
            }

            else -> invalidParamError("Bilinmeyen işlem: $actionType")
        }
    }

    override suspend fun exportIndexableRecords(): AppResult<List<AiIndexableEntityRecord>> {
        val overview = queryContract.observeOverview(InventoryFilter()).first()
        val now = System.currentTimeMillis()
        val records = mutableListOf<AiIndexableEntityRecord>()

        overview.products.forEach { p ->
            val relations = mutableListOf<AiIndexableRelation>()
            relations.add(
                AiIndexableRelation(
                    targetNodeId = "${GraphNodeEntity.TYPE_MODULE}:$moduleId",
                    targetNodeType = GraphNodeEntity.TYPE_MODULE,
                    targetEntityId = moduleId,
                    targetLabel = moduleDisplayNameTr,
                    relationType = GraphEdgeEntity.REL_OWNED_BY,
                    provenance = GraphEdgeEntity.PROVENANCE_EXTRACTED,
                    confidence = 1.0,
                    sourceTable = "part",
                    sourceRecordId = p.partId,
                    factSummary = "${p.name} ürünü Stok Yönetimi modülüne aittir."
                )
            )
            if (!p.categoryId.isNullOrBlank() && !p.categoryName.isNullOrBlank()) {
                relations.add(
                    AiIndexableRelation(
                        targetNodeId = "${GraphNodeEntity.TYPE_CATEGORY}:${p.categoryId}",
                        targetNodeType = GraphNodeEntity.TYPE_CATEGORY,
                        targetEntityId = p.categoryId,
                        targetLabel = p.categoryName,
                        relationType = GraphEdgeEntity.REL_BELONGS_TO,
                        provenance = GraphEdgeEntity.PROVENANCE_EXTRACTED,
                        confidence = 1.0,
                        sourceTable = "part",
                        sourceRecordId = p.partId,
                        factSummary = "${p.name} -> ${p.categoryName} kategorisinde."
                    )
                )
            }
            if (!p.primaryLocationName.isNullOrBlank()) {
                val locId = overview.locations.firstOrNull { it.name == p.primaryLocationName }?.id ?: p.primaryLocationName
                relations.add(
                    AiIndexableRelation(
                        targetNodeId = "${GraphNodeEntity.TYPE_LOCATION}:$locId",
                        targetNodeType = GraphNodeEntity.TYPE_LOCATION,
                        targetEntityId = locId,
                        targetLabel = p.primaryLocationName,
                        relationType = GraphEdgeEntity.REL_STORED_AT,
                        provenance = GraphEdgeEntity.PROVENANCE_EXTRACTED,
                        confidence = 1.0,
                        sourceTable = "stock_balance",
                        sourceRecordId = p.partId,
                        factSummary = "${p.name} ana olarak ${p.primaryLocationName} lokasyonunda tutulur."
                    )
                )
            }
            if (!p.preferredSupplierId.isNullOrBlank() && !p.preferredSupplierName.isNullOrBlank()) {
                relations.add(
                    AiIndexableRelation(
                        targetNodeId = "${GraphNodeEntity.TYPE_SUPPLIER}:${p.preferredSupplierId}",
                        targetNodeType = GraphNodeEntity.TYPE_SUPPLIER,
                        targetEntityId = p.preferredSupplierId,
                        targetLabel = p.preferredSupplierName,
                        relationType = GraphEdgeEntity.REL_SUPPLIED_BY,
                        provenance = GraphEdgeEntity.PROVENANCE_EXTRACTED,
                        confidence = 1.0,
                        sourceTable = "supplier_part",
                        sourceRecordId = "${p.partId}:${p.preferredSupplierId}",
                        factSummary = "${p.name} tercihli tedarikçisi: ${p.preferredSupplierName}."
                    )
                )
            }

            val bodyText = buildString {
                append("SKU: ${p.sku}. ")
                p.categoryName?.let { append("Kategori: $it. ") }
                p.primaryLocationName?.let { append("Lokasyon: $it. ") }
                p.preferredSupplierName?.let { append("Tedarikçi: $it. ") }
                if (p.manufacturer.isNotBlank()) append("Üretici: ${p.manufacturer}. ")
                p.primaryBarcode?.let { append("Barkod: $it. ") }
                append("Kullanılabilir: ${FixedQuantity.formatTurkish(p.availableMilli)} ${p.unitSymbol}. ")
                append("Durum: ${statusLabelTr(p.status)}.")
                if (p.description.isNotBlank()) append(" ${p.description}")
            }

            records.add(
                AiIndexableEntityRecord(
                    moduleId = moduleId,
                    entityType = GraphNodeEntity.TYPE_PRODUCT,
                    entityId = p.partId,
                    title = "${p.name} (${p.sku})",
                    bodyText = bodyText,
                    metadata = mapOf(
                        "sku" to p.sku,
                        "name" to p.name,
                        "availableMilli" to p.availableMilli.toString(),
                        "physicalMilli" to p.physicalMilli.toString(),
                        "status" to p.status.code,
                        "unitSymbol" to p.unitSymbol
                    ),
                    sourceVersion = p.lastMovementAtMs.coerceAtLeast(1L),
                    sourceTimestampMs = p.lastMovementAtMs.takeIf { it > 0L } ?: now,
                    relations = relations
                )
            )
        }
        return AppResult.Success(records)
    }

    private fun invalidParamError(message: String): AppResult.Failure = AppResult.Failure(
        AppError(
            code = "INVALID_ACTION_PARAMETERS",
            component = "InventoryAiModuleProvider",
            technicalMessage = message
        )
    )

    companion object {
        const val TOOL_GET_SUMMARY = "inventory.get_summary"
        const val TOOL_SEARCH_PRODUCTS = "inventory.search_products"
        const val TOOL_GET_PRODUCT_DETAILS = "inventory.get_product_details"
        const val TOOL_GET_CRITICAL_OR_LOW_STOCK = "inventory.get_critical_or_low_stock"
        const val TOOL_GET_RECENT_MOVEMENTS = "inventory.get_recent_movements"
        const val TOOL_ANALYZE_STOCK_RISK = "inventory.analyze_stock_risk"
        const val TOOL_DETECT_DATA_ISSUES = "inventory.detect_data_issues"
        const val TOOL_GET_LOW_STOCK_SUPPLIERS = "inventory.low_stock_suppliers"

        const val ACTION_STOCK_IN = "inventory.stock_in"
        const val ACTION_STOCK_OUT = "inventory.stock_out"
        const val ACTION_STOCK_ADJUSTMENT = "inventory.stock_adjustment"
        const val ACTION_STOCK_TRANSFER = "inventory.stock_transfer"
        const val ACTION_CREATE_PRODUCT = "inventory.create_product"
        const val ACTION_UPDATE_MINIMUM_STOCK = "inventory.update_minimum_stock"

        fun statusLabelTr(status: StockStatus): String = when (status) {
            StockStatus.HEALTHY -> "Sağlıklı"
            StockStatus.LOW -> "Düşük Stok"
            StockStatus.CRITICAL -> "Kritik Stok"
            StockStatus.OUT_OF_STOCK -> "Tükendi"
            StockStatus.EXCESS -> "Stok Fazlası"
            StockStatus.INCOMING -> "Yolda"
        }

        private fun statusUrgencyRank(status: StockStatus): Int = when (status) {
            StockStatus.OUT_OF_STOCK -> 0
            StockStatus.CRITICAL -> 1
            StockStatus.LOW -> 2
            StockStatus.INCOMING -> 3
            StockStatus.HEALTHY -> 4
            StockStatus.EXCESS -> 5
        }
    }
}
