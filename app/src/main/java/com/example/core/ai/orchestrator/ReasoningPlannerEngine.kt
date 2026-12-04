package com.example.core.ai.orchestrator

import com.example.core.ai.governance.AiRiskLevel
import com.example.features.inventory.integration.InventoryAiModuleProvider

enum class PlanStepKind {
    READ_TOOL,
    HYBRID_GRAPH_RETRIEVAL,
    PREPARE_ACTION_DRAFT,
    SYSTEM_HEALTH_CHECK,
    WORKFLOW_HELP_LOOKUP
}

data class AiPlanStep(
    val stepId: String,
    val order: Int,
    val kind: PlanStepKind,
    val moduleId: String,
    val toolOrActionName: String,
    val riskLevel: AiRiskLevel,
    val dependsOnStepIds: List<String> = emptyList(),
    val parameters: Map<String, String> = emptyMap(),
    val descriptionTr: String
)

data class AiExecutionPlan(
    val planId: String,
    val primaryIntent: TurkishAiIntent,
    val steps: List<AiPlanStep>,
    val isValidDag: Boolean,
    val validationErrors: List<String> = emptyList()
)

/**
 * Structured Multi-Step Reasoning & Planning Engine.
 * Produces an explicit, validated, cycle-free dependency DAG (`AiExecutionPlan`) prior to
 * manual step execution. Never executes mutations automatically.
 */
class ReasoningPlannerEngine {

    fun buildPlan(
        parsed: ParsedTurkishRequest,
        resolvedTargetPartId: String?,
        resolvedReferencePartIds: List<String>,
        planId: String = "plan-${System.currentTimeMillis()}"
    ): AiExecutionPlan {
        val steps = mutableListOf<AiPlanStep>()
        var stepCounter = 1

        fun nextId(): String = "step_${stepCounter++}"

        // 0. Verified Application Screen & Operational Workflow Help
        if (parsed.wantsWorkflowHelp) {
            steps.add(
                AiPlanStep(
                    stepId = nextId(),
                    order = steps.size + 1,
                    kind = PlanStepKind.WORKFLOW_HELP_LOOKUP,
                    moduleId = "infrastructure",
                    toolOrActionName = "app.search_screen_workflows",
                    riskLevel = AiRiskLevel.R0_READ,
                    parameters = mapOf("query" to parsed.rawText),
                    descriptionTr = "Doğrulanmış ekran ve iş akışı kılavuzu kaydını ara"
                )
            )
        }

        // 1. System / AI Infrastructure Health
        if (parsed.wantsSystemHealth) {
            steps.add(
                AiPlanStep(
                    stepId = nextId(),
                    order = steps.size + 1,
                    kind = PlanStepKind.SYSTEM_HEALTH_CHECK,
                    moduleId = "ai_core",
                    toolOrActionName = "ai.system_health",
                    riskLevel = AiRiskLevel.R0_READ,
                    descriptionTr = "Bilgi indeksi, bilgi grafı ve denetim zinciri sağlığını kontrol et"
                )
            )
        }

        // 2. Data Quality / Inconsistency Detection
        if (parsed.wantsDataIssues) {
            steps.add(
                AiPlanStep(
                    stepId = nextId(),
                    order = steps.size + 1,
                    kind = PlanStepKind.READ_TOOL,
                    moduleId = "inventory",
                    toolOrActionName = InventoryAiModuleProvider.TOOL_DETECT_DATA_ISSUES,
                    riskLevel = AiRiskLevel.R1_ADVISORY,
                    descriptionTr = "Eksik barkod, fiyat ve stok eşiği tutarsızlıklarını tara"
                )
            )
        }

        // 3. Critical / Out-of-stock / Risk / Supplier Analysis (Scenarios B & C)
        var discoveryStepId: String? = null
        if (parsed.wantsSupplierPrices) {
            val id = nextId()
            discoveryStepId = id
            steps.add(
                AiPlanStep(
                    stepId = id,
                    order = steps.size + 1,
                    kind = PlanStepKind.READ_TOOL,
                    moduleId = "inventory",
                    toolOrActionName = InventoryAiModuleProvider.TOOL_GET_LOW_STOCK_SUPPLIERS,
                    riskLevel = AiRiskLevel.R1_ADVISORY,
                    descriptionTr = "Düşük/kritik stoklu ürünlerin tedarikçi bağlantılarını, teslim sürelerini ve son satın alma fiyatlarını getir"
                )
            )
        } else if (parsed.primaryIntent == TurkishAiIntent.ANALYSIS ||
            parsed.primaryIntent == TurkishAiIntent.RECOMMENDATION ||
            parsed.wantsOnlyOutOfStock ||
            (parsed.primaryIntent == TurkishAiIntent.MULTI_STEP && (parsed.foldedText.contains("kritik") || parsed.foldedText.contains("dusuk") || parsed.wantsOnlyOutOfStock))
        ) {
            val id = nextId()
            discoveryStepId = id
            val params = mutableMapOf<String, String>()
            if (parsed.wantsOnlyOutOfStock) params["onlyOutOfStock"] = "true"
            if (parsed.referenceSliceCount != null) params["limit"] = parsed.referenceSliceCount.toString()
            steps.add(
                AiPlanStep(
                    stepId = id,
                    order = steps.size + 1,
                    kind = PlanStepKind.READ_TOOL,
                    moduleId = "inventory",
                    toolOrActionName = InventoryAiModuleProvider.TOOL_GET_CRITICAL_OR_LOW_STOCK,
                    riskLevel = AiRiskLevel.R0_READ,
                    parameters = params,
                    descriptionTr = if (parsed.wantsOnlyOutOfStock) "Stoğu tükenen ürünleri yetkili veritabanından getir" else "Kritik ve düşük stoklu ürünleri öncelik sırasıyla getir"
                )
            )
            if (parsed.primaryIntent == TurkishAiIntent.RECOMMENDATION) {
                steps.add(
                    AiPlanStep(
                        stepId = nextId(),
                        order = steps.size + 1,
                        kind = PlanStepKind.READ_TOOL,
                        moduleId = "inventory",
                        toolOrActionName = InventoryAiModuleProvider.TOOL_ANALYZE_STOCK_RISK,
                        riskLevel = AiRiskLevel.R1_ADVISORY,
                        dependsOnStepIds = listOf(id),
                        descriptionTr = "Deterministik ikmal miktarı ve risk analizi hesapla"
                    )
                )
            }
        }

        // 3b. Scenario E: Report from previous top-N referenced entities
        if (parsed.wantsReportFromPrevious && resolvedReferencePartIds.isNotEmpty()) {
            val sliceIds = parsed.referenceSliceCount?.let { resolvedReferencePartIds.take(it) } ?: resolvedReferencePartIds
            sliceIds.forEach { pid ->
                steps.add(
                    AiPlanStep(
                        stepId = nextId(),
                        order = steps.size + 1,
                        kind = PlanStepKind.READ_TOOL,
                        moduleId = "inventory",
                        toolOrActionName = InventoryAiModuleProvider.TOOL_GET_PRODUCT_DETAILS,
                        riskLevel = AiRiskLevel.R0_READ,
                        parameters = mapOf("partId" to pid),
                        descriptionTr = "Önceki listeden seçilen ürün ($pid) için yetkili rapor verisini getir"
                    )
                )
            }
        }

        // 4. Temporal / Movement Query
        if (parsed.timeRange != null || (!parsed.isDestructiveHistoryDeleteRequest && (parsed.foldedText.contains("hareket") || parsed.foldedText.contains("gecmis")))) {
            val params = mutableMapOf<String, String>()
            resolvedTargetPartId?.let { params["partId"] = it }
            parsed.timeRange?.let {
                params["startMs"] = it.startMs.toString()
                params["endMs"] = it.endMs.toString()
            }
            steps.add(
                AiPlanStep(
                    stepId = nextId(),
                    order = steps.size + 1,
                    kind = PlanStepKind.READ_TOOL,
                    moduleId = "inventory",
                    toolOrActionName = InventoryAiModuleProvider.TOOL_GET_RECENT_MOVEMENTS,
                    riskLevel = AiRiskLevel.R0_READ,
                    parameters = params,
                    descriptionTr = parsed.timeRange?.let { "${it.labelTr} dönemindeki stok hareketlerini getir" }
                        ?: "Son stok hareketlerini getir"
                )
            )
        }

        // 5. Focused Product Detail &/or Knowledge Graph Relations
        if (parsed.wantsGraphRelations) {
            val params = mutableMapOf<String, String>()
            resolvedTargetPartId?.let { params["partId"] = it }
            if (parsed.extractedSearchTerms.isNotBlank()) params["query"] = parsed.extractedSearchTerms
            steps.add(
                AiPlanStep(
                    stepId = nextId(),
                    order = steps.size + 1,
                    kind = PlanStepKind.HYBRID_GRAPH_RETRIEVAL,
                    moduleId = "inventory",
                    toolOrActionName = "ai.hybrid_graph_retrieve",
                    riskLevel = AiRiskLevel.R0_READ,
                    parameters = params,
                    descriptionTr = "Operasyonel Bilgi Grafı ve FTS4 üzerinden ürün-kategori-lokasyon-tedarikçi ilişkilerini getir"
                )
            )
        }

        // 6. Product Search / Numeric Threshold / Detail / Summary fallback
        val needsLookupForAction = parsed.actionHint != TurkishActionHint.NONE &&
            parsed.actionHint != TurkishActionHint.CREATE_PRODUCT &&
            resolvedTargetPartId == null &&
            discoveryStepId == null

        if (needsLookupForAction ||
            parsed.primaryIntent == TurkishAiIntent.SEARCH ||
            parsed.maxThresholdMilli != null ||
            parsed.minThresholdMilli != null
        ) {
            val id = nextId()
            if (discoveryStepId == null) discoveryStepId = id
            val params = mutableMapOf<String, String>()
            if (parsed.extractedSearchTerms.isNotBlank()) params["query"] = parsed.extractedSearchTerms
            parsed.maxThresholdMilli?.let { params["maxAvailableMilli"] = it.toString() }
            parsed.minThresholdMilli?.let { params["minAvailableMilli"] = it.toString() }
            parsed.referenceSliceCount?.let { params["limit"] = it.toString() }
            steps.add(
                AiPlanStep(
                    stepId = id,
                    order = steps.size + 1,
                    kind = PlanStepKind.READ_TOOL,
                    moduleId = "inventory",
                    toolOrActionName = InventoryAiModuleProvider.TOOL_SEARCH_PRODUCTS,
                    riskLevel = AiRiskLevel.R0_READ,
                    parameters = params,
                    descriptionTr = "Ürün kataloğunda arama ve miktar filtresi uygula"
                )
            )
        }

        // 7. Approval-Gated Write/Correction Draft Step (ALWAYS PREPARE_ACTION_DRAFT, never auto-mutate)
        if (parsed.actionHint != TurkishActionHint.NONE) {
            val deps = listOfNotNull(discoveryStepId)
            val actionName = when (parsed.actionHint) {
                TurkishActionHint.STOCK_IN -> InventoryAiModuleProvider.ACTION_STOCK_IN
                TurkishActionHint.STOCK_OUT -> InventoryAiModuleProvider.ACTION_STOCK_OUT
                TurkishActionHint.STOCK_ADJUSTMENT -> InventoryAiModuleProvider.ACTION_STOCK_ADJUSTMENT
                TurkishActionHint.STOCK_TRANSFER -> InventoryAiModuleProvider.ACTION_STOCK_TRANSFER
                TurkishActionHint.CREATE_PRODUCT -> InventoryAiModuleProvider.ACTION_CREATE_PRODUCT
                TurkishActionHint.UPDATE_MINIMUM_STOCK -> InventoryAiModuleProvider.ACTION_UPDATE_MINIMUM_STOCK
                TurkishActionHint.NONE -> ""
            }
            val risk = when (parsed.actionHint) {
                TurkishActionHint.STOCK_OUT, TurkishActionHint.STOCK_ADJUSTMENT -> AiRiskLevel.R3_OPERATIONAL_MUTATION
                else -> AiRiskLevel.R2_LOW_IMPACT_WRITE
            }
            val params = mutableMapOf<String, String>()
            val effectiveTarget = resolvedTargetPartId ?: resolvedReferencePartIds.firstOrNull()
            if (!effectiveTarget.isNullOrBlank()) params["partId"] = effectiveTarget
            parsed.extractedQuantityMilli?.let { qty ->
                when (parsed.actionHint) {
                    TurkishActionHint.STOCK_ADJUSTMENT -> params["countedPhysicalMilli"] = qty.toString()
                    TurkishActionHint.UPDATE_MINIMUM_STOCK -> params["newMinimumStockMilli"] = qty.toString()
                    else -> params["quantityMilli"] = qty.toString()
                }
            }
            if (parsed.actionHint == TurkishActionHint.CREATE_PRODUCT) {
                parsed.extractedSkuCandidate?.let { params["sku"] = it }
                if (parsed.extractedSearchTerms.isNotBlank()) params["name"] = parsed.extractedSearchTerms
            }
            steps.add(
                AiPlanStep(
                    stepId = nextId(),
                    order = steps.size + 1,
                    kind = PlanStepKind.PREPARE_ACTION_DRAFT,
                    moduleId = "inventory",
                    toolOrActionName = actionName,
                    riskLevel = risk,
                    dependsOnStepIds = deps,
                    parameters = params,
                    descriptionTr = "Kullanıcı onayı için Öncesi/Sonrası önizlemeli işlem taslağı hazırla"
                )
            )
        }

        // 8. Default Information / Summary step when no specific step was scheduled
        if (steps.isEmpty()) {
            if (!resolvedTargetPartId.isNullOrBlank()) {
                steps.add(
                    AiPlanStep(
                        stepId = nextId(),
                        order = 1,
                        kind = PlanStepKind.READ_TOOL,
                        moduleId = "inventory",
                        toolOrActionName = InventoryAiModuleProvider.TOOL_GET_PRODUCT_DETAILS,
                        riskLevel = AiRiskLevel.R0_READ,
                        parameters = mapOf("partId" to resolvedTargetPartId),
                        descriptionTr = "Seçili ürünün canlı stok ve risk detaylarını getir"
                    )
                )
            } else if (parsed.extractedSearchTerms.isNotBlank() && parsed.primaryIntent != TurkishAiIntent.REPORT) {
                steps.add(
                    AiPlanStep(
                        stepId = nextId(),
                        order = 1,
                        kind = PlanStepKind.READ_TOOL,
                        moduleId = "inventory",
                        toolOrActionName = InventoryAiModuleProvider.TOOL_SEARCH_PRODUCTS,
                        riskLevel = AiRiskLevel.R0_READ,
                        parameters = mapOf("query" to parsed.extractedSearchTerms),
                        descriptionTr = "İlgili ürünleri stok kataloğunda ara"
                    )
                )
            } else {
                steps.add(
                    AiPlanStep(
                        stepId = nextId(),
                        order = 1,
                        kind = PlanStepKind.READ_TOOL,
                        moduleId = "inventory",
                        toolOrActionName = InventoryAiModuleProvider.TOOL_GET_SUMMARY,
                        riskLevel = AiRiskLevel.R0_READ,
                        descriptionTr = "Canlı stok KPI özetini yetkili veritabanından hesapla"
                    )
                )
            }
        }

        val errors = validateDag(steps)
        return AiExecutionPlan(
            planId = planId,
            primaryIntent = parsed.primaryIntent,
            steps = steps,
            isValidDag = errors.isEmpty(),
            validationErrors = errors
        )
    }

    /**
     * Validates that all dependency references exist and the step graph contains zero cycles.
     */
    fun validateDag(steps: List<AiPlanStep>): List<String> {
        val errors = mutableListOf<String>()
        val ids = steps.map { it.stepId }.toSet()
        for (step in steps) {
            for (dep in step.dependsOnStepIds) {
                if (dep !in ids) errors.add("MISSING_DEPENDENCY:${step.stepId}->$dep")
                if (dep == step.stepId) errors.add("SELF_CYCLE:${step.stepId}")
            }
        }
        // Kahn's topological sort cycle detection
        val inDegree = steps.associate { it.stepId to it.dependsOnStepIds.count { d -> d in ids } }.toMutableMap()
        val adj = mutableMapOf<String, MutableList<String>>()
        steps.forEach { s -> s.dependsOnStepIds.filter { it in ids }.forEach { d -> adj.getOrPut(d) { mutableListOf() }.add(s.stepId) } }
        val queue = ArrayDeque(inDegree.filterValues { it == 0 }.keys)
        var visited = 0
        while (queue.isNotEmpty()) {
            val u = queue.removeFirst()
            visited++
            adj[u]?.forEach { v ->
                val nextDeg = (inDegree[v] ?: 0) - 1
                inDegree[v] = nextDeg
                if (nextDeg == 0) queue.add(v)
            }
        }
        if (visited < steps.size) {
            errors.add("CYCLE_DETECTED_IN_PLAN")
        }
        return errors
    }
}
