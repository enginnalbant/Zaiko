package com.example.core.ai.database

import androidx.room.withTransaction
import com.example.core.common.SensitiveDataRedactor
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.security.MessageDigest
import java.util.UUID

data class GraphTraversalNeighbor(
    val node: GraphNodeEntity,
    val edge: GraphEdgeEntity,
    val hopDistance: Int,
    val evidence: List<GraphEvidenceEntity>
)

data class AuditChainVerificationResult(
    val isValid: Boolean,
    val totalCheckedEvents: Int,
    val firstBrokenSequenceNo: Long? = null,
    val failureReasonCode: String? = null,
    val latestHash: String,
    val verifiedAtMs: Long = System.currentTimeMillis()
)

data class AiDatabaseMetricsSnapshot(
    val knowledgeDocumentCount: Int,
    val graphNodeCount: Int,
    val activeGraphEdgeCount: Int,
    val totalGraphEdgeCount: Int,
    val memoryRecordCount: Int,
    val auditEventCount: Int,
    val securityBlockedCount: Int,
    val indexStates: List<KnowledgeIndexStateEntity>,
    val integrityOk: Boolean
)

/**
 * Repository encapsulating all access to `zaiko_ai.db`.
 * Enforces append-only SHA-256 hash chaining on `ai_audit_event`, temporal edge invalidation
 * on the Knowledge Graph, diacritic-tolerant FTS4 queries, and safe rebuildable index lifecycle.
 */
class AiKnowledgeRepository(
    val database: ZaikoAiKnowledgeDatabase
) {
    private val dao: ZaikoAiDao = database.aiDao()
    private val auditAppendMutex = Mutex()

    // --- Registries ---

    suspend fun upsertModel(model: AiModelRegistryEntity) = dao.upsertModel(model)
    suspend fun listModels(): List<AiModelRegistryEntity> = dao.listModels()
    suspend fun upsertCapabilities(capabilities: List<AiCapabilityEntity>) = dao.upsertCapabilities(capabilities)
    suspend fun listEnabledCapabilities(): List<AiCapabilityEntity> = dao.listEnabledCapabilities()
    suspend fun countCapabilitiesForModule(moduleId: String): Int = dao.countCapabilitiesForModule(moduleId)
    suspend fun upsertTools(tools: List<AiToolRegistryEntity>) = dao.upsertTools(tools)
    suspend fun listEnabledTools(): List<AiToolRegistryEntity> = dao.listEnabledTools()
    suspend fun countToolsForModule(moduleId: String): Int = dao.countToolsForModule(moduleId)

    // --- Knowledge Index & FTS4 ---

    suspend fun upsertKnowledgeDocument(doc: KnowledgeDocumentEntity) {
        database.withTransaction {
            dao.deleteKnowledgeDocumentByDocId(doc.docId)
            dao.insertKnowledgeDocument(doc.copy(rowId = 0L))
        }
    }

    suspend fun getKnowledgeDocument(docId: String): KnowledgeDocumentEntity? =
        dao.getKnowledgeDocument(docId)

    suspend fun clearKnowledgeForModule(moduleId: String) {
        database.withTransaction {
            dao.clearKnowledgeDocumentsForModule(moduleId)
            dao.clearGraphEvidenceForModule(moduleId)
            dao.clearGraphNodesForModule(moduleId)
        }
    }

    suspend fun searchKnowledge(query: String, limit: Int = 20): List<KnowledgeDocumentEntity> {
        val ftsQuery = TurkishTextNormalizer.toSafeFtsPrefixQuery(query)
        if (ftsQuery.isNotBlank()) {
            val ftsHits = runCatching { dao.searchKnowledgeFts(ftsQuery, limit) }.getOrDefault(emptyList())
            if (ftsHits.isNotEmpty()) return ftsHits
        }
        val folded = TurkishTextNormalizer.foldTurkish(query).trim()
        if (folded.isBlank()) return emptyList()
        return dao.searchKnowledgeFallbackLike(folded, limit)
    }

    suspend fun upsertIndexState(state: KnowledgeIndexStateEntity) = dao.upsertIndexState(state)
    suspend fun listIndexStates(): List<KnowledgeIndexStateEntity> = dao.listIndexStates()
    fun observeIndexStates(): Flow<List<KnowledgeIndexStateEntity>> = dao.observeIndexStates()

    // --- Temporal Knowledge Graph ---

    suspend fun upsertGraphNode(node: GraphNodeEntity) = dao.upsertGraphNode(node)
    suspend fun upsertGraphNodes(nodes: List<GraphNodeEntity>) = dao.upsertGraphNodes(nodes)
    suspend fun getGraphNode(nodeId: String): GraphNodeEntity? = dao.getGraphNode(nodeId)
    suspend fun listGraphNodesForModule(moduleId: String): List<GraphNodeEntity> = dao.listGraphNodesForModule(moduleId)

    /**
     * Upserts a temporal graph edge and optionally invalidates superseded outgoing edges of the same
     * relation type (preserving historical provenance instead of destructive deletion).
     */
    suspend fun upsertTemporalEdge(
        edge: GraphEdgeEntity,
        evidence: GraphEvidenceEntity? = null,
        invalidateOtherTargetsForSameRelation: Boolean = false
    ) {
        database.withTransaction {
            if (invalidateOtherTargetsForSameRelation) {
                val active = dao.getActiveOutgoingEdges(edge.sourceNodeId, edge.relationType, edge.updatedAtMs)
                active.filter { it.edgeId != edge.edgeId }.forEach { stale ->
                    dao.invalidateEdge(stale.edgeId, edge.updatedAtMs)
                }
            }
            dao.upsertGraphEdge(edge)
            if (evidence != null) {
                dao.upsertGraphEvidence(evidence)
            }
        }
    }

    suspend fun invalidateEdge(edgeId: String, invalidatedAtMs: Long = System.currentTimeMillis()) {
        dao.invalidateEdge(edgeId, invalidatedAtMs)
    }

    /**
     * Performs bounded multi-hop BFS traversal over active (temporally valid) knowledge graph edges.
     */
    suspend fun traverseRelatedEntities(
        startNodeId: String,
        maxHops: Int = 2,
        nowMs: Long = System.currentTimeMillis(),
        maxResults: Int = 24
    ): List<GraphTraversalNeighbor> {
        val visited = hashSetOf(startNodeId)
        val queue = ArrayDeque<Pair<String, Int>>()
        queue.add(startNodeId to 0)
        val neighbors = mutableListOf<GraphTraversalNeighbor>()

        while (queue.isNotEmpty() && neighbors.size < maxResults) {
            val (currentId, depth) = queue.removeFirst()
            if (depth >= maxHops) continue
            val edges = dao.getActiveEdgesForNode(currentId, nowMs)
            for (edge in edges) {
                if (neighbors.size >= maxResults) break
                val nextId = if (edge.sourceNodeId == currentId) edge.targetNodeId else edge.sourceNodeId
                if (visited.add(nextId)) {
                    val targetNode = dao.getGraphNode(nextId) ?: continue
                    val evidence = dao.listEvidenceForEdge(edge.edgeId)
                    neighbors.add(
                        GraphTraversalNeighbor(
                            node = targetNode,
                            edge = edge,
                            hopDistance = depth + 1,
                            evidence = evidence
                        )
                    )
                    if (depth + 1 < maxHops) {
                        queue.add(nextId to (depth + 1))
                    }
                }
            }
        }
        return neighbors
    }

    // --- Conversations & Multi-Layer Memory ---

    suspend fun upsertConversation(conversation: AiConversationEntity) = dao.upsertConversation(conversation)
    fun observeConversations(limit: Int = 20): Flow<List<AiConversationEntity>> = dao.observeConversations(limit)
    suspend fun getConversation(conversationId: String): AiConversationEntity? = dao.getConversation(conversationId)
    suspend fun insertConversationMessage(message: AiConversationMessageEntity) = dao.insertConversationMessage(message)
    suspend fun listMessagesForConversation(conversationId: String): List<AiConversationMessageEntity> =
        dao.listMessagesForConversation(conversationId)
    fun observeMessagesForConversation(conversationId: String): Flow<List<AiConversationMessageEntity>> =
        dao.observeMessagesForConversation(conversationId)

    suspend fun upsertPreference(pref: AiUserPreferenceEntity) = dao.upsertPreference(pref)
    suspend fun listPreferences(): List<AiUserPreferenceEntity> = dao.listPreferences()
    suspend fun upsertMemoryRecord(record: AiMemoryRecordEntity) = dao.upsertMemoryRecord(record)
    suspend fun listActiveMemoryRecords(nowMs: Long = System.currentTimeMillis(), limit: Int = 50): List<AiMemoryRecordEntity> =
        dao.listActiveMemoryRecords(nowMs, limit)

    /**
     * Clears conversational history, user preferences, and session/workflow memories.
     * Security invariant: NEVER touches `ai_audit_event` or operational tables in `zaiko_foundation.db`.
     */
    suspend fun clearUserMemorySafely() {
        database.withTransaction {
            dao.clearAllConversationMessages()
            dao.clearAllConversations()
            dao.clearPreferences()
            dao.clearMemoryByLayers(
                listOf(
                    AiMemoryRecordEntity.LAYER_SESSION,
                    AiMemoryRecordEntity.LAYER_CONVERSATION,
                    AiMemoryRecordEntity.LAYER_PREFERENCE,
                    AiMemoryRecordEntity.LAYER_WORKFLOW
                )
            )
        }
    }

    // --- Learning, Recommendations & Feedback ---

    suspend fun upsertRecommendation(recommendation: AiRecommendationEntity) = dao.upsertRecommendation(recommendation)
    suspend fun listOpenRecommendations(limit: Int = 30): List<AiRecommendationEntity> = dao.listOpenRecommendations(limit)
    suspend fun updateRecommendationStatus(recommendationId: String, status: String, resolvedAtMs: Long) =
        dao.updateRecommendationStatus(recommendationId, status, resolvedAtMs)
    suspend fun insertFeedback(feedback: AiUserFeedbackEntity) = dao.insertFeedback(feedback)
    suspend fun listRecentFeedback(limit: Int = 50): List<AiUserFeedbackEntity> = dao.listRecentFeedback(limit)
    suspend fun getLearningPattern(moduleId: String, patternKey: String): AiLearningPatternEntity? =
        dao.getLearningPattern(moduleId, patternKey)
    suspend fun upsertLearningPattern(pattern: AiLearningPatternEntity) = dao.upsertLearningPattern(pattern)
    suspend fun listLearningPatterns(): List<AiLearningPatternEntity> = dao.listLearningPatterns()
    suspend fun insertForecastEvaluation(evaluation: AiForecastEvaluationEntity) = dao.insertForecastEvaluation(evaluation)
    suspend fun listForecastEvaluations(limit: Int = 50): List<AiForecastEvaluationEntity> = dao.listForecastEvaluations(limit)

    // --- Action Drafts ---

    suspend fun upsertActionDraft(draft: AiActionDraftEntity) = dao.upsertActionDraft(draft)
    suspend fun getActionDraft(draftId: String): AiActionDraftEntity? = dao.getActionDraft(draftId)
    fun observeActionDrafts(limit: Int = 30): Flow<List<AiActionDraftEntity>> = dao.observeActionDrafts(limit)
    suspend fun listPendingApprovalDrafts(): List<AiActionDraftEntity> = dao.listPendingApprovalDrafts()

    // --- Append-Only Hash-Chained Audit Ledger ---

    suspend fun appendAuditEvent(
        eventType: String,
        actorRole: String,
        agentRole: String,
        moduleId: String?,
        toolOrActionName: String,
        targetEntityId: String?,
        decision: String,
        riskLevel: String,
        detail: String,
        occurredAtMs: Long = System.currentTimeMillis(),
        eventId: String = UUID.randomUUID().toString()
    ): AiAuditEventEntity = auditAppendMutex.withLock {
        val sanitized = SensitiveDataRedactor.redact(detail, maxLength = 320)
        database.withTransaction {
            val latest = dao.getLatestAuditEvent()
            val prevHash = latest?.entryHash ?: GENESIS_HASH
            val entryHash = computeAuditHash(
                previousHash = prevHash,
                eventId = eventId,
                eventType = eventType,
                actorRole = actorRole,
                agentRole = agentRole,
                moduleId = moduleId,
                toolOrActionName = toolOrActionName,
                targetEntityId = targetEntityId,
                decision = decision,
                riskLevel = riskLevel,
                sanitizedDetail = sanitized,
                occurredAtMs = occurredAtMs
            )
            val entity = AiAuditEventEntity(
                sequenceNo = 0L,
                eventId = eventId,
                eventType = eventType,
                actorRole = actorRole,
                agentRole = agentRole,
                moduleId = moduleId,
                toolOrActionName = toolOrActionName,
                targetEntityId = targetEntityId,
                decision = decision,
                riskLevel = riskLevel,
                sanitizedDetail = sanitized,
                previousHash = prevHash,
                entryHash = entryHash,
                occurredAtMs = occurredAtMs
            )
            val seq = dao.appendAuditEvent(entity)
            entity.copy(sequenceNo = seq)
        }
    }

    fun observeRecentAuditEvents(limit: Int = 50): Flow<List<AiAuditEventEntity>> =
        dao.observeRecentAuditEvents(limit)

    suspend fun listAllAuditEventsChronological(): List<AiAuditEventEntity> =
        dao.listAllAuditEventsChronological()

    /**
     * Recomputes the full SHA-256 hash chain from genesis to tip to detect any tampering or deletion.
     */
    suspend fun verifyAuditChainIntegrity(): AuditChainVerificationResult {
        val events = dao.listAllAuditEventsChronological()
        var expectedPrev = GENESIS_HASH
        for (event in events) {
            if (event.previousHash != expectedPrev) {
                return AuditChainVerificationResult(
                    isValid = false,
                    totalCheckedEvents = events.size,
                    firstBrokenSequenceNo = event.sequenceNo,
                    failureReasonCode = "PREVIOUS_HASH_MISMATCH",
                    latestHash = event.entryHash
                )
            }
            val expectedHash = computeAuditHash(
                previousHash = event.previousHash,
                eventId = event.eventId,
                eventType = event.eventType,
                actorRole = event.actorRole,
                agentRole = event.agentRole,
                moduleId = event.moduleId,
                toolOrActionName = event.toolOrActionName,
                targetEntityId = event.targetEntityId,
                decision = event.decision,
                riskLevel = event.riskLevel,
                sanitizedDetail = event.sanitizedDetail,
                occurredAtMs = event.occurredAtMs
            )
            if (event.entryHash != expectedHash) {
                return AuditChainVerificationResult(
                    isValid = false,
                    totalCheckedEvents = events.size,
                    firstBrokenSequenceNo = event.sequenceNo,
                    failureReasonCode = "ENTRY_HASH_TAMPERED",
                    latestHash = event.entryHash
                )
            }
            expectedPrev = event.entryHash
        }
        return AuditChainVerificationResult(
            isValid = true,
            totalCheckedEvents = events.size,
            latestHash = expectedPrev
        )
    }

    suspend fun collectMetricsSnapshot(nowMs: Long = System.currentTimeMillis()): AiDatabaseMetricsSnapshot {
        val integrity = runCatching {
            database.openHelper.readableDatabase.query("PRAGMA quick_check").use { cursor ->
                cursor.moveToFirst() && cursor.getString(0).equals("ok", ignoreCase = true)
            }
        }.getOrDefault(false)
        return AiDatabaseMetricsSnapshot(
            knowledgeDocumentCount = dao.countKnowledgeDocuments(),
            graphNodeCount = dao.countGraphNodes(),
            activeGraphEdgeCount = dao.countActiveGraphEdges(nowMs),
            totalGraphEdgeCount = dao.countAllGraphEdges(),
            memoryRecordCount = dao.countMemoryRecords(),
            auditEventCount = dao.countAuditEvents(),
            securityBlockedCount = dao.countSecurityBlockedEvents(),
            indexStates = dao.listIndexStates(),
            integrityOk = integrity
        )
    }

    // --- Safe Derived-Only Rebuild Reset (Section 44.3: preserves audit, learning, feedback, preferences, candidates) ---

    suspend fun clearDerivedKnowledgeOnly() {
        database.withTransaction {
            dao.clearAllKnowledgeDocuments()
            dao.clearAllGraphEvidence()
            dao.clearAllGraphEdges()
            dao.clearAllGraphNodes()
            dao.clearAllDocumentChunks()
            dao.clearAllIndexedResources()
        }
    }

    // --- Central AI Resource Registry (Schema v3) ---

    suspend fun upsertIndexedResource(resource: AiIndexedResourceEntity) = dao.upsertIndexedResource(resource)
    suspend fun getIndexedResourceByUri(sourceUri: String): AiIndexedResourceEntity? =
        dao.getIndexedResourceByUri(sourceUri)
    suspend fun listIndexedResources(): List<AiIndexedResourceEntity> = dao.listIndexedResources()
    suspend fun countIndexedResources(): Int = dao.countIndexedResources()

    // --- Idempotent Source Event Consumption (Schema v3) ---

    suspend fun tryRecordSourceEventIfNew(
        sourceInstallationId: String,
        eventId: String,
        eventType: String,
        entityUri: String? = null,
        entityVersion: Long = 1L,
        processingStatus: String = "PROCESSED",
        nowMs: Long = System.currentTimeMillis()
    ): Boolean {
        val insertedRowId = dao.insertProcessedSourceEventIfNew(
            AiProcessedSourceEventEntity(
                sourceInstallationId = sourceInstallationId,
                eventId = eventId,
                eventType = eventType,
                entityUri = entityUri,
                entityVersion = entityVersion,
                processedAtMs = nowMs,
                processingStatus = processingStatus
            )
        )
        return insertedRowId != -1L
    }

    suspend fun listProcessedSourceEvents(limit: Int = 50): List<AiProcessedSourceEventEntity> =
        dao.listProcessedSourceEvents(limit)

    suspend fun countProcessedSourceEvents(): Int = dao.countProcessedSourceEvents()

    // --- Candidate Knowledge Graph Lifecycle (Schema v3) ---

    suspend fun upsertGraphCandidate(candidate: AiGraphCandidateEntity) = dao.upsertGraphCandidate(candidate)
    suspend fun getGraphCandidate(candidateId: String): AiGraphCandidateEntity? = dao.getGraphCandidate(candidateId)
    suspend fun listCandidatesByStatus(status: String): List<AiGraphCandidateEntity> = dao.listCandidatesByStatus(status)
    suspend fun listAllCandidates(): List<AiGraphCandidateEntity> = dao.listAllCandidates()
    suspend fun listCandidatesForNode(nodeId: String): List<AiGraphCandidateEntity> = dao.listCandidatesForNode(nodeId)
    suspend fun updateCandidateStatus(
        candidateId: String,
        status: String,
        rationaleTr: String,
        updatedAtMs: Long = System.currentTimeMillis()
    ) = dao.updateCandidateStatus(candidateId, status, rationaleTr, updatedAtMs)

    // --- Document & Asset Chunks (Schema v3) ---

    suspend fun upsertDocumentChunks(chunks: List<AiDocumentChunkEntity>) {
        if (chunks.isNotEmpty()) dao.upsertDocumentChunks(chunks)
    }

    suspend fun listDocumentChunksForAsset(assetId: String): List<AiDocumentChunkEntity> =
        dao.listDocumentChunksForAsset(assetId)

    suspend fun countDocumentChunks(): Int = dao.countDocumentChunks()

    // --- Versioned Model Packages (Section 38) ---

    suspend fun upsertModelPackage(pkg: AiModelPackageEntity) = dao.upsertModelPackage(pkg)
    suspend fun listModelPackages(): List<AiModelPackageEntity> = dao.listModelPackages()
    suspend fun listModelPackagesByRole(agentRole: String): List<AiModelPackageEntity> = dao.listModelPackagesByRole(agentRole)
    suspend fun getModelPackage(packageId: String): AiModelPackageEntity? = dao.getModelPackage(packageId)
    suspend fun deleteModelPackage(packageId: String) = dao.deleteModelPackage(packageId)

    // --- Versioned Prompt Layers (Section 40) ---

    suspend fun upsertPromptVersion(prompt: AiPromptVersionEntity) = dao.upsertPromptVersion(prompt)
    suspend fun listPromptVersionsByScope(scope: String): List<AiPromptVersionEntity> = dao.listPromptVersionsByScope(scope)
    suspend fun listActivePrompts(): List<AiPromptVersionEntity> = dao.listActivePrompts()
    suspend fun getPromptVersion(promptId: String, version: Int): AiPromptVersionEntity? =
        dao.getPromptVersion(promptId, version)

    // --- Durable Multi-Step Workflows & Checkpoints (Section 42) ---

    suspend fun upsertWorkflowTask(task: AiWorkflowTaskEntity) = dao.upsertWorkflowTask(task)
    suspend fun getWorkflowTask(taskId: String): AiWorkflowTaskEntity? = dao.getWorkflowTask(taskId)
    suspend fun getWorkflowTaskByIdempotencyKey(idempotencyKey: String): AiWorkflowTaskEntity? =
        dao.getWorkflowTaskByIdempotencyKey(idempotencyKey)
    fun observeWorkflowTasks(limit: Int = 25): Flow<List<AiWorkflowTaskEntity>> = dao.observeWorkflowTasks(limit)
    suspend fun listResumableWorkflowTasks(): List<AiWorkflowTaskEntity> = dao.listResumableWorkflowTasks()
    suspend fun upsertWorkflowStep(step: AiWorkflowStepEntity) = dao.upsertWorkflowStep(step)
    suspend fun listWorkflowSteps(taskId: String): List<AiWorkflowStepEntity> = dao.listWorkflowSteps(taskId)

    fun close() {
        database.close()
    }

    companion object {
        const val GENESIS_HASH = "0000000000000000000000000000000000000000000000000000000000000000"

        fun computeAuditHash(
            previousHash: String,
            eventId: String,
            eventType: String,
            actorRole: String,
            agentRole: String,
            moduleId: String?,
            toolOrActionName: String,
            targetEntityId: String?,
            decision: String,
            riskLevel: String,
            sanitizedDetail: String,
            occurredAtMs: Long
        ): String {
            val canonical = listOf(
                previousHash,
                eventId,
                eventType,
                actorRole,
                agentRole,
                moduleId.orEmpty(),
                toolOrActionName,
                targetEntityId.orEmpty(),
                decision,
                riskLevel,
                sanitizedDetail,
                occurredAtMs.toString()
            ).joinToString("|")
            val digest = MessageDigest.getInstance("SHA-256").digest(canonical.toByteArray(Charsets.UTF_8))
            return digest.joinToString("") { "%02x".format(it) }
        }
    }
}
