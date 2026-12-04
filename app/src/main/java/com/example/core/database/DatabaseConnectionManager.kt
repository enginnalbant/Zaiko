package com.example.core.database

import android.content.Context
import androidx.room.RoomDatabase
import com.example.core.ai.database.ZaikoAiKnowledgeDatabase
import java.io.File
import java.util.UUID

data class DatabaseHealthDetail(
    val databaseName: String,
    val schemaVersion: Int,
    val registeredTableCount: Int,
    val integrityOk: Boolean,
    val pragmaQuickCheck: String,
    val sizeBytes: Long,
    val journalMode: String,
    val foreignKeysEnabled: Boolean
)

data class DualDatabaseHealthReport(
    val appDb: DatabaseHealthDetail,
    val aiDb: DatabaseHealthDetail,
    val physicallySeparated: Boolean,
    val installationId: String,
    val checkedAtMs: Long
)

/**
 * Dual-Database Connection Manager enforcing physical isolation between:
 *  1) Application Database (`zaiko_foundation.db`, Schema v4) — authoritative source of truth
 *  2) AI Knowledge Database (`zaiko_ai.db`, Schema v3) — isolated rebuildable intelligence layer
 *
 * AI packages never receive raw access to `ZaikoFoundationDatabase`; health inspection and WAL
 * maintenance flow strictly through this controlled coordinator.
 */
class DatabaseConnectionManager(
    private val context: Context,
    private val appDatabase: ZaikoFoundationDatabase,
    private val aiDatabase: ZaikoAiKnowledgeDatabase,
    installationIdOverride: String? = null
) {
    val installationId: String = installationIdOverride?.takeIf { it.isNotBlank() }
        ?: loadOrCreateInstallationId(context)

    fun inspectDualHealth(): DualDatabaseHealthReport {
        val now = System.currentTimeMillis()
        val appDetail = inspectSingleDatabase(
            db = appDatabase,
            databaseName = ZaikoFoundationDatabase.DATABASE_NAME,
            expectedSchemaVersion = ZaikoFoundationDatabase.CURRENT_SCHEMA_VERSION,
            registeredTableCount = ZaikoFoundationDatabase.ALLOWED_ALL_REGISTERED_TABLES.size
        )
        val aiDetail = inspectSingleDatabase(
            db = aiDatabase,
            databaseName = ZaikoAiKnowledgeDatabase.DATABASE_NAME,
            expectedSchemaVersion = ZaikoAiKnowledgeDatabase.CURRENT_SCHEMA_VERSION,
            registeredTableCount = ZaikoAiKnowledgeDatabase.REGISTERED_AI_TABLES.size
        )
        return DualDatabaseHealthReport(
            appDb = appDetail,
            aiDb = aiDetail,
            physicallySeparated = ZaikoFoundationDatabase.DATABASE_NAME != ZaikoAiKnowledgeDatabase.DATABASE_NAME,
            installationId = installationId,
            checkedAtMs = now
        )
    }

    fun checkpointWalSafe(): Boolean {
        val appOk = runCatching {
            appDatabase.openHelper.writableDatabase.query("PRAGMA wal_checkpoint(PASSIVE)").use { true }
        }.getOrDefault(false)
        val aiOk = runCatching {
            aiDatabase.openHelper.writableDatabase.query("PRAGMA wal_checkpoint(PASSIVE)").use { true }
        }.getOrDefault(false)
        return appOk && aiOk
    }

    private fun inspectSingleDatabase(
        db: RoomDatabase,
        databaseName: String,
        expectedSchemaVersion: Int,
        registeredTableCount: Int
    ): DatabaseHealthDetail {
        val quickCheck = runCatching {
            db.openHelper.readableDatabase.query("PRAGMA quick_check").use { c ->
                if (c.moveToFirst()) c.getString(0) else "unknown"
            }
        }.getOrElse { "error:${it.message}" }

        val journalMode = runCatching {
            db.openHelper.readableDatabase.query("PRAGMA journal_mode").use { c ->
                if (c.moveToFirst()) c.getString(0) else "unknown"
            }
        }.getOrDefault("unknown")

        val fkEnabled = runCatching {
            db.openHelper.readableDatabase.query("PRAGMA foreign_keys").use { c ->
                c.moveToFirst() && c.getInt(0) == 1
            }
        }.getOrDefault(false)

        val userVersion = runCatching {
            db.openHelper.readableDatabase.version
        }.getOrDefault(expectedSchemaVersion)

        val sizeBytes = runCatching {
            val f = context.getDatabasePath(databaseName)
            if (f.exists()) f.length() else 0L
        }.getOrDefault(0L)

        return DatabaseHealthDetail(
            databaseName = databaseName,
            schemaVersion = userVersion,
            registeredTableCount = registeredTableCount,
            integrityOk = quickCheck.equals("ok", ignoreCase = true) && userVersion == expectedSchemaVersion,
            pragmaQuickCheck = quickCheck,
            sizeBytes = sizeBytes,
            journalMode = journalMode,
            foreignKeysEnabled = fkEnabled
        )
    }

    companion object {
        private const val INSTALLATION_ID_FILE = "zaiko_installation_id.txt"

        private fun loadOrCreateInstallationId(context: Context): String {
            return runCatching {
                val file = File(context.applicationContext.filesDir, INSTALLATION_ID_FILE)
                if (file.exists()) {
                    val existing = file.readText(Charsets.UTF_8).trim()
                    if (existing.isNotEmpty()) return existing
                }
                val generated = "inst-${UUID.randomUUID().toString().take(12)}"
                file.writeText(generated, Charsets.UTF_8)
                generated
            }.getOrElse { "inst-local-fallback" }
        }
    }
}
