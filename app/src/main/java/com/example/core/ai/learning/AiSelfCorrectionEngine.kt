package com.example.core.ai.learning

import com.example.core.ai.access.AICapabilityRegistry
import com.example.core.ai.access.AiToolRequest
import com.example.core.ai.access.ApplicationDataGateway
import com.example.core.ai.audit.AiAuditManager
import com.example.core.ai.database.AiGraphCandidateEntity
import com.example.core.ai.database.AiKnowledgeRepository
import com.example.core.ai.database.AiMemoryRecordEntity
import com.example.core.ai.database.GraphNodeEntity
import com.example.core.ai.governance.AiRiskLevel
import com.example.core.ai.governance.ZaikoUserRole
import com.example.core.ai.knowledge.AiKnowledgeIndexer
import com.example.core.ai.runtime.AiAgentRole
import com.example.core.common.AppResult
import com.example.core.database.UniversalRecordIdentity
import com.example.core.database.ZaikoEntityType
import com.example.core.graph.ApplicationGraphEngine
import java.util.UUID

enum class AiSelfCorrectionCategory(val code: String, val labelTr: String) {
    SOURCE_DATA_MISMATCH("SOURCE_DATA_MISMATCH", "Kaynak Veri Uyuşmazlığı"),
    STALE_INDEX("STALE_INDEX", "Eski İndeks Sürümü"),
    MISSING_INDEX("MISSING_INDEX", "Eksik İndeks Kaydı"),
    DUPLICATE_INDEX("DUPLICATE_INDEX", "Yinelenen İndeks Kaydı"),
    INVALID_GRAPH_EDGE("INVALID_GRAPH_EDGE", "Geçersiz Graf İlişkisi"),
    OUTDATED_MEMORY("OUTDATED_MEMORY", "Güncel Olmayan AI Belleği"),
    INCOMPLETE_RESPONSE("INCOMPLETE_RESPONSE", "Eksik Kanıt / Yanıt")
}

data class AiSelfCorrectionIssue(
    val category: AiSelfCorrectionCategory,
    val targetUri: String,
    val detailTr: String,
    val repaired: Boolean
)

data class AiSelfCorrectionReport(
    val checkedResources: Int,
    val checkedCandidates: Int,
    val detectedIssues: List<AiSelfCorrectionIssue>,
    val repairedDerivedCount: Int,
    val rejectedInvalidCandidateCount: Int,
    val businessDatabaseModified: Boolean = false,
    val evaluatedAtMs: Long = System.currentTimeMillis()
)

/**
 * AI Self-Correction & Consistency Engine (Plan Section 14).
 *
 * Security & Authority Invariant:
 * - Detects mismatches between derived AI structures (`zaiko_ai.db`) and authoritative
 *   operational data (`ApplicationDataGateway` / `ApplicationGraphEngine`).
 * - Repairs ONLY derived AI indices, candidates, and evaluation memories.
 * - NEVER silently modifies authoritative business data in `zaiko_foundation.db`.
 */
class AiSelfCorrectionEngine(
    private val capabilityRegistry: AICapabilityRegistry,
    private val aiRepository: AiKnowledgeRepository,
    private val dataGateway: ApplicationDataGateway,
    private val aiKnowledgeIndexer: AiKnowledgeIndexer,
    private val applicationGraphEngine: ApplicationGraphEngine,
    private val auditManager: AiAuditManager
) {
    suspend fun runScanAndSelfCorrect(autoRepairDerivedOnly: Boolean = true): AiSelfCorrectionReport {
        val now = System.currentTimeMillis()
        val issues = mutableListOf<AiSelfCorrectionIssue>()
        var checkedResources = 0
        var needsFullModuleRebuild = false

        // 1. Check authoritative module records vs derived knowledge_document & ai_indexed_resources
        for (provider in capabilityRegistry.listProviders()) {
            val exported = provider.exportIndexableRecords()
            if (exported !is AppResult.Success) continue

            for (rec in exported.value) {
                checkedResources++
                val entityType = ZaikoEntityType.fromGraphNodeType(rec.entityType) ?: ZaikoEntityType.PRODUCT
                val uri = UniversalRecordIdentity.buildUri(entityType, rec.entityId)
                val docId = "${rec.moduleId}:${rec.entityType}:${rec.entityId}"
                val doc = aiRepository.getKnowledgeDocument(docId)
                val resource = aiRepository.getIndexedResourceByUri(uri)

                if (doc == null || resource == null) {
                    issues.add(
                        AiSelfCorrectionIssue(
                            category = AiSelfCorrectionCategory.MISSING_INDEX,
                            targetUri = uri,
                            detailTr = "${rec.title} için AI arama indeksi veya kaynak kaydı eksik.",
                            repaired = autoRepairDerivedOnly
                        )
                    )
                    needsFullModuleRebuild = true
                    continue
                }

                if (doc.sourceVersion != rec.sourceVersion || resource.resourceVersion != rec.sourceVersion) {
                    issues.add(
                        AiSelfCorrectionIssue(
                            category = AiSelfCorrectionCategory.STALE_INDEX,
                            targetUri = uri,
                            detailTr = "${rec.title} indeks sürümü (${doc.sourceVersion}) kaynak sürümle (${rec.sourceVersion}) uyumsuz.",
                            repaired = autoRepairDerivedOnly
                        )
                    )
                    needsFullModuleRebuild = true
                    continue
                }

                if (rec.entityType == GraphNodeEntity.TYPE_PRODUCT) {
                    val liveRes = dataGateway.executeReadTool(
                        AiToolRequest(
                            toolName = "inventory.get_product_details",
                            moduleId = "inventory",
                            parameters = mapOf("partId" to rec.entityId)
                        )
                    )
                    if (liveRes is AppResult.Success) {
                        val liveStr = liveRes.value.structuredData["product"]?.toString().orEmpty()
                        val liveAvail = Regex("availableMilli=(-?\\d+)").find(liveStr)?.groupValues?.getOrNull(1)
                        val liveMin = Regex("minimumStockMilli=(-?\\d+)").find(liveStr)?.groupValues?.getOrNull(1)
                        val availMismatch = liveAvail != null &&
                            doc.metadataJson.contains("\"availableMilli\"") &&
                            !doc.metadataJson.contains("\"availableMilli\":\"$liveAvail\"")
                        val minMismatch = liveMin != null &&
                            doc.metadataJson.contains("\"minimumStockMilli\"") &&
                            !doc.metadataJson.contains("\"minimumStockMilli\":\"$liveMin\"")
                        if (availMismatch || minMismatch || doc.title != rec.title) {
                            issues.add(
                                AiSelfCorrectionIssue(
                                    category = AiSelfCorrectionCategory.SOURCE_DATA_MISMATCH,
                                    targetUri = uri,
                                    detailTr = "${rec.title} önbellek metni canlı stok veritabanı ile uyuşmuyor; yalnızca AI indeksi yenilenecek.",
                                    repaired = autoRepairDerivedOnly
                                )
                            )
                            needsFullModuleRebuild = true
                        }
                    }
                }
            }
        }

        // 2. Validate AI Knowledge Graph candidates against verified Application Graph & AI Graph nodes
        val allCandidates = aiRepository.listAllCandidates()
        val appNodes = applicationGraphEngine.listActiveNodes().associateBy { it.nodeId }
        var rejectedCandidates = 0
        for (cand in allCandidates) {
            if (cand.verificationStatus == AiGraphCandidateEntity.STATUS_REJECTED) continue
            val srcValid = appNodes.containsKey(cand.sourceNodeId) || aiRepository.getGraphNode(cand.sourceNodeId) != null
            val dstValid = appNodes.containsKey(cand.targetNodeId) || aiRepository.getGraphNode(cand.targetNodeId) != null
            if (!srcValid || !dstValid) {
                issues.add(
                    AiSelfCorrectionIssue(
                        category = AiSelfCorrectionCategory.INVALID_GRAPH_EDGE,
                        targetUri = cand.evidenceSourceUri,
                        detailTr = "Aday graf ilişkisi (${cand.sourceNodeId} -> ${cand.targetNodeId}) geçersiz uç düğüm referansı içeriyor.",
                        repaired = autoRepairDerivedOnly
                    )
                )
                if (autoRepairDerivedOnly) {
                    aiRepository.updateCandidateStatus(
                        candidateId = cand.candidateId,
                        status = AiGraphCandidateEntity.STATUS_REJECTED,
                        rationaleTr = "Otomatik kendi kendini düzeltme: geçersiz uç düğüm referansı nedeniyle reddedildi.",
                        updatedAtMs = now
                    )
                    rejectedCandidates++
                }
            }
        }

        // 3. Rebuild ONLY derived AI indices if mismatches were detected (never touch business tables)
        var repairedDerived = 0
        if (autoRepairDerivedOnly && needsFullModuleRebuild) {
            val results = aiKnowledgeIndexer.rebuildAllModules()
            repairedDerived = results.sumOf { it.indexedDocuments }
        }

        if (issues.isNotEmpty()) {
            aiRepository.upsertMemoryRecord(
                AiMemoryRecordEntity(
                    memoryId = "selfcorr_${UUID.randomUUID().toString().take(8)}",
                    memoryLayer = AiMemoryRecordEntity.LAYER_EVALUATION,
                    moduleId = "ai_core",
                    entityId = null,
                    summaryText = "Kendi kendini düzeltme taraması: ${issues.size} sorun bulundu, $repairedDerived türetilmiş belge yenilendi, $rejectedCandidates geçersiz aday elendi.",
                    payloadJson = "{\"issueCount\":${issues.size},\"repaired\":$repairedDerived,\"rejectedCandidates\":$rejectedCandidates}",
                    importanceScore = 0.85,
                    createdAtMs = now,
                    updatedAtMs = now
                )
            )
            auditManager.logEvent(
                eventType = "AI_SELF_CORRECTION_EXECUTED",
                actorRole = ZaikoUserRole.ADMIN,
                agentRole = AiAgentRole.ARCHITECTURE_AI,
                moduleId = "ai_core",
                toolOrActionName = "self_correction_scan",
                targetEntityId = null,
                decision = AiAuditManager.DECISION_EXECUTED,
                riskLevel = AiRiskLevel.R1_ADVISORY,
                detail = "issues=${issues.size},repairedDerived=$repairedDerived,rejected=$rejectedCandidates"
            )
        }

        return AiSelfCorrectionReport(
            checkedResources = checkedResources,
            checkedCandidates = allCandidates.size,
            detectedIssues = issues,
            repairedDerivedCount = repairedDerived,
            rejectedInvalidCandidateCount = rejectedCandidates,
            businessDatabaseModified = false,
            evaluatedAtMs = now
        )
    }
}
