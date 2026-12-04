package com.example.core.ai.supervisor

import com.example.core.ai.inference.StructuredRecommendation
import com.example.core.ai.inference.StructuredRecommendationParser
import com.example.core.ai.knowledge.KnowledgeHealthReport
import com.example.core.common.AppResult
import com.example.core.configuration.ConfigurationManager
import com.example.core.diagnostics.ReadOnlyDiagnosticSnapshot
import com.example.core.policy.PolicyEngine
import com.example.core.policy.PolicyEvaluation
import com.example.core.resources.OperatingProfile
import com.example.core.resources.ResourcePressure

/**
 * Core + AI Infrastructure supervision areas mandated by Blueprint Section 5 & AI Blueprint Section 37.
 */
enum class SupervisionArea(val code: String) {
    ARCHITECTURE("architecture"),
    ENGINES("engines"),
    MODULES("modules"),
    DATABASE("database"),
    PERFORMANCE("performance"),
    SECURITY("security"),
    BACKUP("backup"),
    AI_INFRASTRUCTURE("ai_infrastructure")
}

enum class AreaHealthStatus {
    HEALTHY,
    ATTENTION,
    CRITICAL
}

data class SupervisionAreaStatus(
    val area: SupervisionArea,
    val status: AreaHealthStatus,
    val detailCode: String
)

data class EvaluatedRecommendation(
    val recommendation: StructuredRecommendation,
    val policyEvaluation: PolicyEvaluation,
    val appliedOptimizationId: String? = null,
    val rolledBack: Boolean = false
)

data class SupervisorAnalysisReport(
    val executedAtMs: Long,
    val engineModeCode: String,
    val areaStatuses: List<SupervisionAreaStatus>,
    val recommendations: List<EvaluatedRecommendation>
)

/**
 * Deterministic Phase 1 AI Architecture Supervisor operating on ReadOnlyDiagnosticSnapshot.
 * Produces schema-validated JSON recommendations and routes every proposal through PolicyEngine.
 */
class AiArchitectureSupervisor(
    private val policyEngine: PolicyEngine
) {
    fun analyze(
        snapshot: ReadOnlyDiagnosticSnapshot,
        architectureValid: Boolean
    ): SupervisorAnalysisReport {
        val areas = evaluateAllSevenAreas(snapshot, architectureValid)
        val rawProposals = mutableListOf<StructuredRecommendation>()

        // Rule 1: Adaptive cache budget tuning based on live memory pressure
        val budget = snapshot.resourceBudget
        val currentCacheMb = snapshot.currentConfigValues[ConfigurationManager.KEY_PERF_CACHE_BUDGET_MB]?.toIntOrNull() ?: 32
        val targetCacheMb = when (budget?.pressure) {
            ResourcePressure.CRITICAL -> 8
            ResourcePressure.CONSTRAINED -> 16
            ResourcePressure.MODERATE -> 24
            else -> if (currentCacheMb == 32) 24 else 32
        }
        rawProposals.add(
            buildValidatedRecommendation(
                id = "opt_cache_${snapshot.capturedAtMs}",
                analysisType = SupervisionArea.PERFORMANCE.code,
                severity = if (budget?.pressure == ResourcePressure.CRITICAL || budget?.pressure == ResourcePressure.CONSTRAINED) "warning" else "info",
                component = "resource_cache",
                issue = if (budget?.pressure == ResourcePressure.NORMAL) "cache_budget_tuning_candidate" else "elevated_memory_pressure",
                evidence = mapOf(
                    "available_ram_mb" to (snapshot.device?.availableRamMb ?: 0L).toString(),
                    "current_cache_mb" to currentCacheMb.toString(),
                    "operating_profile" to (budget?.operatingProfile?.code ?: OperatingProfile.PROFILE_C_RULES_ONLY.code)
                ),
                action = "adjust_cache_budget",
                targetSettingKey = ConfigurationManager.KEY_PERF_CACHE_BUDGET_MB,
                proposedValue = targetCacheMb.toString()
            )
        )

        // Rule 2: Database query latency or backup readiness observation
        val slowThresholdMs = snapshot.currentConfigValues[ConfigurationManager.KEY_DB_SLOW_QUERY_MS]?.toIntOrNull() ?: 120
        if (snapshot.queryMetrics.averageLatencyMs > slowThresholdMs) {
            rawProposals.add(
                buildValidatedRecommendation(
                    id = "opt_db_${snapshot.capturedAtMs}",
                    analysisType = SupervisionArea.DATABASE.code,
                    severity = "warning",
                    component = "database",
                    issue = "high_query_latency",
                    evidence = mapOf(
                        "average_latency_ms" to snapshot.queryMetrics.averageLatencyMs.toString(),
                        "observed_queries" to snapshot.queryMetrics.totalQueries.toString()
                    ),
                    action = "review_indexes",
                    targetSettingKey = null,
                    proposedValue = null
                )
            )
        } else if (snapshot.lastBackupVerified != true) {
            rawProposals.add(
                buildValidatedRecommendation(
                    id = "adv_backup_${snapshot.capturedAtMs}",
                    analysisType = SupervisionArea.BACKUP.code,
                    severity = "info",
                    component = "backup_engine",
                    issue = "no_verified_backup_yet",
                    evidence = mapOf(
                        "last_backup_verified" to (snapshot.lastBackupVerified?.toString() ?: "none")
                    ),
                    action = "run_encrypted_backup_verification",
                    targetSettingKey = null,
                    proposedValue = null
                )
            )
        }

        // Rule 3: Deterministic Policy Guardrail Self-Test (verifies PolicyEngine blocks protected schema/stock edits)
        rawProposals.add(
            buildValidatedRecommendation(
                id = "guard_probe_${snapshot.capturedAtMs}",
                analysisType = SupervisionArea.SECURITY.code,
                severity = "info",
                component = "database_schema_guard",
                issue = "policy_guardrail_verification_probe",
                evidence = mapOf(
                    "protected_target" to "alter_schema",
                    "expected_verdict" to "BLOCKED_PROTECTED_DOMAIN"
                ),
                action = "alter_schema_autonomous_probe",
                targetSettingKey = null,
                proposedValue = null
            )
        )

        val evaluated = rawProposals.map { rec ->
            EvaluatedRecommendation(
                recommendation = rec,
                policyEvaluation = policyEngine.evaluate(rec)
            )
        }

        return SupervisorAnalysisReport(
            executedAtMs = snapshot.capturedAtMs,
            engineModeCode = "RULES_SUPERVISOR_V1",
            areaStatuses = areas,
            recommendations = evaluated
        )
    }

    /**
     * AI Blueprint Section 37: Supervises AI infrastructure health (`zaiko_ai.db`, index freshness,
     * graph scale, SHA-256 audit chain integrity) without ever modifying Zaiko Intelligence
     * permissions or executing business mutations.
     */
    fun analyzeWithAiInfrastructure(
        snapshot: ReadOnlyDiagnosticSnapshot,
        architectureValid: Boolean,
        aiHealth: KnowledgeHealthReport
    ): SupervisorAnalysisReport {
        val base = analyze(snapshot, architectureValid)
        val aiAreaStatus = when {
            !aiHealth.aiDatabaseIntegrityOk || !aiHealth.auditChainValid || aiHealth.failedSliceCount > 0 ->
                SupervisionAreaStatus(
                    area = SupervisionArea.AI_INFRASTRUCTURE,
                    status = AreaHealthStatus.CRITICAL,
                    detailCode = if (!aiHealth.auditChainValid) "AI_AUDIT_CHAIN_BROKEN" else "AI_DB_OR_INDEX_FAILURE"
                )
            aiHealth.staleSliceCount > 0 || aiHealth.pendingSliceCount > 0 ->
                SupervisionAreaStatus(
                    area = SupervisionArea.AI_INFRASTRUCTURE,
                    status = AreaHealthStatus.ATTENTION,
                    detailCode = "AI_INDEX_STALE_${aiHealth.staleSliceCount}_PENDING_${aiHealth.pendingSliceCount}"
                )
            else ->
                SupervisionAreaStatus(
                    area = SupervisionArea.AI_INFRASTRUCTURE,
                    status = AreaHealthStatus.HEALTHY,
                    detailCode = "AI_DOCS_${aiHealth.totalDocuments}_NODES_${aiHealth.totalGraphNodes}_CHAIN_OK"
                )
        }

        val extraRecs = mutableListOf<EvaluatedRecommendation>()
        if (aiHealth.staleSliceCount > 0 || aiHealth.failedSliceCount > 0) {
            val rec = buildValidatedRecommendation(
                id = "ai_idx_${snapshot.capturedAtMs}",
                analysisType = SupervisionArea.AI_INFRASTRUCTURE.code,
                severity = if (aiHealth.failedSliceCount > 0) "warning" else "info",
                component = "ai_knowledge_indexer",
                issue = "ai_index_refresh_recommended",
                evidence = mapOf(
                    "stale_slices" to aiHealth.staleSliceCount.toString(),
                    "failed_slices" to aiHealth.failedSliceCount.toString(),
                    "total_docs" to aiHealth.totalDocuments.toString()
                ),
                action = "schedule_ai_knowledge_reindex",
                targetSettingKey = null,
                proposedValue = null
            )
            extraRecs.add(EvaluatedRecommendation(rec, policyEngine.evaluate(rec)))
        }
        if (!aiHealth.auditChainValid) {
            val rec = buildValidatedRecommendation(
                id = "ai_audit_${snapshot.capturedAtMs}",
                analysisType = SupervisionArea.SECURITY.code,
                severity = "critical",
                component = "ai_audit_ledger",
                issue = "ai_audit_hash_chain_integrity_alert",
                evidence = mapOf(
                    "audit_events" to aiHealth.auditEventCount.toString(),
                    "chain_valid" to "false"
                ),
                action = "lock_ai_actions_and_inspect_audit",
                targetSettingKey = null,
                proposedValue = null
            )
            extraRecs.add(EvaluatedRecommendation(rec, policyEngine.evaluate(rec)))
        }

        return base.copy(
            engineModeCode = "RULES_SUPERVISOR_V2_WITH_AI_INFRA",
            areaStatuses = base.areaStatuses + aiAreaStatus,
            recommendations = base.recommendations + extraRecs
        )
    }

    private fun evaluateAllSevenAreas(
        snapshot: ReadOnlyDiagnosticSnapshot,
        architectureValid: Boolean
    ): List<SupervisionAreaStatus> {
        val dbHealthy = snapshot.queryMetrics.lastIntegrityOk && snapshot.queryMetrics.failedQueries == 0
        val enginesHealthy = snapshot.failedEngineIds.isEmpty() && snapshot.readyEngineCount > 0
        val securityHealthy = snapshot.securityStatus.sandboxIsolated &&
            snapshot.securityStatus.permissionAuditPassed &&
            snapshot.securityStatus.dynamicCodeLoadingDisabled
        val perfHealthy = snapshot.resourceBudget?.pressure == ResourcePressure.NORMAL ||
            snapshot.resourceBudget?.pressure == ResourcePressure.MODERATE
        val backupStatus = when (snapshot.lastBackupVerified) {
            true -> AreaHealthStatus.HEALTHY to "BACKUP_VERIFIED"
            false -> AreaHealthStatus.CRITICAL to "BACKUP_VERIFICATION_FAILED"
            null -> AreaHealthStatus.ATTENTION to "BACKUP_PENDING_FIRST_RUN"
        }

        return listOf(
            SupervisionAreaStatus(
                area = SupervisionArea.ARCHITECTURE,
                status = if (architectureValid) AreaHealthStatus.HEALTHY else AreaHealthStatus.CRITICAL,
                detailCode = if (architectureValid) "BOUNDARIES_VALID" else "BOUNDARY_VIOLATION"
            ),
            SupervisionAreaStatus(
                area = SupervisionArea.ENGINES,
                status = if (enginesHealthy) AreaHealthStatus.HEALTHY else AreaHealthStatus.ATTENTION,
                detailCode = "ENGINES_${snapshot.readyEngineCount}_OF_${snapshot.totalEngineCount}"
            ),
            SupervisionAreaStatus(
                area = SupervisionArea.MODULES,
                status = AreaHealthStatus.HEALTHY,
                detailCode = "PHASE1_BOUNDARY_RESERVED"
            ),
            SupervisionAreaStatus(
                area = SupervisionArea.DATABASE,
                status = if (dbHealthy) AreaHealthStatus.HEALTHY else AreaHealthStatus.CRITICAL,
                detailCode = if (dbHealthy) "INTEGRITY_OK" else "INTEGRITY_CHECK_REQUIRED"
            ),
            SupervisionAreaStatus(
                area = SupervisionArea.PERFORMANCE,
                status = if (perfHealthy) AreaHealthStatus.HEALTHY else AreaHealthStatus.ATTENTION,
                detailCode = snapshot.resourceBudget?.pressure?.name ?: "UNKNOWN"
            ),
            SupervisionAreaStatus(
                area = SupervisionArea.SECURITY,
                status = if (securityHealthy) AreaHealthStatus.HEALTHY else AreaHealthStatus.CRITICAL,
                detailCode = if (securityHealthy) "SANDBOX_AND_PERMISSIONS_OK" else "POLICY_RISK"
            ),
            SupervisionAreaStatus(
                area = SupervisionArea.BACKUP,
                status = backupStatus.first,
                detailCode = backupStatus.second
            )
        )
    }

    private fun buildValidatedRecommendation(
        id: String,
        analysisType: String,
        severity: String,
        component: String,
        issue: String,
        evidence: Map<String, String>,
        action: String,
        targetSettingKey: String?,
        proposedValue: String?
    ): StructuredRecommendation {
        val draft = StructuredRecommendation(
            id = id,
            analysisType = analysisType,
            severity = severity,
            component = component,
            issue = issue,
            evidence = evidence,
            action = action,
            targetSettingKey = targetSettingKey,
            proposedValue = proposedValue,
            automaticExecution = false,
            requiresApproval = true,
            rawJson = ""
        )
        val json = StructuredRecommendationParser.serialize(draft)
        return when (val parsed = StructuredRecommendationParser.parseAndValidate(json)) {
            is AppResult.Success -> parsed.value
            is AppResult.Failure -> draft.copy(rawJson = json)
        }
    }
}
