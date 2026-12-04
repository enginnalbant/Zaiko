package com.example.core.ai.knowledge

import com.example.core.ai.access.AICapabilityRegistry
import com.example.core.ai.access.AIModuleProvider
import com.example.core.ai.access.AiToolRequest
import com.example.core.ai.access.ApplicationDataGateway
import com.example.core.ai.database.AiGraphCandidateEntity
import com.example.core.ai.database.AiIndexedResourceEntity
import com.example.core.ai.database.AiKnowledgeRepository
import com.example.core.ai.database.GraphEdgeEntity
import com.example.core.ai.database.GraphEvidenceEntity
import com.example.core.ai.database.GraphNodeEntity
import com.example.core.ai.database.GraphTraversalNeighbor
import com.example.core.ai.database.KnowledgeDocumentEntity
import com.example.core.ai.database.KnowledgeIndexStateEntity
import com.example.core.ai.database.TurkishTextNormalizer
import com.example.core.common.AppResult
import com.example.core.common.CoreJson
import com.example.core.database.AppScreenRegistryEntity
import com.example.core.database.AppWorkflowDefinitionEntity
import com.example.core.database.UniversalRecordIdentity
import com.example.core.database.ZaikoEntityType
import com.example.core.events.CoreEvent
import com.example.core.events.EventDispatcher
import com.example.core.graph.AppGraphTraversalHit
import com.example.core.graph.ApplicationGraphEngine
import com.example.core.registry.ApplicationScreenWorkflowRegistry
import java.security.MessageDigest
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

data class ModuleIndexResult(
    val moduleId: String,
    val indexedDocuments: Int,
    val indexedNodes: Int,
    val indexedEdges: Int,
    val succeeded: Boolean,
    val errorCode: String? = null
)

/**
 * Event-driven & rebuildable Knowledge Indexer for `zaiko_ai.db`.
 * Populates SQLite FTS4 documents, temporal Knowledge Graph nodes/edges/evidence,
 * and freshness states (`CURRENT`/`PENDING`/`PROCESSING`/`STALE`/`FAILED`).
 */
class AiKnowledgeIndexer(
    private val capabilityRegistry: AICapabilityRegistry,
    private val aiRepository: AiKnowledgeRepository,
    private val eventDispatcher: EventDispatcher? = null,
    private val scope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
) {
    private var eventJob: Job? = null

    fun startEventSubscription() {
        val dispatcher = eventDispatcher ?: return
        if (eventJob?.isActive == true) return
        eventJob = scope.launch {
            dispatcher.events.collect { event ->
                if (event is CoreEvent.OperationalDomainEvent && event.eventType.startsWith("INVENTORY_")) {
                    runCatching {
                        markModuleStale("inventory")
                        indexModule("inventory")
                    }
                }
            }
        }
    }

    fun stopEventSubscription() {
        eventJob?.cancel()
        eventJob = null
    }

    suspend fun markModuleStale(moduleId: String, entityType: String = "ALL") {
        val existing = aiRepository.listIndexStates()
            .firstOrNull { it.moduleId == moduleId && it.entityType == entityType }
        aiRepository.upsertIndexState(
            KnowledgeIndexStateEntity(
                stateKey = "$moduleId:$entityType",
                moduleId = moduleId,
                entityType = entityType,
                freshnessState = KnowledgeIndexStateEntity.FRESHNESS_STALE,
                indexedCount = existing?.indexedCount ?: 0,
                staleCount = (existing?.staleCount ?: 0) + 1,
                pendingCount = (existing?.pendingCount ?: 0) + 1,
                lastIndexedAtMs = existing?.lastIndexedAtMs ?: 0L,
                lastErrorCode = null
            )
        )
    }

    suspend fun rebuildAllModules(): List<ModuleIndexResult> {
        capabilityRegistry.syncRegistriesToDatabase()
        return capabilityRegistry.listProviders().map { provider ->
            indexProvider(provider)
        }
    }

    suspend fun indexModule(moduleId: String): ModuleIndexResult {
        val provider = capabilityRegistry.getProvider(moduleId)
            ?: return ModuleIndexResult(
                moduleId = moduleId,
                indexedDocuments = 0,
                indexedNodes = 0,
                indexedEdges = 0,
                succeeded = false,
                errorCode = "PROVIDER_NOT_FOUND"
            )
        return indexProvider(provider)
    }

    private suspend fun indexProvider(provider: AIModuleProvider): ModuleIndexResult {
        val moduleId = provider.moduleId
        val now = System.currentTimeMillis()
        aiRepository.upsertIndexState(
            KnowledgeIndexStateEntity(
                stateKey = "$moduleId:ALL",
                moduleId = moduleId,
                entityType = "ALL",
                freshnessState = KnowledgeIndexStateEntity.FRESHNESS_PROCESSING,
                indexedCount = 0,
                staleCount = 0,
                pendingCount = 0,
                lastIndexedAtMs = now
            )
        )

        val exportResult = provider.exportIndexableRecords()
        if (exportResult is AppResult.Failure) {
            aiRepository.upsertIndexState(
                KnowledgeIndexStateEntity(
                    stateKey = "$moduleId:ALL",
                    moduleId = moduleId,
                    entityType = "ALL",
                    freshnessState = KnowledgeIndexStateEntity.FRESHNESS_FAILED,
                    indexedCount = 0,
                    staleCount = 1,
                    pendingCount = 0,
                    lastIndexedAtMs = now,
                    lastErrorCode = exportResult.error.code
                )
            )
            capabilityRegistry.updateModuleIndexingStatus(moduleId, 0, 0, ready = false)
            return ModuleIndexResult(moduleId, 0, 0, 0, false, exportResult.error.code)
        }

        val records = (exportResult as AppResult.Success).value
        var docCount = 0
        val createdNodes = linkedSetOf<String>()
        var edgeCount = 0

        // Ensure module root node exists
        val moduleNodeId = "${GraphNodeEntity.TYPE_MODULE}:$moduleId"
        aiRepository.upsertGraphNode(
            GraphNodeEntity(
                nodeId = moduleNodeId,
                moduleId = moduleId,
                nodeType = GraphNodeEntity.TYPE_MODULE,
                entityId = moduleId,
                label = provider.moduleDisplayNameTr,
                summaryJson = CoreJson.encodeObject(mapOf("providerVersion" to provider.providerVersion)),
                confidence = 1.0,
                updatedAtMs = now
            )
        )
        createdNodes.add(moduleNodeId)

        for (record in records) {
            val docId = "${record.moduleId}:${record.entityType}:${record.entityId}"
            val tokens = TurkishTextNormalizer.buildSearchableTokens(
                record.title,
                record.bodyText,
                record.metadata.values.joinToString(" ")
            )
            aiRepository.upsertKnowledgeDocument(
                KnowledgeDocumentEntity(
                    docId = docId,
                    moduleId = record.moduleId,
                    entityType = record.entityType,
                    entityId = record.entityId,
                    title = record.title,
                    bodyText = record.bodyText,
                    searchableTokens = tokens,
                    metadataJson = CoreJson.encodeObject(record.metadata),
                    sourceVersion = record.sourceVersion,
                    sourceTimestampMs = record.sourceTimestampMs,
                    indexedAtMs = now
                )
            )
            docCount++

            val zaikoType = ZaikoEntityType.fromGraphNodeType(record.entityType) ?: ZaikoEntityType.PRODUCT
            val sourceUri = UniversalRecordIdentity.buildUri(zaikoType, record.entityId)
            val contentHash = MessageDigest.getInstance("SHA-256")
                .digest("${record.title}|${record.bodyText}|${record.sourceVersion}".toByteArray(Charsets.UTF_8))
                .joinToString("") { "%02x".format(it) }
            aiRepository.upsertIndexedResource(
                AiIndexedResourceEntity(
                    resourceId = "res:$sourceUri",
                    sourceUri = sourceUri,
                    sourceDatabase = "zaiko_foundation.db",
                    sourceTable = record.entityType.lowercase(),
                    sourceEntityType = zaikoType.graphNodeType,
                    sourceEntityId = record.entityId,
                    moduleId = record.moduleId,
                    resourceVersion = record.sourceVersion,
                    contentHash = contentHash,
                    indexProfile = "FTS4_AND_GRAPH",
                    searchPermissions = "R0_READ",
                    lastSourceUpdateMs = record.sourceTimestampMs,
                    lastIndexedAtMs = now,
                    indexStatus = AiIndexedResourceEntity.STATUS_INDEXED
                )
            )

            val sourceNodeId = "${record.entityType}:${record.entityId}"
            aiRepository.upsertGraphNode(
                GraphNodeEntity(
                    nodeId = sourceNodeId,
                    moduleId = record.moduleId,
                    nodeType = record.entityType,
                    entityId = record.entityId,
                    label = record.title,
                    summaryJson = CoreJson.encodeObject(record.metadata),
                    confidence = 1.0,
                    updatedAtMs = now
                )
            )
            createdNodes.add(sourceNodeId)

            for (rel in record.relations) {
                aiRepository.upsertGraphNode(
                    GraphNodeEntity(
                        nodeId = rel.targetNodeId,
                        moduleId = record.moduleId,
                        nodeType = rel.targetNodeType,
                        entityId = rel.targetEntityId,
                        label = rel.targetLabel,
                        summaryJson = CoreJson.encodeObject(mapOf("entityType" to rel.targetNodeType)),
                        confidence = rel.confidence,
                        updatedAtMs = now
                    )
                )
                createdNodes.add(rel.targetNodeId)

                val edgeId = "$sourceNodeId|${rel.relationType}|${rel.targetNodeId}"
                val invalidateOthers = rel.relationType == GraphEdgeEntity.REL_BELONGS_TO ||
                    rel.relationType == GraphEdgeEntity.REL_SUPPLIED_BY
                aiRepository.upsertTemporalEdge(
                    edge = GraphEdgeEntity(
                        edgeId = edgeId,
                        sourceNodeId = sourceNodeId,
                        targetNodeId = rel.targetNodeId,
                        relationType = rel.relationType,
                        provenance = rel.provenance,
                        confidence = rel.confidence,
                        validFromMs = record.sourceTimestampMs,
                        validUntilMs = null,
                        weight = 1.0,
                        metadataJson = CoreJson.encodeObject(mapOf("sourceTable" to rel.sourceTable)),
                        updatedAtMs = now
                    ),
                    evidence = GraphEvidenceEntity(
                        evidenceId = "ev:$edgeId",
                        edgeId = edgeId,
                        sourceModule = record.moduleId,
                        sourceTable = rel.sourceTable,
                        sourceRecordId = rel.sourceRecordId,
                        factSummary = rel.factSummary,
                        recordedAtMs = now
                    ),
                    invalidateOtherTargetsForSameRelation = invalidateOthers
                )
                edgeCount++
            }
        }

        aiRepository.upsertIndexState(
            KnowledgeIndexStateEntity(
                stateKey = "$moduleId:ALL",
                moduleId = moduleId,
                entityType = "ALL",
                freshnessState = KnowledgeIndexStateEntity.FRESHNESS_CURRENT,
                indexedCount = docCount,
                staleCount = 0,
                pendingCount = 0,
                lastIndexedAtMs = now,
                lastErrorCode = null
            )
        )
        capabilityRegistry.updateModuleIndexingStatus(
            moduleId = moduleId,
            indexedEntityCount = docCount,
            graphNodeCount = createdNodes.size,
            ready = true
        )
        return ModuleIndexResult(
            moduleId = moduleId,
            indexedDocuments = docCount,
            indexedNodes = createdNodes.size,
            indexedEdges = edgeCount,
            succeeded = true
        )
    }
}

/**
 * Optional Layer 4 Semantic Retrieval extension interface (Blueprint Part III).
 * Intentionally decoupled so Zaiko avoids premature vector database overhead on entry devices.
 */
data class SemanticSearchHit(
    val docId: String,
    val similarityScore: Double,
    val snippet: String
)

interface OptionalSemanticRetriever {
    val isEnabled: Boolean
    suspend fun search(query: String, limit: Int = 5): List<SemanticSearchHit>
}

class NoOpSemanticRetriever : OptionalSemanticRetriever {
    override val isEnabled: Boolean = false
    override suspend fun search(query: String, limit: Int): List<SemanticSearchHit> = emptyList()
}

data class HybridRetrievalBundle(
    val query: String,
    val ftsHits: List<KnowledgeDocumentEntity>,
    val graphNeighbors: List<GraphTraversalNeighbor>,
    val semanticHits: List<SemanticSearchHit>,
    val authoritativeConflictDetected: Boolean,
    val conflictResolutionNoteTr: String? = null,
    val usedLayers: List<String>,
    val appGraphVerifiedHits: List<AppGraphTraversalHit> = emptyList(),
    val aiCandidateRelations: List<AiGraphCandidateEntity> = emptyList(),
    val matchedWorkflows: List<AppWorkflowDefinitionEntity> = emptyList(),
    val matchedScreens: List<AppScreenRegistryEntity> = emptyList()
)

/**
 * 4-Layer + Dual-Graph Hybrid Retrieval Engine:
 *   Layer 1: Authoritative SQL via ApplicationDataGateway (always wins on conflict!)
 *   Layer 1B: Verified Application Graph bounded recursive CTE traversal (`zaiko_foundation.db`)
 *   Layer 1C: Searchable Application Screen & Workflow Registry (`zaiko_foundation.db`)
 *   Layer 2: SQLite FTS4 search in `zaiko_ai.db`
 *   Layer 3: Temporal Operational Knowledge Graph + isolated unverified AI candidates
 *   Layer 4: Optional Semantic Retriever (disabled by default)
 */
class HybridRetrievalEngine(
    private val aiRepository: AiKnowledgeRepository,
    private val dataGateway: ApplicationDataGateway,
    private val indexer: AiKnowledgeIndexer,
    private val semanticRetriever: OptionalSemanticRetriever = NoOpSemanticRetriever(),
    private val applicationGraphEngine: ApplicationGraphEngine? = null,
    private val screenWorkflowRegistry: ApplicationScreenWorkflowRegistry? = null
) {
    suspend fun retrieve(
        query: String,
        focusEntityType: String? = null,
        focusEntityId: String? = null,
        maxGraphHops: Int = 2,
        ftsLimit: Int = 10
    ): HybridRetrievalBundle {
        val usedLayers = mutableListOf<String>()

        // Layer 2: FTS4 full-text search
        val ftsHits = if (query.isNotBlank()) {
            aiRepository.searchKnowledge(query, limit = ftsLimit)
        } else {
            emptyList()
        }
        if (ftsHits.isNotEmpty()) usedLayers.add("LAYER2_FTS4")

        // Determine graph seed node
        val seedNodeId = when {
            !focusEntityType.isNullOrBlank() && !focusEntityId.isNullOrBlank() -> "$focusEntityType:$focusEntityId"
            ftsHits.isNotEmpty() -> "${ftsHits.first().entityType}:${ftsHits.first().entityId}"
            else -> null
        }

        // Layer 1B: Verified Business Application Graph Recursive CTE Traversal
        val appGraphHits = if (seedNodeId != null && applicationGraphEngine != null) {
            applicationGraphEngine.traverseMultiHopRecursive(
                startNodeId = seedNodeId,
                maxDepth = maxGraphHops.coerceIn(1, 4)
            )
        } else {
            emptyList()
        }
        if (appGraphHits.isNotEmpty()) usedLayers.add("LAYER1B_APP_GRAPH_CTE")

        // Layer 3: Temporal AI Knowledge Graph traversal + unverified candidate isolation
        val graphNeighbors = if (seedNodeId != null) {
            aiRepository.traverseRelatedEntities(seedNodeId, maxHops = maxGraphHops)
        } else {
            emptyList()
        }
        if (graphNeighbors.isNotEmpty()) usedLayers.add("LAYER3_KNOWLEDGE_GRAPH")

        val aiCandidateRelations = if (seedNodeId != null) {
            aiRepository.listCandidatesForNode(seedNodeId)
        } else {
            emptyList()
        }

        // Layer 1C: Searchable Screen & Workflow Definitions
        val registryMatches = if (query.isNotBlank() && screenWorkflowRegistry != null) {
            screenWorkflowRegistry.searchScreensAndWorkflows(query, limit = 3)
        } else {
            null
        }
        val matchedScreens = registryMatches?.screens.orEmpty()
        val matchedWorkflows = registryMatches?.workflows.orEmpty()
        if (matchedScreens.isNotEmpty() || matchedWorkflows.isNotEmpty()) {
            usedLayers.add("LAYER1C_SCREEN_WORKFLOW_REGISTRY")
        }

        // Layer 4: Optional Semantic Search (No-op unless enabled)
        val semanticHits = if (semanticRetriever.isEnabled && query.isNotBlank()) {
            usedLayers.add("LAYER4_SEMANTIC")
            semanticRetriever.search(query, limit = 5)
        } else {
            emptyList()
        }

        // Layer 1 Authoritative Verification & Conflict Resolution
        var conflictDetected = false
        var conflictNote: String? = null
        val productHit = ftsHits.firstOrNull { it.entityType == GraphNodeEntity.TYPE_PRODUCT }
        val verifyPartId = focusEntityId?.takeIf { focusEntityType == GraphNodeEntity.TYPE_PRODUCT }
            ?: productHit?.entityId
        if (!verifyPartId.isNullOrBlank()) {
            val liveRes = dataGateway.executeReadTool(
                AiToolRequest(
                    toolName = "inventory.get_product_details",
                    moduleId = "inventory",
                    parameters = mapOf("partId" to verifyPartId)
                )
            )
            if (liveRes is AppResult.Success) {
                usedLayers.add(0, "LAYER1_AUTHORITATIVE_SQL")
                val cachedDoc = aiRepository.getKnowledgeDocument("inventory:PRODUCT:$verifyPartId")
                val liveTimestamp = liveRes.value.dataTimestampMs
                val liveSummary = liveRes.value.structuredData["product"]
                if (cachedDoc != null && liveSummary != null) {
                    val liveSummaryText = liveSummary.toString()
                    val availMatch = Regex("availableMilli=(-?\\d+)").find(liveSummaryText)?.groupValues?.getOrNull(1)
                    if (availMatch != null && !cachedDoc.metadataJson.contains("\"availableMilli\":\"$availMatch\"")) {
                        conflictDetected = true
                        conflictNote = "Bilgi önbelleğindeki eski stok değeri ana veritabanı (zaiko_foundation.db) ile çelişti; yetkili canlı veritabanı değeri esas alındı ve indeks yenilemeye işaretlendi."
                        indexer.markModuleStale("inventory")
                    }
                } else if (cachedDoc != null && liveTimestamp > cachedDoc.indexedAtMs + 60_000L) {
                    indexer.markModuleStale("inventory")
                }
            }
        }

        return HybridRetrievalBundle(
            query = query,
            ftsHits = ftsHits,
            graphNeighbors = graphNeighbors,
            semanticHits = semanticHits,
            authoritativeConflictDetected = conflictDetected,
            conflictResolutionNoteTr = conflictNote,
            usedLayers = usedLayers,
            appGraphVerifiedHits = appGraphHits,
            aiCandidateRelations = aiCandidateRelations,
            matchedWorkflows = matchedWorkflows,
            matchedScreens = matchedScreens
        )
    }
}

data class KnowledgeHealthReport(
    val aiDatabaseIntegrityOk: Boolean,
    val totalDocuments: Int,
    val totalGraphNodes: Int,
    val activeGraphEdges: Int,
    val historicalGraphEdges: Int,
    val memoryRecordCount: Int,
    val auditEventCount: Int,
    val securityBlockedCount: Int,
    val staleSliceCount: Int,
    val pendingSliceCount: Int,
    val failedSliceCount: Int,
    val auditChainValid: Boolean,
    val overallStatusCode: String,
    val evaluatedAtMs: Long = System.currentTimeMillis()
)

/**
 * Monitors freshness, index health, graph size, and audit chain integrity of `zaiko_ai.db`.
 * Produces read-only telemetry consumed by both Knowledge Coverage UI and Architecture Supervisor.
 */
class KnowledgeQualityManager(
    private val aiRepository: AiKnowledgeRepository
) {
    suspend fun evaluateHealth(): KnowledgeHealthReport {
        val metrics = aiRepository.collectMetricsSnapshot()
        val chain = aiRepository.verifyAuditChainIntegrity()
        val staleSlices = metrics.indexStates.count {
            it.freshnessState == KnowledgeIndexStateEntity.FRESHNESS_STALE ||
                it.freshnessState == KnowledgeIndexStateEntity.FRESHNESS_REQUIRES_REBUILD
        }
        val pendingSlices = metrics.indexStates.count {
            it.freshnessState == KnowledgeIndexStateEntity.FRESHNESS_PENDING ||
                it.freshnessState == KnowledgeIndexStateEntity.FRESHNESS_PROCESSING
        }
        val failedSlices = metrics.indexStates.count {
            it.freshnessState == KnowledgeIndexStateEntity.FRESHNESS_FAILED
        }
        val statusCode = when {
            !metrics.integrityOk || !chain.isValid || failedSlices > 0 -> "CRITICAL"
            staleSlices > 0 || pendingSlices > 0 -> "ATTENTION"
            else -> "HEALTHY"
        }
        return KnowledgeHealthReport(
            aiDatabaseIntegrityOk = metrics.integrityOk,
            totalDocuments = metrics.knowledgeDocumentCount,
            totalGraphNodes = metrics.graphNodeCount,
            activeGraphEdges = metrics.activeGraphEdgeCount,
            historicalGraphEdges = (metrics.totalGraphEdgeCount - metrics.activeGraphEdgeCount).coerceAtLeast(0),
            memoryRecordCount = metrics.memoryRecordCount,
            auditEventCount = metrics.auditEventCount,
            securityBlockedCount = metrics.securityBlockedCount,
            staleSliceCount = staleSlices,
            pendingSliceCount = pendingSlices,
            failedSliceCount = failedSlices,
            auditChainValid = chain.isValid,
            overallStatusCode = statusCode
        )
    }
}
