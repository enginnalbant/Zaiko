package com.example.core.database

import android.content.Context
import androidx.room.Room
import androidx.room.migration.Migration
import androidx.room.withTransaction
import androidx.sqlite.db.SupportSQLiteDatabase
import com.example.core.common.AppError
import com.example.core.common.AppResult
import com.example.core.common.ErrorManager
import com.example.core.common.ErrorSeverity
import com.example.core.contracts.RepositoryContract
import com.example.core.contracts.TransactionBoundary
import com.example.core.contracts.ValidationResult
import com.example.core.events.CoreEvent
import com.example.core.events.EventDispatcher
import com.example.core.events.EventOutboxRecord
import com.example.core.events.EventOutboxStore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import java.io.File

/**
 * Registry managing explicit non-destructive migrations.
 * Destructive fallback migrations are strictly prohibited.
 */
class MigrationRegistry(
    private val migrations: List<Migration> = emptyList()
) {
    val allowDestructiveFallback: Boolean = false

    fun registeredMigrations(): Array<Migration> = migrations.toTypedArray()

    fun validateContinuity(targetVersion: Int): ValidationResult {
        if (allowDestructiveFallback) {
            return ValidationResult.invalid("DESTRUCTIVE_MIGRATION_FORBIDDEN", "Destructive migrations are disallowed")
        }
        if (targetVersion <= 1) return ValidationResult.valid()
        val byStart = migrations.associateBy { it.startVersion }
        var cursor = 1
        while (cursor < targetVersion) {
            val step = byStart[cursor]
                ?: return ValidationResult.invalid(
                    "MIGRATION_GAP",
                    "Missing explicit migration starting at version $cursor"
                )
            if (step.endVersion <= cursor) {
                return ValidationResult.invalid("MIGRATION_CYCLE", "Invalid migration target ${step.endVersion}")
            }
            cursor = step.endVersion
        }
        return ValidationResult.valid()
    }

    companion object {
        /**
         * Non-destructive Phase 2 schema migration adding the Core Event Outbox table.
         */
        val MIGRATION_1_2: Migration = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `event_outbox` (
                        `eventId` TEXT NOT NULL,
                        `eventType` TEXT NOT NULL,
                        `sourceComponent` TEXT NOT NULL,
                        `entityId` TEXT,
                        `payloadVersion` INTEGER NOT NULL,
                        `correlationId` TEXT,
                        `payloadJson` TEXT NOT NULL,
                        `status` TEXT NOT NULL,
                        `occurredAtMs` INTEGER NOT NULL,
                        `processedAtMs` INTEGER,
                        PRIMARY KEY(`eventId`)
                    )
                    """.trimIndent()
                )
                db.execSQL(
                    "CREATE INDEX IF NOT EXISTS `index_event_outbox_status_occurredAtMs` ON `event_outbox` (`status`, `occurredAtMs`)"
                )
                db.execSQL(
                    "CREATE INDEX IF NOT EXISTS `index_event_outbox_eventType` ON `event_outbox` (`eventType`)"
                )
            }
        }

        /**
         * Non-destructive Phase 4 schema migration adding the Inventory & Supplier relational foundation.
         */
        val MIGRATION_2_3: Migration = object : Migration(2, 3) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `part_category` (
                        `id` TEXT NOT NULL,
                        `parentCategoryId` TEXT,
                        `code` TEXT NOT NULL,
                        `name` TEXT NOT NULL,
                        `description` TEXT NOT NULL,
                        `isActive` INTEGER NOT NULL,
                        `createdAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`id`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS `index_part_category_code` ON `part_category` (`code`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_part_category_parentCategoryId` ON `part_category` (`parentCategoryId`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `unit_of_measure` (
                        `id` TEXT NOT NULL,
                        `code` TEXT NOT NULL,
                        `nameTr` TEXT NOT NULL,
                        `symbol` TEXT NOT NULL,
                        `allowsDecimal` INTEGER NOT NULL,
                        `createdAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`id`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS `index_unit_of_measure_code` ON `unit_of_measure` (`code`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `stock_location` (
                        `id` TEXT NOT NULL,
                        `parentLocationId` TEXT,
                        `locationCode` TEXT NOT NULL,
                        `name` TEXT NOT NULL,
                        `description` TEXT NOT NULL,
                        `isActive` INTEGER NOT NULL,
                        `createdAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`id`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS `index_stock_location_locationCode` ON `stock_location` (`locationCode`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_stock_location_parentLocationId` ON `stock_location` (`parentLocationId`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `supplier` (
                        `id` TEXT NOT NULL,
                        `supplierCode` TEXT NOT NULL,
                        `companyName` TEXT NOT NULL,
                        `contactName` TEXT NOT NULL,
                        `phone` TEXT NOT NULL,
                        `email` TEXT NOT NULL,
                        `defaultCurrency` TEXT NOT NULL,
                        `leadTimeDays` INTEGER NOT NULL,
                        `isActive` INTEGER NOT NULL,
                        `createdAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`id`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS `index_supplier_supplierCode` ON `supplier` (`supplierCode`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `part` (
                        `id` TEXT NOT NULL,
                        `sku` TEXT NOT NULL,
                        `name` TEXT NOT NULL,
                        `normalizedSearchText` TEXT NOT NULL,
                        `description` TEXT NOT NULL,
                        `categoryId` TEXT,
                        `unitId` TEXT NOT NULL,
                        `primaryBarcode` TEXT,
                        `manufacturer` TEXT NOT NULL,
                        `manufacturerCode` TEXT NOT NULL,
                        `minimumStockMilli` INTEGER NOT NULL,
                        `maximumStockMilli` INTEGER NOT NULL,
                        `reorderPointMilli` INTEGER NOT NULL,
                        `targetStockMilli` INTEGER NOT NULL,
                        `referenceUnitCostMinor` INTEGER,
                        `currencyCode` TEXT NOT NULL,
                        `isActive` INTEGER NOT NULL,
                        `isArchived` INTEGER NOT NULL,
                        `createdAtMs` INTEGER NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`id`),
                        FOREIGN KEY(`categoryId`) REFERENCES `part_category`(`id`) ON UPDATE NO ACTION ON DELETE SET NULL,
                        FOREIGN KEY(`unitId`) REFERENCES `unit_of_measure`(`id`) ON UPDATE NO ACTION ON DELETE RESTRICT
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS `index_part_sku` ON `part` (`sku`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_part_primaryBarcode` ON `part` (`primaryBarcode`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_part_categoryId` ON `part` (`categoryId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_part_unitId` ON `part` (`unitId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_part_normalizedSearchText` ON `part` (`normalizedSearchText`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_part_isActive` ON `part` (`isActive`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `stock_item` (
                        `id` TEXT NOT NULL,
                        `partId` TEXT NOT NULL,
                        `locationId` TEXT NOT NULL,
                        `supplierId` TEXT,
                        `quantityOnHandMilli` INTEGER NOT NULL,
                        `quantityReservedMilli` INTEGER NOT NULL,
                        `status` TEXT NOT NULL,
                        `unitCostMinor` INTEGER,
                        `currencyCode` TEXT NOT NULL,
                        `receivedAtMs` INTEGER NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`id`),
                        FOREIGN KEY(`partId`) REFERENCES `part`(`id`) ON UPDATE NO ACTION ON DELETE RESTRICT,
                        FOREIGN KEY(`locationId`) REFERENCES `stock_location`(`id`) ON UPDATE NO ACTION ON DELETE RESTRICT
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_stock_item_partId` ON `stock_item` (`partId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_stock_item_locationId` ON `stock_item` (`locationId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_stock_item_supplierId` ON `stock_item` (`supplierId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_stock_item_status` ON `stock_item` (`status`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `stock_balance` (
                        `id` TEXT NOT NULL,
                        `partId` TEXT NOT NULL,
                        `locationId` TEXT NOT NULL,
                        `onHandMilli` INTEGER NOT NULL,
                        `reservedMilli` INTEGER NOT NULL,
                        `availableMilli` INTEGER NOT NULL,
                        `incomingMilli` INTEGER NOT NULL,
                        `lastMovementAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`id`),
                        FOREIGN KEY(`partId`) REFERENCES `part`(`id`) ON UPDATE NO ACTION ON DELETE RESTRICT,
                        FOREIGN KEY(`locationId`) REFERENCES `stock_location`(`id`) ON UPDATE NO ACTION ON DELETE RESTRICT
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS `index_stock_balance_partId_locationId` ON `stock_balance` (`partId`, `locationId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_stock_balance_locationId` ON `stock_balance` (`locationId`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `stock_movement` (
                        `id` TEXT NOT NULL,
                        `partId` TEXT NOT NULL,
                        `stockItemId` TEXT,
                        `movementType` TEXT NOT NULL,
                        `quantityMilli` INTEGER NOT NULL,
                        `sourceLocationId` TEXT,
                        `destinationLocationId` TEXT,
                        `unitCostMinor` INTEGER,
                        `currencyCode` TEXT NOT NULL,
                        `referenceId` TEXT,
                        `referenceType` TEXT,
                        `reason` TEXT NOT NULL,
                        `createdBy` TEXT NOT NULL,
                        `idempotencyKey` TEXT NOT NULL,
                        `createdAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`id`),
                        FOREIGN KEY(`partId`) REFERENCES `part`(`id`) ON UPDATE NO ACTION ON DELETE RESTRICT
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_stock_movement_partId_createdAtMs` ON `stock_movement` (`partId`, `createdAtMs`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_stock_movement_stockItemId_createdAtMs` ON `stock_movement` (`stockItemId`, `createdAtMs`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_stock_movement_movementType` ON `stock_movement` (`movementType`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_stock_movement_referenceId_referenceType` ON `stock_movement` (`referenceId`, `referenceType`)")
                db.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS `index_stock_movement_idempotencyKey` ON `stock_movement` (`idempotencyKey`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `supplier_part` (
                        `id` TEXT NOT NULL,
                        `partId` TEXT NOT NULL,
                        `supplierId` TEXT NOT NULL,
                        `supplierSku` TEXT NOT NULL,
                        `minimumOrderQtyMilli` INTEGER NOT NULL,
                        `packSizeMilli` INTEGER NOT NULL,
                        `leadTimeDays` INTEGER NOT NULL,
                        `lastPurchasePriceMinor` INTEGER,
                        `currencyCode` TEXT NOT NULL,
                        `isPreferred` INTEGER NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`id`),
                        FOREIGN KEY(`partId`) REFERENCES `part`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE,
                        FOREIGN KEY(`supplierId`) REFERENCES `supplier`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS `index_supplier_part_supplierId_partId` ON `supplier_part` (`supplierId`, `partId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_supplier_part_partId` ON `supplier_part` (`partId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_supplier_part_supplierSku` ON `supplier_part` (`supplierSku`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `part_attribute` (
                        `id` TEXT NOT NULL,
                        `partId` TEXT NOT NULL,
                        `attributeKey` TEXT NOT NULL,
                        `labelTr` TEXT NOT NULL,
                        `dataType` TEXT NOT NULL,
                        `valueText` TEXT NOT NULL,
                        `unit` TEXT NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`id`),
                        FOREIGN KEY(`partId`) REFERENCES `part`(`id`) ON UPDATE NO ACTION ON DELETE CASCADE
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS `index_part_attribute_partId_attributeKey` ON `part_attribute` (`partId`, `attributeKey`)")
            }
        }

        /**
         * Non-destructive Schema v3 -> v4 migration adding the verified Application Graph,
         * Asset Storage Registry, and Searchable Screen/Workflow Registries.
         */
        val MIGRATION_3_4: Migration = object : Migration(3, 4) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `app_graph_nodes` (
                        `nodeId` TEXT NOT NULL,
                        `entityGlobalId` TEXT NOT NULL,
                        `entityType` TEXT NOT NULL,
                        `localEntityId` TEXT NOT NULL,
                        `displayLabel` TEXT NOT NULL,
                        `metadataJson` TEXT NOT NULL,
                        `isActive` INTEGER NOT NULL,
                        `createdAtMs` INTEGER NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`nodeId`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS `index_app_graph_nodes_entityGlobalId` ON `app_graph_nodes` (`entityGlobalId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_app_graph_nodes_entityType` ON `app_graph_nodes` (`entityType`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_app_graph_nodes_isActive` ON `app_graph_nodes` (`isActive`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `app_graph_edges` (
                        `edgeId` TEXT NOT NULL,
                        `sourceNodeId` TEXT NOT NULL,
                        `relationType` TEXT NOT NULL,
                        `targetNodeId` TEXT NOT NULL,
                        `sourceEventId` TEXT,
                        `validFromMs` INTEGER NOT NULL,
                        `validUntilMs` INTEGER,
                        `createdAtMs` INTEGER NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`edgeId`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_app_graph_edges_sourceNodeId_relationType` ON `app_graph_edges` (`sourceNodeId`, `relationType`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_app_graph_edges_targetNodeId_relationType` ON `app_graph_edges` (`targetNodeId`, `relationType`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_app_graph_edges_validUntilMs` ON `app_graph_edges` (`validUntilMs`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `app_graph_edge_sources` (
                        `sourceRecordId` TEXT NOT NULL,
                        `edgeId` TEXT NOT NULL,
                        `sourceTable` TEXT NOT NULL,
                        `recordId` TEXT NOT NULL,
                        `recordedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`sourceRecordId`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_app_graph_edge_sources_edgeId` ON `app_graph_edge_sources` (`edgeId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_app_graph_edge_sources_sourceTable_recordId` ON `app_graph_edge_sources` (`sourceTable`, `recordId`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `app_asset` (
                        `assetId` TEXT NOT NULL,
                        `globalId` TEXT NOT NULL,
                        `fileName` TEXT NOT NULL,
                        `mimeType` TEXT NOT NULL,
                        `categoryDir` TEXT NOT NULL,
                        `relativePath` TEXT NOT NULL,
                        `sha256Hash` TEXT NOT NULL,
                        `fileSizeBytes` INTEGER NOT NULL,
                        `widthPx` INTEGER,
                        `heightPx` INTEGER,
                        `sourceType` TEXT NOT NULL,
                        `ownerEntityType` TEXT,
                        `ownerEntityId` TEXT,
                        `assetVersion` INTEGER NOT NULL,
                        `processingStatus` TEXT NOT NULL,
                        `ocrText` TEXT,
                        `extractedBarcode` TEXT,
                        `createdAtMs` INTEGER NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`assetId`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS `index_app_asset_globalId` ON `app_asset` (`globalId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_app_asset_sha256Hash` ON `app_asset` (`sha256Hash`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_app_asset_ownerEntityType_ownerEntityId` ON `app_asset` (`ownerEntityType`, `ownerEntityId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_app_asset_processingStatus` ON `app_asset` (`processingStatus`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `app_asset_version` (
                        `versionId` TEXT NOT NULL,
                        `assetId` TEXT NOT NULL,
                        `versionNumber` INTEGER NOT NULL,
                        `relativePath` TEXT NOT NULL,
                        `sha256Hash` TEXT NOT NULL,
                        `fileSizeBytes` INTEGER NOT NULL,
                        `createdAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`versionId`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS `index_app_asset_version_assetId_versionNumber` ON `app_asset_version` (`assetId`, `versionNumber`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `app_screen_registry` (
                        `screenId` TEXT NOT NULL,
                        `globalId` TEXT NOT NULL,
                        `moduleId` TEXT NOT NULL,
                        `screenNameTr` TEXT NOT NULL,
                        `descriptionTr` TEXT NOT NULL,
                        `route` TEXT NOT NULL,
                        `availableActionsJson` TEXT NOT NULL,
                        `relatedEntitiesJson` TEXT NOT NULL,
                        `searchKeywords` TEXT NOT NULL,
                        `helpContentTr` TEXT NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`screenId`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS `index_app_screen_registry_globalId` ON `app_screen_registry` (`globalId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_app_screen_registry_moduleId` ON `app_screen_registry` (`moduleId`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `app_workflow_definition` (
                        `workflowId` TEXT NOT NULL,
                        `globalId` TEXT NOT NULL,
                        `moduleId` TEXT NOT NULL,
                        `titleTr` TEXT NOT NULL,
                        `purposeTr` TEXT NOT NULL,
                        `stepSequenceTr` TEXT NOT NULL,
                        `validationRulesTr` TEXT NOT NULL,
                        `requiredPermissions` TEXT NOT NULL,
                        `relatedScreenId` TEXT NOT NULL,
                        `searchKeywords` TEXT NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`workflowId`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS `index_app_workflow_definition_globalId` ON `app_workflow_definition` (`globalId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_app_workflow_definition_moduleId` ON `app_workflow_definition` (`moduleId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_app_workflow_definition_relatedScreenId` ON `app_workflow_definition` (`relatedScreenId`)")
            }
        }

        val MIGRATION_4_5: Migration = object : Migration(4, 5) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `inv_product_identifier` (
                        `identifierId` TEXT NOT NULL,
                        `partId` TEXT NOT NULL,
                        `identifierType` TEXT NOT NULL,
                        `rawValue` TEXT NOT NULL,
                        `normalizedValue` TEXT NOT NULL,
                        `supplierId` TEXT,
                        `isPrimary` INTEGER NOT NULL,
                        `status` TEXT NOT NULL,
                        `createdAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`identifierId`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_inv_product_identifier_partId` ON `inv_product_identifier` (`partId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_inv_product_identifier_normalizedValue` ON `inv_product_identifier` (`normalizedValue`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `inv_attribute_definition` (
                        `attributeKey` TEXT NOT NULL,
                        `labelTr` TEXT NOT NULL,
                        `dataType` TEXT NOT NULL,
                        `unit` TEXT NOT NULL,
                        `allowedValuesJson` TEXT NOT NULL,
                        `categoryCode` TEXT,
                        `required` INTEGER NOT NULL,
                        `createdAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`attributeKey`)
                    )
                    """.trimIndent()
                )

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `inv_stock_saved_view` (
                        `viewId` TEXT NOT NULL,
                        `ownerUserId` TEXT NOT NULL,
                        `scope` TEXT NOT NULL,
                        `nameTr` TEXT NOT NULL,
                        `filtersJson` TEXT NOT NULL,
                        `sortJson` TEXT NOT NULL,
                        `columnsJson` TEXT NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`viewId`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_inv_stock_saved_view_scope` ON `inv_stock_saved_view` (`scope`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `inv_movement_draft` (
                        `draftId` TEXT NOT NULL,
                        `movementType` TEXT NOT NULL,
                        `sourceLocationId` TEXT,
                        `destinationLocationId` TEXT,
                        `referenceNo` TEXT NOT NULL,
                        `reason` TEXT NOT NULL,
                        `linesJson` TEXT NOT NULL,
                        `status` TEXT NOT NULL,
                        `idempotencyKey` TEXT,
                        `createdAtMs` INTEGER NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`draftId`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_inv_movement_draft_status` ON `inv_movement_draft` (`status`)")
            }
        }

        fun defaultMigrations(): List<Migration> = listOf(MIGRATION_1_2, MIGRATION_2_3, MIGRATION_3_4, MIGRATION_4_5)

        fun withDefaultMigrations(): MigrationRegistry = MigrationRegistry(defaultMigrations())
    }
}

data class QueryMetricsSnapshot(
    val totalQueries: Int = 0,
    val failedQueries: Int = 0,
    val slowQueries: Int = 0,
    val lastQueryMs: Long = 0L,
    val averageLatencyMs: Long = 0L,
    val maxLatencyMs: Long = 0L,
    val lastIntegrityOk: Boolean = true,
    val lastIntegrityCheckMs: Long = 0L
)

/**
 * Lightweight, event-driven database query latency, slow-query, and reliability monitor.
 */
class QueryMonitor(
    private val eventDispatcher: EventDispatcher,
    private val slowQueryThresholdMsProvider: () -> Long = { DEFAULT_SLOW_QUERY_THRESHOLD_MS }
) {
    private var totalLatencyMs: Long = 0L
    private val _metrics = MutableStateFlow(QueryMetricsSnapshot())
    val metrics: StateFlow<QueryMetricsSnapshot> = _metrics.asStateFlow()

    suspend fun <T> measure(operationName: String, block: suspend () -> T): T {
        val startNs = System.nanoTime()
        return try {
            val result = block()
            val elapsedMs = ((System.nanoTime() - startNs) / 1_000_000L).coerceAtLeast(0L)
            record(operationName, elapsedMs, succeeded = true)
            result
        } catch (t: Throwable) {
            val elapsedMs = ((System.nanoTime() - startNs) / 1_000_000L).coerceAtLeast(0L)
            record(operationName, elapsedMs, succeeded = false)
            throw t
        }
    }

    fun recordExternalMeasurement(operationName: String, elapsedMs: Long, succeeded: Boolean) {
        record(operationName, elapsedMs.coerceAtLeast(0L), succeeded)
    }

    fun recordIntegrityResult(passed: Boolean, checkedAtMs: Long) {
        _metrics.value = _metrics.value.copy(
            lastIntegrityOk = passed,
            lastIntegrityCheckMs = checkedAtMs
        )
    }

    private fun record(operationName: String, elapsedMs: Long, succeeded: Boolean) {
        val thresholdMs = slowQueryThresholdMsProvider().coerceAtLeast(1L)
        val isSlow = elapsedMs >= thresholdMs
        val current = _metrics.value
        val nextCount = current.totalQueries + 1
        val nextFailed = current.failedQueries + if (succeeded) 0 else 1
        val nextSlow = current.slowQueries + if (isSlow) 1 else 0
        totalLatencyMs += elapsedMs
        val avg = if (nextCount > 0) totalLatencyMs / nextCount else 0L
        _metrics.value = current.copy(
            totalQueries = nextCount,
            failedQueries = nextFailed,
            slowQueries = nextSlow,
            lastQueryMs = elapsedMs,
            averageLatencyMs = avg,
            maxLatencyMs = maxOf(current.maxLatencyMs, elapsedMs)
        )
        eventDispatcher.publish(
            CoreEvent.DatabaseQueryMeasured(
                operationName = operationName,
                durationMs = elapsedMs,
                succeeded = succeeded
            )
        )
        if (isSlow) {
            eventDispatcher.publish(
                CoreEvent.DatabaseSlowQuery(
                    operationName = operationName,
                    durationMs = elapsedMs,
                    thresholdMs = thresholdMs
                )
            )
        }
    }

    companion object {
        const val DEFAULT_SLOW_QUERY_THRESHOLD_MS = 120L
    }
}

data class DatabaseIntegrityReport(
    val isHealthy: Boolean,
    val pragmaResult: String,
    val schemaVersion: Int,
    val checkLatencyMs: Long,
    val databaseSizeBytes: Long,
    val checkedAtMs: Long
)

/**
 * Room-backed durable EventOutboxStore wired into EventDispatcher during Phase 2 bootstrap.
 */
class RoomEventOutboxStore(
    private val repository: DatabaseInfrastructureRepository
) : EventOutboxStore {
    override suspend fun persist(record: EventOutboxRecord): AppResult<Unit> =
        repository.persistOutboxEvent(record)

    override suspend fun listPending(limit: Int): List<EventOutboxRecord> =
        repository.listPendingOutboxEvents(limit)

    override suspend fun markProcessed(eventId: String, processedAtMs: Long): AppResult<Unit> =
        repository.markOutboxEventProcessed(eventId, processedAtMs)

    override suspend fun countPending(): Int =
        repository.countPendingOutboxEvents()
}

/**
 * Central Repository & Transaction Manager wrapping ZaikoFoundationDatabase.
 * Ensures UI and ViewModels never access DAOs directly.
 */
class DatabaseInfrastructureRepository(
    private val context: Context,
    private val database: ZaikoFoundationDatabase,
    val migrationRegistry: MigrationRegistry,
    val queryMonitor: QueryMonitor,
    private val errorManager: ErrorManager
) : RepositoryContract, TransactionBoundary {

    override val repositoryId: String = "database_infrastructure_repository"
    private val dao: FoundationDao = database.foundationDao()

    val schemaMetadata: Flow<SchemaMetadataEntity?> = dao.observeSchemaMetadata()
    val recentDiagnostics: Flow<List<DiagnosticEventEntity>> = dao.observeRecentDiagnostics(25)
    val backupRecords: Flow<List<BackupRecordEntity>> = dao.observeBackupRecords(10)
    val optimizationAudits: Flow<List<OptimizationAuditEntity>> = dao.observeOptimizationAudits(15)
    val pendingOutboxCount: Flow<Int> = dao.observePendingEventOutboxCount()

    override suspend fun <T> runInTransaction(block: suspend () -> T): AppResult<T> =
        withContext(Dispatchers.IO) {
            runCatching {
                queryMonitor.measure("room_transaction") {
                    database.withTransaction { block() }
                }
            }.fold(
                onSuccess = { AppResult.Success(it) },
                onFailure = { ex ->
                    val err = errorManager.report(
                        code = "DB_TRANSACTION_FAILED",
                        component = "DatabaseInfrastructureRepository",
                        technicalMessage = ex.message ?: "Room transaction failed",
                        severity = ErrorSeverity.ERROR
                    )
                    AppResult.Failure(err)
                }
            )
        }

    suspend fun initializeMetadata(architectureVersion: String): AppResult<Unit> =
        runInTransaction {
            val existing = dao.getSchemaMetadata()
            val now = System.currentTimeMillis()
            if (existing == null ||
                existing.schemaVersion != ZaikoFoundationDatabase.CURRENT_SCHEMA_VERSION ||
                existing.architectureVersion != architectureVersion
            ) {
                dao.upsertSchemaMetadata(
                    SchemaMetadataEntity(
                        id = 1,
                        schemaVersion = ZaikoFoundationDatabase.CURRENT_SCHEMA_VERSION,
                        architectureVersion = architectureVersion,
                        lastIntegrityStatus = existing?.lastIntegrityStatus ?: "OK",
                        lastIntegrityCheckMs = existing?.lastIntegrityCheckMs ?: now,
                        updatedAtMs = now
                    )
                )
            }
        }

    suspend fun runIntegrityCheck(): AppResult<DatabaseIntegrityReport> = withContext(Dispatchers.IO) {
        val startNs = System.nanoTime()
        runCatching {
            val pragmaResult = queryMonitor.measure("pragma_quick_check") {
                val sqliteDb = database.openHelper.readableDatabase
                sqliteDb.query("PRAGMA quick_check").use { cursor ->
                    if (cursor.moveToFirst()) cursor.getString(0) ?: "unknown" else "empty"
                }
            }
            val elapsedMs = ((System.nanoTime() - startNs) / 1_000_000L).coerceAtLeast(0L)
            val ok = pragmaResult.equals("ok", ignoreCase = true)
            val now = System.currentTimeMillis()
            val dbFile = resolveDatabaseFile()
            val sizeBytes = if (dbFile.exists()) dbFile.length() else 0L

            queryMonitor.recordIntegrityResult(ok, now)
            val existing = dao.getSchemaMetadata()
            dao.upsertSchemaMetadata(
                SchemaMetadataEntity(
                    id = 1,
                    schemaVersion = ZaikoFoundationDatabase.CURRENT_SCHEMA_VERSION,
                    architectureVersion = existing?.architectureVersion ?: "2.0.0",
                    lastIntegrityStatus = if (ok) "OK" else "CORRUPT",
                    lastIntegrityCheckMs = now,
                    updatedAtMs = now
                )
            )
            DatabaseIntegrityReport(
                isHealthy = ok,
                pragmaResult = pragmaResult,
                schemaVersion = ZaikoFoundationDatabase.CURRENT_SCHEMA_VERSION,
                checkLatencyMs = elapsedMs,
                databaseSizeBytes = sizeBytes,
                checkedAtMs = now
            )
        }.fold(
            onSuccess = { AppResult.Success(it) },
            onFailure = { ex ->
                val err = errorManager.report(
                    code = "DB_INTEGRITY_CHECK_ERROR",
                    component = "DatabaseInfrastructureRepository",
                    technicalMessage = ex.message ?: "PRAGMA quick_check failed"
                )
                AppResult.Failure(err)
            }
        )
    }

    /**
     * Flushes WAL journal into the primary SQLite file prior to creating a consistent backup snapshot.
     */
    suspend fun prepareForBackupSnapshot(): AppResult<File> = withContext(Dispatchers.IO) {
        runCatching {
            queryMonitor.measure("wal_checkpoint_truncate") {
                val sqliteDb = database.openHelper.writableDatabase
                sqliteDb.query("PRAGMA wal_checkpoint(TRUNCATE)").use { cursor ->
                    cursor.moveToFirst()
                }
            }
            resolveDatabaseFile()
        }.fold(
            onSuccess = { AppResult.Success(it) },
            onFailure = { ex ->
                val err = errorManager.report(
                    code = "DB_CHECKPOINT_FAILED",
                    component = "DatabaseInfrastructureRepository",
                    technicalMessage = ex.message ?: "WAL checkpoint failed"
                )
                AppResult.Failure(err)
            }
        )
    }

    suspend fun logDiagnosticEvent(
        category: String,
        severity: String,
        eventCode: String,
        component: String,
        sanitizedSummary: String,
        metricValue: Double? = null,
        durationMs: Long? = null
    ): AppResult<Long> = withContext(Dispatchers.IO) {
        runCatching {
            queryMonitor.measure("insert_diagnostic_event") {
                val id = dao.insertDiagnosticEvent(
                    DiagnosticEventEntity(
                        category = category,
                        severity = severity,
                        eventCode = eventCode,
                        component = component,
                        metricValue = metricValue,
                        durationMs = durationMs,
                        sanitizedSummary = sanitizedSummary.take(240),
                        occurredAtMs = System.currentTimeMillis()
                    )
                )
                dao.pruneDiagnosticEvents(keepCount = 200)
                id
            }
        }.fold(
            onSuccess = { AppResult.Success(it) },
            onFailure = { ex ->
                val err = errorManager.report(
                    code = "DB_DIAGNOSTIC_LOG_ERROR",
                    component = "DatabaseInfrastructureRepository",
                    technicalMessage = ex.message ?: "Failed to persist diagnostic event"
                )
                AppResult.Failure(err)
            }
        )
    }

    suspend fun recordBackup(record: BackupRecordEntity): AppResult<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            queryMonitor.measure("insert_backup_record") {
                dao.insertBackupRecord(record)
            }
        }.fold(
            onSuccess = { AppResult.Success(Unit) },
            onFailure = { ex ->
                val err = errorManager.report(
                    code = "DB_BACKUP_RECORD_ERROR",
                    component = "DatabaseInfrastructureRepository",
                    technicalMessage = ex.message ?: "Failed to persist backup record"
                )
                AppResult.Failure(err)
            }
        )
    }

    suspend fun recordOptimizationAudit(audit: OptimizationAuditEntity): AppResult<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            queryMonitor.measure("upsert_optimization_audit") {
                dao.upsertOptimizationAudit(audit)
            }
        }.fold(
            onSuccess = { AppResult.Success(Unit) },
            onFailure = { ex ->
                val err = errorManager.report(
                    code = "DB_OPTIMIZATION_AUDIT_ERROR",
                    component = "DatabaseInfrastructureRepository",
                    technicalMessage = ex.message ?: "Failed to record optimization audit"
                )
                AppResult.Failure(err)
            }
        )
    }

    suspend fun persistOutboxEvent(record: EventOutboxRecord): AppResult<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            queryMonitor.measure("insert_event_outbox") {
                dao.insertEventOutbox(
                    EventOutboxEntity(
                        eventId = record.eventId,
                        eventType = record.eventType,
                        sourceComponent = record.sourceComponent,
                        entityId = record.entityId,
                        payloadVersion = record.payloadVersion,
                        correlationId = record.correlationId,
                        payloadJson = record.payloadJson,
                        status = record.status,
                        occurredAtMs = record.occurredAtMs,
                        processedAtMs = record.processedAtMs
                    )
                )
            }
        }.fold(
            onSuccess = { AppResult.Success(Unit) },
            onFailure = { ex ->
                val err = errorManager.report(
                    code = "DB_OUTBOX_PERSIST_ERROR",
                    component = "DatabaseInfrastructureRepository",
                    technicalMessage = ex.message ?: "Failed to persist outbox event"
                )
                AppResult.Failure(err)
            }
        )
    }

    suspend fun listPendingOutboxEvents(limit: Int = 50): List<EventOutboxRecord> = withContext(Dispatchers.IO) {
        runCatching {
            queryMonitor.measure("list_pending_outbox") {
                dao.getPendingEventOutbox(limit).map { entity ->
                    EventOutboxRecord(
                        eventId = entity.eventId,
                        eventType = entity.eventType,
                        sourceComponent = entity.sourceComponent,
                        entityId = entity.entityId,
                        payloadVersion = entity.payloadVersion,
                        correlationId = entity.correlationId,
                        payloadJson = entity.payloadJson,
                        status = entity.status,
                        occurredAtMs = entity.occurredAtMs,
                        processedAtMs = entity.processedAtMs
                    )
                }
            }
        }.getOrDefault(emptyList())
    }

    suspend fun markOutboxEventProcessed(eventId: String, processedAtMs: Long): AppResult<Unit> = withContext(Dispatchers.IO) {
        runCatching {
            queryMonitor.measure("mark_outbox_processed") {
                dao.markEventOutboxProcessed(eventId, processedAtMs)
            }
        }.fold(
            onSuccess = { AppResult.Success(Unit) },
            onFailure = { ex ->
                val err = errorManager.report(
                    code = "DB_OUTBOX_ACK_ERROR",
                    component = "DatabaseInfrastructureRepository",
                    technicalMessage = ex.message ?: "Failed to acknowledge outbox event"
                )
                AppResult.Failure(err)
            }
        )
    }

    suspend fun countPendingOutboxEvents(): Int = withContext(Dispatchers.IO) {
        runCatching { dao.countPendingEventOutbox() }.getOrDefault(0)
    }

    suspend fun countDiagnosticEvents(): Int = withContext(Dispatchers.IO) {
        runCatching { queryMonitor.measure("count_diagnostics") { dao.countDiagnosticEvents() } }.getOrDefault(0)
    }

    fun resolveDatabaseFile(): File = context.getDatabasePath(ZaikoFoundationDatabase.DATABASE_NAME)

    fun databaseSizeBytes(): Long {
        val file = resolveDatabaseFile()
        return if (file.exists()) file.length() else 0L
    }

    fun close() {
        if (database.isOpen) {
            database.close()
        }
    }

    companion object {
        fun buildDatabase(
            context: Context,
            migrationRegistry: MigrationRegistry,
            inMemoryForTests: Boolean = false
        ): ZaikoFoundationDatabase {
            val builder = if (inMemoryForTests) {
                Room.inMemoryDatabaseBuilder(context, ZaikoFoundationDatabase::class.java)
            } else {
                Room.databaseBuilder(
                    context,
                    ZaikoFoundationDatabase::class.java,
                    ZaikoFoundationDatabase.DATABASE_NAME
                ).setJournalMode(androidx.room.RoomDatabase.JournalMode.WRITE_AHEAD_LOGGING)
            }
            val migrations = migrationRegistry.registeredMigrations()
            if (migrations.isNotEmpty()) {
                builder.addMigrations(*migrations)
            }
            // Deliberately NO fallbackToDestructiveMigration() — operational data must never be silently dropped.
            return builder.build()
        }
    }
}
