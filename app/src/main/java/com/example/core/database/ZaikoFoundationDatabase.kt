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
 * Infrastructure-only Room entities.
 * Blueprint Section 9.2 strictly prohibits creating stock, supplier, purchase, or inventory tables in Phase 1.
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
}

@Database(
    entities = [
        SchemaMetadataEntity::class,
        DiagnosticEventEntity::class,
        BackupRecordEntity::class,
        OptimizationAuditEntity::class
    ],
    version = ZaikoFoundationDatabase.CURRENT_SCHEMA_VERSION,
    exportSchema = false
)
abstract class ZaikoFoundationDatabase : RoomDatabase() {
    abstract fun foundationDao(): FoundationDao

    companion object {
        const val DATABASE_NAME = "zaiko_foundation.db"
        const val CURRENT_SCHEMA_VERSION = 1

        /**
         * Explicit infrastructure table allow-list validated by ArchitectureValidator
         * to guarantee zero premature business tables exist in Phase 1.
         */
        val ALLOWED_PHASE1_TABLES = setOf(
            "schema_metadata",
            "diagnostic_event",
            "backup_record",
            "optimization_audit"
        )
    }
}
