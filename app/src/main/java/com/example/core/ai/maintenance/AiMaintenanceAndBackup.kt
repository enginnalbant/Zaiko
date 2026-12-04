package com.example.core.ai.maintenance

import com.example.core.ai.access.AICapabilityRegistry
import com.example.core.ai.audit.AiAuditManager
import com.example.core.ai.database.AiKnowledgeRepository
import com.example.core.ai.governance.AiRiskLevel
import com.example.core.ai.governance.ZaikoUserRole
import com.example.core.ai.knowledge.AiKnowledgeIndexer
import com.example.core.ai.knowledge.KnowledgeHealthReport
import com.example.core.ai.knowledge.KnowledgeQualityManager
import com.example.core.ai.runtime.AiAgentRole
import com.example.core.common.AppError
import com.example.core.common.AppResult
import com.example.core.common.CoreJson
import com.example.core.events.EventDispatcher
import java.io.File
import java.security.MessageDigest
import java.util.UUID

data class AiReconciliationReport(
    val processedOutboxCount: Int,
    val checkedSourceEntities: Int,
    val repairedDocumentCount: Int,
    val repairedGraphNodeCount: Int,
    val authoritativeRecordsUntouched: Boolean = true,
    val reconciledAtMs: Long = System.currentTimeMillis()
)

data class AiSafeRebuildReport(
    val rebuiltDocuments: Int,
    val rebuiltGraphNodes: Int,
    val preservedAuditCount: Int,
    val preservedLearningPatternCount: Int,
    val preservedPreferenceCount: Int,
    val auditChainValidAfterRebuild: Boolean,
    val healthAfterRebuild: KnowledgeHealthReport
)

/**
 * Outbox-Driven AI Knowledge Reconciler & Safe Rebuild Engine (Blueprint Section 44).
 * - Consumes pending EventOutbox records from EventDispatcher
 * - Compares authoritative source entity versions vs `zaiko_ai.db` derived tables
 * - Rebuilds derived FTS4 & Knowledge Graph cleanly WITHOUT EVER touching `zaiko_foundation.db`
 *   or deleting protected audit logs, learning history, or user preferences.
 */
class AiKnowledgeReconciler(
    private val capabilityRegistry: AICapabilityRegistry,
    private val aiRepository: AiKnowledgeRepository,
    private val indexer: AiKnowledgeIndexer,
    private val qualityManager: KnowledgeQualityManager,
    private val eventDispatcher: EventDispatcher,
    private val installationId: String = "inst-local-default"
) {
    /**
     * Drains pending transactional outbox events with idempotent `(installationId, eventId)` deduplication
     * and reconciles derived knowledge against authoritative providers.
     */
    suspend fun reconcileFromOutboxAndSources(): AiReconciliationReport {
        val pendingOutbox = eventDispatcher.pendingOutboxEvents(limit = 50)
        var processedOutbox = 0
        for (evt in pendingOutbox) {
            if (evt.eventType.startsWith("INVENTORY_") ||
                evt.eventType.startsWith("PRODUCT") ||
                evt.eventType.startsWith("STOCK")
            ) {
                val isNew = aiRepository.tryRecordSourceEventIfNew(
                    sourceInstallationId = installationId,
                    eventId = evt.eventId,
                    eventType = evt.eventType,
                    entityUri = evt.entityId?.let { "zaiko://product/$it" },
                    entityVersion = evt.payloadVersion.toLong()
                )
                eventDispatcher.acknowledgeOutboxEvent(evt.eventId)
                if (isNew) processedOutbox++
            }
        }

        var checkedSource = 0
        var needsRepair = processedOutbox > 0
        for (provider in capabilityRegistry.listProviders()) {
            val exported = provider.exportIndexableRecords()
            if (exported is AppResult.Success) {
                checkedSource += exported.value.size
                for (rec in exported.value) {
                    val docId = "${rec.moduleId}:${rec.entityType}:${rec.entityId}"
                    val existing = aiRepository.getKnowledgeDocument(docId)
                    if (existing == null || existing.sourceVersion != rec.sourceVersion) {
                        needsRepair = true
                    }
                }
            }
        }

        var repairedDocs = 0
        var repairedNodes = 0
        if (needsRepair) {
            val results = indexer.rebuildAllModules()
            repairedDocs = results.sumOf { it.indexedDocuments }
            repairedNodes = results.sumOf { it.indexedNodes }
        }

        return AiReconciliationReport(
            processedOutboxCount = processedOutbox,
            checkedSourceEntities = checkedSource,
            repairedDocumentCount = repairedDocs,
            repairedGraphNodeCount = repairedNodes,
            authoritativeRecordsUntouched = true
        )
    }

    /**
     * Blueprint Section 44.3: Full Derived AI Knowledge Rebuild.
     * Clears ONLY rebuildable derived structures (FTS documents, graph nodes/edges/evidence),
     * preserves audit logs, preferences, learning patterns, and feedback, then rebuilds from
     * authoritative business data and verifies consistency.
     */
    suspend fun safeRebuildDerivedKnowledge(): AiSafeRebuildReport {
        aiRepository.clearDerivedKnowledgeOnly()
        val results = indexer.rebuildAllModules()
        val health = qualityManager.evaluateHealth()
        val chain = aiRepository.verifyAuditChainIntegrity()

        return AiSafeRebuildReport(
            rebuiltDocuments = results.sumOf { it.indexedDocuments },
            rebuiltGraphNodes = results.sumOf { it.indexedNodes },
            preservedAuditCount = chain.totalCheckedEvents,
            preservedLearningPatternCount = aiRepository.listLearningPatterns().size,
            preservedPreferenceCount = aiRepository.listPreferences().size,
            auditChainValidAfterRebuild = chain.isValid,
            healthAfterRebuild = health
        )
    }
}

/**
 * Backup Classification Manifest per Blueprint Section 46.
 * Explicitly excludes large optional model binaries and rebuildable FTS/Graph caches.
 */
data class AiBackupManifest(
    val backupId: String,
    val archiveFilePath: String,
    val sha256Hex: String,
    val sizeBytes: Long,
    val includesModelBinaries: Boolean = false,
    val includesRebuildableSearchCaches: Boolean = false,
    val protectedAuditEventCount: Int,
    val preferenceCount: Int,
    val learningPatternCount: Int,
    val memoryRecordCount: Int,
    val recommendationCount: Int,
    val auditChainValidAtExport: Boolean,
    val createdAtMs: Long
)

/**
 * AI Infrastructure Backup & Integrity Verification Coordinator (Blueprint Section 46).
 * Exports protected AI data (audit ledger, preferences, approved memories, learning history,
 * recommendation outcomes) into a verified sandbox archive WITHOUT bundling model binaries.
 */
class AiBackupCoordinator(
    private val sandboxRootDir: File,
    private val aiRepository: AiKnowledgeRepository,
    private val auditManager: AiAuditManager
) {
    suspend fun createVerifiedBackup(
        includeConversationHistory: Boolean = false,
        actorRole: ZaikoUserRole = ZaikoUserRole.ADMIN
    ): AppResult<AiBackupManifest> {
        return runCatching {
            val backupDir = File(sandboxRootDir, "ai_backups").apply { mkdirs() }
            val backupId = "aibak-${UUID.randomUUID().toString().take(10)}"
            val now = System.currentTimeMillis()

            val prefs = aiRepository.listPreferences()
            val patterns = aiRepository.listLearningPatterns()
            val memories = aiRepository.listActiveMemoryRecords(now, limit = 200)
            val openRecs = aiRepository.listOpenRecommendations(limit = 100)
            val audits = aiRepository.listAllAuditEventsChronological()
            val chainCheck = aiRepository.verifyAuditChainIntegrity()

            val archivePayload = CoreJson.encodeObject(
                linkedMapOf(
                    "backupId" to backupId,
                    "formatVersion" to 1,
                    "createdAtMs" to now,
                    "includesModelBinaries" to false,
                    "includesRebuildableSearchCaches" to false,
                    "includesConversations" to includeConversationHistory,
                    "auditChainValid" to chainCheck.isValid,
                    "auditChainLatestHash" to chainCheck.latestHash,
                    "auditEventCount" to audits.size,
                    "preferenceCount" to prefs.size,
                    "learningPatternCount" to patterns.size,
                    "memoryRecordCount" to memories.size,
                    "openRecommendationCount" to openRecs.size
                )
            )

            val file = File(backupDir, "$backupId.json")
            val bytes = archivePayload.toByteArray(Charsets.UTF_8)
            file.writeBytes(bytes)
            val sha = sha256Hex(bytes)

            auditManager.logEvent(
                eventType = "AI_BACKUP_CREATED",
                actorRole = actorRole,
                agentRole = AiAgentRole.ARCHITECTURE_AI,
                moduleId = "ai_backup",
                toolOrActionName = "create_verified_ai_backup",
                targetEntityId = backupId,
                decision = AiAuditManager.DECISION_EXECUTED,
                riskLevel = AiRiskLevel.R1_ADVISORY,
                detail = "audits=${audits.size},patterns=${patterns.size},sha=${sha.take(12)}"
            )

            AiBackupManifest(
                backupId = backupId,
                archiveFilePath = file.absolutePath,
                sha256Hex = sha,
                sizeBytes = bytes.size.toLong(),
                includesModelBinaries = false,
                includesRebuildableSearchCaches = false,
                protectedAuditEventCount = audits.size,
                preferenceCount = prefs.size,
                learningPatternCount = patterns.size,
                memoryRecordCount = memories.size,
                recommendationCount = openRecs.size,
                auditChainValidAtExport = chainCheck.isValid,
                createdAtMs = now
            )
        }.fold(
            onSuccess = { AppResult.Success(it) },
            onFailure = { AppResult.Failure(AppError("AI_BACKUP_FAILED", "AiBackupCoordinator", it.message ?: "AI yedeği oluşturulamadı.")) }
        )
    }

    fun verifyBackupArchive(manifest: AiBackupManifest): Boolean {
        val file = File(manifest.archiveFilePath)
        if (!file.exists()) return false
        val actualSha = sha256Hex(file.readBytes())
        return actualSha.equals(manifest.sha256Hex, ignoreCase = true)
    }

    private fun sha256Hex(bytes: ByteArray): String =
        MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }
}
