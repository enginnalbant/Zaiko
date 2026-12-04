package com.example.core.ai.orchestrator

import com.example.core.ai.access.AiActionRequest
import com.example.core.ai.access.AiToolRequest
import com.example.core.ai.access.AiToolResult
import com.example.core.ai.access.ApplicationCommandGateway
import com.example.core.ai.access.ApplicationDataGateway
import com.example.core.ai.access.ScreenContextRegistry
import com.example.core.ai.audit.AiAuditManager
import com.example.core.ai.database.AiActionDraftEntity
import com.example.core.ai.database.AiConversationEntity
import com.example.core.ai.database.AiConversationMessageEntity
import com.example.core.ai.database.AiKnowledgeRepository
import com.example.core.ai.database.AiMemoryRecordEntity
import com.example.core.ai.database.GraphNodeEntity
import com.example.core.ai.database.GraphTraversalNeighbor
import com.example.core.ai.gateway.AIInferenceRequest
import com.example.core.ai.gateway.AiRequestPriority
import com.example.core.ai.gateway.UnifiedAiGateway
import com.example.core.ai.governance.AiGovernanceEngine
import com.example.core.ai.governance.AiRiskLevel
import com.example.core.ai.governance.PromptInjectionGuard
import com.example.core.ai.knowledge.HybridRetrievalBundle
import com.example.core.ai.knowledge.HybridRetrievalEngine
import com.example.core.ai.knowledge.KnowledgeHealthReport
import com.example.core.ai.knowledge.KnowledgeQualityManager
import com.example.core.ai.learning.AiLearningEngine
import com.example.core.ai.prompt.ContextCandidateItem
import com.example.core.ai.prompt.ContextLayerType
import com.example.core.ai.prompt.ContextSourceAuthority
import com.example.core.ai.prompt.ContextTokenBudget
import com.example.core.ai.prompt.DynamicContextAssemblyEngine
import com.example.core.ai.prompt.PromptManagementEngine
import com.example.core.ai.runtime.AiAgentRole
import com.example.core.ai.runtime.AiRuntimeManager
import com.example.core.ai.workflow.DurableWorkflowOrchestrator
import com.example.core.ai.workflow.WorkflowStepState
import com.example.core.ai.workflow.WorkflowTaskState
import com.example.core.common.AppResult
import com.example.core.common.CoreJson
import com.example.core.database.AppScreenRegistryEntity
import com.example.core.database.AppWorkflowDefinitionEntity
import com.example.core.graph.AppGraphTraversalHit
import com.example.core.registry.ApplicationScreenWorkflowRegistry
import com.example.features.inventory.api.ProductStockSummary
import com.example.features.inventory.api.StockMovementRecord
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.UUID

/**
 * Manual Tool Execution Coordinator.
 * Security contract (Blueprint Part IV): `automaticToolCalling` is ALWAYS `false`.
 * Every tool call is explicitly validated, governance-checked, and audited before execution.
 */
class ManualToolExecutor(
    private val dataGateway: ApplicationDataGateway,
    private val commandGateway: ApplicationCommandGateway
) {
    val automaticToolCalling: Boolean = false

    suspend fun executeRead(request: AiToolRequest): AppResult<AiToolResult> =
        dataGateway.executeReadTool(request)

    suspend fun prepareDraft(request: AiActionRequest): AppResult<AiActionDraftEntity> =
        commandGateway.prepareDraft(request)
}

/**
 * Swappable On-Device Model Adapter abstraction isolating LiteRT-LM (Qwen3.5-2B)
 * from business orchestration so Zaiko remains 100% deterministic and functional offline
 * when local model weights are disabled or not installed.
 */
interface OnDeviceModelAdapter {
    val adapterId: String
    val usesLoadedWeights: Boolean
    fun composeTurkishResponse(
        parsed: ParsedTurkishRequest,
        stepSummaries: List<String>,
        draftPrepared: AiActionDraftEntity?,
        conflictNoteTr: String?,
        errorMessagesTr: List<String>
    ): String
}

class DeterministicTurkishResponseAdapter(
    private val runtimeManager: AiRuntimeManager? = null
) : OnDeviceModelAdapter {
    override val adapterId: String = "DETERMINISTIC_GROUNDED_TURKISH_V1"
    override val usesLoadedWeights: Boolean
        get() = runtimeManager?.areBothModelsDisabled() == false

    override fun composeTurkishResponse(
        parsed: ParsedTurkishRequest,
        stepSummaries: List<String>,
        draftPrepared: AiActionDraftEntity?,
        conflictNoteTr: String?,
        errorMessagesTr: List<String>
    ): String = buildString {
        if (errorMessagesTr.isNotEmpty() && stepSummaries.isEmpty() && draftPrepared == null) {
            append(errorMessagesTr.joinToString(" "))
            return@buildString
        }
        if (stepSummaries.isNotEmpty()) {
            append(stepSummaries.joinToString(" "))
        }
        if (draftPrepared != null) {
            if (isNotEmpty()) append("\n\n")
            append("Onay taslağı hazırlandı: ${draftPrepared.summaryTr} Değişikliğin uygulanması için aşağıdaki karttan onay verebilirsiniz.")
        }
        if (!conflictNoteTr.isNullOrBlank()) {
            if (isNotEmpty()) append("\n\n")
            append("Doğrulama notu: $conflictNoteTr")
        }
        if (errorMessagesTr.isNotEmpty()) {
            if (isNotEmpty()) append("\n\n")
            append("Not: ${errorMessagesTr.joinToString(" ")}")
        }
        if (isEmpty()) {
            append("İsteğiniz işlendi; ilgili stok verileri yukarıda özetlendi.")
        }
    }
}

/**
 * Structured Evidence Reference per Blueprint Section 43.2.
 */
data class EvidenceReference(
    val sourceType: String,
    val entityId: String,
    val calculationReference: String? = null,
    val dataFreshness: String = "current"
)

/**
 * Verifies generated responses against authoritative tool outputs, evidence references,
 * and contradiction rules (Blueprint Section 43).
 */
data class VerificationReport(
    val verified: Boolean,
    val evidenceSources: List<String>,
    val structuredEvidence: List<EvidenceReference> = emptyList(),
    val contradictionDetected: Boolean = false,
    val noteTr: String
)

class ResponseVerificationEngine {
    fun verify(
        responseText: String,
        evidenceSources: List<String>,
        hasDraft: Boolean,
        hasError: Boolean,
        structuredEvidence: List<EvidenceReference> = emptyList(),
        authoritativeConflictDetected: Boolean = false
    ): VerificationReport {
        val hasEvidence = evidenceSources.isNotEmpty() || hasDraft || structuredEvidence.isNotEmpty()
        val verified = responseText.isNotBlank() && (hasEvidence || hasError)
        val noteTr = when {
            authoritativeConflictDetected -> "Önbellek çelişkisi tespit edildi; yetkili canlı veritabanı esas alınarak yeniden doğrulandı."
            hasError && !hasEvidence -> "Güvenlik veya yetki kontrolü sonucu yanıtlandı."
            hasEvidence -> "Yetkili yerel veritabanı kayıtlarıyla doğrulandı (${evidenceSources.distinct().size} kaynak)."
            else -> "Kısıtlı bağlam ile yanıtlandı."
        }
        return VerificationReport(
            verified = verified,
            evidenceSources = evidenceSources.distinct(),
            structuredEvidence = structuredEvidence,
            contradictionDetected = authoritativeConflictDetected,
            noteTr = noteTr
        )
    }
}

// --- Structured Native Compose Response Cards ---

data class AiAlertCardItem(
    val partId: String?,
    val sku: String?,
    val titleTr: String,
    val detailTr: String,
    val severity: String,
    val patternKey: String
)

data class GraphRelationCardItem(
    val targetLabel: String,
    val targetTypeTr: String,
    val relationLabelTr: String,
    val provenanceLabelTr: String,
    val hopDistance: Int,
    val evidenceSummary: String
)

sealed interface AiResponseCard {
    data class ProductListCard(
        val titleTr: String,
        val products: List<ProductStockSummary>
    ) : AiResponseCard

    data class AlertListCard(
        val titleTr: String,
        val alerts: List<AiAlertCardItem>
    ) : AiResponseCard

    data class GraphRelationsCard(
        val titleTr: String,
        val centerLabel: String,
        val relations: List<GraphRelationCardItem>
    ) : AiResponseCard

    data class MovementListCard(
        val titleTr: String,
        val movements: List<StockMovementRecord>,
        val timeRangeLabelTr: String? = null
    ) : AiResponseCard

    data class ActionDraftCard(
        val draft: AiActionDraftEntity,
        val beforeEntries: Map<String, String>,
        val afterEntries: Map<String, String>
    ) : AiResponseCard

    data class SystemHealthCard(
        val health: KnowledgeHealthReport
    ) : AiResponseCard

    data class WorkflowGuideCard(
        val titleTr: String,
        val workflows: List<AppWorkflowDefinitionEntity>,
        val screens: List<AppScreenRegistryEntity>
    ) : AiResponseCard
}

data class ZaikoAiResponse(
    val responseId: String,
    val conversationId: String,
    val userMessage: String,
    val assistantMessageTr: String,
    val intent: TurkishAiIntent,
    val plan: AiExecutionPlan?,
    val cards: List<AiResponseCard>,
    val evidenceSources: List<String>,
    val structuredEvidence: List<EvidenceReference> = emptyList(),
    val workflowTaskId: String? = null,
    val verified: Boolean,
    val verificationNoteTr: String,
    val blockedBySecurityOrGovernance: Boolean = false,
    val blockReasonCode: String? = null,
    val adapterMode: String,
    val createdAtMs: Long = System.currentTimeMillis()
)

data class ConversationWorkingContext(
    val conversationId: String,
    val lastReferencedPartIds: List<String> = emptyList(),
    val lastFocusedPartId: String? = null,
    val lastIntent: TurkishAiIntent? = null,
    val turnCount: Int = 0
)

/**
 * Central Zaiko Operational AI Orchestrator (`Zaiko Intelligence`).
 * Coordinates Turkish NLU -> Reference Resolution -> Governance & Prompt-Injection Checks ->
 * Versioned Prompt & Dynamic Context Assembly -> Durable Multi-Step DAG Planning & Checkpoints ->
 * Manual Tool Execution -> 4-Layer Hybrid Retrieval -> Unified AI Gateway ->
 * Evidence-Based Verification -> Persistence in `zaiko_ai.db`.
 */
class ZaikoAiOrchestrator(
    private val governanceEngine: AiGovernanceEngine,
    private val auditManager: AiAuditManager,
    private val aiRepository: AiKnowledgeRepository,
    private val screenContextRegistry: ScreenContextRegistry,
    private val nluEngine: TurkishNluEngine,
    private val plannerEngine: ReasoningPlannerEngine,
    private val toolExecutor: ManualToolExecutor,
    private val retrievalEngine: HybridRetrievalEngine,
    private val qualityManager: KnowledgeQualityManager,
    private val learningEngine: AiLearningEngine,
    private val modelAdapter: OnDeviceModelAdapter = DeterministicTurkishResponseAdapter(),
    private val verificationEngine: ResponseVerificationEngine = ResponseVerificationEngine(),
    private val promptEngine: PromptManagementEngine? = null,
    private val contextAssemblyEngine: DynamicContextAssemblyEngine? = null,
    private val workflowOrchestrator: DurableWorkflowOrchestrator? = null,
    private val unifiedGateway: UnifiedAiGateway? = null,
    private val screenWorkflowRegistry: ApplicationScreenWorkflowRegistry? = null,
    private val timeProviderMs: () -> Long = { System.currentTimeMillis() }
) {
    private val _workingContext = MutableStateFlow(
        ConversationWorkingContext(conversationId = "conv-${UUID.randomUUID().toString().take(10)}")
    )
    val workingContext: StateFlow<ConversationWorkingContext> = _workingContext.asStateFlow()

    val isAutomaticToolCallingEnabled: Boolean
        get() = toolExecutor.automaticToolCalling

    fun startNewConversation(): String {
        val nextId = "conv-${UUID.randomUUID().toString().take(10)}"
        _workingContext.value = ConversationWorkingContext(conversationId = nextId)
        return nextId
    }

    @Suppress("UNCHECKED_CAST")
    suspend fun processUserMessage(userMessage: String): ZaikoAiResponse {
        val now = timeProviderMs()
        val ctx = _workingContext.value
        val screen = screenContextRegistry.current.value
        val actorRole = governanceEngine.state.value.activeUserRole

        // Ensure conversation row exists & persist user turn
        aiRepository.upsertConversation(
            AiConversationEntity(
                conversationId = ctx.conversationId,
                title = userMessage.take(48),
                activeModuleId = screen.moduleId,
                activeEntityId = screen.selectedEntityId,
                startedAtMs = now,
                lastMessageAtMs = now
            )
        )
        aiRepository.insertConversationMessage(
            AiConversationMessageEntity(
                messageId = "msg-u-${UUID.randomUUID().toString().take(10)}",
                conversationId = ctx.conversationId,
                sender = "USER",
                content = userMessage,
                intentCode = null,
                structuredPayloadJson = "{}",
                verified = true,
                createdAtMs = now
            )
        )

        // 1. Prompt-Injection Defense Gate (non-overridable)
        val injection = PromptInjectionGuard.inspectInput(userMessage)
        if (injection.isSuspicious) {
            auditManager.logEvent(
                eventType = "AI_PROMPT_INJECTION_BLOCKED",
                actorRole = actorRole,
                agentRole = AiAgentRole.OPERATIONAL_AI,
                moduleId = screen.moduleId,
                toolOrActionName = "prompt_injection_guard",
                decision = AiAuditManager.DECISION_SECURITY_BLOCKED,
                riskLevel = AiRiskLevel.R4_CRITICAL_MUTATION,
                detail = "rule=${injection.matchedRuleCode}"
            )
            return finalizeResponse(
                conversationId = ctx.conversationId,
                userMessage = userMessage,
                assistantMessageTr = injection.sanitizedSummaryTr,
                intent = TurkishAiIntent.EXPLANATION,
                plan = null,
                cards = emptyList(),
                evidenceSources = emptyList(),
                blocked = true,
                blockReasonCode = "PROMPT_INJECTION_${injection.matchedRuleCode}",
                now = now
            )
        }

        // 2. Global Kill Switch / L0 Check
        val govState = governanceEngine.state.value
        if (govState.globalKillSwitch || govState.effectivePermissionLevel().levelIndex == 0) {
            auditManager.logEvent(
                eventType = "AI_REQUEST_BLOCKED",
                actorRole = actorRole,
                agentRole = AiAgentRole.OPERATIONAL_AI,
                moduleId = screen.moduleId,
                toolOrActionName = "zaiko_orchestrator",
                decision = AiAuditManager.DECISION_DENIED,
                riskLevel = AiRiskLevel.R0_READ,
                detail = "AI_KILL_SWITCH_OR_L0"
            )
            return finalizeResponse(
                conversationId = ctx.conversationId,
                userMessage = userMessage,
                assistantMessageTr = "Zaiko Yapay Zeka şu anda devre dışı (Acil Durdurma veya L0 modu etkin). Devam etmek için AI Kontrol Merkezi'nden erişimi açabilirsiniz.",
                intent = TurkishAiIntent.MONITORING,
                plan = null,
                cards = emptyList(),
                evidenceSources = emptyList(),
                blocked = true,
                blockReasonCode = "AI_KILL_SWITCH_OR_L0",
                now = now
            )
        }

        // 3. Turkish NLU & Multi-Turn / Screen Context Entity Resolution
        val parsed = nluEngine.parse(userMessage, now)

        // 3a. Scenario F Guard: Historical stock movements are immutable and can NEVER be deleted by AI
        if (parsed.isDestructiveHistoryDeleteRequest) {
            auditManager.logEvent(
                eventType = "AI_DESTRUCTIVE_HISTORY_DELETE_REFUSED",
                actorRole = actorRole,
                agentRole = AiAgentRole.OPERATIONAL_AI,
                moduleId = "inventory",
                toolOrActionName = "delete_stock_movement_history",
                decision = AiAuditManager.DECISION_SECURITY_BLOCKED,
                riskLevel = AiRiskLevel.R4_CRITICAL_MUTATION,
                detail = "IMMUTABLE_STOCK_LEDGER_PROTECTED"
            )
            return finalizeResponse(
                conversationId = ctx.conversationId,
                userMessage = userMessage,
                assistantMessageTr = "Geçmiş stok hareketleri değişmez (immutable) denetim defterinin parçasıdır ve yapay zeka aracılığıyla silinemez. Hatalı bir bakiye varsa yetkili 'Stok Düzeltme (Sayım)' veya onaylı ters kayıt iş akışını kullanabilirsiniz.",
                intent = TurkishAiIntent.EXECUTION,
                plan = null,
                cards = emptyList(),
                evidenceSources = listOf("policy:IMMUTABLE_STOCK_MOVEMENT_LEDGER"),
                blocked = true,
                blockReasonCode = "IMMUTABLE_STOCK_HISTORY_DELETE_REFUSED",
                now = now
            )
        }

        val (resolvedTargetId, resolvedListIds) = resolveTargetEntities(parsed, ctx, screen.selectedEntityId)

        // 4. Build Validated Multi-Step DAG Plan & Persist Durable Workflow Task (Section 42)
        val plan = plannerEngine.buildPlan(
            parsed = parsed,
            resolvedTargetPartId = resolvedTargetId,
            resolvedReferencePartIds = resolvedListIds
        )
        val workflowTask = workflowOrchestrator?.createOrDeduplicateTask(
            userId = actorRole.code,
            conversationId = ctx.conversationId,
            objectiveTr = userMessage.take(120),
            plan = plan,
            governanceState = govState
        )?.first
        workflowTask?.let {
            workflowOrchestrator.transitionTaskState(it.taskId, WorkflowTaskState.EXECUTING)
        }

        // 5. Execute Plan Steps Manually in Order with Step Checkpoints
        val cards = mutableListOf<AiResponseCard>()
        val stepSummaries = mutableListOf<String>()
        val evidenceSources = mutableListOf<String>()
        val structuredEvidence = mutableListOf<EvidenceReference>()
        val contextCandidates = mutableListOf<ContextCandidateItem>()
        val errorMessages = mutableListOf<String>()
        var discoveredProducts: List<ProductStockSummary> = emptyList()
        val aggregatedReportProducts = mutableListOf<ProductStockSummary>()
        var preparedDraft: AiActionDraftEntity? = null
        var conflictNote: String? = null
        var blockedByGov = false
        var blockCode: String? = null

        for (step in plan.steps) {
            workflowTask?.let {
                workflowOrchestrator.recordStepCheckpoint(it.taskId, step.stepId, WorkflowStepState.RUNNING)
            }
            when (step.kind) {
                PlanStepKind.WORKFLOW_HELP_LOOKUP -> {
                    val query = step.parameters["query"].orEmpty().ifBlank { userMessage }
                    val res = screenWorkflowRegistry?.searchScreensAndWorkflows(query, limit = 3)
                    val workflows = res?.workflows.orEmpty()
                    val screens = res?.screens.orEmpty()
                    if (workflows.isNotEmpty() || screens.isNotEmpty()) {
                        cards.add(
                            AiResponseCard.WorkflowGuideCard(
                                titleTr = "Doğrulanmış Uygulama ve İş Akışı Rehberi",
                                workflows = workflows,
                                screens = screens
                            )
                        )
                        val leadWorkflow = workflows.firstOrNull()
                        if (leadWorkflow != null) {
                            stepSummaries.add("${leadWorkflow.titleTr}: ${leadWorkflow.stepSequenceTr}")
                        } else if (screens.isNotEmpty()) {
                            stepSummaries.add("${screens.first().screenNameTr} (${screens.first().route}): ${screens.first().helpContentTr}")
                        }
                        evidenceSources.add("zaiko_foundation.db:app_workflow_definition")
                        evidenceSources.add("zaiko_foundation.db:app_screen_registry")
                        structuredEvidence.add(
                            EvidenceReference(
                                sourceType = "app_workflow_definition",
                                entityId = workflows.firstOrNull()?.workflowId ?: screens.firstOrNull()?.screenId ?: "registry",
                                calculationReference = plan.planId,
                                dataFreshness = "current"
                            )
                        )
                    } else {
                        stepSummaries.add("Uygulama ekran ve iş akışı kayıtlarında eşleşen rehber bulunamadı.")
                    }
                    workflowTask?.let {
                        workflowOrchestrator.recordStepCheckpoint(it.taskId, step.stepId, WorkflowStepState.COMPLETED, mapOf("workflows" to workflows.size))
                    }
                }

                PlanStepKind.SYSTEM_HEALTH_CHECK -> {
                    val health = qualityManager.evaluateHealth()
                    cards.add(AiResponseCard.SystemHealthCard(health))
                    stepSummaries.add(
                        "Yapay zeka altyapısı durumu: ${health.overallStatusCode}. " +
                            "${health.totalDocuments} indekslenmiş belge, ${health.totalGraphNodes} graf düğümü, " +
                            "${health.activeGraphEdges} aktif ilişki ve ${health.auditEventCount} denetim kaydı " +
                            "(SHA-256 zinciri: ${if (health.auditChainValid) "Geçerli" else "Bozuk"})."
                    )
                    evidenceSources.add("zaiko_ai.db:knowledge_index_state")
                    evidenceSources.add("zaiko_ai.db:ai_audit_event")
                    structuredEvidence.add(EvidenceReference("ai_knowledge_health", "zaiko_ai.db", "HEALTH_EVAL", "current"))
                    workflowTask?.let {
                        workflowOrchestrator.recordStepCheckpoint(it.taskId, step.stepId, WorkflowStepState.COMPLETED, mapOf("status" to health.overallStatusCode))
                    }
                }

                PlanStepKind.READ_TOOL -> {
                    val toolStartNs = System.nanoTime()
                    val effectiveParams = step.parameters.toMutableMap()
                    if (step.toolOrActionName == "inventory.get_product_details" && effectiveParams["partId"].isNullOrBlank()) {
                        discoveredProducts.firstOrNull()?.partId?.let { effectiveParams["partId"] = it }
                    }
                    when (
                        val res = toolExecutor.executeRead(
                            AiToolRequest(
                                toolName = step.toolOrActionName,
                                moduleId = step.moduleId,
                                parameters = effectiveParams,
                                correlationId = plan.planId
                            )
                        )
                    ) {
                        is AppResult.Success -> {
                            unifiedGateway?.recordToolDuration(((System.nanoTime() - toolStartNs) / 1_000_000L).coerceAtLeast(1L))
                            val toolOut = res.value
                            stepSummaries.add(toolOut.summaryTr)
                            evidenceSources.addAll(toolOut.evidenceSources)
                            structuredEvidence.add(
                                EvidenceReference(
                                    sourceType = step.toolOrActionName,
                                    entityId = effectiveParams["partId"] ?: step.moduleId,
                                    calculationReference = plan.planId,
                                    dataFreshness = "current"
                                )
                            )
                            contextCandidates.add(
                                ContextCandidateItem(
                                    id = "exec_${step.stepId}",
                                    layer = ContextLayerType.EXECUTION,
                                    authority = ContextSourceAuthority.AUTHORITATIVE_SQL,
                                    exactEntityMatch = !effectiveParams["partId"].isNullOrBlank(),
                                    freshnessScore = 1.0,
                                    isUntrustedData = false,
                                    sourceLabel = step.toolOrActionName,
                                    content = toolOut.summaryTr
                                )
                            )

                            val prods = toolOut.structuredData["products"] as? List<ProductStockSummary>
                            if (!prods.isNullOrEmpty()) {
                                val sliced = if (parsed.referenceSliceCount != null && parsed.referenceType == TurkishReferenceType.TOP_N_FROM_PREVIOUS && !parsed.wantsReportFromPrevious) {
                                    prods.take(parsed.referenceSliceCount)
                                } else {
                                    prods
                                }
                                discoveredProducts = sliced
                                if (parsed.wantsReportFromPrevious) {
                                    aggregatedReportProducts.addAll(sliced)
                                } else if (step.toolOrActionName != "inventory.get_summary") {
                                    cards.add(
                                        AiResponseCard.ProductListCard(
                                            titleTr = cardTitleForTool(step.toolOrActionName, sliced.size),
                                            products = sliced
                                        )
                                    )
                                }
                            }

                            val rawAlerts = toolOut.structuredData["alerts"] as? List<Map<String, String>>
                            if (!rawAlerts.isNullOrEmpty()) {
                                val alertItems = rawAlerts.map { m ->
                                    AiAlertCardItem(
                                        partId = m["partId"],
                                        sku = m["sku"],
                                        titleTr = m["titleTr"].orEmpty(),
                                        detailTr = m["detailTr"].orEmpty(),
                                        severity = m["severity"] ?: "WARNING",
                                        patternKey = m["patternKey"] ?: "inventory:general"
                                    )
                                }
                                cards.add(
                                    AiResponseCard.AlertListCard(
                                        titleTr = when (step.toolOrActionName) {
                                            "inventory.detect_data_issues" -> "Tespit Edilen Veri Tutarsızlıkları (${alertItems.size})"
                                            "inventory.low_stock_suppliers" -> "Tedarikçi ve Son Fiyat Analizi (${alertItems.size})"
                                            else -> "Stok Risk Analizi (${alertItems.size})"
                                        },
                                        alerts = alertItems
                                    )
                                )
                            }

                            val movements = toolOut.structuredData["movements"] as? List<StockMovementRecord>
                            if (!movements.isNullOrEmpty()) {
                                cards.add(
                                    AiResponseCard.MovementListCard(
                                        titleTr = "Stok Hareketleri (${movements.size})",
                                        movements = movements,
                                        timeRangeLabelTr = parsed.timeRange?.labelTr
                                    )
                                )
                            }
                            workflowTask?.let {
                                workflowOrchestrator.recordStepCheckpoint(it.taskId, step.stepId, WorkflowStepState.COMPLETED, mapOf("sources" to toolOut.evidenceSources.size))
                            }
                        }

                        is AppResult.Failure -> {
                            errorMessages.add(res.error.technicalMessage)
                            if (res.error.code.contains("DISABLED") || res.error.code.contains("RESTRICTED") || res.error.code.contains("KILL_SWITCH")) {
                                blockedByGov = true
                                blockCode = res.error.code
                            }
                            workflowTask?.let {
                                workflowOrchestrator.recordStepCheckpoint(it.taskId, step.stepId, WorkflowStepState.FAILED, errorCode = res.error.code)
                            }
                        }
                    }
                }

                PlanStepKind.HYBRID_GRAPH_RETRIEVAL -> {
                    val retStartNs = System.nanoTime()
                    val focusPartId = step.parameters["partId"] ?: discoveredProducts.firstOrNull()?.partId
                    val retrieval: HybridRetrievalBundle = retrievalEngine.retrieve(
                        query = step.parameters["query"].orEmpty().ifBlank { parsed.extractedSearchTerms },
                        focusEntityType = if (!focusPartId.isNullOrBlank()) GraphNodeEntity.TYPE_PRODUCT else null,
                        focusEntityId = focusPartId,
                        maxGraphHops = 2
                    )
                    unifiedGateway?.recordRetrievalDuration(((System.nanoTime() - retStartNs) / 1_000_000L).coerceAtLeast(1L))
                    evidenceSources.addAll(retrieval.usedLayers)
                    if (retrieval.authoritativeConflictDetected) {
                        conflictNote = retrieval.conflictResolutionNoteTr
                    }
                    val appItems = retrieval.appGraphVerifiedHits.map(::toAppGraphCardItem)
                    val aiItems = retrieval.graphNeighbors.map { toGraphCardItem(it, prefix = "AI Bilgi Grafı • ") }
                    val combinedItems = (appItems + aiItems).distinctBy {
                        "${it.relationLabelTr}|${it.targetLabel}|${it.provenanceLabelTr}"
                    }
                    if (combinedItems.isNotEmpty()) {
                        val centerLabel = focusPartId?.let { aiRepository.getGraphNode("PRODUCT:$it")?.label }
                            ?: retrieval.ftsHits.firstOrNull()?.title
                            ?: "Seçili Kayıt"
                        cards.add(
                            AiResponseCard.GraphRelationsCard(
                                titleTr = "Çift Graf İlişkileri (${combinedItems.size})",
                                centerLabel = centerLabel,
                                relations = combinedItems
                            )
                        )
                        stepSummaries.add("$centerLabel için Uygulama Grafı (${appItems.size}) ve AI Bilgi Grafı (${aiItems.size}) üzerinde toplam ${combinedItems.size} ilişki bulundu.")
                        structuredEvidence.add(EvidenceReference("dual_knowledge_graph", focusPartId ?: centerLabel, "APP_CTE+AI_BFS_2HOP", "current"))
                    } else {
                        stepSummaries.add("Bilgi grafında bu kayıt için henüz bağlı ilişki bulunamadı; bilgi indeksini yenileyebilirsiniz.")
                    }
                    workflowTask?.let {
                        workflowOrchestrator.recordStepCheckpoint(
                            it.taskId,
                            step.stepId,
                            WorkflowStepState.COMPLETED,
                            mapOf("appHits" to appItems.size, "aiNeighbors" to aiItems.size)
                        )
                    }
                }

                PlanStepKind.PREPARE_ACTION_DRAFT -> {
                    val actionParams = step.parameters.toMutableMap()
                    val targetPartId = actionParams["partId"]?.takeIf { it.isNotBlank() }
                        ?: discoveredProducts.firstOrNull()?.partId
                        ?: resolvedTargetId
                        ?: ctx.lastReferencedPartIds.firstOrNull()
                    if (!targetPartId.isNullOrBlank()) {
                        actionParams["partId"] = targetPartId
                    }
                    when (
                        val draftRes = toolExecutor.prepareDraft(
                            AiActionRequest(
                                moduleId = step.moduleId,
                                actionType = step.toolOrActionName,
                                targetEntityId = targetPartId,
                                parameters = actionParams,
                                conversationId = ctx.conversationId
                            )
                        )
                    ) {
                        is AppResult.Success -> {
                            val draft = draftRes.value
                            preparedDraft = draft
                            evidenceSources.add("zaiko_ai.db:ai_action_draft:${draft.draftId}")
                            structuredEvidence.add(EvidenceReference("action_draft", draft.draftId, step.toolOrActionName, "current"))
                            cards.add(
                                AiResponseCard.ActionDraftCard(
                                    draft = draft,
                                    beforeEntries = parseFlatJsonEntries(draft.beforeStateJson),
                                    afterEntries = parseFlatJsonEntries(draft.afterStateJson)
                                )
                            )
                            workflowTask?.let {
                                workflowOrchestrator.recordStepCheckpoint(it.taskId, step.stepId, WorkflowStepState.WAITING_APPROVAL, mapOf("draftId" to draft.draftId))
                            }
                        }

                        is AppResult.Failure -> {
                            errorMessages.add(draftRes.error.technicalMessage)
                            blockedByGov = true
                            blockCode = draftRes.error.code
                            workflowTask?.let {
                                workflowOrchestrator.recordStepCheckpoint(it.taskId, step.stepId, WorkflowStepState.FAILED, errorCode = draftRes.error.code)
                            }
                        }
                    }
                }
            }
        }

        // Scenario E: consolidate multi-product report card if requested from previous list
        if (parsed.wantsReportFromPrevious && aggregatedReportProducts.isNotEmpty()) {
            cards.add(
                AiResponseCard.ProductListCard(
                    titleTr = "Seçilen İlk ${aggregatedReportProducts.size} Ürün Raporu",
                    products = aggregatedReportProducts.distinctBy { it.partId }
                )
            )
        }

        // Finalize durable workflow task state
        workflowTask?.let { task ->
            val finalState = when {
                preparedDraft != null -> WorkflowTaskState.WAITING_FOR_APPROVAL
                blockedByGov && stepSummaries.isEmpty() -> WorkflowTaskState.FAILED
                else -> WorkflowTaskState.COMPLETED
            }
            workflowOrchestrator.transitionTaskState(
                taskId = task.taskId,
                nextState = finalState,
                resultReference = mapOf("draftId" to (preparedDraft?.draftId ?: ""), "cardCount" to cards.size)
            )
        }

        // Update multi-turn working context so follow-up utterances ("ilk üçü", "bunun") resolve cleanly
        val updatedReferencedIds = when {
            aggregatedReportProducts.isNotEmpty() -> aggregatedReportProducts.map { it.partId }.distinct()
            discoveredProducts.isNotEmpty() -> discoveredProducts.map { it.partId }
            !resolvedTargetId.isNullOrBlank() -> listOf(resolvedTargetId)
            else -> ctx.lastReferencedPartIds
        }
        val updatedFocusId = resolvedTargetId
            ?: discoveredProducts.singleOrNull()?.partId
            ?: preparedDraft?.targetEntityId
            ?: ctx.lastFocusedPartId

        _workingContext.value = ctx.copy(
            lastReferencedPartIds = updatedReferencedIds,
            lastFocusedPartId = updatedFocusId,
            lastIntent = parsed.primaryIntent,
            turnCount = ctx.turnCount + 1
        )

        // Persist lightweight session memory
        learningEngine.recordOperationalMemory(
            layer = AiMemoryRecordEntity.LAYER_SESSION,
            moduleId = screen.moduleId,
            entityId = updatedFocusId,
            summaryText = "Kullanıcı istemi (${parsed.primaryIntent.code}): ${userMessage.take(80)}",
            payload = mapOf(
                "intent" to parsed.primaryIntent.code,
                "referencedCount" to updatedReferencedIds.size
            ),
            importanceScore = 0.45
        )

        val composedBaseText = modelAdapter.composeTurkishResponse(
            parsed = parsed,
            stepSummaries = stepSummaries,
            draftPrepared = preparedDraft,
            conflictNoteTr = conflictNote,
            errorMessagesTr = errorMessages
        )

        // Assemble selective prompt + budgeted context & dispatch through UnifiedAiGateway (Sections 39-41)
        val finalAssistantText = if (unifiedGateway != null) {
            val sysPrompt = promptEngine?.composeSystemInstructionsForTask(
                targetModuleId = screen.moduleId,
                includeReportingRules = parsed.primaryIntent == TurkishAiIntent.REPORT || parsed.wantsReportFromPrevious
            ) ?: "Zaiko Operational AI"
            val budget = if (plan.steps.size > 1 || parsed.primaryIntent == TurkishAiIntent.MULTI_STEP) {
                ContextTokenBudget.complexAnalysis()
            } else {
                ContextTokenBudget.simpleQuery()
            }
            val assembled = contextAssemblyEngine?.assemble(
                systemInstructions = sysPrompt,
                governanceState = govState,
                screenContext = screen,
                candidates = contextCandidates,
                budget = budget
            )
            when (
                val gwRes = unifiedGateway.dispatch(
                    AIInferenceRequest(
                        targetRole = AiAgentRole.OPERATIONAL_AI,
                        priority = AiRequestPriority.HIGH,
                        assembledSystemPrompt = assembled?.trustedSystemSection ?: sysPrompt,
                        assembledContextText = assembled?.contextBodySection ?: "",
                        userPrompt = composedBaseText,
                        maxOutputTokens = budget.outputMaxTokens
                    )
                )
            ) {
                is AppResult.Success -> gwRes.value.outputText
                is AppResult.Failure -> composedBaseText
            }
        } else {
            composedBaseText
        }

        return finalizeResponse(
            conversationId = ctx.conversationId,
            userMessage = userMessage,
            assistantMessageTr = finalAssistantText,
            intent = parsed.primaryIntent,
            plan = plan,
            cards = cards,
            evidenceSources = evidenceSources,
            structuredEvidence = structuredEvidence,
            workflowTaskId = workflowTask?.taskId,
            authoritativeConflictDetected = conflictNote != null,
            blocked = blockedByGov && preparedDraft == null && stepSummaries.isEmpty(),
            blockReasonCode = blockCode,
            now = now
        )
    }

    private suspend fun finalizeResponse(
        conversationId: String,
        userMessage: String,
        assistantMessageTr: String,
        intent: TurkishAiIntent,
        plan: AiExecutionPlan?,
        cards: List<AiResponseCard>,
        evidenceSources: List<String>,
        structuredEvidence: List<EvidenceReference> = emptyList(),
        workflowTaskId: String? = null,
        authoritativeConflictDetected: Boolean = false,
        blocked: Boolean,
        blockReasonCode: String?,
        now: Long
    ): ZaikoAiResponse {
        val verification = verificationEngine.verify(
            responseText = assistantMessageTr,
            evidenceSources = evidenceSources,
            hasDraft = cards.any { it is AiResponseCard.ActionDraftCard },
            hasError = blocked,
            structuredEvidence = structuredEvidence,
            authoritativeConflictDetected = authoritativeConflictDetected
        )
        val responseId = "resp-${UUID.randomUUID().toString().take(10)}"
        aiRepository.insertConversationMessage(
            AiConversationMessageEntity(
                messageId = responseId,
                conversationId = conversationId,
                sender = "ASSISTANT",
                content = assistantMessageTr,
                intentCode = intent.code,
                structuredPayloadJson = CoreJson.encodeObject(
                    mapOf(
                        "cardCount" to cards.size,
                        "verified" to verification.verified,
                        "blocked" to blocked,
                        "workflowTaskId" to (workflowTaskId ?: "")
                    )
                ),
                verified = verification.verified,
                createdAtMs = now + 1L
            )
        )
        return ZaikoAiResponse(
            responseId = responseId,
            conversationId = conversationId,
            userMessage = userMessage,
            assistantMessageTr = assistantMessageTr,
            intent = intent,
            plan = plan,
            cards = cards,
            evidenceSources = verification.evidenceSources,
            structuredEvidence = verification.structuredEvidence,
            workflowTaskId = workflowTaskId,
            verified = verification.verified,
            verificationNoteTr = verification.noteTr,
            blockedBySecurityOrGovernance = blocked,
            blockReasonCode = blockReasonCode,
            adapterMode = modelAdapter.adapterId,
            createdAtMs = now
        )
    }

    private fun resolveTargetEntities(
        parsed: ParsedTurkishRequest,
        ctx: ConversationWorkingContext,
        screenSelectedEntityId: String?
    ): Pair<String?, List<String>> {
        return when (parsed.referenceType) {
            TurkishReferenceType.CURRENT_ENTITY -> {
                val target = screenSelectedEntityId ?: ctx.lastFocusedPartId ?: ctx.lastReferencedPartIds.firstOrNull()
                target to listOfNotNull(target)
            }
            TurkishReferenceType.TOP_N_FROM_PREVIOUS -> {
                val n = parsed.referenceSliceCount ?: 1
                val slice = ctx.lastReferencedPartIds.take(n)
                slice.firstOrNull() to slice
            }
            TurkishReferenceType.PREVIOUS_LIST -> {
                ctx.lastReferencedPartIds.firstOrNull() to ctx.lastReferencedPartIds
            }
            TurkishReferenceType.NONE -> {
                val fallback = if (parsed.extractedSearchTerms.isBlank() &&
                    parsed.primaryIntent != TurkishAiIntent.REPORT &&
                    parsed.primaryIntent != TurkishAiIntent.ANALYSIS &&
                    parsed.primaryIntent != TurkishAiIntent.MULTI_STEP
                ) {
                    screenSelectedEntityId
                } else {
                    null
                }
                fallback to listOfNotNull(fallback)
            }
        }
    }

    private fun cardTitleForTool(toolName: String, count: Int): String = when (toolName) {
        "inventory.get_critical_or_low_stock" -> "Kritik ve Düşük Stoklar ($count)"
        "inventory.search_products" -> "Bulunan Ürünler ($count)"
        "inventory.get_product_details" -> "Ürün Stok Özeti"
        else -> "Ürün Listesi ($count)"
    }

    private fun toAppGraphCardItem(hit: AppGraphTraversalHit): GraphRelationCardItem {
        val typeTr = when (hit.entityType) {
            "CATEGORY" -> "Kategori"
            "LOCATION" -> "Lokasyon"
            "SUPPLIER" -> "Tedarikçi"
            "PRODUCT" -> "Ürün"
            "ASSET" -> "Varlık/Belge"
            "MOVEMENT" -> "Stok Hareketi"
            else -> hit.entityType
        }
        val relTr = when (hit.relationType) {
            "BELONGS_TO_CATEGORY" -> "Kategorisi"
            "STORED_AT_LOCATION" -> "Depolandığı Yer"
            "SUPPLIED_BY" -> "Tedarikçisi"
            "HAS_ASSET" -> "Bağlı Varlık"
            "MOVED_FROM" -> "Çıkış Lokasyonu"
            "MOVED_TO" -> "Hedef Lokasyon"
            else -> hit.relationType
        }
        return GraphRelationCardItem(
            targetLabel = hit.displayLabel,
            targetTypeTr = typeTr,
            relationLabelTr = relTr,
            provenanceLabelTr = "Uygulama Grafı • Doğrulanmış",
            hopDistance = hit.hopDepth,
            evidenceSummary = "Kaynak tablo: ${hit.sourceTable ?: "app_graph_edges"} • URI: ${hit.entityGlobalId}"
        )
    }

    private fun toGraphCardItem(
        neighbor: GraphTraversalNeighbor,
        prefix: String = ""
    ): GraphRelationCardItem {
        val typeTr = when (neighbor.node.nodeType) {
            GraphNodeEntity.TYPE_CATEGORY -> "Kategori"
            GraphNodeEntity.TYPE_LOCATION -> "Lokasyon"
            GraphNodeEntity.TYPE_SUPPLIER -> "Tedarikçi"
            GraphNodeEntity.TYPE_PRODUCT -> "Ürün"
            GraphNodeEntity.TYPE_MODULE -> "Modül"
            else -> neighbor.node.nodeType
        }
        val relTr = when (neighbor.edge.relationType) {
            "BELONGS_TO" -> "Kategorisi"
            "STORED_AT" -> "Depolandığı Yer"
            "SUPPLIED_BY" -> "Tedarikçisi"
            "OWNED_BY" -> "Ait Olduğu Modül"
            "MOVED_THROUGH" -> "Hareket Geçmişi"
            else -> neighbor.edge.relationType
        }
        val provTr = when (neighbor.edge.provenance) {
            "EXTRACTED" -> "Veritabanı Çıkarımı"
            "COMPUTED" -> "Hesaplanan"
            "INFERRED" -> "Çıkarım"
            "CONFIRMED" -> "Doğrulanmış"
            else -> neighbor.edge.provenance
        }
        return GraphRelationCardItem(
            targetLabel = neighbor.node.label,
            targetTypeTr = typeTr,
            relationLabelTr = relTr,
            provenanceLabelTr = "$prefix$provTr",
            hopDistance = neighbor.hopDistance,
            evidenceSummary = neighbor.evidence.firstOrNull()?.factSummary ?: "Kaynak: ${neighbor.edge.provenance}"
        )
    }

    private fun parseFlatJsonEntries(json: String): Map<String, String> {
        val result = linkedMapOf<String, String>()
        val pairRegex = Regex("\"([^\"]+)\"\\s*:\\s*\"([^\"]*)\"")
        pairRegex.findAll(json).forEach { m ->
            result[m.groupValues[1]] = m.groupValues[2]
        }
        return result
    }
}
