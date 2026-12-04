package com.example.features.inventory.api

import com.example.core.common.AppResult
import com.example.core.services.ZaikoPermission
import kotlinx.coroutines.flow.Flow

/**
 * Centralized Stock Health States evaluated strictly on AVAILABLE quantity (on_hand - reserved),
 * never merely on physical balance (Blueprint Section 8.5).
 */
enum class StockStatus(val code: String) {
    HEALTHY("HEALTHY"),
    LOW("LOW"),
    CRITICAL("CRITICAL"),
    OUT_OF_STOCK("OUT_OF_STOCK"),
    EXCESS("EXCESS"),
    INCOMING("INCOMING")
}

enum class InventorySortOrder(val code: String) {
    NAME_ASC("NAME_ASC"),
    SKU_ASC("SKU_ASC"),
    AVAILABLE_ASC("AVAILABLE_ASC"),
    AVAILABLE_DESC("AVAILABLE_DESC"),
    TOTAL_DESC("TOTAL_DESC"),
    VALUE_DESC("VALUE_DESC"),
    RECENT_MOVEMENT("RECENT_MOVEMENT")
}

/**
 * Typed, structured Inventory Filter passed from presentation to the Query/Repository layer.
 * Saved views store this structured filter rather than raw SQL strings.
 */
data class InventoryFilter(
    val searchQuery: String = "",
    val statuses: Set<StockStatus> = emptySet(),
    val categoryIds: Set<String> = emptySet(),
    val supplierIds: Set<String> = emptySet(),
    val locationIds: Set<String> = emptySet(),
    val onlyBelowMinimum: Boolean = false,
    val onlyOutOfStock: Boolean = false,
    val onlyWithoutSupplier: Boolean = false,
    val onlyMissingBarcode: Boolean = false,
    val includeArchived: Boolean = false,
    val sortOrder: InventorySortOrder = InventorySortOrder.NAME_ASC
) {
    val activeFilterCount: Int
        get() = statuses.size +
            categoryIds.size +
            supplierIds.size +
            locationIds.size +
            (if (onlyBelowMinimum) 1 else 0) +
            (if (onlyOutOfStock) 1 else 0) +
            (if (onlyWithoutSupplier) 1 else 0) +
            (if (onlyMissingBarcode) 1 else 0) +
            (if (includeArchived) 1 else 0)
}

data class CategoryOption(
    val id: String,
    val parentCategoryId: String?,
    val code: String,
    val name: String
)

data class UnitOption(
    val id: String,
    val code: String,
    val nameTr: String,
    val symbol: String,
    val allowsDecimal: Boolean
)

data class LocationOption(
    val id: String,
    val parentLocationId: String?,
    val locationCode: String,
    val name: String
)

data class SupplierOption(
    val id: String,
    val supplierCode: String,
    val companyName: String,
    val defaultCurrency: String,
    val leadTimeDays: Int
)

data class ProductStockSummary(
    val partId: String,
    val sku: String,
    val name: String,
    val description: String,
    val categoryId: String?,
    val categoryName: String?,
    val unitId: String,
    val unitNameTr: String,
    val unitSymbol: String,
    val primaryBarcode: String?,
    val manufacturer: String,
    val physicalMilli: Long,
    val reservedMilli: Long,
    val availableMilli: Long,
    val incomingMilli: Long,
    val minimumStockMilli: Long,
    val reorderPointMilli: Long,
    val targetStockMilli: Long,
    val maximumStockMilli: Long,
    val referenceUnitCostMinor: Long?,
    val currencyCode: String,
    val totalValueMinor: Long?,
    val status: StockStatus,
    val primaryLocationName: String?,
    val preferredSupplierName: String?,
    val preferredSupplierId: String?,
    val lastMovementAtMs: Long,
    val isArchived: Boolean
)

data class StockValuationSummary(
    val totalMinorUnits: Long,
    val currencyCode: String,
    val hasIncompleteValuation: Boolean,
    val hasMixedCurrencies: Boolean,
    val unpricedProductCount: Int
)

/**
 * Live Inventory KPI Summary calculated exclusively from authoritative Room records.
 */
data class InventoryKpiSummary(
    val totalActiveProducts: Int,
    val totalPhysicalMilli: Long,
    val totalAvailableMilli: Long,
    val totalIncomingMilli: Long,
    val healthyCount: Int,
    val lowStockCount: Int,
    val criticalStockCount: Int,
    val outOfStockCount: Int,
    val excessStockCount: Int,
    val belowMinimumCount: Int,
    val todayIncomingMilli: Long,
    val todayOutgoingMilli: Long,
    val valuation: StockValuationSummary,
    val computedAtMs: Long
)

data class LocationStockBreakdown(
    val locationId: String,
    val locationCode: String,
    val locationName: String,
    val onHandMilli: Long,
    val reservedMilli: Long,
    val availableMilli: Long,
    val incomingMilli: Long,
    val lastMovementAtMs: Long
)

data class ProductSupplierLink(
    val supplierId: String,
    val supplierCode: String,
    val companyName: String,
    val supplierSku: String,
    val minimumOrderQtyMilli: Long,
    val packSizeMilli: Long,
    val leadTimeDays: Int,
    val lastPurchasePriceMinor: Long?,
    val currencyCode: String,
    val isPreferred: Boolean
)

data class ProductAttributeItem(
    val attributeKey: String,
    val labelTr: String,
    val dataType: String,
    val valueText: String,
    val unit: String
)

data class StockMovementRecord(
    val id: String,
    val partId: String,
    val partName: String,
    val partSku: String,
    val unitSymbol: String,
    val movementType: String,
    val quantityMilli: Long,
    val sourceLocationName: String?,
    val destinationLocationName: String?,
    val unitCostMinor: Long?,
    val currencyCode: String,
    val referenceId: String?,
    val reason: String,
    val createdBy: String,
    val createdAtMs: Long
)

data class DeterministicStockInsight(
    val riskLevel: StockStatus,
    val suggestedOrderQtyMilli: Long,
    val averageDailyDemandMilli: Long?,
    val estimatedCoverageDays: Int?,
    val hasSufficientDemandHistory: Boolean,
    val explanationTr: String,
    val computedAtMs: Long
)

data class ProductDetailSnapshot(
    val summary: ProductStockSummary,
    val locations: List<LocationStockBreakdown>,
    val movements: List<StockMovementRecord>,
    val suppliers: List<ProductSupplierLink>,
    val attributes: List<ProductAttributeItem>,
    val insight: DeterministicStockInsight
)

data class LedgerIntegrityReport(
    val isConsistent: Boolean,
    val checkedBalanceCount: Int,
    val discrepancyCount: Int,
    val discrepancies: List<String>,
    val checkedAtMs: Long
)

enum class QuickActionPriority {
    PRIMARY,
    SECONDARY
}

enum class QuickActionAvailability {
    AVAILABLE_NOW,
    STAGED_NEXT_MILESTONE
}

data class QuickActionDefinition(
    val actionId: String,
    val displayNameTr: String,
    val descriptionTr: String,
    val destinationRoute: String,
    val priority: QuickActionPriority,
    val requiredPermission: ZaikoPermission,
    val requiresProductContext: Boolean = false,
    val availability: QuickActionAvailability = QuickActionAvailability.AVAILABLE_NOW,
    val pinned: Boolean = priority == QuickActionPriority.PRIMARY
)

data class InventoryOverviewSnapshot(
    val kpis: InventoryKpiSummary,
    val products: List<ProductStockSummary>,
    val recentMovements: List<StockMovementRecord>,
    val categories: List<CategoryOption>,
    val units: List<UnitOption>,
    val locations: List<LocationOption>,
    val suppliers: List<SupplierOption>
)

/**
 * Public read contract exposed by the Inventory module for Dashboard, Analytics, and Operational AI.
 * Other modules must consume this contract rather than accessing InventoryDao directly.
 */
interface InventoryQueryContract {
    fun observeOverview(filter: InventoryFilter = InventoryFilter()): Flow<InventoryOverviewSnapshot>
    fun observeProductDetail(partId: String): Flow<ProductDetailSnapshot?>
    suspend fun searchProducts(query: String, limit: Int = 30): List<ProductStockSummary>
    suspend fun verifyLedgerIntegrity(): AppResult<LedgerIntegrityReport>
}
