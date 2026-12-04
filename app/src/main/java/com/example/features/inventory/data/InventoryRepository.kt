package com.example.features.inventory.data

import androidx.room.withTransaction
import com.example.core.common.AppError
import com.example.core.common.AppResult
import com.example.core.common.ErrorManager
import com.example.core.common.ErrorSeverity
import com.example.core.contracts.RepositoryContract
import com.example.core.database.InventoryDao
import com.example.core.database.PartAttributeEntity
import com.example.core.database.PartCategoryEntity
import com.example.core.database.PartEntity
import com.example.core.database.QueryMonitor
import com.example.core.database.StockBalanceEntity
import com.example.core.database.StockItemEntity
import com.example.core.database.StockLocationEntity
import com.example.core.database.StockMovementEntity
import com.example.core.database.SupplierEntity
import com.example.core.database.SupplierPartEntity
import com.example.core.database.UnitOfMeasureEntity
import com.example.core.database.ZaikoFoundationDatabase
import com.example.core.events.CoreEvent
import com.example.core.events.EventDispatcher
import com.example.core.graph.ApplicationGraphEngine
import com.example.core.services.NotificationService
import com.example.core.services.NotificationSeverity
import com.example.core.services.SearchDocument
import com.example.core.services.SearchHit
import com.example.core.services.SearchIndexProvider
import com.example.core.services.SearchService
import com.example.core.services.ValidationService
import com.example.core.services.ZaikoNotification
import com.example.features.inventory.api.CategoryOption
import com.example.features.inventory.api.InventoryFilter
import com.example.features.inventory.api.InventoryKpiSummary
import com.example.features.inventory.api.InventoryOverviewSnapshot
import com.example.features.inventory.api.InventoryQueryContract
import com.example.features.inventory.api.InventorySortOrder
import com.example.features.inventory.api.LedgerIntegrityReport
import com.example.features.inventory.api.LocationOption
import com.example.features.inventory.api.LocationStockBreakdown
import com.example.features.inventory.api.ProductAttributeItem
import com.example.features.inventory.api.ProductDetailSnapshot
import com.example.features.inventory.api.ProductStockSummary
import com.example.features.inventory.api.ProductSupplierLink
import com.example.features.inventory.api.StockMovementRecord
import com.example.features.inventory.api.StockStatus
import com.example.features.inventory.api.StockValuationSummary
import com.example.features.inventory.api.SupplierOption
import com.example.features.inventory.api.UnitOption
import com.example.features.inventory.domain.FixedQuantity
import com.example.features.inventory.domain.MinorMoneyFormatter
import com.example.features.inventory.domain.StockStatusEngine
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.withContext
import java.util.Calendar
import java.util.UUID

data class CreateProductCommand(
    val name: String,
    val sku: String,
    val description: String = "",
    val categoryId: String? = null,
    val unitId: String,
    val primaryBarcode: String? = null,
    val manufacturer: String = "",
    val manufacturerCode: String = "",
    val minimumStockMilli: Long = 0L,
    val reorderPointMilli: Long = 0L,
    val targetStockMilli: Long = 0L,
    val maximumStockMilli: Long = 0L,
    val referenceUnitCostMinor: Long? = null,
    val currencyCode: String = "TRY",
    val openingQuantityMilli: Long = 0L,
    val openingLocationId: String? = null,
    val attributes: List<ProductAttributeItem> = emptyList(),
    val idempotencyKey: String = UUID.randomUUID().toString()
)

data class StockInCommand(
    val partId: String,
    val locationId: String,
    val quantityMilli: Long,
    val unitCostMinor: Long? = null,
    val currencyCode: String = "TRY",
    val supplierId: String? = null,
    val referenceId: String? = null,
    val reason: String = "Stok girişi",
    val idempotencyKey: String = UUID.randomUUID().toString()
)

data class StockOutCommand(
    val partId: String,
    val locationId: String,
    val quantityMilli: Long,
    val reason: String,
    val referenceId: String? = null,
    val idempotencyKey: String = UUID.randomUUID().toString()
)

data class StockAdjustmentCommand(
    val partId: String,
    val locationId: String,
    val countedPhysicalMilli: Long,
    val reason: String,
    val idempotencyKey: String = UUID.randomUUID().toString()
)

data class StockTransferCommand(
    val partId: String,
    val sourceLocationId: String,
    val destinationLocationId: String,
    val quantityMilli: Long,
    val reason: String = "Depo lokasyon transferi",
    val idempotencyKey: String = UUID.randomUUID().toString()
)

data class StockOperationReceipt(
    val movementId: String,
    val partId: String,
    val movementType: String,
    val quantityMilli: Long,
    val resultingAvailableMilli: Long,
    val resultingPhysicalMilli: Long,
    val deduplicated: Boolean = false
)

data class UpdateMinimumStockCommand(
    val partId: String,
    val newMinimumStockMilli: Long,
    val reason: String = "Minimum stok eşiği güncellemesi",
    val idempotencyKey: String = UUID.randomUUID().toString()
)

data class UpdateMinimumStockReceipt(
    val partId: String,
    val sku: String,
    val previousMinimumStockMilli: Long,
    val newMinimumStockMilli: Long,
    val updatedAtMs: Long
)

/**
 * Authoritative offline-first Inventory Repository wrapping ZaikoFoundationDatabase.inventoryDao().
 * Enforces ACID Room transactions, immutable StockMovement ledgers, idempotency keys,
 * Turkish-normalized search, and durable EventOutbox publication.
 */
class InventoryRepository(
    private val database: ZaikoFoundationDatabase,
    private val queryMonitor: QueryMonitor,
    private val validationService: ValidationService,
    private val searchService: SearchService,
    private val notificationService: NotificationService,
    private val eventDispatcher: EventDispatcher,
    private val errorManager: ErrorManager,
    private val appGraphEngine: ApplicationGraphEngine? = null
) : InventoryQueryContract, RepositoryContract {

    override val repositoryId: String = "inventory_repository"
    private val dao: InventoryDao = database.inventoryDao()

    /**
     * Seeds ONLY structural reference metadata (units of measure, base categories, default warehouse locations).
     * Never creates fabricated sample products or stock quantities.
     */
    suspend fun ensureReferenceData(): AppResult<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            database.withTransaction {
                val now = System.currentTimeMillis()
                if (dao.countUnits() == 0) {
                    defaultUnits(now).forEach { dao.upsertUnit(it) }
                }
                if (dao.countCategories() == 0) {
                    defaultCategories(now).forEach { dao.upsertCategory(it) }
                }
                if (dao.countLocations() == 0) {
                    defaultLocations(now).forEach { dao.upsertLocation(it) }
                }
            }
            AppResult.Success(Unit)
        }.getOrElse { ex ->
            val err = errorManager.report(
                code = "INVENTORY_REFERENCE_SEED_FAILED",
                component = repositoryId,
                technicalMessage = ex.message ?: "Unable to initialize inventory reference tables"
            )
            AppResult.Failure(err)
        }
    }

    fun createSearchProvider(): SearchIndexProvider = object : SearchIndexProvider {
        override val domain: String = "inventory"
        override suspend fun query(normalizedQuery: String, tokens: List<String>, limit: Int): List<SearchHit> {
            val matches = dao.searchPartsNormalized(normalizedQuery, limit)
            return matches.map { part ->
                val exactSku = searchService.normalizeTurkish(part.sku) == normalizedQuery
                val exactBarcode = part.primaryBarcode != null &&
                    searchService.normalizeTurkish(part.primaryBarcode) == normalizedQuery
                val score = when {
                    exactBarcode -> 1000
                    exactSku -> 950
                    searchService.normalizeTurkish(part.name).startsWith(normalizedQuery) -> 800
                    else -> 500
                }
                SearchHit(
                    document = SearchDocument(
                        id = part.id,
                        domain = domain,
                        title = part.name,
                        subtitle = part.sku
                    ),
                    score = score
                )
            }
        }
    }

    override fun observeOverview(filter: InventoryFilter): Flow<InventoryOverviewSnapshot> {
        val coreFlow = combine(
            dao.observeAllParts(),
            dao.observeAllBalances(),
            dao.observeCategories(),
            dao.observeUnits(),
            dao.observeLocations()
        ) { parts, balances, categories, units, locations ->
            RawCatalogTuple(parts, balances, categories, units, locations)
        }

        val auxFlow = combine(
            dao.observeSuppliers(),
            dao.observeAllSupplierParts(),
            dao.observeRecentMovements(limit = 40)
        ) { suppliers, supplierParts, movements ->
            RawAuxTuple(suppliers, supplierParts, movements)
        }

        return combine(coreFlow, auxFlow) { catalog, aux ->
            buildOverviewSnapshot(catalog, aux, filter)
        }.flowOn(Dispatchers.Default)
    }

    override fun observeProductDetail(partId: String): Flow<ProductDetailSnapshot?> {
        val partFlow = combine(
            dao.observePartById(partId),
            dao.observeBalancesForPart(partId),
            dao.observeMovementsForPart(partId, limit = 100),
            dao.observeAttributesForPart(partId),
            dao.observeSupplierPartsForPart(partId)
        ) { part, balances, movements, attrs, supplierParts ->
            RawDetailTuple(part, balances, movements, attrs, supplierParts)
        }

        val refFlow = combine(
            dao.observeCategories(),
            dao.observeUnits(),
            dao.observeLocations(),
            dao.observeSuppliers()
        ) { categories, units, locations, suppliers ->
            RawRefTuple(categories, units, locations, suppliers)
        }

        return combine(partFlow, refFlow) { detail, refs ->
            val part = detail.part ?: return@combine null
            buildProductDetail(part, detail, refs)
        }.flowOn(Dispatchers.Default)
    }

    override suspend fun searchProducts(query: String, limit: Int): List<ProductStockSummary> =
        withContext(Dispatchers.IO) {
            val normalized = searchService.normalizeTurkish(query)
            if (normalized.isEmpty()) return@withContext emptyList()
            val parts = dao.searchPartsNormalized(normalized, limit)
            val balancesByPart = dao.getAllBalances().groupBy { it.partId }
            val catsById = dao.getActiveCategories().associateBy { it.id }
            val unitsById = dao.getAllUnits().associateBy { it.id }
            val locsById = dao.getActiveLocations().associateBy { it.id }
            parts.map { part ->
                toProductSummary(
                    part = part,
                    balances = balancesByPart[part.id].orEmpty(),
                    category = part.categoryId?.let { catsById[it] },
                    unit = unitsById[part.unitId],
                    locationsById = locsById,
                    preferredSupplier = null
                )
            }
        }

    suspend fun createProductWithOpeningStock(cmd: CreateProductCommand): AppResult<ProductStockSummary> =
        withContext(Dispatchers.IO) {
            val nameCheck = validationService.requireNonBlank("name", cmd.name, maxLength = 160)
            if (!nameCheck.isValid) {
                return@withContext AppResult.Failure(AppError(nameCheck.errorCode!!, repositoryId, nameCheck.detail!!))
            }
            val skuCheck = validationService.requireValidIdentifierCode("sku", cmd.sku)
            if (!skuCheck.isValid) {
                return@withContext AppResult.Failure(AppError(skuCheck.errorCode!!, repositoryId, skuCheck.detail!!))
            }
            val currencyCheck = validationService.requireIsoCurrencyCode(cmd.currencyCode)
            if (!currencyCheck.isValid) {
                return@withContext AppResult.Failure(AppError(currencyCheck.errorCode!!, repositoryId, currencyCheck.detail!!))
            }
            if (cmd.referenceUnitCostMinor != null) {
                val costCheck = validationService.requireNonNegativeMinorUnits("unitCost", cmd.referenceUnitCostMinor)
                if (!costCheck.isValid) {
                    return@withContext AppResult.Failure(AppError(costCheck.errorCode!!, repositoryId, costCheck.detail!!))
                }
            }
            if (cmd.openingQuantityMilli < 0L || cmd.minimumStockMilli < 0L || cmd.reorderPointMilli < 0L) {
                return@withContext AppResult.Failure(
                    AppError("VALIDATION_NEGATIVE_QUANTITY", repositoryId, "Stock quantities cannot be negative")
                )
            }

            runCatching {
                queryMonitor.measure("create_product_with_opening_stock") {
                    database.withTransaction {
                        ensureReferenceInsideTx()
                        val trimmedSku = cmd.sku.trim().uppercase()
                        if (dao.getPartBySku(trimmedSku) != null) {
                            throw IllegalArgumentException("DUPLICATE_SKU:$trimmedSku")
                        }
                        val trimmedBarcode = cmd.primaryBarcode?.trim()?.takeIf { it.isNotEmpty() }
                        if (trimmedBarcode != null && dao.getPartByBarcode(trimmedBarcode) != null) {
                            throw IllegalArgumentException("DUPLICATE_BARCODE:$trimmedBarcode")
                        }

                        val unit = dao.getUnitById(cmd.unitId)
                            ?: dao.getAllUnits().firstOrNull()
                            ?: throw IllegalStateException("MISSING_UNIT_OF_MEASURE")

                        val now = System.currentTimeMillis()
                        val partId = "part_${UUID.randomUUID().toString().take(12)}"
                        val cat = cmd.categoryId?.let { id -> dao.getActiveCategories().firstOrNull { it.id == id } }
                        val searchComposite = listOfNotNull(
                            cmd.name,
                            trimmedSku,
                            trimmedBarcode,
                            cmd.manufacturer,
                            cmd.manufacturerCode,
                            cat?.name
                        ).joinToString(" ")

                        val part = PartEntity(
                            id = partId,
                            sku = trimmedSku,
                            name = cmd.name.trim(),
                            normalizedSearchText = searchService.normalizeTurkish(searchComposite),
                            description = cmd.description.trim(),
                            categoryId = cat?.id,
                            unitId = unit.id,
                            primaryBarcode = trimmedBarcode,
                            manufacturer = cmd.manufacturer.trim(),
                            manufacturerCode = cmd.manufacturerCode.trim(),
                            minimumStockMilli = cmd.minimumStockMilli,
                            maximumStockMilli = cmd.maximumStockMilli,
                            reorderPointMilli = cmd.reorderPointMilli,
                            targetStockMilli = cmd.targetStockMilli,
                            referenceUnitCostMinor = cmd.referenceUnitCostMinor,
                            currencyCode = cmd.currencyCode.uppercase(),
                            isActive = true,
                            isArchived = false,
                            createdAtMs = now,
                            updatedAtMs = now
                        )
                        dao.insertPart(part)

                        cmd.attributes.forEach { attr ->
                            dao.upsertAttribute(
                                PartAttributeEntity(
                                    id = "attr_${UUID.randomUUID().toString().take(12)}",
                                    partId = partId,
                                    attributeKey = attr.attributeKey,
                                    labelTr = attr.labelTr,
                                    dataType = attr.dataType,
                                    valueText = attr.valueText,
                                    unit = attr.unit,
                                    updatedAtMs = now
                                )
                            )
                        }

                        val createdBalances = mutableListOf<StockBalanceEntity>()
                        var openingLoc: StockLocationEntity? = null
                        var openingMovementId: String? = null
                        if (cmd.openingQuantityMilli > 0L) {
                            val loc = cmd.openingLocationId?.let { dao.getLocationById(it) }
                                ?: dao.getActiveLocations().firstOrNull()
                                ?: throw IllegalStateException("MISSING_STOCK_LOCATION")
                            openingLoc = loc

                            val stockItemId = "stk_${UUID.randomUUID().toString().take(12)}"
                            dao.upsertStockItem(
                                StockItemEntity(
                                    id = stockItemId,
                                    partId = partId,
                                    locationId = loc.id,
                                    quantityOnHandMilli = cmd.openingQuantityMilli,
                                    quantityReservedMilli = 0L,
                                    status = StockItemEntity.STATUS_ACTIVE,
                                    unitCostMinor = cmd.referenceUnitCostMinor,
                                    currencyCode = part.currencyCode,
                                    receivedAtMs = now,
                                    updatedAtMs = now
                                )
                            )
                            val balance = StockBalanceEntity(
                                id = StockBalanceEntity.compositeId(partId, loc.id),
                                partId = partId,
                                locationId = loc.id,
                                onHandMilli = cmd.openingQuantityMilli,
                                reservedMilli = 0L,
                                availableMilli = cmd.openingQuantityMilli,
                                incomingMilli = 0L,
                                lastMovementAtMs = now
                            )
                            dao.upsertBalance(balance)
                            createdBalances.add(balance)

                            val movId = "mov_${UUID.randomUUID().toString().take(12)}"
                            openingMovementId = movId
                            dao.insertMovement(
                                StockMovementEntity(
                                    id = movId,
                                    partId = partId,
                                    stockItemId = stockItemId,
                                    movementType = StockMovementEntity.TYPE_OPENING_BALANCE,
                                    quantityMilli = cmd.openingQuantityMilli,
                                    destinationLocationId = loc.id,
                                    unitCostMinor = cmd.referenceUnitCostMinor,
                                    currencyCode = part.currencyCode,
                                    referenceId = partId,
                                    referenceType = "OPENING_STOCK",
                                    reason = "Açılış stoğu kaydı",
                                    createdBy = "USER_OPERATOR",
                                    idempotencyKey = cmd.idempotencyKey,
                                    createdAtMs = now
                                )
                            )
                        }

                        appGraphEngine?.syncProductCreatedInsideTx(
                            part = part,
                            category = cat,
                            openingLocation = openingLoc,
                            movementId = openingMovementId,
                            nowMs = now
                        )

                        val locsById = dao.getActiveLocations().associateBy { it.id }
                        toProductSummary(part, createdBalances, cat, unit, locsById, null)
                    }
                }
            }.fold(
                onSuccess = { summary ->
                    eventDispatcher.publishAndPersist(
                        CoreEvent.OperationalDomainEvent(
                            eventType = "PRODUCT_CREATED",
                            sourceComponent = repositoryId,
                            entityId = summary.partId,
                            attributes = mapOf(
                                "sku" to summary.sku,
                                "openingQtyMilli" to summary.physicalMilli
                            )
                        )
                    )
                    AppResult.Success(summary)
                },
                onFailure = { ex -> mapDomainFailure("INVENTORY_CREATE_PRODUCT_FAILED", ex) }
            )
        }

    suspend fun executeStockIn(cmd: StockInCommand): AppResult<StockOperationReceipt> =
        withContext(Dispatchers.IO) {
            if (cmd.quantityMilli <= 0L) {
                return@withContext AppResult.Failure(
                    AppError("VALIDATION_POSITIVE_QTY_REQUIRED", repositoryId, "Stock In quantity must be > 0")
                )
            }
            if (cmd.unitCostMinor != null && cmd.unitCostMinor < 0L) {
                return@withContext AppResult.Failure(
                    AppError("VALIDATION_NEGATIVE_AMOUNT", repositoryId, "Unit cost cannot be negative")
                )
            }

            runCatching {
                queryMonitor.measure("execute_stock_in") {
                    database.withTransaction {
                        val duplicate = dao.getMovementByIdempotencyKey(cmd.idempotencyKey)
                        if (duplicate != null) {
                            val bal = dao.getBalance(cmd.partId, cmd.locationId)
                            return@withTransaction StockOperationReceipt(
                                movementId = duplicate.id,
                                partId = duplicate.partId,
                                movementType = duplicate.movementType,
                                quantityMilli = duplicate.quantityMilli,
                                resultingAvailableMilli = bal?.availableMilli ?: 0L,
                                resultingPhysicalMilli = bal?.onHandMilli ?: 0L,
                                deduplicated = true
                            )
                        }

                        val part = dao.getPartById(cmd.partId)
                            ?: throw IllegalArgumentException("PART_NOT_FOUND:${cmd.partId}")
                        val loc = dao.getLocationById(cmd.locationId)
                            ?: throw IllegalArgumentException("LOCATION_NOT_FOUND:${cmd.locationId}")

                        val now = System.currentTimeMillis()
                        val existingItem = dao.findActiveStockItem(part.id, loc.id)
                        val stockItemId = existingItem?.id ?: "stk_${UUID.randomUUID().toString().take(12)}"
                        val updatedItem = if (existingItem != null) {
                            existingItem.copy(
                                quantityOnHandMilli = existingItem.quantityOnHandMilli + cmd.quantityMilli,
                                unitCostMinor = cmd.unitCostMinor ?: existingItem.unitCostMinor,
                                updatedAtMs = now
                            )
                        } else {
                            StockItemEntity(
                                id = stockItemId,
                                partId = part.id,
                                locationId = loc.id,
                                supplierId = cmd.supplierId,
                                quantityOnHandMilli = cmd.quantityMilli,
                                quantityReservedMilli = 0L,
                                status = StockItemEntity.STATUS_ACTIVE,
                                unitCostMinor = cmd.unitCostMinor ?: part.referenceUnitCostMinor,
                                currencyCode = cmd.currencyCode.uppercase(),
                                receivedAtMs = now,
                                updatedAtMs = now
                            )
                        }
                        dao.upsertStockItem(updatedItem)

                        val existingBal = dao.getBalance(part.id, loc.id)
                        val newOnHand = (existingBal?.onHandMilli ?: 0L) + cmd.quantityMilli
                        val reserved = existingBal?.reservedMilli ?: 0L
                        val newAvail = (newOnHand - reserved).coerceAtLeast(0L)
                        dao.upsertBalance(
                            StockBalanceEntity(
                                id = StockBalanceEntity.compositeId(part.id, loc.id),
                                partId = part.id,
                                locationId = loc.id,
                                onHandMilli = newOnHand,
                                reservedMilli = reserved,
                                availableMilli = newAvail,
                                incomingMilli = existingBal?.incomingMilli ?: 0L,
                                lastMovementAtMs = now
                            )
                        )

                        val movementId = "mov_${UUID.randomUUID().toString().take(12)}"
                        val movement = StockMovementEntity(
                            id = movementId,
                            partId = part.id,
                            stockItemId = stockItemId,
                            movementType = StockMovementEntity.TYPE_STOCK_RECEIVED,
                            quantityMilli = cmd.quantityMilli,
                            destinationLocationId = loc.id,
                            unitCostMinor = cmd.unitCostMinor,
                            currencyCode = cmd.currencyCode.uppercase(),
                            referenceId = cmd.referenceId,
                            referenceType = if (cmd.referenceId != null) "MANUAL_RECEIPT" else null,
                            reason = cmd.reason.trim().ifEmpty { "Stok girişi" },
                            createdBy = "USER_OPERATOR",
                            idempotencyKey = cmd.idempotencyKey,
                            createdAtMs = now
                        )
                        dao.insertMovement(movement)

                        val supplierEntity = cmd.supplierId?.let { dao.getSupplierById(it) }
                        appGraphEngine?.syncStockMovementInsideTx(
                            part = part,
                            sourceLoc = null,
                            destLoc = loc,
                            supplier = supplierEntity,
                            movement = movement
                        )

                        if (cmd.unitCostMinor != null) {
                            dao.updatePart(part.copy(referenceUnitCostMinor = cmd.unitCostMinor, updatedAtMs = now))
                        } else {
                            dao.updatePart(part.copy(updatedAtMs = now))
                        }

                        StockOperationReceipt(
                            movementId = movementId,
                            partId = part.id,
                            movementType = StockMovementEntity.TYPE_STOCK_RECEIVED,
                            quantityMilli = cmd.quantityMilli,
                            resultingAvailableMilli = newAvail,
                            resultingPhysicalMilli = newOnHand
                        )
                    }
                }
            }.fold(
                onSuccess = { receipt ->
                    if (!receipt.deduplicated) {
                        eventDispatcher.publishAndPersist(
                            CoreEvent.OperationalDomainEvent(
                                eventType = "STOCK_RECEIVED",
                                sourceComponent = repositoryId,
                                entityId = receipt.partId,
                                attributes = mapOf(
                                    "movementId" to receipt.movementId,
                                    "quantityMilli" to receipt.quantityMilli,
                                    "locationId" to cmd.locationId
                                )
                            )
                        )
                    }
                    AppResult.Success(receipt)
                },
                onFailure = { ex -> mapDomainFailure("INVENTORY_STOCK_IN_FAILED", ex) }
            )
        }

    suspend fun executeStockOut(cmd: StockOutCommand): AppResult<StockOperationReceipt> =
        withContext(Dispatchers.IO) {
            if (cmd.quantityMilli <= 0L) {
                return@withContext AppResult.Failure(
                    AppError("VALIDATION_POSITIVE_QTY_REQUIRED", repositoryId, "Stock Out quantity must be > 0")
                )
            }
            val reasonCheck = validationService.requireNonBlank("reason", cmd.reason, maxLength = 200)
            if (!reasonCheck.isValid) {
                return@withContext AppResult.Failure(AppError(reasonCheck.errorCode!!, repositoryId, reasonCheck.detail!!))
            }

            var alertCandidate: Pair<PartEntity, Long>? = null
            runCatching {
                queryMonitor.measure("execute_stock_out") {
                    database.withTransaction {
                        val duplicate = dao.getMovementByIdempotencyKey(cmd.idempotencyKey)
                        if (duplicate != null) {
                            val bal = dao.getBalance(cmd.partId, cmd.locationId)
                            return@withTransaction StockOperationReceipt(
                                movementId = duplicate.id,
                                partId = duplicate.partId,
                                movementType = duplicate.movementType,
                                quantityMilli = duplicate.quantityMilli,
                                resultingAvailableMilli = bal?.availableMilli ?: 0L,
                                resultingPhysicalMilli = bal?.onHandMilli ?: 0L,
                                deduplicated = true
                            )
                        }

                        val part = dao.getPartById(cmd.partId)
                            ?: throw IllegalArgumentException("PART_NOT_FOUND:${cmd.partId}")
                        val loc = dao.getLocationById(cmd.locationId)
                            ?: throw IllegalArgumentException("LOCATION_NOT_FOUND:${cmd.locationId}")
                        val existingBal = dao.getBalance(part.id, loc.id)
                            ?: throw IllegalArgumentException("INSUFFICIENT_AVAILABLE_STOCK:0")

                        if (existingBal.availableMilli < cmd.quantityMilli) {
                            throw IllegalArgumentException("INSUFFICIENT_AVAILABLE_STOCK:${existingBal.availableMilli}")
                        }

                        val now = System.currentTimeMillis()
                        val newOnHand = (existingBal.onHandMilli - cmd.quantityMilli).coerceAtLeast(0L)
                        val newAvail = (newOnHand - existingBal.reservedMilli).coerceAtLeast(0L)

                        val existingItem = dao.findActiveStockItem(part.id, loc.id)
                        if (existingItem != null) {
                            val itemNextOnHand = (existingItem.quantityOnHandMilli - cmd.quantityMilli).coerceAtLeast(0L)
                            dao.upsertStockItem(
                                existingItem.copy(
                                    quantityOnHandMilli = itemNextOnHand,
                                    status = if (itemNextOnHand == 0L) StockItemEntity.STATUS_DEPLETED else StockItemEntity.STATUS_ACTIVE,
                                    updatedAtMs = now
                                )
                            )
                        }

                        dao.upsertBalance(
                            existingBal.copy(
                                onHandMilli = newOnHand,
                                availableMilli = newAvail,
                                lastMovementAtMs = now
                            )
                        )

                        val movementId = "mov_${UUID.randomUUID().toString().take(12)}"
                        val movement = StockMovementEntity(
                            id = movementId,
                            partId = part.id,
                            stockItemId = existingItem?.id,
                            movementType = StockMovementEntity.TYPE_STOCK_ISSUED,
                            quantityMilli = cmd.quantityMilli,
                            sourceLocationId = loc.id,
                            currencyCode = part.currencyCode,
                            referenceId = cmd.referenceId,
                            referenceType = if (cmd.referenceId != null) "MANUAL_ISSUE" else null,
                            reason = cmd.reason.trim(),
                            createdBy = "USER_OPERATOR",
                            idempotencyKey = cmd.idempotencyKey,
                            createdAtMs = now
                        )
                        dao.insertMovement(movement)
                        appGraphEngine?.syncStockMovementInsideTx(
                            part = part,
                            sourceLoc = loc,
                            destLoc = null,
                            supplier = null,
                            movement = movement
                        )
                        dao.updatePart(part.copy(updatedAtMs = now))

                        val allPartBalances = dao.getAllBalances().filter { it.partId == part.id }
                        val totalAvailable = allPartBalances.sumOf { it.availableMilli }
                        alertCandidate = part to totalAvailable

                        StockOperationReceipt(
                            movementId = movementId,
                            partId = part.id,
                            movementType = StockMovementEntity.TYPE_STOCK_ISSUED,
                            quantityMilli = cmd.quantityMilli,
                            resultingAvailableMilli = newAvail,
                            resultingPhysicalMilli = newOnHand
                        )
                    }
                }
            }.fold(
                onSuccess = { receipt ->
                    if (!receipt.deduplicated) {
                        eventDispatcher.publishAndPersist(
                            CoreEvent.OperationalDomainEvent(
                                eventType = "STOCK_ISSUED",
                                sourceComponent = repositoryId,
                                entityId = receipt.partId,
                                attributes = mapOf(
                                    "movementId" to receipt.movementId,
                                    "quantityMilli" to receipt.quantityMilli,
                                    "locationId" to cmd.locationId
                                )
                            )
                        )
                        alertCandidate?.let { (part, totalAvailable) ->
                            val status = StockStatusEngine.evaluate(
                                availableMilli = totalAvailable,
                                incomingMilli = 0L,
                                minimumStockMilli = part.minimumStockMilli,
                                reorderPointMilli = part.reorderPointMilli,
                                targetStockMilli = part.targetStockMilli,
                                maximumStockMilli = part.maximumStockMilli
                            )
                            if (status == StockStatus.CRITICAL || status == StockStatus.OUT_OF_STOCK) {
                                notificationService.publish(
                                    ZaikoNotification(
                                        category = "CRITICAL_STOCK",
                                        titleTr = if (status == StockStatus.OUT_OF_STOCK) "Stok tükendi" else "Kritik stok uyarısı",
                                        bodyTr = "${part.name} (${part.sku}) kullanılabilir stoğu kritik seviyede.",
                                        severity = NotificationSeverity.CRITICAL,
                                        relatedEntityId = part.id,
                                        deduplicationKey = "stock_risk_${part.id}_${status.code}"
                                    )
                                )
                            }
                        }
                    }
                    AppResult.Success(receipt)
                },
                onFailure = { ex -> mapDomainFailure("INVENTORY_STOCK_OUT_FAILED", ex) }
            )
        }

    suspend fun executeStockAdjustment(cmd: StockAdjustmentCommand): AppResult<StockOperationReceipt> =
        withContext(Dispatchers.IO) {
            if (cmd.countedPhysicalMilli < 0L) {
                return@withContext AppResult.Failure(
                    AppError("VALIDATION_NEGATIVE_QUANTITY", repositoryId, "Counted quantity cannot be negative")
                )
            }
            val reasonCheck = validationService.requireNonBlank("reason", cmd.reason, maxLength = 200)
            if (!reasonCheck.isValid) {
                return@withContext AppResult.Failure(AppError(reasonCheck.errorCode!!, repositoryId, reasonCheck.detail!!))
            }

            runCatching {
                queryMonitor.measure("execute_stock_adjustment") {
                    database.withTransaction {
                        val duplicate = dao.getMovementByIdempotencyKey(cmd.idempotencyKey)
                        if (duplicate != null) {
                            val bal = dao.getBalance(cmd.partId, cmd.locationId)
                            return@withTransaction StockOperationReceipt(
                                movementId = duplicate.id,
                                partId = duplicate.partId,
                                movementType = duplicate.movementType,
                                quantityMilli = duplicate.quantityMilli,
                                resultingAvailableMilli = bal?.availableMilli ?: 0L,
                                resultingPhysicalMilli = bal?.onHandMilli ?: 0L,
                                deduplicated = true
                            )
                        }

                        val part = dao.getPartById(cmd.partId)
                            ?: throw IllegalArgumentException("PART_NOT_FOUND:${cmd.partId}")
                        val loc = dao.getLocationById(cmd.locationId)
                            ?: throw IllegalArgumentException("LOCATION_NOT_FOUND:${cmd.locationId}")

                        val existingBal = dao.getBalance(part.id, loc.id)
                        val currentOnHand = existingBal?.onHandMilli ?: 0L
                        val reserved = existingBal?.reservedMilli ?: 0L
                        if (cmd.countedPhysicalMilli < reserved) {
                            throw IllegalArgumentException("ADJUSTMENT_BELOW_RESERVED:$reserved")
                        }
                        val delta = cmd.countedPhysicalMilli - currentOnHand
                        if (delta == 0L) {
                            throw IllegalArgumentException("ADJUSTMENT_NO_DIFFERENCE")
                        }

                        val now = System.currentTimeMillis()
                        val isIncrease = delta > 0L
                        val movementType = if (isIncrease) {
                            StockMovementEntity.TYPE_ADJUSTMENT_IN
                        } else {
                            StockMovementEntity.TYPE_ADJUSTMENT_OUT
                        }
                        val absDelta = kotlin.math.abs(delta)
                        val newAvail = (cmd.countedPhysicalMilli - reserved).coerceAtLeast(0L)

                        val existingItem = dao.findActiveStockItem(part.id, loc.id)
                        val stockItemId = existingItem?.id ?: "stk_${UUID.randomUUID().toString().take(12)}"
                        dao.upsertStockItem(
                            StockItemEntity(
                                id = stockItemId,
                                partId = part.id,
                                locationId = loc.id,
                                supplierId = existingItem?.supplierId,
                                quantityOnHandMilli = cmd.countedPhysicalMilli,
                                quantityReservedMilli = reserved,
                                status = if (cmd.countedPhysicalMilli == 0L) StockItemEntity.STATUS_DEPLETED else StockItemEntity.STATUS_ACTIVE,
                                unitCostMinor = existingItem?.unitCostMinor ?: part.referenceUnitCostMinor,
                                currencyCode = part.currencyCode,
                                receivedAtMs = existingItem?.receivedAtMs ?: now,
                                updatedAtMs = now
                            )
                        )
                        dao.upsertBalance(
                            StockBalanceEntity(
                                id = StockBalanceEntity.compositeId(part.id, loc.id),
                                partId = part.id,
                                locationId = loc.id,
                                onHandMilli = cmd.countedPhysicalMilli,
                                reservedMilli = reserved,
                                availableMilli = newAvail,
                                incomingMilli = existingBal?.incomingMilli ?: 0L,
                                lastMovementAtMs = now
                            )
                        )

                        val movementId = "mov_${UUID.randomUUID().toString().take(12)}"
                        dao.insertMovement(
                            StockMovementEntity(
                                id = movementId,
                                partId = part.id,
                                stockItemId = stockItemId,
                                movementType = movementType,
                                quantityMilli = absDelta,
                                sourceLocationId = if (!isIncrease) loc.id else null,
                                destinationLocationId = if (isIncrease) loc.id else null,
                                currencyCode = part.currencyCode,
                                referenceType = "STOCK_ADJUSTMENT",
                                reason = cmd.reason.trim(),
                                createdBy = "USER_OPERATOR",
                                idempotencyKey = cmd.idempotencyKey,
                                createdAtMs = now
                            )
                        )
                        dao.updatePart(part.copy(updatedAtMs = now))

                        StockOperationReceipt(
                            movementId = movementId,
                            partId = part.id,
                            movementType = movementType,
                            quantityMilli = absDelta,
                            resultingAvailableMilli = newAvail,
                            resultingPhysicalMilli = cmd.countedPhysicalMilli
                        )
                    }
                }
            }.fold(
                onSuccess = { receipt ->
                    if (!receipt.deduplicated) {
                        eventDispatcher.publishAndPersist(
                            CoreEvent.OperationalDomainEvent(
                                eventType = "STOCK_ADJUSTED",
                                sourceComponent = repositoryId,
                                entityId = receipt.partId,
                                attributes = mapOf(
                                    "movementId" to receipt.movementId,
                                    "movementType" to receipt.movementType,
                                    "quantityMilli" to receipt.quantityMilli
                                )
                            )
                        )
                    }
                    AppResult.Success(receipt)
                },
                onFailure = { ex -> mapDomainFailure("INVENTORY_ADJUSTMENT_FAILED", ex) }
            )
        }

    suspend fun executeStockTransfer(cmd: StockTransferCommand): AppResult<StockOperationReceipt> =
        withContext(Dispatchers.IO) {
            if (cmd.quantityMilli <= 0L) {
                return@withContext AppResult.Failure(
                    AppError("VALIDATION_POSITIVE_QTY_REQUIRED", repositoryId, "Transfer quantity must be > 0")
                )
            }
            if (cmd.sourceLocationId == cmd.destinationLocationId) {
                return@withContext AppResult.Failure(
                    AppError("TRANSFER_SAME_LOCATION", repositoryId, "Source and destination locations must differ")
                )
            }

            runCatching {
                queryMonitor.measure("execute_stock_transfer") {
                    database.withTransaction {
                        val outKey = "${cmd.idempotencyKey}:out"
                        val inKey = "${cmd.idempotencyKey}:in"
                        val duplicate = dao.getMovementByIdempotencyKey(outKey)
                        if (duplicate != null) {
                            val dstBal = dao.getBalance(cmd.partId, cmd.destinationLocationId)
                            return@withTransaction StockOperationReceipt(
                                movementId = duplicate.id,
                                partId = duplicate.partId,
                                movementType = duplicate.movementType,
                                quantityMilli = duplicate.quantityMilli,
                                resultingAvailableMilli = dstBal?.availableMilli ?: 0L,
                                resultingPhysicalMilli = dstBal?.onHandMilli ?: 0L,
                                deduplicated = true
                            )
                        }

                        val part = dao.getPartById(cmd.partId)
                            ?: throw IllegalArgumentException("PART_NOT_FOUND:${cmd.partId}")
                        val srcLoc = dao.getLocationById(cmd.sourceLocationId)
                            ?: throw IllegalArgumentException("LOCATION_NOT_FOUND:${cmd.sourceLocationId}")
                        val dstLoc = dao.getLocationById(cmd.destinationLocationId)
                            ?: throw IllegalArgumentException("LOCATION_NOT_FOUND:${cmd.destinationLocationId}")

                        val srcBal = dao.getBalance(part.id, srcLoc.id)
                            ?: throw IllegalArgumentException("INSUFFICIENT_AVAILABLE_STOCK:0")
                        if (srcBal.availableMilli < cmd.quantityMilli) {
                            throw IllegalArgumentException("INSUFFICIENT_AVAILABLE_STOCK:${srcBal.availableMilli}")
                        }

                        val now = System.currentTimeMillis()
                        val transferRef = "trf_${UUID.randomUUID().toString().take(8)}"

                        // Decrement source
                        val srcNextOnHand = srcBal.onHandMilli - cmd.quantityMilli
                        val srcNextAvail = (srcNextOnHand - srcBal.reservedMilli).coerceAtLeast(0L)
                        dao.upsertBalance(
                            srcBal.copy(
                                onHandMilli = srcNextOnHand,
                                availableMilli = srcNextAvail,
                                lastMovementAtMs = now
                            )
                        )
                        val srcItem = dao.findActiveStockItem(part.id, srcLoc.id)
                        if (srcItem != null) {
                            val nextItemQty = (srcItem.quantityOnHandMilli - cmd.quantityMilli).coerceAtLeast(0L)
                            dao.upsertStockItem(
                                srcItem.copy(
                                    quantityOnHandMilli = nextItemQty,
                                    status = if (nextItemQty == 0L) StockItemEntity.STATUS_DEPLETED else StockItemEntity.STATUS_ACTIVE,
                                    updatedAtMs = now
                                )
                            )
                        }

                        // Increment destination
                        val dstBal = dao.getBalance(part.id, dstLoc.id)
                        val dstNextOnHand = (dstBal?.onHandMilli ?: 0L) + cmd.quantityMilli
                        val dstReserved = dstBal?.reservedMilli ?: 0L
                        val dstNextAvail = (dstNextOnHand - dstReserved).coerceAtLeast(0L)
                        dao.upsertBalance(
                            StockBalanceEntity(
                                id = StockBalanceEntity.compositeId(part.id, dstLoc.id),
                                partId = part.id,
                                locationId = dstLoc.id,
                                onHandMilli = dstNextOnHand,
                                reservedMilli = dstReserved,
                                availableMilli = dstNextAvail,
                                incomingMilli = dstBal?.incomingMilli ?: 0L,
                                lastMovementAtMs = now
                            )
                        )
                        val dstItem = dao.findActiveStockItem(part.id, dstLoc.id)
                        val dstItemId = dstItem?.id ?: "stk_${UUID.randomUUID().toString().take(12)}"
                        dao.upsertStockItem(
                            StockItemEntity(
                                id = dstItemId,
                                partId = part.id,
                                locationId = dstLoc.id,
                                supplierId = dstItem?.supplierId ?: srcItem?.supplierId,
                                quantityOnHandMilli = (dstItem?.quantityOnHandMilli ?: 0L) + cmd.quantityMilli,
                                quantityReservedMilli = dstItem?.quantityReservedMilli ?: 0L,
                                status = StockItemEntity.STATUS_ACTIVE,
                                unitCostMinor = dstItem?.unitCostMinor ?: srcItem?.unitCostMinor ?: part.referenceUnitCostMinor,
                                currencyCode = part.currencyCode,
                                receivedAtMs = dstItem?.receivedAtMs ?: now,
                                updatedAtMs = now
                            )
                        )

                        // Record both immutable transfer sides
                        val outMovId = "mov_${UUID.randomUUID().toString().take(12)}"
                        val inMovId = "mov_${UUID.randomUUID().toString().take(12)}"
                        val outMovement = StockMovementEntity(
                            id = outMovId,
                            partId = part.id,
                            stockItemId = srcItem?.id,
                            movementType = StockMovementEntity.TYPE_TRANSFER_OUT,
                            quantityMilli = cmd.quantityMilli,
                            sourceLocationId = srcLoc.id,
                            destinationLocationId = dstLoc.id,
                            currencyCode = part.currencyCode,
                            referenceId = transferRef,
                            referenceType = "STOCK_TRANSFER",
                            reason = cmd.reason.trim().ifEmpty { "Lokasyon transferi" },
                            createdBy = "USER_OPERATOR",
                            idempotencyKey = outKey,
                            createdAtMs = now
                        )
                        dao.insertMovement(outMovement)
                        dao.insertMovement(
                            StockMovementEntity(
                                id = inMovId,
                                partId = part.id,
                                stockItemId = dstItemId,
                                movementType = StockMovementEntity.TYPE_TRANSFER_IN,
                                quantityMilli = cmd.quantityMilli,
                                sourceLocationId = srcLoc.id,
                                destinationLocationId = dstLoc.id,
                                currencyCode = part.currencyCode,
                                referenceId = transferRef,
                                referenceType = "STOCK_TRANSFER",
                                reason = cmd.reason.trim().ifEmpty { "Lokasyon transferi" },
                                createdBy = "USER_OPERATOR",
                                idempotencyKey = inKey,
                                createdAtMs = now
                            )
                        )
                        appGraphEngine?.syncStockMovementInsideTx(
                            part = part,
                            sourceLoc = srcLoc,
                            destLoc = dstLoc,
                            supplier = null,
                            movement = outMovement
                        )
                        dao.updatePart(part.copy(updatedAtMs = now))

                        StockOperationReceipt(
                            movementId = outMovId,
                            partId = part.id,
                            movementType = StockMovementEntity.TYPE_TRANSFER_OUT,
                            quantityMilli = cmd.quantityMilli,
                            resultingAvailableMilli = dstNextAvail,
                            resultingPhysicalMilli = dstNextOnHand
                        )
                    }
                }
            }.fold(
                onSuccess = { receipt ->
                    if (!receipt.deduplicated) {
                        eventDispatcher.publishAndPersist(
                            CoreEvent.OperationalDomainEvent(
                                eventType = "STOCK_TRANSFERRED",
                                sourceComponent = repositoryId,
                                entityId = receipt.partId,
                                attributes = mapOf(
                                    "movementId" to receipt.movementId,
                                    "sourceLocationId" to cmd.sourceLocationId,
                                    "destinationLocationId" to cmd.destinationLocationId,
                                    "quantityMilli" to receipt.quantityMilli
                                )
                            )
                        )
                    }
                    AppResult.Success(receipt)
                },
                onFailure = { ex -> mapDomainFailure("INVENTORY_TRANSFER_FAILED", ex) }
            )
        }

    /**
     * Reconstructs expected balances from the immutable StockMovement ledger and compares every
     * stored StockBalance projection against the reconstructed authoritative state (Blueprint Section 4.4.C).
     */
    override suspend fun verifyLedgerIntegrity(): AppResult<LedgerIntegrityReport> = withContext(Dispatchers.IO) {
        runCatching {
            queryMonitor.measure("verify_stock_ledger_integrity") {
                val movements = dao.getAllMovementsChronological()
                val storedBalances = dao.getAllBalances()

                // Map (partId::locationId) -> Pair(onHandMilli, reservedMilli)
                val reconstructed = mutableMapOf<String, Pair<Long, Long>>()
                fun update(partId: String, locId: String?, deltaOnHand: Long, deltaReserved: Long) {
                    if (locId == null) return
                    val key = StockBalanceEntity.compositeId(partId, locId)
                    val cur = reconstructed[key] ?: (0L to 0L)
                    reconstructed[key] = (cur.first + deltaOnHand) to (cur.second + deltaReserved)
                }

                for (m in movements) {
                    when (m.movementType) {
                        StockMovementEntity.TYPE_OPENING_BALANCE,
                        StockMovementEntity.TYPE_STOCK_RECEIVED,
                        StockMovementEntity.TYPE_ADJUSTMENT_IN,
                        StockMovementEntity.TYPE_TRANSFER_IN,
                        StockMovementEntity.TYPE_RETURNED ->
                            update(m.partId, m.destinationLocationId, +m.quantityMilli, 0L)

                        StockMovementEntity.TYPE_STOCK_ISSUED,
                        StockMovementEntity.TYPE_ADJUSTMENT_OUT,
                        StockMovementEntity.TYPE_TRANSFER_OUT ->
                            update(m.partId, m.sourceLocationId, -m.quantityMilli, 0L)

                        StockMovementEntity.TYPE_RESERVED ->
                            update(m.partId, m.sourceLocationId ?: m.destinationLocationId, 0L, +m.quantityMilli)

                        StockMovementEntity.TYPE_RELEASED ->
                            update(m.partId, m.sourceLocationId ?: m.destinationLocationId, 0L, -m.quantityMilli)
                    }
                }

                val storedMap = storedBalances.associateBy { it.id }
                val allKeys = (reconstructed.keys + storedMap.keys).sorted()
                val discrepancies = mutableListOf<String>()

                for (key in allKeys) {
                    val expected = reconstructed[key] ?: (0L to 0L)
                    val actual = storedMap[key]
                    val actualOnHand = actual?.onHandMilli ?: 0L
                    val actualReserved = actual?.reservedMilli ?: 0L
                    val actualAvail = actual?.availableMilli ?: 0L
                    val expectedAvail = (expected.first - expected.second).coerceAtLeast(0L)

                    if (actualOnHand != expected.first || actualReserved != expected.second || actualAvail != expectedAvail) {
                        discrepancies.add(
                            "$key: expected(onHand=${expected.first},res=${expected.second},avail=$expectedAvail) != actual(onHand=$actualOnHand,res=$actualReserved,avail=$actualAvail)"
                        )
                    }
                }

                LedgerIntegrityReport(
                    isConsistent = discrepancies.isEmpty(),
                    checkedBalanceCount = allKeys.size,
                    discrepancyCount = discrepancies.size,
                    discrepancies = discrepancies,
                    checkedAtMs = System.currentTimeMillis()
                )
            }
        }.fold(
            onSuccess = { AppResult.Success(it) },
            onFailure = { ex -> mapDomainFailure("INVENTORY_LEDGER_VERIFY_FAILED", ex) }
        )
    }

    private suspend fun ensureReferenceInsideTx() {
        val now = System.currentTimeMillis()
        if (dao.countUnits() == 0) defaultUnits(now).forEach { dao.upsertUnit(it) }
        if (dao.countCategories() == 0) defaultCategories(now).forEach { dao.upsertCategory(it) }
        if (dao.countLocations() == 0) defaultLocations(now).forEach { dao.upsertLocation(it) }
    }

    private fun buildOverviewSnapshot(
        catalog: RawCatalogTuple,
        aux: RawAuxTuple,
        filter: InventoryFilter
    ): InventoryOverviewSnapshot {
        val categoriesById = catalog.categories.associateBy { it.id }
        val unitsById = catalog.units.associateBy { it.id }
        val locationsById = catalog.locations.associateBy { it.id }
        val suppliersById = aux.suppliers.associateBy { it.id }
        val balancesByPart = catalog.balances.groupBy { it.partId }
        val supplierPartsByPart = aux.supplierParts.groupBy { it.partId }
        val partsById = catalog.parts.associateBy { it.id }

        val allSummaries = catalog.parts.map { part ->
            val partBalances = balancesByPart[part.id].orEmpty()
            val prefSupplierPart = supplierPartsByPart[part.id].orEmpty().firstOrNull { it.isPreferred }
                ?: supplierPartsByPart[part.id].orEmpty().firstOrNull()
            val prefSupplier = prefSupplierPart?.supplierId?.let { suppliersById[it] }
            toProductSummary(
                part = part,
                balances = partBalances,
                category = part.categoryId?.let { categoriesById[it] },
                unit = unitsById[part.unitId],
                locationsById = locationsById,
                preferredSupplier = prefSupplier
            )
        }

        // KPIs computed across all active non-archived products
        val activeSummaries = allSummaries.filter { !it.isArchived }
        val startOfTodayMs = startOfTodayEpochMs()
        val todayIn = aux.movements
            .filter {
                it.createdAtMs >= startOfTodayMs &&
                    (it.movementType == StockMovementEntity.TYPE_STOCK_RECEIVED || it.movementType == StockMovementEntity.TYPE_OPENING_BALANCE)
            }
            .sumOf { it.quantityMilli }
        val todayOut = aux.movements
            .filter { it.createdAtMs >= startOfTodayMs && it.movementType == StockMovementEntity.TYPE_STOCK_ISSUED }
            .sumOf { it.quantityMilli }

        val currencies = activeSummaries.filter { it.totalValueMinor != null }.map { it.currencyCode }.distinct()
        val unpricedCount = activeSummaries.count { it.physicalMilli > 0L && it.referenceUnitCostMinor == null }
        val primaryCurrency = currencies.firstOrNull() ?: "TRY"
        val valuationTotal = activeSummaries
            .filter { it.currencyCode == primaryCurrency }
            .sumOf { it.totalValueMinor ?: 0L }

        val kpis = InventoryKpiSummary(
            totalActiveProducts = activeSummaries.size,
            totalPhysicalMilli = activeSummaries.sumOf { it.physicalMilli },
            totalAvailableMilli = activeSummaries.sumOf { it.availableMilli },
            totalIncomingMilli = activeSummaries.sumOf { it.incomingMilli },
            healthyCount = activeSummaries.count { it.status == StockStatus.HEALTHY },
            lowStockCount = activeSummaries.count { it.status == StockStatus.LOW },
            criticalStockCount = activeSummaries.count { it.status == StockStatus.CRITICAL },
            outOfStockCount = activeSummaries.count { it.status == StockStatus.OUT_OF_STOCK },
            excessStockCount = activeSummaries.count { it.status == StockStatus.EXCESS },
            belowMinimumCount = activeSummaries.count { it.minimumStockMilli > 0L && it.availableMilli < it.minimumStockMilli },
            todayIncomingMilli = todayIn,
            todayOutgoingMilli = todayOut,
            valuation = StockValuationSummary(
                totalMinorUnits = valuationTotal,
                currencyCode = primaryCurrency,
                hasIncompleteValuation = unpricedCount > 0 || currencies.size > 1,
                hasMixedCurrencies = currencies.size > 1,
                unpricedProductCount = unpricedCount
            ),
            computedAtMs = System.currentTimeMillis()
        )

        // Apply typed InventoryFilter + Turkish normalized search + sort
        val normalizedQuery = searchService.normalizeTurkish(filter.searchQuery)
        val filtered = allSummaries.filter { item ->
            if (!filter.includeArchived && item.isArchived) return@filter false
            if (filter.statuses.isNotEmpty() && item.status !in filter.statuses) return@filter false
            if (filter.categoryIds.isNotEmpty() && (item.categoryId == null || item.categoryId !in filter.categoryIds)) return@filter false
            if (filter.supplierIds.isNotEmpty() && (item.preferredSupplierId == null || item.preferredSupplierId !in filter.supplierIds)) return@filter false
            if (filter.locationIds.isNotEmpty()) {
                val partLocIds = balancesByPart[item.partId].orEmpty().filter { it.onHandMilli > 0L }.map { it.locationId }.toSet()
                if (partLocIds.none { it in filter.locationIds }) return@filter false
            }
            if (filter.onlyBelowMinimum && !(item.minimumStockMilli > 0L && item.availableMilli < item.minimumStockMilli)) return@filter false
            if (filter.onlyOutOfStock && item.availableMilli > 0L) return@filter false
            if (filter.onlyWithoutSupplier && item.preferredSupplierId != null) return@filter false
            if (filter.onlyMissingBarcode && !item.primaryBarcode.isNullOrBlank()) return@filter false
            if (normalizedQuery.isNotEmpty()) {
                val partEntity = partsById[item.partId]
                val haystack = partEntity?.normalizedSearchText ?: searchService.normalizeTurkish("${item.name} ${item.sku}")
                if (!haystack.contains(normalizedQuery)) return@filter false
            }
            true
        }

        val sorted = when (filter.sortOrder) {
            InventorySortOrder.NAME_ASC -> filtered.sortedBy { searchService.normalizeTurkish(it.name) }
            InventorySortOrder.SKU_ASC -> filtered.sortedBy { it.sku }
            InventorySortOrder.AVAILABLE_ASC -> filtered.sortedBy { it.availableMilli }
            InventorySortOrder.AVAILABLE_DESC -> filtered.sortedByDescending { it.availableMilli }
            InventorySortOrder.TOTAL_DESC -> filtered.sortedByDescending { it.physicalMilli }
            InventorySortOrder.VALUE_DESC -> filtered.sortedByDescending { it.totalValueMinor ?: 0L }
            InventorySortOrder.RECENT_MOVEMENT -> filtered.sortedByDescending { it.lastMovementAtMs }
        }

        val recentRecords = aux.movements.take(12).mapNotNull { mov ->
            val part = partsById[mov.partId] ?: return@mapNotNull null
            val unit = unitsById[part.unitId]
            StockMovementRecord(
                id = mov.id,
                partId = mov.partId,
                partName = part.name,
                partSku = part.sku,
                unitSymbol = unit?.symbol ?: "ad",
                movementType = mov.movementType,
                quantityMilli = mov.quantityMilli,
                sourceLocationName = mov.sourceLocationId?.let { locationsById[it]?.name },
                destinationLocationName = mov.destinationLocationId?.let { locationsById[it]?.name },
                unitCostMinor = mov.unitCostMinor,
                currencyCode = mov.currencyCode,
                referenceId = mov.referenceId,
                reason = mov.reason,
                createdBy = mov.createdBy,
                createdAtMs = mov.createdAtMs
            )
        }

        return InventoryOverviewSnapshot(
            kpis = kpis,
            products = sorted,
            recentMovements = recentRecords,
            categories = catalog.categories.map { CategoryOption(it.id, it.parentCategoryId, it.code, it.name) },
            units = catalog.units.map { UnitOption(it.id, it.code, it.nameTr, it.symbol, it.allowsDecimal) },
            locations = catalog.locations.map { LocationOption(it.id, it.parentLocationId, it.locationCode, it.name) },
            suppliers = aux.suppliers.map { SupplierOption(it.id, it.supplierCode, it.companyName, it.defaultCurrency, it.leadTimeDays) }
        )
    }

    private fun buildProductDetail(
        part: PartEntity,
        detail: RawDetailTuple,
        refs: RawRefTuple
    ): ProductDetailSnapshot {
        val categoriesById = refs.categories.associateBy { it.id }
        val unitsById = refs.units.associateBy { it.id }
        val locationsById = refs.locations.associateBy { it.id }
        val suppliersById = refs.suppliers.associateBy { it.id }

        val unit = unitsById[part.unitId]
        val prefSupplierPart = detail.supplierParts.firstOrNull { it.isPreferred } ?: detail.supplierParts.firstOrNull()
        val prefSupplier = prefSupplierPart?.supplierId?.let { suppliersById[it] }

        val summary = toProductSummary(
            part = part,
            balances = detail.balances,
            category = part.categoryId?.let { categoriesById[it] },
            unit = unit,
            locationsById = locationsById,
            preferredSupplier = prefSupplier
        )

        val locationBreakdown = detail.balances
            .sortedByDescending { it.availableMilli }
            .map { bal ->
                val loc = locationsById[bal.locationId]
                LocationStockBreakdown(
                    locationId = bal.locationId,
                    locationCode = loc?.locationCode ?: bal.locationId,
                    locationName = loc?.name ?: bal.locationId,
                    onHandMilli = bal.onHandMilli,
                    reservedMilli = bal.reservedMilli,
                    availableMilli = bal.availableMilli,
                    incomingMilli = bal.incomingMilli,
                    lastMovementAtMs = bal.lastMovementAtMs
                )
            }

        val movementRecords = detail.movements.map { mov ->
            StockMovementRecord(
                id = mov.id,
                partId = mov.partId,
                partName = part.name,
                partSku = part.sku,
                unitSymbol = unit?.symbol ?: "ad",
                movementType = mov.movementType,
                quantityMilli = mov.quantityMilli,
                sourceLocationName = mov.sourceLocationId?.let { locationsById[it]?.name },
                destinationLocationName = mov.destinationLocationId?.let { locationsById[it]?.name },
                unitCostMinor = mov.unitCostMinor,
                currencyCode = mov.currencyCode,
                referenceId = mov.referenceId,
                reason = mov.reason,
                createdBy = mov.createdBy,
                createdAtMs = mov.createdAtMs
            )
        }

        val supplierLinks = detail.supplierParts.mapNotNull { sp ->
            val sup = suppliersById[sp.supplierId] ?: return@mapNotNull null
            ProductSupplierLink(
                supplierId = sup.id,
                supplierCode = sup.supplierCode,
                companyName = sup.companyName,
                supplierSku = sp.supplierSku,
                minimumOrderQtyMilli = sp.minimumOrderQtyMilli,
                packSizeMilli = sp.packSizeMilli,
                leadTimeDays = sp.leadTimeDays,
                lastPurchasePriceMinor = sp.lastPurchasePriceMinor,
                currencyCode = sp.currencyCode,
                isPreferred = sp.isPreferred
            )
        }

        val attrs = detail.attributes.map {
            ProductAttributeItem(it.attributeKey, it.labelTr, it.dataType, it.valueText, it.unit)
        }

        val insight = StockStatusEngine.evaluateDeterministicInsight(
            availableMilli = summary.availableMilli,
            incomingMilli = summary.incomingMilli,
            minimumStockMilli = part.minimumStockMilli,
            reorderPointMilli = part.reorderPointMilli,
            targetStockMilli = part.targetStockMilli,
            maximumStockMilli = part.maximumStockMilli,
            movements = detail.movements,
            unitSymbol = unit?.symbol ?: "ad"
        )

        return ProductDetailSnapshot(
            summary = summary,
            locations = locationBreakdown,
            movements = movementRecords,
            suppliers = supplierLinks,
            attributes = attrs,
            insight = insight
        )
    }

    private fun toProductSummary(
        part: PartEntity,
        balances: List<StockBalanceEntity>,
        category: PartCategoryEntity?,
        unit: UnitOfMeasureEntity?,
        locationsById: Map<String, StockLocationEntity>,
        preferredSupplier: SupplierEntity?
    ): ProductStockSummary {
        val physical = balances.sumOf { it.onHandMilli }
        val reserved = balances.sumOf { it.reservedMilli }
        val available = balances.sumOf { it.availableMilli }
        val incoming = balances.sumOf { it.incomingMilli }
        val lastMov = balances.maxOfOrNull { it.lastMovementAtMs } ?: part.updatedAtMs
        val primaryLocId = balances.maxByOrNull { it.onHandMilli }?.locationId
        val status = StockStatusEngine.evaluate(
            availableMilli = available,
            incomingMilli = incoming,
            minimumStockMilli = part.minimumStockMilli,
            reorderPointMilli = part.reorderPointMilli,
            targetStockMilli = part.targetStockMilli,
            maximumStockMilli = part.maximumStockMilli
        )
        val totalVal = part.referenceUnitCostMinor?.let { unitCost ->
            MinorMoneyFormatter.computeLineValueMinor(physical, unitCost)
        }

        return ProductStockSummary(
            partId = part.id,
            sku = part.sku,
            name = part.name,
            description = part.description,
            categoryId = part.categoryId,
            categoryName = category?.name,
            unitId = part.unitId,
            unitNameTr = unit?.nameTr ?: "Adet",
            unitSymbol = unit?.symbol ?: "ad",
            primaryBarcode = part.primaryBarcode,
            manufacturer = part.manufacturer,
            physicalMilli = physical,
            reservedMilli = reserved,
            availableMilli = available,
            incomingMilli = incoming,
            minimumStockMilli = part.minimumStockMilli,
            reorderPointMilli = part.reorderPointMilli,
            targetStockMilli = part.targetStockMilli,
            maximumStockMilli = part.maximumStockMilli,
            referenceUnitCostMinor = part.referenceUnitCostMinor,
            currencyCode = part.currencyCode,
            totalValueMinor = totalVal,
            status = status,
            primaryLocationName = primaryLocId?.let { locationsById[it]?.name },
            preferredSupplierName = preferredSupplier?.companyName,
            preferredSupplierId = preferredSupplier?.id,
            lastMovementAtMs = lastMov,
            isArchived = part.isArchived
        )
    }

    private fun mapDomainFailure(fallbackCode: String, ex: Throwable): AppResult.Failure {
        val msg = ex.message.orEmpty()
        val domainCode = when {
            msg.startsWith("DUPLICATE_SKU:") -> "DUPLICATE_SKU"
            msg.startsWith("DUPLICATE_BARCODE:") -> "DUPLICATE_BARCODE"
            msg.startsWith("INSUFFICIENT_AVAILABLE_STOCK:") -> "INSUFFICIENT_AVAILABLE_STOCK"
            msg.startsWith("ADJUSTMENT_BELOW_RESERVED:") -> "ADJUSTMENT_BELOW_RESERVED"
            msg.startsWith("ADJUSTMENT_NO_DIFFERENCE") -> "ADJUSTMENT_NO_DIFFERENCE"
            msg.startsWith("PART_NOT_FOUND:") -> "PART_NOT_FOUND"
            msg.startsWith("LOCATION_NOT_FOUND:") -> "LOCATION_NOT_FOUND"
            else -> fallbackCode
        }
        val err = errorManager.report(
            code = domainCode,
            component = repositoryId,
            technicalMessage = msg.ifEmpty { domainCode },
            severity = if (domainCode == fallbackCode) ErrorSeverity.ERROR else ErrorSeverity.WARNING
        )
        return AppResult.Failure(err)
    }

    private fun startOfTodayEpochMs(): Long {
        val cal = Calendar.getInstance()
        cal.set(Calendar.HOUR_OF_DAY, 0)
        cal.set(Calendar.MINUTE, 0)
        cal.set(Calendar.SECOND, 0)
        cal.set(Calendar.MILLISECOND, 0)
        return cal.timeInMillis
    }

    suspend fun updateMinimumStock(cmd: UpdateMinimumStockCommand): AppResult<UpdateMinimumStockReceipt> =
        withContext(Dispatchers.IO) {
            if (cmd.newMinimumStockMilli < 0L) {
                return@withContext AppResult.Failure(
                    AppError("VALIDATION_NEGATIVE_QUANTITY", repositoryId, "Minimum stok değeri negatif olamaz.")
                )
            }
            runCatching {
                queryMonitor.measure("update_minimum_stock") {
                    database.withTransaction {
                        val part = dao.getPartById(cmd.partId)
                            ?: throw IllegalArgumentException("PART_NOT_FOUND:${cmd.partId}")
                        if (part.maximumStockMilli > 0L && cmd.newMinimumStockMilli > part.maximumStockMilli) {
                            throw IllegalArgumentException("MIN_EXCEEDS_MAX:${cmd.newMinimumStockMilli}>${part.maximumStockMilli}")
                        }
                        val now = System.currentTimeMillis()
                        val previousMin = part.minimumStockMilli
                        val updatedReorder = if (part.reorderPointMilli > 0L && part.reorderPointMilli < cmd.newMinimumStockMilli) {
                            cmd.newMinimumStockMilli
                        } else {
                            part.reorderPointMilli
                        }
                        dao.updatePart(
                            part.copy(
                                minimumStockMilli = cmd.newMinimumStockMilli,
                                reorderPointMilli = updatedReorder,
                                updatedAtMs = now
                            )
                        )
                        UpdateMinimumStockReceipt(
                            partId = part.id,
                            sku = part.sku,
                            previousMinimumStockMilli = previousMin,
                            newMinimumStockMilli = cmd.newMinimumStockMilli,
                            updatedAtMs = now
                        )
                    }
                }
            }.fold(
                onSuccess = { receipt ->
                    eventDispatcher.publish(
                        CoreEvent.OperationalDomainEvent(
                            eventType = "INVENTORY_THRESHOLD_UPDATED",
                            sourceComponent = repositoryId,
                            entityId = receipt.partId,
                            attributes = mapOf(
                                "sku" to receipt.sku,
                                "previousMinMilli" to receipt.previousMinimumStockMilli,
                                "newMinMilli" to receipt.newMinimumStockMilli,
                                "reason" to cmd.reason
                            )
                        )
                    )
                    AppResult.Success(receipt)
                },
                onFailure = { ex ->
                    AppResult.Failure(
                        AppError(
                            code = "INVENTORY_THRESHOLD_UPDATE_FAILED",
                            component = repositoryId,
                            technicalMessage = ex.message ?: "Minimum stok güncellenemedi."
                        )
                    )
                }
            )
        }

    private data class RawCatalogTuple(
        val parts: List<PartEntity>,
        val balances: List<StockBalanceEntity>,
        val categories: List<PartCategoryEntity>,
        val units: List<UnitOfMeasureEntity>,
        val locations: List<StockLocationEntity>
    )

    private data class RawAuxTuple(
        val suppliers: List<SupplierEntity>,
        val supplierParts: List<SupplierPartEntity>,
        val movements: List<StockMovementEntity>
    )

    private data class RawDetailTuple(
        val part: PartEntity?,
        val balances: List<StockBalanceEntity>,
        val movements: List<StockMovementEntity>,
        val attributes: List<PartAttributeEntity>,
        val supplierParts: List<SupplierPartEntity>
    )

    private data class RawRefTuple(
        val categories: List<PartCategoryEntity>,
        val units: List<UnitOfMeasureEntity>,
        val locations: List<StockLocationEntity>,
        val suppliers: List<SupplierEntity>
    )

    companion object {
        const val DEFAULT_UNIT_PIECE_ID = "uom_piece"
        const val DEFAULT_LOCATION_MAIN_ID = "loc_main_wh"

        private fun defaultUnits(now: Long): List<UnitOfMeasureEntity> = listOf(
            UnitOfMeasureEntity(DEFAULT_UNIT_PIECE_ID, "ADET", "Adet", "adet", false, now),
            UnitOfMeasureEntity("uom_box", "KUTU", "Kutu", "kutu", false, now),
            UnitOfMeasureEntity("uom_pack", "PAKET", "Paket", "paket", false, now),
            UnitOfMeasureEntity("uom_kg", "KG", "Kilogram", "kg", true, now),
            UnitOfMeasureEntity("uom_meter", "M", "Metre", "m", true, now)
        )

        private fun defaultCategories(now: Long): List<PartCategoryEntity> = listOf(
            PartCategoryEntity("cat_elec", null, "ELEKTRONIK", "Elektronik", "Elektronik bileşenler ve kontrol parçaları", true, now),
            PartCategoryEntity("cat_mech", null, "MEKANIK", "Mekanik", "Bağlantı elemanları ve mekanik parçalar", true, now),
            PartCategoryEntity("cat_pack", null, "AMBALAJ", "Ambalaj", "Kutular, poşetler ve koruyucu malzemeler", true, now),
            PartCategoryEntity("cat_cons", null, "SARF", "Sarf Malzeme", "Atölye ve işletme sarf malzemeleri", true, now)
        )

        private fun defaultLocations(now: Long): List<StockLocationEntity> = listOf(
            StockLocationEntity(DEFAULT_LOCATION_MAIN_ID, null, "DEPO-ANA", "Ana Depo", "Merkez stok depolama alanı", true, now),
            StockLocationEntity("loc_a1", DEFAULT_LOCATION_MAIN_ID, "DEPO-A1", "Bölüm A • Raf A1", "Ana depo A bölümü", true, now),
            StockLocationEntity("loc_b1", DEFAULT_LOCATION_MAIN_ID, "DEPO-B1", "Bölüm B • Raf B1", "Ana depo B bölümü", true, now)
        )
    }
}
