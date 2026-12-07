package com.example.core.database

import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Index
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.RoomDatabase
import kotlinx.coroutines.flow.Flow

/**
 * Core infrastructure Room entities (Phases 1-2).
 * Strictly excludes business feature tables (stock, inventory, supplier, procurement) until Phase 4.
 */
@Entity(tableName = "schema_metadata")
data class SchemaMetadataEntity(
    @PrimaryKey val id: Int = 1,
    val schemaVersion: Int,
    val architectureVersion: String,
    val lastIntegrityStatus: String,
    val lastIntegrityCheckMs: Long,
    val updatedAtMs: Long
)

@Entity(
    tableName = "diagnostic_event",
    indices = [Index(value = ["occurredAtMs"]), Index(value = ["category"])]
)
data class DiagnosticEventEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val category: String,
    val severity: String,
    val eventCode: String,
    val component: String,
    val metricValue: Double? = null,
    val durationMs: Long? = null,
    val sanitizedSummary: String,
    val occurredAtMs: Long
)

@Entity(
    tableName = "backup_record",
    indices = [Index(value = ["createdAtMs"])]
)
data class BackupRecordEntity(
    @PrimaryKey val archiveId: String,
    val formatVersion: Int,
    val schemaVersion: Int,
    val filePath: String,
    val sizeBytes: Long,
    val sha256Hex: String,
    val encrypted: Boolean,
    val verificationStatus: String,
    val createdAtMs: Long
)

@Entity(
    tableName = "optimization_audit",
    indices = [Index(value = ["createdAtMs"])]
)
data class OptimizationAuditEntity(
    @PrimaryKey val optimizationId: String,
    val targetSettingKey: String,
    val domain: String,
    val previousValue: String,
    val proposedValue: String,
    val policyDecision: String,
    val executionStatus: String,
    val reasonCode: String,
    val createdAtMs: Long,
    val updatedAtMs: Long
)

/**
 * Phase 2 Core Persistent Event Outbox table (added via non-destructive Migration 1 -> 2).
 * Guarantees important operational and core events survive process termination.
 */
@Entity(
    tableName = "event_outbox",
    indices = [
        Index(value = ["status", "occurredAtMs"]),
        Index(value = ["eventType"])
    ]
)
data class EventOutboxEntity(
    @PrimaryKey val eventId: String,
    val eventType: String,
    val sourceComponent: String,
    val entityId: String? = null,
    val payloadVersion: Int = 1,
    val correlationId: String? = null,
    val payloadJson: String,
    val status: String,
    val occurredAtMs: Long,
    val processedAtMs: Long? = null
)

@Dao
interface FoundationDao {
    @Query("SELECT * FROM schema_metadata WHERE id = 1")
    fun observeSchemaMetadata(): Flow<SchemaMetadataEntity?>

    @Query("SELECT * FROM schema_metadata WHERE id = 1")
    suspend fun getSchemaMetadata(): SchemaMetadataEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertSchemaMetadata(metadata: SchemaMetadataEntity)

    @Query("SELECT * FROM diagnostic_event ORDER BY occurredAtMs DESC LIMIT :limit")
    fun observeRecentDiagnostics(limit: Int = 25): Flow<List<DiagnosticEventEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertDiagnosticEvent(event: DiagnosticEventEntity): Long

    @Query("DELETE FROM diagnostic_event WHERE id NOT IN (SELECT id FROM diagnostic_event ORDER BY occurredAtMs DESC LIMIT :keepCount)")
    suspend fun pruneDiagnosticEvents(keepCount: Int = 200)

    @Query("SELECT COUNT(*) FROM diagnostic_event")
    suspend fun countDiagnosticEvents(): Int

    @Query("SELECT * FROM backup_record ORDER BY createdAtMs DESC LIMIT :limit")
    fun observeBackupRecords(limit: Int = 10): Flow<List<BackupRecordEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertBackupRecord(record: BackupRecordEntity)

    @Query("SELECT * FROM optimization_audit ORDER BY createdAtMs DESC LIMIT :limit")
    fun observeOptimizationAudits(limit: Int = 15): Flow<List<OptimizationAuditEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertOptimizationAudit(audit: OptimizationAuditEntity)

    @Query("SELECT * FROM optimization_audit WHERE optimizationId = :id LIMIT 1")
    suspend fun getOptimizationAudit(id: String): OptimizationAuditEntity?

    // Phase 2 Core Event Outbox operations
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertEventOutbox(event: EventOutboxEntity)

    @Query("SELECT * FROM event_outbox WHERE status = 'PENDING' ORDER BY occurredAtMs ASC LIMIT :limit")
    suspend fun getPendingEventOutbox(limit: Int = 50): List<EventOutboxEntity>

    @Query("UPDATE event_outbox SET status = 'PROCESSED', processedAtMs = :processedAtMs WHERE eventId = :eventId")
    suspend fun markEventOutboxProcessed(eventId: String, processedAtMs: Long)

    @Query("SELECT COUNT(*) FROM event_outbox WHERE status = 'PENDING'")
    suspend fun countPendingEventOutbox(): Int

    @Query("SELECT COUNT(*) FROM event_outbox WHERE status = 'PENDING'")
    fun observePendingEventOutboxCount(): Flow<Int>
}

@Database(
    entities = [
        SchemaMetadataEntity::class,
        DiagnosticEventEntity::class,
        BackupRecordEntity::class,
        OptimizationAuditEntity::class,
        EventOutboxEntity::class,
        PartCategoryEntity::class,
        UnitOfMeasureEntity::class,
        StockLocationEntity::class,
        SupplierEntity::class,
        PartEntity::class,
        StockItemEntity::class,
        StockBalanceEntity::class,
        StockMovementEntity::class,
        SupplierPartEntity::class,
        PartAttributeEntity::class,
        AppGraphNodeEntity::class,
        AppGraphEdgeEntity::class,
        AppGraphEdgeSourceEntity::class,
        AppAssetEntity::class,
        AppAssetVersionEntity::class,
        AppScreenRegistryEntity::class,
        AppWorkflowDefinitionEntity::class,
        ProductIdentifierEntity::class,
        AttributeDefinitionEntity::class,
        StockSavedViewEntity::class,
        MovementDraftEntity::class
    ],
    version = ZaikoFoundationDatabase.CURRENT_SCHEMA_VERSION,
    exportSchema = false
)
abstract class ZaikoFoundationDatabase : RoomDatabase() {
    abstract fun foundationDao(): FoundationDao
    abstract fun inventoryDao(): InventoryDao
    abstract fun appGraphAndAssetDao(): AppGraphAndAssetDao
    abstract fun inventoryExpansionDao(): InventoryExpansionDao

    companion object {
        const val DATABASE_NAME = "zaiko_foundation.db"
        const val CURRENT_SCHEMA_VERSION = 5

        val ALLOWED_PHASE1_TABLES = setOf(
            "schema_metadata",
            "diagnostic_event",
            "backup_record",
            "optimization_audit"
        )

        val ALLOWED_CORE_TABLES = ALLOWED_PHASE1_TABLES + "event_outbox"

        val ALLOWED_INVENTORY_TABLES = setOf(
            "part_category",
            "unit_of_measure",
            "stock_location",
            "supplier",
            "part",
            "stock_item",
            "stock_balance",
            "stock_movement",
            "supplier_part",
            "part_attribute"
        )

        val ALLOWED_INFRASTRUCTURE_V4_TABLES = setOf(
            "app_graph_nodes",
            "app_graph_edges",
            "app_graph_edge_sources",
            "app_asset",
            "app_asset_version",
            "app_screen_registry",
            "app_workflow_definition"
        )

        val ALLOWED_INVENTORY_EXPANSION_V5_TABLES = setOf(
            "inv_product_identifier",
            "inv_attribute_definition",
            "inv_stock_saved_view",
            "inv_movement_draft"
        )

        val ALLOWED_ALL_REGISTERED_TABLES = ALLOWED_CORE_TABLES +
            ALLOWED_INVENTORY_TABLES +
            ALLOWED_INFRASTRUCTURE_V4_TABLES +
            ALLOWED_INVENTORY_EXPANSION_V5_TABLES
    }
}
