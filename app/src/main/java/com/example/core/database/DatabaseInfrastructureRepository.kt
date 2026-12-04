package com.example.core.database

import android.content.Context
import androidx.room.Room
import androidx.room.migration.Migration
import androidx.room.withTransaction
import com.example.core.common.AppError
import com.example.core.common.AppResult
import com.example.core.common.ErrorManager
import com.example.core.common.ErrorSeverity
import com.example.core.contracts.RepositoryContract
import com.example.core.contracts.TransactionBoundary
import com.example.core.contracts.ValidationResult
import com.example.core.events.CoreEvent
import com.example.core.events.EventDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import java.io.File

/**
 * Registry managing explicit non-destructive migrations.
 * Destructive fallback migrations are strictly prohibited per Blueprint Section 9.3.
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
}

data class QueryMetricsSnapshot(
    val totalQueries: Int = 0,
    val failedQueries: Int = 0,
    val lastQueryMs: Long = 0L,
    val averageLatencyMs: Long = 0L,
    val maxLatencyMs: Long = 0L,
    val lastIntegrityOk: Boolean = true,
    val lastIntegrityCheckMs: Long = 0L
)

/**
 * Lightweight, event-driven database query latency and reliability monitor.
 */
class QueryMonitor(
    private val eventDispatcher: EventDispatcher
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

    fun recordIntegrityResult(passed: Boolean, checkedAtMs: Long) {
        _metrics.value = _metrics.value.copy(
            lastIntegrityOk = passed,
            lastIntegrityCheckMs = checkedAtMs
        )
    }

    private fun record(operationName: String, elapsedMs: Long, succeeded: Boolean) {
        val current = _metrics.value
        val nextCount = current.totalQueries + 1
        val nextFailed = current.failedQueries + if (succeeded) 0 else 1
        totalLatencyMs += elapsedMs
        val avg = if (nextCount > 0) totalLatencyMs / nextCount else 0L
        _metrics.value = current.copy(
            totalQueries = nextCount,
            failedQueries = nextFailed,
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
            if (existing == null || existing.schemaVersion != ZaikoFoundationDatabase.CURRENT_SCHEMA_VERSION) {
                dao.upsertSchemaMetadata(
                    SchemaMetadataEntity(
                        id = 1,
                        schemaVersion = ZaikoFoundationDatabase.CURRENT_SCHEMA_VERSION,
                        architectureVersion = architectureVersion,
                        lastIntegrityStatus = "OK",
                        lastIntegrityCheckMs = now,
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
                    architectureVersion = existing?.architectureVersion ?: "1.0.0",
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

    suspend fun countDiagnosticEvents(): Int = withContext(Dispatchers.IO) {
        runCatching { queryMonitor.measure("count_diagnostics") { dao.countDiagnosticEvents() } }.getOrDefault(0)
    }

    fun resolveDatabaseFile(): File = context.getDatabasePath(ZaikoFoundationDatabase.DATABASE_NAME)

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
                )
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
