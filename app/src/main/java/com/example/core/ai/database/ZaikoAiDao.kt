package com.example.core.ai.database

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

/**
 * DAO for the dedicated AI Knowledge Database (`zaiko_ai.db`).
 * Security invariant: `ai_audit_event` is strictly append-only (no UPDATE or DELETE queries).
 */
@Dao
interface ZaikoAiDao {

    // --- Model, Capability & Tool Registries ---

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertModel(model: AiModelRegistryEntity)

    @Query("SELECT * FROM ai_model_registry ORDER BY agentRole ASC")
    suspend fun listModels(): List<AiModelRegistryEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertCapabilities(capabilities: List<AiCapabilityEntity>)

    @Query("SELECT * FROM ai_capability_registry WHERE enabled = 1 ORDER BY moduleId, capabilityId")
    suspend fun listEnabledCapabilities(): List<AiCapabilityEntity>

    @Query("SELECT COUNT(*) FROM ai_capability_registry WHERE moduleId = :moduleId AND enabled = 1")
    suspend fun countCapabilitiesForModule(moduleId: String): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertTools(tools: List<AiToolRegistryEntity>)

    @Query("SELECT * FROM ai_tool_registry WHERE enabled = 1 ORDER BY moduleId, toolName")
    suspend fun listEnabledTools(): List<AiToolRegistryEntity>

    @Query("SELECT COUNT(*) FROM ai_tool_registry WHERE moduleId = :moduleId AND enabled = 1")
    suspend fun countToolsForModule(moduleId: String): Int

    // --- Knowledge Index & SQLite FTS4 Search ---

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertKnowledgeDocument(doc: KnowledgeDocumentEntity): Long

    @Query("DELETE FROM knowledge_document WHERE docId = :docId")
    suspend fun deleteKnowledgeDocumentByDocId(docId: String)

    @Query("DELETE FROM knowledge_document WHERE moduleId = :moduleId")
    suspend fun clearKnowledgeDocumentsForModule(moduleId: String)

    @Query("SELECT * FROM knowledge_document WHERE docId = :docId LIMIT 1")
    suspend fun getKnowledgeDocument(docId: String): KnowledgeDocumentEntity?

    @Query(
        """
        SELECT kd.* FROM knowledge_document AS kd
        JOIN knowledge_document_fts AS fts ON kd.rowid = fts.rowid
        WHERE knowledge_document_fts MATCH :ftsQuery
        ORDER BY kd.indexedAtMs DESC
        LIMIT :limit
        """
    )
    suspend fun searchKnowledgeFts(ftsQuery: String, limit: Int = 20): List<KnowledgeDocumentEntity>

    @Query(
        """
        SELECT * FROM knowledge_document
        WHERE title LIKE '%' || :query || '%'
           OR bodyText LIKE '%' || :query || '%'
           OR searchableTokens LIKE '%' || :query || '%'
        ORDER BY indexedAtMs DESC
        LIMIT :limit
        """
    )
    suspend fun searchKnowledgeFallbackLike(query: String, limit: Int = 20): List<KnowledgeDocumentEntity>

    @Query("SELECT COUNT(*) FROM knowledge_document")
    suspend fun countKnowledgeDocuments(): Int

    @Query("SELECT COUNT(*) FROM knowledge_document WHERE moduleId = :moduleId")
    suspend fun countKnowledgeDocumentsForModule(moduleId: String): Int

    // --- Knowledge Index Freshness State ---

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertIndexState(state: KnowledgeIndexStateEntity)

    @Query("SELECT * FROM knowledge_index_state ORDER BY moduleId, entityType")
    suspend fun listIndexStates(): List<KnowledgeIndexStateEntity>

    @Query("SELECT * FROM knowledge_index_state ORDER BY moduleId, entityType")
    fun observeIndexStates(): Flow<List<KnowledgeIndexStateEntity>>

    // --- Temporal Operational Knowledge Graph ---

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertGraphNode(node: GraphNodeEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertGraphNodes(nodes: List<GraphNodeEntity>)

    @Query("SELECT * FROM graph_node WHERE nodeId = :nodeId LIMIT 1")
    suspend fun getGraphNode(nodeId: String): GraphNodeEntity?

    @Query("SELECT * FROM graph_node WHERE nodeId IN (:nodeIds)")
    suspend fun getGraphNodesByIds(nodeIds: List<String>): List<GraphNodeEntity>

    @Query("SELECT * FROM graph_node WHERE moduleId = :moduleId ORDER BY label ASC")
    suspend fun listGraphNodesForModule(moduleId: String): List<GraphNodeEntity>

    @Query("SELECT COUNT(*) FROM graph_node")
    suspend fun countGraphNodes(): Int

    @Query("DELETE FROM graph_node WHERE moduleId = :moduleId")
    suspend fun clearGraphNodesForModule(moduleId: String)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertGraphEdge(edge: GraphEdgeEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertGraphEdges(edges: List<GraphEdgeEntity>)

    @Query(
        """
        SELECT * FROM graph_edge
        WHERE (sourceNodeId = :nodeId OR targetNodeId = :nodeId)
          AND (validUntilMs IS NULL OR validUntilMs > :nowMs)
        ORDER BY confidence DESC, updatedAtMs DESC
        """
    )
    suspend fun getActiveEdgesForNode(nodeId: String, nowMs: Long): List<GraphEdgeEntity>

    @Query(
        """
        SELECT * FROM graph_edge
        WHERE sourceNodeId = :sourceNodeId
          AND relationType = :relationType
          AND (validUntilMs IS NULL OR validUntilMs > :nowMs)
        """
    )
    suspend fun getActiveOutgoingEdges(
        sourceNodeId: String,
        relationType: String,
        nowMs: Long
    ): List<GraphEdgeEntity>

    @Query(
        """
        UPDATE graph_edge
        SET validUntilMs = :invalidatedAtMs, updatedAtMs = :invalidatedAtMs
        WHERE edgeId = :edgeId AND validUntilMs IS NULL
        """
    )
    suspend fun invalidateEdge(edgeId: String, invalidatedAtMs: Long)

    @Query("SELECT COUNT(*) FROM graph_edge WHERE validUntilMs IS NULL OR validUntilMs > :nowMs")
    suspend fun countActiveGraphEdges(nowMs: Long): Int

    @Query("SELECT COUNT(*) FROM graph_edge")
    suspend fun countAllGraphEdges(): Int

    @Query("DELETE FROM graph_edge WHERE sourceNodeId LIKE :prefix || '%' OR targetNodeId LIKE :prefix || '%'")
    suspend fun clearGraphEdgesByPrefix(prefix: String)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertGraphEvidence(evidence: GraphEvidenceEntity)

    @Query("SELECT * FROM graph_evidence WHERE edgeId = :edgeId")
    suspend fun listEvidenceForEdge(edgeId: String): List<GraphEvidenceEntity>

    @Query("DELETE FROM graph_evidence WHERE sourceModule = :moduleId")
    suspend fun clearGraphEvidenceForModule(moduleId: String)

    // --- Conversations & Multi-Layer Memory ---

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertConversation(conversation: AiConversationEntity)

    @Query("SELECT * FROM ai_conversation WHERE archived = 0 ORDER BY lastMessageAtMs DESC LIMIT :limit")
    fun observeConversations(limit: Int = 20): Flow<List<AiConversationEntity>>

    @Query("SELECT * FROM ai_conversation WHERE conversationId = :conversationId LIMIT 1")
    suspend fun getConversation(conversationId: String): AiConversationEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertConversationMessage(message: AiConversationMessageEntity)

    @Query("SELECT * FROM ai_conversation_message WHERE conversationId = :conversationId ORDER BY createdAtMs ASC")
    suspend fun listMessagesForConversation(conversationId: String): List<AiConversationMessageEntity>

    @Query("SELECT * FROM ai_conversation_message WHERE conversationId = :conversationId ORDER BY createdAtMs ASC")
    fun observeMessagesForConversation(conversationId: String): Flow<List<AiConversationMessageEntity>>

    @Query("DELETE FROM ai_conversation_message")
    suspend fun clearAllConversationMessages()

    @Query("DELETE FROM ai_conversation")
    suspend fun clearAllConversations()

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertPreference(pref: AiUserPreferenceEntity)

    @Query("SELECT * FROM ai_user_preference ORDER BY updatedAtMs DESC")
    suspend fun listPreferences(): List<AiUserPreferenceEntity>

    @Query("DELETE FROM ai_user_preference")
    suspend fun clearPreferences()

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertMemoryRecord(record: AiMemoryRecordEntity)

    @Query(
        """
        SELECT * FROM ai_memory_record
        WHERE (expiresAtMs IS NULL OR expiresAtMs > :nowMs)
        ORDER BY importanceScore DESC, updatedAtMs DESC
        LIMIT :limit
        """
    )
    suspend fun listActiveMemoryRecords(nowMs: Long, limit: Int = 50): List<AiMemoryRecordEntity>

    @Query("SELECT COUNT(*) FROM ai_memory_record")
    suspend fun countMemoryRecords(): Int

    @Query("DELETE FROM ai_memory_record WHERE memoryLayer IN (:layers)")
    suspend fun clearMemoryByLayers(layers: List<String>)

    // --- Learning, Recommendations, Feedback & Forecast Evaluation ---

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertRecommendation(recommendation: AiRecommendationEntity)

    @Query("SELECT * FROM ai_recommendation_record WHERE status = 'OPEN' ORDER BY createdAtMs DESC LIMIT :limit")
    suspend fun listOpenRecommendations(limit: Int = 30): List<AiRecommendationEntity>

    @Query("UPDATE ai_recommendation_record SET status = :status, resolvedAtMs = :resolvedAtMs WHERE recommendationId = :recommendationId")
    suspend fun updateRecommendationStatus(recommendationId: String, status: String, resolvedAtMs: Long)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertFeedback(feedback: AiUserFeedbackEntity)

    @Query("SELECT * FROM ai_user_feedback ORDER BY createdAtMs DESC LIMIT :limit")
    suspend fun listRecentFeedback(limit: Int = 50): List<AiUserFeedbackEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertLearningPattern(pattern: AiLearningPatternEntity)

    @Query("SELECT * FROM ai_learning_pattern WHERE moduleId = :moduleId AND patternKey = :patternKey LIMIT 1")
    suspend fun getLearningPattern(moduleId: String, patternKey: String): AiLearningPatternEntity?

    @Query("SELECT * FROM ai_learning_pattern ORDER BY updatedAtMs DESC")
    suspend fun listLearningPatterns(): List<AiLearningPatternEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertForecastEvaluation(evaluation: AiForecastEvaluationEntity)

    @Query("SELECT * FROM ai_forecast_evaluation ORDER BY evaluatedAtMs DESC LIMIT :limit")
    suspend fun listForecastEvaluations(limit: Int = 50): List<AiForecastEvaluationEntity>

    // --- Approval-Gated Action Drafts ---

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertActionDraft(draft: AiActionDraftEntity)

    @Query("SELECT * FROM ai_action_draft WHERE draftId = :draftId LIMIT 1")
    suspend fun getActionDraft(draftId: String): AiActionDraftEntity?

    @Query("SELECT * FROM ai_action_draft ORDER BY createdAtMs DESC LIMIT :limit")
    fun observeActionDrafts(limit: Int = 30): Flow<List<AiActionDraftEntity>>

    @Query("SELECT * FROM ai_action_draft WHERE status = 'AWAITING_APPROVAL' ORDER BY createdAtMs DESC")
    suspend fun listPendingApprovalDrafts(): List<AiActionDraftEntity>

    // --- Append-Only Hash-Chained Audit Ledger (NO UPDATE / NO DELETE) ---

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun appendAuditEvent(event: AiAuditEventEntity): Long

    @Query("SELECT * FROM ai_audit_event ORDER BY sequenceNo DESC LIMIT 1")
    suspend fun getLatestAuditEvent(): AiAuditEventEntity?

    @Query("SELECT * FROM ai_audit_event ORDER BY sequenceNo ASC")
    suspend fun listAllAuditEventsChronological(): List<AiAuditEventEntity>

    @Query("SELECT * FROM ai_audit_event ORDER BY sequenceNo DESC LIMIT :limit")
    fun observeRecentAuditEvents(limit: Int = 50): Flow<List<AiAuditEventEntity>>

    @Query("SELECT COUNT(*) FROM ai_audit_event")
    suspend fun countAuditEvents(): Int

    @Query("SELECT COUNT(*) FROM ai_audit_event WHERE decision = 'SECURITY_BLOCKED'")
    suspend fun countSecurityBlockedEvents(): Int

    // --- Derived-Only Safe Clear (Section 44.3: preserves audit, learning, feedback, preferences) ---

    @Query("DELETE FROM knowledge_document")
    suspend fun clearAllKnowledgeDocuments()

    @Query("DELETE FROM graph_evidence")
    suspend fun clearAllGraphEvidence()

    @Query("DELETE FROM graph_edge")
    suspend fun clearAllGraphEdges()

    @Query("DELETE FROM graph_node")
    suspend fun clearAllGraphNodes()

    // --- Versioned Model Packages (Section 38) ---

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertModelPackage(pkg: AiModelPackageEntity)

    @Query("SELECT * FROM ai_model_package ORDER BY agentRole ASC, updatedAtMs DESC")
    suspend fun listModelPackages(): List<AiModelPackageEntity>

    @Query("SELECT * FROM ai_model_package WHERE agentRole = :agentRole ORDER BY updatedAtMs DESC")
    suspend fun listModelPackagesByRole(agentRole: String): List<AiModelPackageEntity>

    @Query("SELECT * FROM ai_model_package WHERE packageId = :packageId LIMIT 1")
    suspend fun getModelPackage(packageId: String): AiModelPackageEntity?

    @Query("DELETE FROM ai_model_package WHERE packageId = :packageId")
    suspend fun deleteModelPackage(packageId: String)

    // --- Versioned Prompt Layers (Section 40) ---

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertPromptVersion(prompt: AiPromptVersionEntity)

    @Query("SELECT * FROM ai_prompt_version WHERE scope = :scope ORDER BY version DESC")
    suspend fun listPromptVersionsByScope(scope: String): List<AiPromptVersionEntity>

    @Query("SELECT * FROM ai_prompt_version WHERE isActive = 1 ORDER BY scope ASC")
    suspend fun listActivePrompts(): List<AiPromptVersionEntity>

    @Query("SELECT * FROM ai_prompt_version WHERE promptId = :promptId AND version = :version LIMIT 1")
    suspend fun getPromptVersion(promptId: String, version: Int): AiPromptVersionEntity?

    // --- Durable Multi-Step Workflows & Checkpoints (Section 42) ---

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertWorkflowTask(task: AiWorkflowTaskEntity)

    @Query("SELECT * FROM ai_workflow_task WHERE taskId = :taskId LIMIT 1")
    suspend fun getWorkflowTask(taskId: String): AiWorkflowTaskEntity?

    @Query("SELECT * FROM ai_workflow_task WHERE idempotencyKey = :idempotencyKey LIMIT 1")
    suspend fun getWorkflowTaskByIdempotencyKey(idempotencyKey: String): AiWorkflowTaskEntity?

    @Query("SELECT * FROM ai_workflow_task ORDER BY updatedAtMs DESC LIMIT :limit")
    fun observeWorkflowTasks(limit: Int = 25): Flow<List<AiWorkflowTaskEntity>>

    @Query("SELECT * FROM ai_workflow_task WHERE state IN ('CREATED', 'PLANNED', 'READY', 'EXECUTING', 'WAITING_FOR_APPROVAL', 'RETRYING') ORDER BY updatedAtMs ASC")
    suspend fun listResumableWorkflowTasks(): List<AiWorkflowTaskEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertWorkflowStep(step: AiWorkflowStepEntity)

    @Query("SELECT * FROM ai_workflow_step WHERE taskId = :taskId ORDER BY stepOrder ASC")
    suspend fun listWorkflowSteps(taskId: String): List<AiWorkflowStepEntity>

    // --- Central AI Resource Registry (Schema v3) ---

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertIndexedResource(resource: AiIndexedResourceEntity)

    @Query("SELECT * FROM ai_indexed_resources WHERE sourceUri = :sourceUri LIMIT 1")
    suspend fun getIndexedResourceByUri(sourceUri: String): AiIndexedResourceEntity?

    @Query("SELECT * FROM ai_indexed_resources ORDER BY lastIndexedAtMs DESC")
    suspend fun listIndexedResources(): List<AiIndexedResourceEntity>

    @Query("SELECT COUNT(*) FROM ai_indexed_resources")
    suspend fun countIndexedResources(): Int

    @Query("DELETE FROM ai_indexed_resources")
    suspend fun clearAllIndexedResources()

    // --- Idempotent Source Event Consumption Ledger (Schema v3) ---

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insertProcessedSourceEventIfNew(event: AiProcessedSourceEventEntity): Long

    @Query("SELECT * FROM ai_processed_source_events ORDER BY processedAtMs DESC LIMIT :limit")
    suspend fun listProcessedSourceEvents(limit: Int = 50): List<AiProcessedSourceEventEntity>

    @Query("SELECT COUNT(*) FROM ai_processed_source_events")
    suspend fun countProcessedSourceEvents(): Int

    // --- Candidate Knowledge Graph Relationships (Schema v3) ---

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertGraphCandidate(candidate: AiGraphCandidateEntity)

    @Query("SELECT * FROM ai_graph_candidates WHERE candidateId = :candidateId LIMIT 1")
    suspend fun getGraphCandidate(candidateId: String): AiGraphCandidateEntity?

    @Query("SELECT * FROM ai_graph_candidates WHERE verificationStatus = :status ORDER BY updatedAtMs DESC")
    suspend fun listCandidatesByStatus(status: String): List<AiGraphCandidateEntity>

    @Query("SELECT * FROM ai_graph_candidates ORDER BY updatedAtMs DESC")
    suspend fun listAllCandidates(): List<AiGraphCandidateEntity>

    @Query("SELECT * FROM ai_graph_candidates WHERE (sourceNodeId = :nodeId OR targetNodeId = :nodeId) AND verificationStatus IN ('CANDIDATE', 'VALIDATED') ORDER BY confidenceScore DESC")
    suspend fun listCandidatesForNode(nodeId: String): List<AiGraphCandidateEntity>

    @Query("UPDATE ai_graph_candidates SET verificationStatus = :status, rationaleTr = :rationaleTr, updatedAtMs = :updatedAtMs WHERE candidateId = :candidateId")
    suspend fun updateCandidateStatus(candidateId: String, status: String, rationaleTr: String, updatedAtMs: Long)

    // --- Document & Asset Chunks (Schema v3) ---

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertDocumentChunks(chunks: List<AiDocumentChunkEntity>)

    @Query("SELECT * FROM ai_document_chunks WHERE assetId = :assetId ORDER BY chunkIndex ASC")
    suspend fun listDocumentChunksForAsset(assetId: String): List<AiDocumentChunkEntity>

    @Query("SELECT COUNT(*) FROM ai_document_chunks")
    suspend fun countDocumentChunks(): Int

    @Query("DELETE FROM ai_document_chunks")
    suspend fun clearAllDocumentChunks()
}
