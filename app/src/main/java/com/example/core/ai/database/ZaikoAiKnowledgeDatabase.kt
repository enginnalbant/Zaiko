package com.example.core.ai.database

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import java.util.Locale

/**
 * Shared Turkish text normalizer for diacritic-tolerant FTS4 indexing and Turkish NLU.
 * Correctly handles Turkish dotted/dotless I (`İ -> i`, `I -> ı`) prior to optional ASCII folding.
 */
object TurkishTextNormalizer {
    private val TR_LOCALE: Locale = Locale.forLanguageTag("tr-TR")
    private val NON_ALNUM = Regex("[^\\p{L}\\p{N}\\s-]+")
    private val MULTI_SPACE = Regex("\\s+")

    fun lowerTr(input: String): String = input.trim().lowercase(TR_LOCALE)

    /**
     * Produces ASCII-folded lowercase text suitable for diacritic-tolerant search matching
     * (`cıvata` <-> `civata`, `çelik` <-> `celik`, `şarj` <-> `sarj`, `ürün` <-> `urun`).
     */
    fun foldTurkish(input: String): String {
        val lower = lowerTr(input)
        val sb = StringBuilder(lower.length)
        for (ch in lower) {
            when (ch) {
                'ç' -> sb.append('c')
                'ğ' -> sb.append('g')
                'ı' -> sb.append('i')
                'ö' -> sb.append('o')
                'ş' -> sb.append('s')
                'ü' -> sb.append('u')
                '\u0307' -> Unit // strip combining dot above from decomposed İ
                else -> sb.append(ch)
            }
        }
        return sb.toString()
    }

    /**
     * Generates combined original-lowercase + Turkish-folded tokens for SQLite FTS4 indexing.
     */
    fun buildSearchableTokens(vararg fields: String?): String {
        val tokens = linkedSetOf<String>()
        fields.filterNotNull().forEach { raw ->
            val cleaned = NON_ALNUM.replace(lowerTr(raw), " ")
            cleaned.split(MULTI_SPACE).filter { it.length >= 2 }.forEach { token ->
                tokens.add(token)
                val folded = foldTurkish(token)
                if (folded.length >= 2) tokens.add(folded)
            }
        }
        return tokens.joinToString(" ")
    }

    /**
     * Sanitizes arbitrary user text into a safe SQLite FTS4 prefix query (never raw SQL injection).
     */
    fun toSafeFtsPrefixQuery(userQuery: String): String {
        val folded = foldTurkish(NON_ALNUM.replace(userQuery, " "))
        val terms = folded.split(MULTI_SPACE)
            .map { it.replace("-", "") }
            .filter { it.length >= 2 }
            .distinct()
            .take(8)
        if (terms.isEmpty()) return ""
        return terms.joinToString(" ") { "$it*" }
    }
}

/**
 * Non-destructive migration registry dedicated to `zaiko_ai.db`.
 */
class AiDatabaseMigrationRegistry(
    val allowDestructiveFallback: Boolean = false
) {
    private val migrations = linkedMapOf<Pair<Int, Int>, Migration>()

    fun register(migration: Migration) {
        migrations[migration.startVersion to migration.endVersion] = migration
    }

    fun allMigrations(): Array<Migration> = migrations.values.toTypedArray()

    fun isContinuousTo(targetVersion: Int): Boolean {
        if (targetVersion <= 1) return true
        for (v in 1 until targetVersion) {
            if (!migrations.containsKey(v to (v + 1))) return false
        }
        return true
    }

    companion object {
        val AI_MIGRATION_1_2 = object : Migration(1, 2) {
            override fun migrate(db: androidx.sqlite.db.SupportSQLiteDatabase) {
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `ai_model_package` (
                        `packageId` TEXT NOT NULL,
                        `modelId` TEXT NOT NULL,
                        `agentRole` TEXT NOT NULL,
                        `version` TEXT NOT NULL,
                        `licenseId` TEXT NOT NULL,
                        `sha256Checksum` TEXT NOT NULL,
                        `runtimeCompatibility` TEXT NOT NULL,
                        `quantization` TEXT NOT NULL,
                        `tokenizerVersion` TEXT NOT NULL,
                        `chatTemplateVersion` TEXT NOT NULL,
                        `toolCallingCompatible` INTEGER NOT NULL,
                        `storageSizeBytes` INTEGER NOT NULL,
                        `lifecycleState` TEXT NOT NULL,
                        `verificationStatus` TEXT NOT NULL,
                        `isActive` INTEGER NOT NULL,
                        `isPreviousKnownGood` INTEGER NOT NULL,
                        `installedAtMs` INTEGER NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`packageId`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_ai_model_package_agentRole_isActive` ON `ai_model_package` (`agentRole`, `isActive`)")
                db.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS `index_ai_model_package_modelId_version` ON `ai_model_package` (`modelId`, `version`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `ai_prompt_version` (
                        `recordId` TEXT NOT NULL,
                        `promptId` TEXT NOT NULL,
                        `version` INTEGER NOT NULL,
                        `scope` TEXT NOT NULL,
                        `content` TEXT NOT NULL,
                        `author` TEXT NOT NULL,
                        `approvalStatus` TEXT NOT NULL,
                        `evaluationPassed` INTEGER NOT NULL,
                        `isActive` INTEGER NOT NULL,
                        `createdAtMs` INTEGER NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`recordId`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_ai_prompt_version_scope_isActive` ON `ai_prompt_version` (`scope`, `isActive`)")
                db.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS `index_ai_prompt_version_promptId_version` ON `ai_prompt_version` (`promptId`, `version`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `ai_workflow_task` (
                        `taskId` TEXT NOT NULL,
                        `userId` TEXT NOT NULL,
                        `conversationId` TEXT,
                        `objectiveTr` TEXT NOT NULL,
                        `planJson` TEXT NOT NULL,
                        `permissionsSnapshot` TEXT NOT NULL,
                        `state` TEXT NOT NULL,
                        `retryCount` INTEGER NOT NULL,
                        `failureReason` TEXT,
                        `resultReferenceJson` TEXT NOT NULL,
                        `idempotencyKey` TEXT NOT NULL,
                        `createdAtMs` INTEGER NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        `completedAtMs` INTEGER,
                        PRIMARY KEY(`taskId`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_ai_workflow_task_state_updatedAtMs` ON `ai_workflow_task` (`state`, `updatedAtMs`)")
                db.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS `index_ai_workflow_task_idempotencyKey` ON `ai_workflow_task` (`idempotencyKey`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `ai_workflow_step` (
                        `stepRecordId` TEXT NOT NULL,
                        `taskId` TEXT NOT NULL,
                        `stepId` TEXT NOT NULL,
                        `stepOrder` INTEGER NOT NULL,
                        `dependsOnJson` TEXT NOT NULL,
                        `toolOrActionName` TEXT NOT NULL,
                        `state` TEXT NOT NULL,
                        `checkpointJson` TEXT NOT NULL,
                        `errorCode` TEXT,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`stepRecordId`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_ai_workflow_step_taskId_stepOrder` ON `ai_workflow_step` (`taskId`, `stepOrder`)")
            }
        }

        val AI_MIGRATION_2_3 = object : Migration(2, 3) {
            override fun migrate(db: androidx.sqlite.db.SupportSQLiteDatabase) {
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `ai_indexed_resources` (
                        `resourceId` TEXT NOT NULL,
                        `sourceUri` TEXT NOT NULL,
                        `sourceDatabase` TEXT NOT NULL,
                        `sourceTable` TEXT NOT NULL,
                        `sourceEntityType` TEXT NOT NULL,
                        `sourceEntityId` TEXT NOT NULL,
                        `moduleId` TEXT NOT NULL,
                        `resourceVersion` INTEGER NOT NULL,
                        `contentHash` TEXT NOT NULL,
                        `indexProfile` TEXT NOT NULL,
                        `searchPermissions` TEXT NOT NULL,
                        `lastSourceUpdateMs` INTEGER NOT NULL,
                        `lastIndexedAtMs` INTEGER NOT NULL,
                        `indexStatus` TEXT NOT NULL,
                        PRIMARY KEY(`resourceId`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS `index_ai_indexed_resources_sourceUri` ON `ai_indexed_resources` (`sourceUri`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_ai_indexed_resources_moduleId_indexStatus` ON `ai_indexed_resources` (`moduleId`, `indexStatus`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_ai_indexed_resources_sourceEntityType` ON `ai_indexed_resources` (`sourceEntityType`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `ai_processed_source_events` (
                        `id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
                        `sourceInstallationId` TEXT NOT NULL,
                        `eventId` TEXT NOT NULL,
                        `eventType` TEXT NOT NULL,
                        `entityUri` TEXT,
                        `entityVersion` INTEGER NOT NULL,
                        `processedAtMs` INTEGER NOT NULL,
                        `processingStatus` TEXT NOT NULL
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS `index_ai_processed_source_events_sourceInstallationId_eventId` ON `ai_processed_source_events` (`sourceInstallationId`, `eventId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_ai_processed_source_events_processedAtMs` ON `ai_processed_source_events` (`processedAtMs`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `ai_graph_candidates` (
                        `candidateId` TEXT NOT NULL,
                        `sourceNodeId` TEXT NOT NULL,
                        `relationType` TEXT NOT NULL,
                        `targetNodeId` TEXT NOT NULL,
                        `evidenceSourceUri` TEXT NOT NULL,
                        `extractionMethod` TEXT NOT NULL,
                        `confidenceScore` REAL NOT NULL,
                        `verificationStatus` TEXT NOT NULL,
                        `rationaleTr` TEXT NOT NULL,
                        `createdAtMs` INTEGER NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`candidateId`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_ai_graph_candidates_verificationStatus_updatedAtMs` ON `ai_graph_candidates` (`verificationStatus`, `updatedAtMs`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_ai_graph_candidates_sourceNodeId` ON `ai_graph_candidates` (`sourceNodeId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_ai_graph_candidates_targetNodeId` ON `ai_graph_candidates` (`targetNodeId`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `ai_document_chunks` (
                        `chunkId` TEXT NOT NULL,
                        `sourceUri` TEXT NOT NULL,
                        `assetId` TEXT NOT NULL,
                        `chunkIndex` INTEGER NOT NULL,
                        `pageOrSheetRef` TEXT NOT NULL,
                        `contentText` TEXT NOT NULL,
                        `normalizedText` TEXT NOT NULL,
                        `contentHash` TEXT NOT NULL,
                        `extractorVersion` TEXT NOT NULL,
                        `createdAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`chunkId`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_ai_document_chunks_sourceUri` ON `ai_document_chunks` (`sourceUri`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_ai_document_chunks_assetId` ON `ai_document_chunks` (`assetId`)")
                db.execSQL("CREATE UNIQUE INDEX IF NOT EXISTS `index_ai_document_chunks_assetId_chunkIndex` ON `ai_document_chunks` (`assetId`, `chunkIndex`)")
            }
        }

        fun defaultRegistry(): AiDatabaseMigrationRegistry = AiDatabaseMigrationRegistry(
            allowDestructiveFallback = false
        ).apply {
            register(AI_MIGRATION_1_2)
            register(AI_MIGRATION_2_3)
        }
    }
}

@Database(
    entities = [
        AiModelRegistryEntity::class,
        AiCapabilityEntity::class,
        AiToolRegistryEntity::class,
        KnowledgeDocumentEntity::class,
        KnowledgeDocumentFtsEntity::class,
        KnowledgeIndexStateEntity::class,
        GraphNodeEntity::class,
        GraphEdgeEntity::class,
        GraphEvidenceEntity::class,
        AiConversationEntity::class,
        AiConversationMessageEntity::class,
        AiUserPreferenceEntity::class,
        AiMemoryRecordEntity::class,
        AiRecommendationEntity::class,
        AiUserFeedbackEntity::class,
        AiLearningPatternEntity::class,
        AiForecastEvaluationEntity::class,
        AiActionDraftEntity::class,
        AiAuditEventEntity::class,
        AiModelPackageEntity::class,
        AiPromptVersionEntity::class,
        AiWorkflowTaskEntity::class,
        AiWorkflowStepEntity::class,
        AiIndexedResourceEntity::class,
        AiProcessedSourceEventEntity::class,
        AiGraphCandidateEntity::class,
        AiDocumentChunkEntity::class
    ],
    version = ZaikoAiKnowledgeDatabase.CURRENT_SCHEMA_VERSION,
    exportSchema = false
)
abstract class ZaikoAiKnowledgeDatabase : RoomDatabase() {
    abstract fun aiDao(): ZaikoAiDao

    companion object {
        const val DATABASE_NAME = "zaiko_ai.db"
        const val CURRENT_SCHEMA_VERSION = 3

        val REGISTERED_AI_TABLES = setOf(
            "ai_model_registry",
            "ai_capability_registry",
            "ai_tool_registry",
            "knowledge_document",
            "knowledge_document_fts",
            "knowledge_index_state",
            "graph_node",
            "graph_edge",
            "graph_evidence",
            "ai_conversation",
            "ai_conversation_message",
            "ai_user_preference",
            "ai_memory_record",
            "ai_recommendation_record",
            "ai_user_feedback",
            "ai_learning_pattern",
            "ai_forecast_evaluation",
            "ai_action_draft",
            "ai_audit_event",
            "ai_model_package",
            "ai_prompt_version",
            "ai_workflow_task",
            "ai_workflow_step",
            "ai_indexed_resources",
            "ai_processed_source_events",
            "ai_graph_candidates",
            "ai_document_chunks"
        )

        fun build(
            context: Context,
            migrationRegistry: AiDatabaseMigrationRegistry = AiDatabaseMigrationRegistry.defaultRegistry(),
            inMemoryForTests: Boolean = false
        ): ZaikoAiKnowledgeDatabase {
            val builder = if (inMemoryForTests) {
                Room.inMemoryDatabaseBuilder(context.applicationContext, ZaikoAiKnowledgeDatabase::class.java)
                    .allowMainThreadQueries()
            } else {
                Room.databaseBuilder(
                    context.applicationContext,
                    ZaikoAiKnowledgeDatabase::class.java,
                    DATABASE_NAME
                ).setJournalMode(RoomDatabase.JournalMode.WRITE_AHEAD_LOGGING)
            }
            val migrations = migrationRegistry.allMigrations()
            if (migrations.isNotEmpty()) {
                builder.addMigrations(*migrations)
            }
            return builder.build()
        }
    }
}
