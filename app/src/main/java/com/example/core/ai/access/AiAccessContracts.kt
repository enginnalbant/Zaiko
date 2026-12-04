package com.example.core.ai.access

import com.example.core.ai.database.AiCapabilityEntity
import com.example.core.ai.database.AiKnowledgeRepository
import com.example.core.ai.database.AiToolRegistryEntity
import com.example.core.ai.governance.AiDataScope
import com.example.core.ai.governance.AiRiskLevel
import com.example.core.common.AppResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.concurrent.ConcurrentHashMap

/**
 * Module AI Readiness Pipeline States (Blueprint Part II — Automatic Integration of Future Modules).
 */
enum class AiModuleReadinessState(val labelTr: String) {
    REGISTERED("Kayıtlı"),
    CAPABILITIES_DECLARED("Yetenekler Tanımlandı"),
    INDEX_INITIALIZED("Bilgi İndeksi Hazır"),
    GRAPH_LINKED("Bilgi Grafı Bağlı"),
    TOOLS_VALIDATED("Araçlar Doğrulandı"),
    AI_READY("Yapay Zeka Hazır"),
    DEGRADED("Kısmi / Yenileme Gerekli")
}

enum class AiCapabilityType {
    READ,
    WRITE,
    ANALYZE,
    CORRECT
}

data class AiCapabilitySpec(
    val capabilityId: String,
    val moduleId: String,
    val type: AiCapabilityType,
    val riskLevel: AiRiskLevel,
    val dataScope: AiDataScope = AiDataScope.INVENTORY_CATALOG,
    val description: String,
    val schemaVersion: String = "1.0.0"
)

data class AiToolSpec(
    val toolId: String,
    val moduleId: String,
    val toolName: String,
    val riskLevel: AiRiskLevel,
    val dataScope: AiDataScope = AiDataScope.INVENTORY_CATALOG,
    val requiresApproval: Boolean,
    val requiredParams: Set<String> = emptySet(),
    val inputSchemaJson: String = "{}",
    val description: String
)

data class AiContextRequest(
    val screenContext: ScreenContext,
    val focusEntityId: String? = null,
    val includeRecentEvents: Boolean = true
)

data class AiContextResult(
    val moduleId: String,
    val summaryTr: String,
    val metrics: Map<String, String> = emptyMap(),
    val highlightedEntityIds: List<String> = emptyList(),
    val capturedAtMs: Long = System.currentTimeMillis()
)

data class AiToolRequest(
    val toolName: String,
    val moduleId: String,
    val parameters: Map<String, String> = emptyMap(),
    val correlationId: String? = null
)

data class AiToolResult(
    val toolName: String,
    val moduleId: String,
    val summaryTr: String,
    val structuredData: Map<String, Any?> = emptyMap(),
    val evidenceSources: List<String> = emptyList(),
    val dataTimestampMs: Long = System.currentTimeMillis()
)

data class AiActionRequest(
    val moduleId: String,
    val actionType: String,
    val targetEntityId: String? = null,
    val parameters: Map<String, String> = emptyMap(),
    val conversationId: String? = null
)

data class AiActionDraftPreview(
    val moduleId: String,
    val actionType: String,
    val targetEntityId: String?,
    val riskLevel: AiRiskLevel,
    val titleTr: String,
    val summaryTr: String,
    val beforeState: Map<String, String>,
    val afterState: Map<String, String>,
    val commandPayload: Map<String, String>
)

data class AiActionExecutionOutcome(
    val draftId: String,
    val moduleId: String,
    val actionType: String,
    val targetEntityId: String?,
    val receiptId: String,
    val summaryTr: String,
    val verifiedPostState: Map<String, String>,
    val executedAtMs: Long = System.currentTimeMillis()
)

/**
 * Structured representation of an indexable business entity exposed by an AIModuleProvider.
 */
data class AiIndexableEntityRecord(
    val moduleId: String,
    val entityType: String,
    val entityId: String,
    val title: String,
    val bodyText: String,
    val metadata: Map<String, String>,
    val sourceVersion: Long,
    val sourceTimestampMs: Long,
    val relations: List<AiIndexableRelation> = emptyList()
)

data class AiIndexableRelation(
    val targetNodeId: String,
    val targetNodeType: String,
    val targetEntityId: String,
    val targetLabel: String,
    val relationType: String,
    val provenance: String,
    val confidence: Double,
    val sourceTable: String,
    val sourceRecordId: String,
    val factSummary: String
)

/**
 * Standardized contract that every Zaiko business module implements to integrate cleanly
 * with Zaiko Operational AI without exposing raw database files or bypassing Use Cases.
 */
interface AIModuleProvider {
    val moduleId: String
    val moduleDisplayNameTr: String
    val providerVersion: String

    fun capabilities(): List<AiCapabilitySpec>
    fun tools(): List<AiToolSpec>

    suspend fun provideLiveContext(request: AiContextRequest): AppResult<AiContextResult>
    suspend fun executeReadTool(request: AiToolRequest): AppResult<AiToolResult>
    suspend fun prepareActionDraft(request: AiActionRequest): AppResult<AiActionDraftPreview>
    suspend fun executeApprovedDraft(
        draftId: String,
        actionType: String,
        commandPayload: Map<String, String>
    ): AppResult<AiActionExecutionOutcome>

    suspend fun exportIndexableRecords(): AppResult<List<AiIndexableEntityRecord>>
}

/**
 * Live structured screen awareness registry.
 * UI screens publish lightweight typed ScreenContext — NEVER screenshot/pixel scraping.
 */
data class ScreenContext(
    val screenId: String = "inventory_overview",
    val moduleId: String = "inventory",
    val screenTitleTr: String = "Stok Yönetimi",
    val selectedEntityType: String? = null,
    val selectedEntityId: String? = null,
    val selectedEntityLabel: String? = null,
    val activeSearchQuery: String = "",
    val activeFilterSummaryTr: String = "",
    val visibleEntityIds: List<String> = emptyList(),
    val updatedAtMs: Long = System.currentTimeMillis()
)

class ScreenContextRegistry(
    initialContext: ScreenContext = ScreenContext()
) {
    private val _current = MutableStateFlow(initialContext)
    val current: StateFlow<ScreenContext> = _current.asStateFlow()

    fun update(context: ScreenContext) {
        _current.value = context.copy(updatedAtMs = System.currentTimeMillis())
    }
}

data class ModuleAiCoverageSummary(
    val moduleId: String,
    val displayNameTr: String,
    val providerVersion: String,
    val readinessState: AiModuleReadinessState,
    val capabilityCount: Int,
    val readToolCount: Int,
    val writeActionCount: Int,
    val indexedEntityCount: Int,
    val graphNodeCount: Int,
    val lastSyncedAtMs: Long
)

/**
 * Central dynamic discovery registry for all AIModuleProviders, capabilities, and allowlisted tools.
 */
class AICapabilityRegistry(
    private val aiRepository: AiKnowledgeRepository? = null
) {
    private val providers = ConcurrentHashMap<String, AIModuleProvider>()
    private val toolsByName = ConcurrentHashMap<String, AiToolSpec>()
    private val readinessByModule = ConcurrentHashMap<String, AiModuleReadinessState>()
    private val indexedCountByModule = ConcurrentHashMap<String, Int>()
    private val graphNodesByModule = ConcurrentHashMap<String, Int>()

    private val _coverage = MutableStateFlow<List<ModuleAiCoverageSummary>>(emptyList())
    val coverage: StateFlow<List<ModuleAiCoverageSummary>> = _coverage.asStateFlow()

    fun registerProvider(provider: AIModuleProvider) {
        providers[provider.moduleId] = provider
        readinessByModule[provider.moduleId] = AiModuleReadinessState.REGISTERED
        provider.tools().forEach { tool ->
            toolsByName[tool.toolName] = tool
        }
        readinessByModule[provider.moduleId] = AiModuleReadinessState.TOOLS_VALIDATED
        refreshCoverageSnapshot()
    }

    suspend fun syncRegistriesToDatabase() {
        val repo = aiRepository ?: return
        val now = System.currentTimeMillis()
        providers.values.forEach { provider ->
            val capEntities = provider.capabilities().map { cap ->
                AiCapabilityEntity(
                    capabilityId = cap.capabilityId,
                    moduleId = cap.moduleId,
                    capabilityType = cap.type.name,
                    riskLevel = cap.riskLevel.code,
                    description = cap.description,
                    schemaVersion = cap.schemaVersion,
                    enabled = true,
                    updatedAtMs = now
                )
            }
            val toolEntities = provider.tools().map { tool ->
                AiToolRegistryEntity(
                    toolId = tool.toolId,
                    moduleId = tool.moduleId,
                    toolName = tool.toolName,
                    riskLevel = tool.riskLevel.code,
                    requiresApproval = tool.requiresApproval,
                    inputSchemaJson = tool.inputSchemaJson,
                    description = tool.description,
                    enabled = true,
                    updatedAtMs = now
                )
            }
            repo.upsertCapabilities(capEntities)
            repo.upsertTools(toolEntities)
        }
        refreshCoverageSnapshot()
    }

    fun updateModuleIndexingStatus(
        moduleId: String,
        indexedEntityCount: Int,
        graphNodeCount: Int,
        ready: Boolean
    ) {
        indexedCountByModule[moduleId] = indexedEntityCount
        graphNodesByModule[moduleId] = graphNodeCount
        readinessByModule[moduleId] = if (ready) {
            AiModuleReadinessState.AI_READY
        } else {
            AiModuleReadinessState.DEGRADED
        }
        refreshCoverageSnapshot()
    }

    fun getProvider(moduleId: String): AIModuleProvider? = providers[moduleId]

    fun listProviders(): List<AIModuleProvider> = providers.values.sortedBy { it.moduleId }

    fun getToolSpec(toolName: String): AiToolSpec? = toolsByName[toolName]

    fun isToolAllowlisted(toolName: String): Boolean = toolsByName.containsKey(toolName)

    fun listAllTools(): List<AiToolSpec> = toolsByName.values.sortedBy { it.toolName }

    fun listAllCapabilities(): List<AiCapabilitySpec> =
        providers.values.flatMap { it.capabilities() }.sortedBy { it.capabilityId }

    private fun refreshCoverageSnapshot() {
        val now = System.currentTimeMillis()
        _coverage.value = providers.values.sortedBy { it.moduleId }.map { p ->
            val tools = p.tools()
            ModuleAiCoverageSummary(
                moduleId = p.moduleId,
                displayNameTr = p.moduleDisplayNameTr,
                providerVersion = p.providerVersion,
                readinessState = readinessByModule[p.moduleId] ?: AiModuleReadinessState.REGISTERED,
                capabilityCount = p.capabilities().size,
                readToolCount = tools.count { !it.requiresApproval },
                writeActionCount = tools.count { it.requiresApproval },
                indexedEntityCount = indexedCountByModule[p.moduleId] ?: 0,
                graphNodeCount = graphNodesByModule[p.moduleId] ?: 0,
                lastSyncedAtMs = now
            )
        }
    }
}
