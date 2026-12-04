package com.example.core.ai.agents

import com.example.core.ai.audit.AiAuditManager
import com.example.core.ai.database.AiGraphCandidateEntity
import com.example.core.ai.database.AiKnowledgeRepository
import com.example.core.ai.database.GraphEdgeEntity
import com.example.core.ai.database.GraphEvidenceEntity
import com.example.core.ai.governance.AiRiskLevel
import com.example.core.ai.governance.ZaikoUserRole
import com.example.core.ai.indexing.DocumentIndexingEngine
import com.example.core.ai.knowledge.AiKnowledgeIndexer
import com.example.core.ai.learning.AiSelfCorrectionEngine
import com.example.core.ai.learning.AiSelfCorrectionReport
import com.example.core.ai.runtime.AiAgentRole
import com.example.core.assets.AssetIntegrityReport
import com.example.core.assets.AssetStorageEngine
import com.example.core.common.AppError
import com.example.core.common.AppResult
import com.example.core.database.DatabaseConnectionManager
import com.example.core.database.DualDatabaseHealthReport
import com.example.core.database.UniversalRecordIdentity
import com.example.core.database.ZaikoEntityType
import com.example.core.events.EventDispatcher
import com.example.core.graph.AppGraphHealthReport
import com.example.core.graph.ApplicationGraphEngine

/**
 * Four Logical Cooperating AI Agent Roles defined by the Dual-Database & Dual-Graph Blueprint (Section 15).
 * Strictly distinct responsibilities; zero LLM dependency for deterministic curation/guardian tasks,
 * and zero direct write access to authoritative business tables.
 */
enum class AiLogicalAgentRole(
    val roleId: String,
    val titleTr: String,
    val scopeSummaryTr: String,
    val requiresLlm: Boolean = false,
    val canWriteBusinessDb: Boolean = false
) {
    ZAIKO_ASSISTANT(
        roleId = "zaiko_assistant",
        titleTr = "Zaiko Asistan",
        scopeSummaryTr = "Türkçe sohbet, rehberlik, hibrit arama ve onaylı işlem taslakları",
        requiresLlm = false,
        canWriteBusinessDb = false
    ),
    DATA_CURATOR(
        roleId = "data_curator",
        titleTr = "Veri Küratörü",
        scopeSummaryTr = "Idempotent outbox işleme, kaynak kaydı senkronizasyonu ve belge parçalama",
        requiresLlm = false,
        canWriteBusinessDb = false
    ),
    KNOWLEDGE_ANALYST(
        roleId = "knowledge_analyst",
        titleTr = "Bilgi Analisti",
        scopeSummaryTr = "Çift graf analizi, aday ilişki doğrulama ve örüntü tespiti",
        requiresLlm = false,
        canWriteBusinessDb = false
    ),
    DATABASE_GUARDIAN(
        roleId = "database_guardian",
        titleTr = "Veritabanı Koruyucusu",
        scopeSummaryTr = "Çift veritabanı sağlığı, varlık SHA-256 doğrulama ve AI kendi kendini düzeltme",
        requiresLlm = false,
        canWriteBusinessDb = false
    )
}

data class AiLogicalAgentStatus(
    val role: AiLogicalAgentRole,
    val active: Boolean,
    val lastRunAtMs: Long?,
    val lastSummaryTr: String
)

data class DataCuratorSyncReport(
    val outboxEventsInspected: Int,
    val newlyProcessedEvents: Int,
    val skippedDuplicateEvents: Int,
    val indexedAssetCount: Int,
    val totalIndexedResources: Int,
    val syncedAtMs: Long = System.currentTimeMillis()
)

data class CandidateValidationReport(
    val checkedCandidates: Int,
    val validatedCount: Int,
    val rejectedCount: Int,
    val evaluatedAtMs: Long = System.currentTimeMillis()
)

data class DatabaseGuardianReport(
    val dualDbHealth: DualDatabaseHealthReport,
    val appGraphHealth: AppGraphHealthReport,
    val assetIntegrity: AssetIntegrityReport,
    val selfCorrectionReport: AiSelfCorrectionReport,
    val overallHealthy: Boolean,
    val checkedAtMs: Long = System.currentTimeMillis()
)

/**
 * Coordinates the 4 specialized logical agent roles across the Dual-Database architecture
 * without exposing raw SQLite business write paths.
 */
class AiAgentRolesCoordinator(
    private val databaseConnectionManager: DatabaseConnectionManager,
    private val applicationGraphEngine: ApplicationGraphEngine,
    private val assetStorageEngine: AssetStorageEngine,
    private val aiRepository: AiKnowledgeRepository,
    private val aiKnowledgeIndexer: AiKnowledgeIndexer,
    private val documentIndexingEngine: DocumentIndexingEngine,
    private val selfCorrectionEngine: AiSelfCorrectionEngine,
    private val eventDispatcher: EventDispatcher,
    private val auditManager: AiAuditManager
) {
    private val lastRuns = mutableMapOf<AiLogicalAgentRole, Pair<Long, String>>()

    /**
     * Logical Role #2 — Data Curator Agent:
     * Drains pending outbox events with strict `(sourceInstallationId, eventId)` idempotency,
     * refreshes module AI indices, and runs the Document Indexing Pipeline on pending assets.
     */
    suspend fun runDataCuratorSync(): DataCuratorSyncReport {
        val pending = eventDispatcher.pendingOutboxEvents(limit = 50)
        var newEvents = 0
        var duplicateEvents = 0
        var needsInventoryReindex = false

        for (evt in pending) {
            val entityUri = evt.entityId?.let { id ->
                when {
                    evt.eventType.startsWith("ASSET") -> UniversalRecordIdentity.buildUri(ZaikoEntityType.ASSET, id)
                    else -> UniversalRecordIdentity.buildUri(ZaikoEntityType.PRODUCT, id)
                }
            }
            val accepted = aiRepository.tryRecordSourceEventIfNew(
                sourceInstallationId = databaseConnectionManager.installationId,
                eventId = evt.eventId,
                eventType = evt.eventType,
                entityUri = entityUri,
                entityVersion = evt.payloadVersion.toLong()
            )
            if (accepted) {
                newEvents++
                if (evt.eventType.startsWith("INVENTORY") ||
                    evt.eventType.startsWith("PRODUCT") ||
                    evt.eventType.startsWith("STOCK")
                ) {
                    needsInventoryReindex = true
                }
            } else {
                duplicateEvents++
            }
            eventDispatcher.acknowledgeOutboxEvent(evt.eventId)
        }

        if (needsInventoryReindex || aiRepository.countIndexedResources() == 0) {
            aiKnowledgeIndexer.rebuildAllModules()
        }
        val indexedAssets = documentIndexingEngine.indexAllPendingAssets()
        val totalResources = aiRepository.countIndexedResources()
        val now = System.currentTimeMillis()

        lastRuns[AiLogicalAgentRole.DATA_CURATOR] = now to
            "Outbox: $newEvents yeni, $duplicateEvents tekrar atlandı • ${indexedAssets.size} varlık indekslendi"

        return DataCuratorSyncReport(
            outboxEventsInspected = pending.size,
            newlyProcessedEvents = newEvents,
            skippedDuplicateEvents = duplicateEvents,
            indexedAssetCount = indexedAssets.size,
            totalIndexedResources = totalResources,
            syncedAtMs = now
        )
    }

    /**
     * Logical Role #3 — Knowledge Analyst Agent:
     * Deterministically checks candidate relationships in `ai_graph_candidates` against verified
     * nodes in Application Graph & AI Graph. Marks valid references `VALIDATED` and broken ones
     * `REJECTED`. Never auto-promotes candidates to verified `app_graph_edges` or `graph_edge`.
     */
    suspend fun validateCandidatesWithKnowledgeAnalyst(): CandidateValidationReport {
        val now = System.currentTimeMillis()
        val candidates = aiRepository.listAllCandidates()
        val appNodes = applicationGraphEngine.listActiveNodes().associateBy { it.nodeId }
        var validated = 0
        var rejected = 0

        for (cand in candidates) {
            if (cand.verificationStatus == AiGraphCandidateEntity.STATUS_PROMOTED ||
                cand.verificationStatus == AiGraphCandidateEntity.STATUS_REJECTED
            ) continue
            val srcExists = appNodes.containsKey(cand.sourceNodeId) || aiRepository.getGraphNode(cand.sourceNodeId) != null
            val dstExists = appNodes.containsKey(cand.targetNodeId) || aiRepository.getGraphNode(cand.targetNodeId) != null
            if (srcExists && dstExists && cand.confidenceScore >= 0.4) {
                aiRepository.updateCandidateStatus(
                    candidateId = cand.candidateId,
                    status = AiGraphCandidateEntity.STATUS_VALIDATED,
                    rationaleTr = "${cand.rationaleTr} [Bilgi Analisti uç düğümleri doğruladı; kullanıcı onayı bekliyor.]",
                    updatedAtMs = now
                )
                validated++
            } else {
                aiRepository.updateCandidateStatus(
                    candidateId = cand.candidateId,
                    status = AiGraphCandidateEntity.STATUS_REJECTED,
                    rationaleTr = "Geçersiz düğüm referansı veya yetersiz güven skoru nedeniyle elendi.",
                    updatedAtMs = now
                )
                rejected++
            }
        }

        lastRuns[AiLogicalAgentRole.KNOWLEDGE_ANALYST] = now to
            "${candidates.size} aday incelendi ($validated doğrulandı, $rejected elendi)"

        return CandidateValidationReport(
            checkedCandidates = candidates.size,
            validatedCount = validated,
            rejectedCount = rejected,
            evaluatedAtMs = now
        )
    }

    /**
     * User-confirmed promotion of an AI candidate relationship into `zaiko_ai.db`'s Knowledge Graph
     * (`graph_edge` + `graph_evidence`). Leaves `zaiko_foundation.db`'s verified Application Graph untouched.
     */
    suspend fun promoteCandidateToAiGraph(
        candidateId: String,
        actorRole: ZaikoUserRole = ZaikoUserRole.ADMIN
    ): AppResult<GraphEdgeEntity> {
        val cand = aiRepository.getGraphCandidate(candidateId)
            ?: return AppResult.Failure(
                AppError("CANDIDATE_NOT_FOUND", "AiAgentRolesCoordinator", "Aday graf ilişkisi bulunamadı.")
            )
        val now = System.currentTimeMillis()
        val edgeId = "${cand.sourceNodeId}|${cand.relationType}|${cand.targetNodeId}"
        val edge = GraphEdgeEntity(
            edgeId = edgeId,
            sourceNodeId = cand.sourceNodeId,
            targetNodeId = cand.targetNodeId,
            relationType = cand.relationType,
            provenance = GraphEdgeEntity.PROVENANCE_CONFIRMED,
            confidence = cand.confidenceScore,
            validFromMs = now,
            validUntilMs = null,
            weight = 1.0,
            metadataJson = "{\"promotedFromCandidate\":\"${cand.candidateId}\"}",
            updatedAtMs = now
        )
        val evidence = GraphEvidenceEntity(
            evidenceId = "ev:cand:${cand.candidateId}",
            edgeId = edgeId,
            sourceModule = "ai_candidate_promotion",
            sourceTable = "ai_graph_candidates",
            sourceRecordId = cand.candidateId,
            factSummary = cand.rationaleTr,
            recordedAtMs = now
        )
        aiRepository.upsertTemporalEdge(edge, evidence, invalidateOtherTargetsForSameRelation = false)
        aiRepository.updateCandidateStatus(
            candidateId = cand.candidateId,
            status = AiGraphCandidateEntity.STATUS_PROMOTED,
            rationaleTr = "Kullanıcı onayıyla AI Bilgi Grafına yükseltildi.",
            updatedAtMs = now
        )
        auditManager.logEvent(
            eventType = "AI_GRAPH_CANDIDATE_PROMOTED",
            actorRole = actorRole,
            agentRole = AiAgentRole.OPERATIONAL_AI,
            moduleId = "ai_knowledge_graph",
            toolOrActionName = "promote_candidate",
            targetEntityId = cand.candidateId,
            decision = AiAuditManager.DECISION_APPROVED,
            riskLevel = AiRiskLevel.R1_ADVISORY,
            detail = "edge=$edgeId"
        )
        return AppResult.Success(edge)
    }

    suspend fun rejectCandidate(
        candidateId: String,
        reasonTr: String = "Kullanıcı tarafından reddedildi"
    ): AppResult<Unit> {
        aiRepository.getGraphCandidate(candidateId)
            ?: return AppResult.Failure(
                AppError("CANDIDATE_NOT_FOUND", "AiAgentRolesCoordinator", "Aday graf ilişkisi bulunamadı.")
            )
        aiRepository.updateCandidateStatus(
            candidateId = candidateId,
            status = AiGraphCandidateEntity.STATUS_REJECTED,
            rationaleTr = reasonTr
        )
        return AppResult.Success(Unit)
    }

    /**
     * Logical Role #4 — Database Guardian Agent:
     * Verifies both DBs, Application Graph integrity, all asset SHA-256 checksums on disk,
     * and runs AI self-correction without modifying business facts.
     */
    suspend fun runDatabaseGuardianCheck(autoRepairAiOnly: Boolean = true): DatabaseGuardianReport {
        val dualDb = databaseConnectionManager.inspectDualHealth()
        val appGraph = applicationGraphEngine.inspectGraphHealth()
        val assets = assetStorageEngine.verifyAllAssets()
        val selfCorr = selfCorrectionEngine.runScanAndSelfCorrect(autoRepairDerivedOnly = autoRepairAiOnly)
        val overallHealthy = dualDb.appDb.integrityOk &&
            dualDb.aiDb.integrityOk &&
            dualDb.physicallySeparated &&
            appGraph.healthy &&
            assets.allHealthy

        val now = System.currentTimeMillis()
        lastRuns[AiLogicalAgentRole.DATABASE_GUARDIAN] = now to
            "Çift DB=${if (overallHealthy) "SAĞLIKLI" else "DİKKAT"} • Varlık=${assets.verifiedCount}/${assets.totalAssets} • Onarılan AI=${selfCorr.repairedDerivedCount}"

        return DatabaseGuardianReport(
            dualDbHealth = dualDb,
            appGraphHealth = appGraph,
            assetIntegrity = assets,
            selfCorrectionReport = selfCorr,
            overallHealthy = overallHealthy,
            checkedAtMs = now
        )
    }

    fun recordAssistantTurn(summaryTr: String) {
        lastRuns[AiLogicalAgentRole.ZAIKO_ASSISTANT] = System.currentTimeMillis() to summaryTr
    }

    fun listAgentStatuses(): List<AiLogicalAgentStatus> = AiLogicalAgentRole.entries.map { role ->
        val run = lastRuns[role]
        AiLogicalAgentStatus(
            role = role,
            active = true,
            lastRunAtMs = run?.first,
            lastSummaryTr = run?.second ?: "Hazır • çevrimdışı deterministik destek"
        )
    }
}
