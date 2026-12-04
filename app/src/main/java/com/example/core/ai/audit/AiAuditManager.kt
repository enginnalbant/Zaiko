package com.example.core.ai.audit

import com.example.core.ai.database.AiAuditEventEntity
import com.example.core.ai.database.AiKnowledgeRepository
import com.example.core.ai.database.AuditChainVerificationResult
import com.example.core.ai.governance.AiRiskLevel
import com.example.core.ai.governance.ZaikoUserRole
import com.example.core.ai.runtime.AiAgentRole
import com.example.core.diagnostics.DiagnosticsManager
import kotlinx.coroutines.flow.Flow

/**
 * Centralized Append-Only Hash-Chained AI Audit Manager.
 * Records every read, tool invocation, draft creation, approval, execution, rejection,
 * and security violation into `ai_audit_event` with SHA-256 chain continuity.
 */
class AiAuditManager(
    private val repository: AiKnowledgeRepository,
    private val diagnosticsManager: DiagnosticsManager? = null
) {
    fun observeRecentAudits(limit: Int = 50): Flow<List<AiAuditEventEntity>> =
        repository.observeRecentAuditEvents(limit)

    suspend fun logEvent(
        eventType: String,
        actorRole: ZaikoUserRole,
        agentRole: AiAgentRole = AiAgentRole.OPERATIONAL_AI,
        moduleId: String? = null,
        toolOrActionName: String,
        targetEntityId: String? = null,
        decision: String,
        riskLevel: AiRiskLevel = AiRiskLevel.R0_READ,
        detail: String
    ): AiAuditEventEntity {
        val entry = repository.appendAuditEvent(
            eventType = eventType,
            actorRole = actorRole.code,
            agentRole = agentRole.roleId,
            moduleId = moduleId,
            toolOrActionName = toolOrActionName,
            targetEntityId = targetEntityId,
            decision = decision,
            riskLevel = riskLevel.code,
            detail = detail
        )
        if (decision == DECISION_SECURITY_BLOCKED || decision == DECISION_DENIED) {
            diagnosticsManager?.recordStructuredEvent(
                eventType = eventType,
                component = "AiAuditManager",
                severity = if (decision == DECISION_SECURITY_BLOCKED) "warning" else "info",
                metadata = mapOf(
                    "decision" to decision,
                    "tool" to toolOrActionName,
                    "actorRole" to actorRole.code,
                    "module" to (moduleId ?: "global")
                )
            )
        }
        return entry
    }

    suspend fun verifyChainIntegrity(): AuditChainVerificationResult =
        repository.verifyAuditChainIntegrity()

    suspend fun listAllChronological(): List<AiAuditEventEntity> =
        repository.listAllAuditEventsChronological()

    companion object {
        const val DECISION_ALLOWED = "ALLOWED"
        const val DECISION_DENIED = "DENIED"
        const val DECISION_DRAFTED = "DRAFTED"
        const val DECISION_APPROVED = "APPROVED"
        const val DECISION_EXECUTED = "EXECUTED"
        const val DECISION_REJECTED = "REJECTED"
        const val DECISION_SECURITY_BLOCKED = "SECURITY_BLOCKED"
    }
}
