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
        fun defaultRegistry(): AiDatabaseMigrationRegistry = AiDatabaseMigrationRegistry(
            allowDestructiveFallback = false
        )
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
        AiAuditEventEntity::class
    ],
    version = ZaikoAiKnowledgeDatabase.CURRENT_SCHEMA_VERSION,
    exportSchema = false
)
abstract class ZaikoAiKnowledgeDatabase : RoomDatabase() {
    abstract fun aiDao(): ZaikoAiDao

    companion object {
        const val DATABASE_NAME = "zaiko_ai.db"
        const val CURRENT_SCHEMA_VERSION = 1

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
            "ai_audit_event"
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
                )
            }
            val migrations = migrationRegistry.allMigrations()
            if (migrations.isNotEmpty()) {
                builder.addMigrations(*migrations)
            }
            return builder.build()
        }
    }
}
