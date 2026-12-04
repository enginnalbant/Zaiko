package com.example.core.ai.access

import com.example.core.ai.audit.AiAuditManager
import com.example.core.ai.database.AiActionDraftEntity
import com.example.core.ai.database.AiKnowledgeRepository
import com.example.core.ai.governance.AiDataScope
import com.example.core.ai.governance.AiGovernanceEngine
import com.example.core.ai.governance.AiRiskLevel
import com.example.core.ai.governance.GovernanceVerdict
import com.example.core.common.AppError
import com.example.core.common.AppResult
import com.example.core.common.CoreJson
import com.example.core.common.ErrorSeverity
import java.util.UUID

/**
 * Unified Read Gateway routing all Zaiko Intelligence read/context queries across registered
 * modules through AiGovernanceEngine + AiAuditManager. Zero raw SQL or direct Room bypass.
 */
class ApplicationDataGateway(
    private val capabilityRegistry: AICapabilityRegistry,
    private val governanceEngine: AiGovernanceEngine,
    private val auditManager: AiAuditManager
) {
    suspend fun readModuleContext(
        moduleId: String,
        request: AiContextRequest
    ): AppResult<AiContextResult> {
        val decision = governanceEngine.evaluateReadAccess(
            moduleId = moduleId,
            toolName = "$moduleId.read_context",
            requiredScope = AiDataScope.INVENTORY_CATALOG
        )
        val actorRole = governanceEngine.state.value.activeUserRole
        if (!decision.isPermitted) {
            auditManager.logEvent(
                eventType = "AI_CONTEXT_READ",
                actorRole = actorRole,
                moduleId = moduleId,
                toolOrActionName = "$moduleId.read_context",
                targetEntityId = request.focusEntityId,
                decision = AiAuditManager.DECISION_DENIED,
                riskLevel = AiRiskLevel.R0_READ,
                detail = decision.reasonCode
            )
            return AppResult.Failure(
                AppError(
                    code = decision.reasonCode,
                    component = "ApplicationDataGateway",
                    technicalMessage = decision.messageTr,
                    severity = ErrorSeverity.WARNING
                )
            )
        }

        val provider = capabilityRegistry.getProvider(moduleId)
            ?: return AppResult.Failure(
                AppError(
                    code = "MODULE_PROVIDER_NOT_FOUND",
                    component = "ApplicationDataGateway",
                    technicalMessage = "Modül sağlayıcısı bulunamadı: $moduleId"
                )
            )

        val result = provider.provideLiveContext(request)
        auditManager.logEvent(
            eventType = "AI_CONTEXT_READ",
            actorRole = actorRole,
            moduleId = moduleId,
            toolOrActionName = "$moduleId.read_context",
            targetEntityId = request.focusEntityId,
            decision = if (result is AppResult.Success) AiAuditManager.DECISION_ALLOWED else AiAuditManager.DECISION_DENIED,
            riskLevel = AiRiskLevel.R0_READ,
            detail = if (result is AppResult.Success) "context_ok" else "context_failed"
        )
        return result
    }

    suspend fun executeReadTool(request: AiToolRequest): AppResult<AiToolResult> {
        val actorRole = governanceEngine.state.value.activeUserRole
        val toolSpec = capabilityRegistry.getToolSpec(request.toolName)
        if (toolSpec == null) {
            auditManager.logEvent(
                eventType = "AI_TOOL_CALL",
                actorRole = actorRole,
                moduleId = request.moduleId,
                toolOrActionName = request.toolName,
                decision = AiAuditManager.DECISION_SECURITY_BLOCKED,
                riskLevel = AiRiskLevel.R3_OPERATIONAL_MUTATION,
                detail = "TOOL_NOT_ALLOWLISTED"
            )
            return AppResult.Failure(
                AppError(
                    code = "TOOL_NOT_ALLOWLISTED",
                    component = "ApplicationDataGateway",
                    technicalMessage = "İzin listesinde olmayan araç çağrısı engellendi: ${request.toolName}",
                    severity = ErrorSeverity.WARNING
                )
            )
        }
        if (toolSpec.requiresApproval) {
            return AppResult.Failure(
                AppError(
                    code = "WRITE_TOOL_REQUIRES_COMMAND_GATEWAY",
                    component = "ApplicationDataGateway",
                    technicalMessage = "Yazma aracı ApplicationCommandGateway üzerinden taslak olarak hazırlanmalıdır."
                )
            )
        }

        val missingParams = toolSpec.requiredParams.filter { request.parameters[it].isNullOrBlank() }
        if (missingParams.isNotEmpty()) {
            return AppResult.Failure(
                AppError(
                    code = "TOOL_MISSING_REQUIRED_PARAMS",
                    component = "ApplicationDataGateway",
                    technicalMessage = "Eksik parametreler: ${missingParams.joinToString(", ")}"
                )
            )
        }

        val decision = governanceEngine.evaluateReadAccess(
            moduleId = toolSpec.moduleId,
            toolName = toolSpec.toolName,
            requiredScope = toolSpec.dataScope
        )
        if (!decision.isPermitted) {
            auditManager.logEvent(
                eventType = "AI_TOOL_CALL",
                actorRole = actorRole,
                moduleId = toolSpec.moduleId,
                toolOrActionName = toolSpec.toolName,
                decision = AiAuditManager.DECISION_DENIED,
                riskLevel = toolSpec.riskLevel,
                detail = decision.reasonCode
            )
            return AppResult.Failure(
                AppError(
                    code = decision.reasonCode,
                    component = "ApplicationDataGateway",
                    technicalMessage = decision.messageTr,
                    severity = ErrorSeverity.WARNING
                )
            )
        }

        val provider = capabilityRegistry.getProvider(toolSpec.moduleId)
            ?: return AppResult.Failure(
                AppError(
                    code = "MODULE_PROVIDER_NOT_FOUND",
                    component = "ApplicationDataGateway",
                    technicalMessage = "Sağlayıcı bulunamadı: ${toolSpec.moduleId}"
                )
            )

        val result = provider.executeReadTool(request)
        auditManager.logEvent(
            eventType = "AI_TOOL_CALL",
            actorRole = actorRole,
            moduleId = toolSpec.moduleId,
            toolOrActionName = toolSpec.toolName,
            targetEntityId = request.parameters["partId"] ?: request.parameters["entityId"],
            decision = if (result is AppResult.Success) AiAuditManager.DECISION_ALLOWED else AiAuditManager.DECISION_DENIED,
            riskLevel = toolSpec.riskLevel,
            detail = when (result) {
                is AppResult.Success -> "sources=${result.value.evidenceSources.size}"
                is AppResult.Failure -> result.error.code
            }
        )
        return result
    }
}

/**
 * Unified Write & Correction Command Gateway.
 * Enforces the strict Approval-Gated Mutation Lifecycle:
 *   Request -> Governance Check -> Prepare Draft (Before/After Preview) -> Persist in zaiko_ai.db
 *   -> Explicit User Approval -> Re-verify Governance -> Execute Existing Module Use Case
 *   -> Post-Execution Verification -> Hash-Chained Audit Entry + Index Refresh Callback.
 */
class ApplicationCommandGateway(
    private val capabilityRegistry: AICapabilityRegistry,
    private val governanceEngine: AiGovernanceEngine,
    private val aiRepository: AiKnowledgeRepository,
    private val auditManager: AiAuditManager,
    private val onAfterMutationExecuted: (suspend (moduleId: String) -> Unit)? = null,
    private val onFeedbackRecorded: (suspend (draftId: String, actionType: String, accepted: Boolean, reasonTr: String) -> Unit)? = null
) {
    private var postMutationHook: (suspend (String) -> Unit)? = onAfterMutationExecuted
    private var feedbackHook: (suspend (String, String, Boolean, String) -> Unit)? = onFeedbackRecorded

    fun attachPostMutationHook(hook: suspend (moduleId: String) -> Unit) {
        postMutationHook = hook
    }

    fun attachFeedbackHook(hook: suspend (draftId: String, actionType: String, accepted: Boolean, reasonTr: String) -> Unit) {
        feedbackHook = hook
    }

    suspend fun prepareDraft(request: AiActionRequest): AppResult<AiActionDraftEntity> {
        val actorRole = governanceEngine.state.value.activeUserRole
        val toolSpec = capabilityRegistry.getToolSpec(request.actionType)
        if (toolSpec == null) {
            auditManager.logEvent(
                eventType = "AI_ACTION_DRAFT",
                actorRole = actorRole,
                moduleId = request.moduleId,
                toolOrActionName = request.actionType,
                targetEntityId = request.targetEntityId,
                decision = AiAuditManager.DECISION_SECURITY_BLOCKED,
                riskLevel = AiRiskLevel.R4_CRITICAL_MUTATION,
                detail = "ACTION_NOT_ALLOWLISTED"
            )
            return AppResult.Failure(
                AppError(
                    code = "ACTION_NOT_ALLOWLISTED",
                    component = "ApplicationCommandGateway",
                    technicalMessage = "İzin listesinde olmayan işlem engellendi: ${request.actionType}",
                    severity = ErrorSeverity.WARNING
                )
            )
        }

        val decision = governanceEngine.evaluateActionDraftOrExecution(
            moduleId = toolSpec.moduleId,
            actionName = toolSpec.toolName,
            riskLevel = toolSpec.riskLevel,
            isExecutionStep = false
        )
        if (decision.verdict == GovernanceVerdict.DENIED) {
            auditManager.logEvent(
                eventType = "AI_ACTION_DRAFT",
                actorRole = actorRole,
                moduleId = toolSpec.moduleId,
                toolOrActionName = toolSpec.toolName,
                targetEntityId = request.targetEntityId,
                decision = AiAuditManager.DECISION_DENIED,
                riskLevel = toolSpec.riskLevel,
                detail = decision.reasonCode
            )
            return AppResult.Failure(
                AppError(
                    code = decision.reasonCode,
                    component = "ApplicationCommandGateway",
                    technicalMessage = decision.messageTr,
                    severity = ErrorSeverity.WARNING
                )
            )
        }

        val provider = capabilityRegistry.getProvider(toolSpec.moduleId)
            ?: return AppResult.Failure(
                AppError(
                    code = "MODULE_PROVIDER_NOT_FOUND",
                    component = "ApplicationCommandGateway",
                    technicalMessage = "Modül sağlayıcısı bulunamadı: ${toolSpec.moduleId}"
                )
            )

        val previewResult = provider.prepareActionDraft(request)
        if (previewResult is AppResult.Failure) {
            auditManager.logEvent(
                eventType = "AI_ACTION_DRAFT",
                actorRole = actorRole,
                moduleId = toolSpec.moduleId,
                toolOrActionName = toolSpec.toolName,
                targetEntityId = request.targetEntityId,
                decision = AiAuditManager.DECISION_DENIED,
                riskLevel = toolSpec.riskLevel,
                detail = "preview_failed:${previewResult.error.code}"
            )
            return previewResult
        }

        val preview = (previewResult as AppResult.Success).value
        val now = System.currentTimeMillis()
        val draftEntity = AiActionDraftEntity(
            draftId = "draft-${UUID.randomUUID().toString().take(12)}",
            conversationId = request.conversationId,
            moduleId = preview.moduleId,
            actionType = preview.actionType,
            targetEntityId = preview.targetEntityId,
            riskLevel = preview.riskLevel.code,
            status = AiActionDraftEntity.STATUS_AWAITING_APPROVAL,
            titleTr = preview.titleTr,
            summaryTr = preview.summaryTr,
            beforeStateJson = CoreJson.encodeObject(preview.beforeState),
            afterStateJson = CoreJson.encodeObject(preview.afterState),
            commandPayloadJson = encodeFlatMap(preview.commandPayload),
            requestedByRole = actorRole.code,
            createdAtMs = now,
            updatedAtMs = now
        )
        aiRepository.upsertActionDraft(draftEntity)
        auditManager.logEvent(
            eventType = "AI_ACTION_DRAFT",
            actorRole = actorRole,
            moduleId = preview.moduleId,
            toolOrActionName = preview.actionType,
            targetEntityId = preview.targetEntityId,
            decision = AiAuditManager.DECISION_DRAFTED,
            riskLevel = preview.riskLevel,
            detail = "draftId=${draftEntity.draftId}"
        )
        return AppResult.Success(draftEntity)
    }

    suspend fun approveAndExecuteDraft(
        draftId: String,
        approverNoteTr: String = "Kullanıcı onayı"
    ): AppResult<AiActionExecutionOutcome> {
        val actorRole = governanceEngine.state.value.activeUserRole
        val draft = aiRepository.getActionDraft(draftId)
            ?: return AppResult.Failure(
                AppError(
                    code = "DRAFT_NOT_FOUND",
                    component = "ApplicationCommandGateway",
                    technicalMessage = "İşlem taslağı bulunamadı: $draftId"
                )
            )

        if (draft.status != AiActionDraftEntity.STATUS_AWAITING_APPROVAL) {
            return AppResult.Failure(
                AppError(
                    code = "DRAFT_NOT_AWAITING_APPROVAL",
                    component = "ApplicationCommandGateway",
                    technicalMessage = "Bu taslak artık onay bekliyor durumunda değil (${draft.status})."
                )
            )
        }

        val risk = AiRiskLevel.entries.firstOrNull { it.code == draft.riskLevel }
            ?: AiRiskLevel.R3_OPERATIONAL_MUTATION

        val execDecision = governanceEngine.evaluateActionDraftOrExecution(
            moduleId = draft.moduleId,
            actionName = draft.actionType,
            riskLevel = risk,
            isExecutionStep = true
        )
        if (execDecision.verdict == GovernanceVerdict.DENIED) {
            auditManager.logEvent(
                eventType = "AI_ACTION_EXECUTION",
                actorRole = actorRole,
                moduleId = draft.moduleId,
                toolOrActionName = draft.actionType,
                targetEntityId = draft.targetEntityId,
                decision = AiAuditManager.DECISION_DENIED,
                riskLevel = risk,
                detail = "draftId=$draftId,reason=${execDecision.reasonCode}"
            )
            return AppResult.Failure(
                AppError(
                    code = execDecision.reasonCode,
                    component = "ApplicationCommandGateway",
                    technicalMessage = execDecision.messageTr,
                    severity = ErrorSeverity.WARNING
                )
            )
        }

        val provider = capabilityRegistry.getProvider(draft.moduleId)
            ?: return AppResult.Failure(
                AppError(
                    code = "MODULE_PROVIDER_NOT_FOUND",
                    component = "ApplicationCommandGateway",
                    technicalMessage = "Modül sağlayıcısı bulunamadı: ${draft.moduleId}"
                )
            )

        val now = System.currentTimeMillis()
        aiRepository.upsertActionDraft(
            draft.copy(
                status = AiActionDraftEntity.STATUS_APPROVED,
                approvedByRole = actorRole.code,
                updatedAtMs = now
            )
        )
        auditManager.logEvent(
            eventType = "AI_ACTION_APPROVED",
            actorRole = actorRole,
            moduleId = draft.moduleId,
            toolOrActionName = draft.actionType,
            targetEntityId = draft.targetEntityId,
            decision = AiAuditManager.DECISION_APPROVED,
            riskLevel = risk,
            detail = "draftId=$draftId"
        )

        val payload = decodeFlatMap(draft.commandPayloadJson)
        val execResult = provider.executeApprovedDraft(
            draftId = draft.draftId,
            actionType = draft.actionType,
            commandPayload = payload
        )
        return when (execResult) {
            is AppResult.Success -> {
                val outcome = execResult.value
                aiRepository.upsertActionDraft(
                    draft.copy(
                        status = AiActionDraftEntity.STATUS_EXECUTED,
                        approvedByRole = actorRole.code,
                        executionReceiptId = outcome.receiptId,
                        afterStateJson = CoreJson.encodeObject(outcome.verifiedPostState),
                        updatedAtMs = System.currentTimeMillis()
                    )
                )
                auditManager.logEvent(
                    eventType = "AI_ACTION_EXECUTION",
                    actorRole = actorRole,
                    moduleId = draft.moduleId,
                    toolOrActionName = draft.actionType,
                    targetEntityId = draft.targetEntityId,
                    decision = AiAuditManager.DECISION_EXECUTED,
                    riskLevel = risk,
                    detail = "draftId=$draftId,receipt=${outcome.receiptId}"
                )
                feedbackHook?.invoke(draftId, draft.actionType, true, approverNoteTr)
                postMutationHook?.invoke(draft.moduleId)
                AppResult.Success(outcome)
            }

            is AppResult.Failure -> {
                aiRepository.upsertActionDraft(
                    draft.copy(
                        status = AiActionDraftEntity.STATUS_FAILED,
                        approvedByRole = actorRole.code,
                        errorCode = execResult.error.code,
                        updatedAtMs = System.currentTimeMillis()
                    )
                )
                auditManager.logEvent(
                    eventType = "AI_ACTION_EXECUTION",
                    actorRole = actorRole,
                    moduleId = draft.moduleId,
                    toolOrActionName = draft.actionType,
                    targetEntityId = draft.targetEntityId,
                    decision = AiAuditManager.DECISION_DENIED,
                    riskLevel = risk,
                    detail = "draftId=$draftId,failed=${execResult.error.code}"
                )
                execResult
            }
        }
    }

    suspend fun rejectDraft(
        draftId: String,
        reasonTr: String = "Kullanıcı tarafından reddedildi"
    ): AppResult<Unit> {
        val actorRole = governanceEngine.state.value.activeUserRole
        val draft = aiRepository.getActionDraft(draftId)
            ?: return AppResult.Failure(
                AppError(
                    code = "DRAFT_NOT_FOUND",
                    component = "ApplicationCommandGateway",
                    technicalMessage = "Taslak bulunamadı: $draftId"
                )
            )
        val risk = AiRiskLevel.entries.firstOrNull { it.code == draft.riskLevel }
            ?: AiRiskLevel.R2_LOW_IMPACT_WRITE

        aiRepository.upsertActionDraft(
            draft.copy(
                status = AiActionDraftEntity.STATUS_REJECTED,
                errorCode = "USER_REJECTED",
                updatedAtMs = System.currentTimeMillis()
            )
        )
        auditManager.logEvent(
            eventType = "AI_ACTION_REJECTED",
            actorRole = actorRole,
            moduleId = draft.moduleId,
            toolOrActionName = draft.actionType,
            targetEntityId = draft.targetEntityId,
            decision = AiAuditManager.DECISION_REJECTED,
            riskLevel = risk,
            detail = "draftId=$draftId,reason=$reasonTr"
        )
        feedbackHook?.invoke(draftId, draft.actionType, false, reasonTr)
        return AppResult.Success(Unit)
    }

    companion object {
        private const val PAIR_SEP = "\u001E"
        private const val KV_SEP = "\u001F"

        fun encodeFlatMap(map: Map<String, String>): String =
            map.entries.joinToString(PAIR_SEP) { (k, v) ->
                "${k.replace(PAIR_SEP, " ").replace(KV_SEP, " ")}$KV_SEP${v.replace(PAIR_SEP, " ").replace(KV_SEP, " ")}"
            }

        fun decodeFlatMap(encoded: String): Map<String, String> {
            if (encoded.isBlank()) return emptyMap()
            return encoded.split(PAIR_SEP).mapNotNull { entry ->
                val idx = entry.indexOf(KV_SEP)
                if (idx <= 0) null else entry.substring(0, idx) to entry.substring(idx + 1)
            }.toMap()
        }
    }
}
