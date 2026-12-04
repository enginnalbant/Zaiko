package com.example.core.ai.database

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.Fts4
import androidx.room.FtsOptions
import androidx.room.Index
import androidx.room.PrimaryKey

/**
 * Dedicated AI Knowledge Database Entities (`zaiko_ai.db`).
 * Strictly separated from authoritative operational tables in `zaiko_foundation.db`.
 * Derived indices and graph structures can always be rebuilt from `zaiko_foundation.db` and events.
 */

@Entity(tableName = "ai_model_registry")
data class AiModelRegistryEntity(
    @PrimaryKey val modelId: String,
    val agentRole: String,
    val runtimeEngine: String,
    val minRuntimeVersion: String,
    val publishedSizeMiB: Int,
    val estimatedPeakRamMiB: Int,
    val licenseId: String,
    val sha256Expected: String?,
    val installed: Boolean,
    val verified: Boolean,
    val lifecycleState: String,
    val updatedAtMs: Long
)

@Entity(
    tableName = "ai_capability_registry",
    indices = [Index(value = ["moduleId"])]
)
data class AiCapabilityEntity(
    @PrimaryKey val capabilityId: String,
    val moduleId: String,
    val capabilityType: String, // READ, WRITE, ANALYZE, CORRECT
    val riskLevel: String,      // R0_READ .. R4_CRITICAL_MUTATION
    val description: String,
    val schemaVersion: String,
    val enabled: Boolean,
    val updatedAtMs: Long
)

@Entity(
    tableName = "ai_tool_registry",
    indices = [Index(value = ["moduleId"])]
)
data class AiToolRegistryEntity(
    @PrimaryKey val toolId: String,
    val moduleId: String,
    val toolName: String,
    val riskLevel: String,
    val requiresApproval: Boolean,
    val inputSchemaJson: String,
    val description: String,
    val enabled: Boolean,
    val updatedAtMs: Long
)

/**
 * Derived searchable knowledge document backed by SQLite FTS4 (unicode61 tokenizer).
 * `searchableTokens` stores Turkish-normalized folded tokens for diacritic-tolerant recall.
 */
@Entity(
    tableName = "knowledge_document",
    indices = [
        Index(value = ["docId"], unique = true),
        Index(value = ["moduleId", "entityType", "entityId"])
    ]
)
data class KnowledgeDocumentEntity(
    @PrimaryKey(autoGenerate = true)
    @ColumnInfo(name = "rowid")
    val rowId: Long = 0L,
    val docId: String,
    val moduleId: String,
    val entityType: String,
    val entityId: String,
    val title: String,
    val bodyText: String,
    val searchableTokens: String,
    val metadataJson: String,
    val sourceVersion: Long,
    val sourceTimestampMs: Long,
    val indexedAtMs: Long
)

@Fts4(
    contentEntity = KnowledgeDocumentEntity::class,
    tokenizer = FtsOptions.TOKENIZER_UNICODE61
)
@Entity(tableName = "knowledge_document_fts")
data class KnowledgeDocumentFtsEntity(
    val title: String,
    val bodyText: String,
    val searchableTokens: String
)

/**
 * Freshness & indexing state per module/entity slice.
 */
@Entity(
    tableName = "knowledge_index_state",
    indices = [Index(value = ["moduleId", "entityType"], unique = true)]
)
data class KnowledgeIndexStateEntity(
    @PrimaryKey val stateKey: String, // "$moduleId:$entityType"
    val moduleId: String,
    val entityType: String,
    val freshnessState: String, // CURRENT, PENDING, PROCESSING, STALE, FAILED, REQUIRES_REBUILD
    val indexedCount: Int,
    val staleCount: Int,
    val pendingCount: Int,
    val lastIndexedAtMs: Long,
    val lastErrorCode: String? = null
) {
    companion object {
        const val FRESHNESS_CURRENT = "CURRENT"
        const val FRESHNESS_PENDING = "PENDING"
        const val FRESHNESS_PROCESSING = "PROCESSING"
        const val FRESHNESS_STALE = "STALE"
        const val FRESHNESS_FAILED = "FAILED"
        const val FRESHNESS_REQUIRES_REBUILD = "REQUIRES_REBUILD"
    }
}

/**
 * Operational Knowledge Graph Nodes (derived, rebuildable).
 */
@Entity(
    tableName = "graph_node",
    indices = [
        Index(value = ["moduleId", "nodeType"]),
        Index(value = ["entityId"])
    ]
)
data class GraphNodeEntity(
    @PrimaryKey val nodeId: String, // e.g. "PRODUCT:part-123"
    val moduleId: String,
    val nodeType: String, // PRODUCT, CATEGORY, LOCATION, SUPPLIER, MOVEMENT, MODULE
    val entityId: String,
    val label: String,
    val summaryJson: String,
    val confidence: Double,
    val updatedAtMs: Long
) {
    companion object {
        const val TYPE_PRODUCT = "PRODUCT"
        const val TYPE_CATEGORY = "CATEGORY"
        const val TYPE_LOCATION = "LOCATION"
        const val TYPE_SUPPLIER = "SUPPLIER"
        const val TYPE_MOVEMENT = "MOVEMENT"
        const val TYPE_MODULE = "MODULE"
    }
}

/**
 * Temporal Operational Knowledge Graph Edges with strict provenance tracking.
 * Historical relationships are invalidated via `validUntilMs` rather than silently overwritten.
 */
@Entity(
    tableName = "graph_edge",
    indices = [
        Index(value = ["sourceNodeId", "relationType"]),
        Index(value = ["targetNodeId", "relationType"]),
        Index(value = ["validUntilMs"])
    ]
)
data class GraphEdgeEntity(
    @PrimaryKey val edgeId: String,
    val sourceNodeId: String,
    val targetNodeId: String,
    val relationType: String, // BELONGS_TO, STORED_AT, SUPPLIED_BY, MOVED_THROUGH, OWNED_BY, STOCK_RISK
    val provenance: String,   // EXTRACTED, COMPUTED, INFERRED, CONFIRMED
    val confidence: Double,
    val validFromMs: Long,
    val validUntilMs: Long? = null,
    val weight: Double = 1.0,
    val metadataJson: String = "{}",
    val updatedAtMs: Long
) {
    companion object {
        const val PROVENANCE_EXTRACTED = "EXTRACTED"
        const val PROVENANCE_COMPUTED = "COMPUTED"
        const val PROVENANCE_INFERRED = "INFERRED"
        const val PROVENANCE_CONFIRMED = "CONFIRMED"

        const val REL_BELONGS_TO = "BELONGS_TO"
        const val REL_STORED_AT = "STORED_AT"
        const val REL_SUPPLIED_BY = "SUPPLIED_BY"
        const val REL_MOVED_THROUGH = "MOVED_THROUGH"
        const val REL_OWNED_BY = "OWNED_BY"
        const val REL_STOCK_RISK = "STOCK_RISK"
    }
}

@Entity(
    tableName = "graph_evidence",
    indices = [Index(value = ["edgeId"])]
)
data class GraphEvidenceEntity(
    @PrimaryKey val evidenceId: String,
    val edgeId: String,
    val sourceModule: String,
    val sourceTable: String,
    val sourceRecordId: String,
    val factSummary: String,
    val recordedAtMs: Long
)

/**
 * Multi-layer AI Memory & Conversational State Tables.
 */
@Entity(
    tableName = "ai_conversation",
    indices = [Index(value = ["lastMessageAtMs"])]
)
data class AiConversationEntity(
    @PrimaryKey val conversationId: String,
    val title: String,
    val activeModuleId: String?,
    val activeEntityId: String?,
    val startedAtMs: Long,
    val lastMessageAtMs: Long,
    val archived: Boolean = false
)

@Entity(
    tableName = "ai_conversation_message",
    indices = [Index(value = ["conversationId", "createdAtMs"])]
)
data class AiConversationMessageEntity(
    @PrimaryKey val messageId: String,
    val conversationId: String,
    val sender: String, // USER, ASSISTANT, SYSTEM
    val content: String,
    val intentCode: String?,
    val structuredPayloadJson: String,
    val verified: Boolean,
    val createdAtMs: Long
)

@Entity(tableName = "ai_user_preference")
data class AiUserPreferenceEntity(
    @PrimaryKey val preferenceKey: String,
    val preferenceValue: String,
    val scope: String,
    val source: String, // EXPLICIT_USER, OBSERVED_BEHAVIOR
    val confidence: Double,
    val updatedAtMs: Long
)

@Entity(
    tableName = "ai_memory_record",
    indices = [
        Index(value = ["memoryLayer", "updatedAtMs"]),
        Index(value = ["moduleId", "entityId"])
    ]
)
data class AiMemoryRecordEntity(
    @PrimaryKey val memoryId: String,
    val memoryLayer: String, // SESSION, CONVERSATION, PREFERENCE, OPERATIONAL, ANALYTICAL, WORKFLOW, EVALUATION
    val moduleId: String?,
    val entityId: String?,
    val summaryText: String,
    val payloadJson: String,
    val importanceScore: Double,
    val expiresAtMs: Long? = null,
    val createdAtMs: Long,
    val updatedAtMs: Long
) {
    companion object {
        const val LAYER_SESSION = "SESSION"
        const val LAYER_CONVERSATION = "CONVERSATION"
        const val LAYER_PREFERENCE = "PREFERENCE"
        const val LAYER_OPERATIONAL = "OPERATIONAL"
        const val LAYER_ANALYTICAL = "ANALYTICAL"
        const val LAYER_WORKFLOW = "WORKFLOW"
        const val LAYER_EVALUATION = "EVALUATION"
    }
}

/**
 * Operational Learning, Recommendations, Feedback & Forecast Evaluation Tables.
 */
@Entity(
    tableName = "ai_recommendation_record",
    indices = [Index(value = ["moduleId", "status", "createdAtMs"])]
)
data class AiRecommendationEntity(
    @PrimaryKey val recommendationId: String,
    val moduleId: String,
    val category: String,
    val targetEntityId: String?,
    val patternKey: String,
    val titleTr: String,
    val rationaleTr: String,
    val evidenceJson: String,
    val confidence: Double,
    val status: String, // OPEN, ACCEPTED, MODIFIED, REJECTED, DEFERRED
    val createdAtMs: Long,
    val resolvedAtMs: Long? = null
)

@Entity(
    tableName = "ai_user_feedback",
    indices = [Index(value = ["createdAtMs"]), Index(value = ["recommendationId"])]
)
data class AiUserFeedbackEntity(
    @PrimaryKey val feedbackId: String,
    val recommendationId: String?,
    val actionDraftId: String?,
    val patternKey: String?,
    val decision: String, // ACCEPTED, MODIFIED, REJECTED, DEFERRED, HELPFUL, NOT_HELPFUL
    val reasonTr: String,
    val createdAtMs: Long
)

@Entity(
    tableName = "ai_learning_pattern",
    indices = [Index(value = ["moduleId", "patternKey"], unique = true)]
)
data class AiLearningPatternEntity(
    @PrimaryKey val patternId: String,
    val moduleId: String,
    val patternKey: String,
    val acceptedCount: Int,
    val rejectedCount: Int,
    val modifiedCount: Int,
    val suppressionActive: Boolean,
    val confidenceAdjustment: Double,
    val updatedAtMs: Long
)

@Entity(
    tableName = "ai_forecast_evaluation",
    indices = [Index(value = ["partId", "evaluatedAtMs"])]
)
data class AiForecastEvaluationEntity(
    @PrimaryKey val evaluationId: String,
    val partId: String,
    val predictedDailyDemandMilli: Long,
    val actualDailyDemandMilli: Long,
    val absoluteErrorMilli: Long,
    val evaluatedAtMs: Long
)

/**
 * Approval-Gated Action Draft & Execution Tracking.
 */
@Entity(
    tableName = "ai_action_draft",
    indices = [Index(value = ["status", "createdAtMs"]), Index(value = ["moduleId"])]
)
data class AiActionDraftEntity(
    @PrimaryKey val draftId: String,
    val conversationId: String?,
    val moduleId: String,
    val actionType: String,
    val targetEntityId: String?,
    val riskLevel: String,
    val status: String, // DRAFT, AWAITING_APPROVAL, APPROVED, EXECUTED, REJECTED, FAILED, EXPIRED
    val titleTr: String,
    val summaryTr: String,
    val beforeStateJson: String,
    val afterStateJson: String,
    val commandPayloadJson: String,
    val requestedByRole: String,
    val approvedByRole: String? = null,
    val executionReceiptId: String? = null,
    val errorCode: String? = null,
    val createdAtMs: Long,
    val updatedAtMs: Long
) {
    companion object {
        const val STATUS_DRAFT = "DRAFT"
        const val STATUS_AWAITING_APPROVAL = "AWAITING_APPROVAL"
        const val STATUS_APPROVED = "APPROVED"
        const val STATUS_EXECUTED = "EXECUTED"
        const val STATUS_REJECTED = "REJECTED"
        const val STATUS_FAILED = "FAILED"
        const val STATUS_EXPIRED = "EXPIRED"
    }
}

/**
 * Append-Only Hash-Chained AI Audit Ledger.
 * Each entry commits H_n = SHA256(H_{n-1} || canonicalEventFields).
 * The DAO intentionally exposes ZERO update or delete operations on this table.
 */
@Entity(
    tableName = "ai_audit_event",
    indices = [
        Index(value = ["eventId"], unique = true),
        Index(value = ["occurredAtMs"]),
        Index(value = ["decision"])
    ]
)
data class AiAuditEventEntity(
    @PrimaryKey(autoGenerate = true) val sequenceNo: Long = 0L,
    val eventId: String,
    val eventType: String,
    val actorRole: String,
    val agentRole: String,
    val moduleId: String?,
    val toolOrActionName: String,
    val targetEntityId: String?,
    val decision: String, // ALLOWED, DENIED, DRAFTED, APPROVED, EXECUTED, REJECTED, SECURITY_BLOCKED
    val riskLevel: String,
    val sanitizedDetail: String,
    val previousHash: String,
    val entryHash: String,
    val occurredAtMs: Long
)

/**
 * Versioned On-Device Model Package Metadata (Section 38.4, added via non-destructive AI_MIGRATION_1_2).
 * Supports 12-state lifecycle tracking, SHA-256 verification, atomic upgrades, and known-good rollback.
 */
@Entity(
    tableName = "ai_model_package",
    indices = [
        Index(value = ["agentRole", "isActive"]),
        Index(value = ["modelId", "version"], unique = true)
    ]
)
data class AiModelPackageEntity(
    @PrimaryKey val packageId: String,
    val modelId: String,
    val agentRole: String,
    val version: String,
    val licenseId: String,
    val sha256Checksum: String,
    val runtimeCompatibility: String,
    val quantization: String,
    val tokenizerVersion: String,
    val chatTemplateVersion: String,
    val toolCallingCompatible: Boolean,
    val storageSizeBytes: Long,
    val lifecycleState: String,
    val verificationStatus: String, // PENDING, VERIFIED, FAILED
    val isActive: Boolean,
    val isPreviousKnownGood: Boolean,
    val installedAtMs: Long,
    val updatedAtMs: Long
)

/**
 * Versioned Prompt Layer Registry (Section 40.4, added via non-destructive AI_MIGRATION_1_2).
 * Untested/unapproved prompt versions may never silently replace active production instructions.
 */
@Entity(
    tableName = "ai_prompt_version",
    indices = [
        Index(value = ["scope", "isActive"]),
        Index(value = ["promptId", "version"], unique = true)
    ]
)
data class AiPromptVersionEntity(
    @PrimaryKey val recordId: String,
    val promptId: String,
    val version: Int,
    val scope: String,
    val content: String,
    val author: String,
    val approvalStatus: String, // DRAFT, EVALUATED, APPROVED, REJECTED
    val evaluationPassed: Boolean,
    val isActive: Boolean,
    val createdAtMs: Long,
    val updatedAtMs: Long
)

/**
 * Durable Multi-Step AI Workflow Task (Section 42.1-42.4, added via non-destructive AI_MIGRATION_1_2).
 * Survives process restart, app close, and model unload with strict idempotencyKey enforcement.
 */
@Entity(
    tableName = "ai_workflow_task",
    indices = [
        Index(value = ["state", "updatedAtMs"]),
        Index(value = ["idempotencyKey"], unique = true)
    ]
)
data class AiWorkflowTaskEntity(
    @PrimaryKey val taskId: String,
    val userId: String,
    val conversationId: String?,
    val objectiveTr: String,
    val planJson: String,
    val permissionsSnapshot: String,
    val state: String, // CREATED..COMPLETED
    val retryCount: Int = 0,
    val failureReason: String? = null,
    val resultReferenceJson: String = "{}",
    val idempotencyKey: String,
    val createdAtMs: Long,
    val updatedAtMs: Long,
    val completedAtMs: Long? = null
)

/**
 * Durable Execution Checkpoint per Workflow Step (Section 42.3).
 */
@Entity(
    tableName = "ai_workflow_step",
    indices = [Index(value = ["taskId", "stepOrder"])]
)
data class AiWorkflowStepEntity(
    @PrimaryKey val stepRecordId: String,
    val taskId: String,
    val stepId: String,
    val stepOrder: Int,
    val dependsOnJson: String,
    val toolOrActionName: String,
    val state: String, // PENDING, RUNNING, COMPLETED, WAITING_APPROVAL, FAILED, SKIPPED
    val checkpointJson: String = "{}",
    val errorCode: String? = null,
    val updatedAtMs: Long
)

/**
 * Central AI Resource Registry (`zaiko_ai.db` v3 via AI_MIGRATION_2_3).
 * Tracks every authoritative business record or asset URI indexed into AI memory/search.
 */
@Entity(
    tableName = "ai_indexed_resources",
    indices = [
        Index(value = ["sourceUri"], unique = true),
        Index(value = ["moduleId", "indexStatus"]),
        Index(value = ["sourceEntityType"])
    ]
)
data class AiIndexedResourceEntity(
    @PrimaryKey val resourceId: String,
    val sourceUri: String,
    val sourceDatabase: String,
    val sourceTable: String,
    val sourceEntityType: String,
    val sourceEntityId: String,
    val moduleId: String,
    val resourceVersion: Long,
    val contentHash: String,
    val indexProfile: String,
    val searchPermissions: String,
    val lastSourceUpdateMs: Long,
    val lastIndexedAtMs: Long,
    val indexStatus: String
) {
    companion object {
        const val STATUS_INDEXED = "INDEXED"
        const val STATUS_STALE = "STALE"
        const val STATUS_FAILED = "FAILED"
        const val STATUS_PARTIAL_METADATA_ONLY = "PARTIAL_METADATA_ONLY"
    }
}

/**
 * Idempotent Event Outbox Consumption Ledger (`zaiko_ai.db` v3).
 * Unique index on `(sourceInstallationId, eventId)` guarantees duplicate outbox deliveries never double-index.
 */
@Entity(
    tableName = "ai_processed_source_events",
    indices = [
        Index(value = ["sourceInstallationId", "eventId"], unique = true),
        Index(value = ["processedAtMs"])
    ]
)
data class AiProcessedSourceEventEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0L,
    val sourceInstallationId: String,
    val eventId: String,
    val eventType: String,
    val entityUri: String? = null,
    val entityVersion: Long = 1L,
    val processedAtMs: Long,
    val processingStatus: String
)

/**
 * Unverified AI Graph Relationship Candidates (`zaiko_ai.db` v3).
 * Speculative AI extraction findings remain isolated here until deterministically validated or confirmed.
 */
@Entity(
    tableName = "ai_graph_candidates",
    indices = [
        Index(value = ["verificationStatus", "updatedAtMs"]),
        Index(value = ["sourceNodeId"]),
        Index(value = ["targetNodeId"])
    ]
)
data class AiGraphCandidateEntity(
    @PrimaryKey val candidateId: String,
    val sourceNodeId: String,
    val relationType: String,
    val targetNodeId: String,
    val evidenceSourceUri: String,
    val extractionMethod: String,
    val confidenceScore: Double,
    val verificationStatus: String,
    val rationaleTr: String,
    val createdAtMs: Long,
    val updatedAtMs: Long
) {
    companion object {
        const val STATUS_CANDIDATE = "CANDIDATE"
        const val STATUS_VALIDATED = "VALIDATED"
        const val STATUS_PROMOTED = "PROMOTED"
        const val STATUS_REJECTED = "REJECTED"
    }
}

/**
 * Document & Asset Search Chunks (`zaiko_ai.db` v3).
 */
@Entity(
    tableName = "ai_document_chunks",
    indices = [
        Index(value = ["sourceUri"]),
        Index(value = ["assetId"]),
        Index(value = ["assetId", "chunkIndex"], unique = true)
    ]
)
data class AiDocumentChunkEntity(
    @PrimaryKey val chunkId: String,
    val sourceUri: String,
    val assetId: String,
    val chunkIndex: Int,
    val pageOrSheetRef: String,
    val contentText: String,
    val normalizedText: String,
    val contentHash: String,
    val extractorVersion: String,
    val createdAtMs: Long
)

