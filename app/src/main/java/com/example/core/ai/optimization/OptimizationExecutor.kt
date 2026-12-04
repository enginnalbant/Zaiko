package com.example.core.ai.optimization

import com.example.core.ai.inference.StructuredRecommendation
import com.example.core.common.AppError
import com.example.core.common.AppResult
import com.example.core.configuration.ConfigurationManager
import com.example.core.database.DatabaseInfrastructureRepository
import com.example.core.database.OptimizationAuditEntity
import com.example.core.policy.PolicyEngine
import com.example.core.policy.PolicyVerdict
import java.util.UUID

data class AppliedOptimizationReceipt(
    val optimizationId: String,
    val settingKey: String,
    val previousValue: String,
    val appliedValue: String,
    val newConfigVersion: Int
)

/**
 * Controlled Optimization Executor applying ONLY Policy-approved, bounded, reversible changes
 * and logging every execution + rollback to Room's optimization_audit ledger.
 */
class OptimizationExecutor(
    private val policyEngine: PolicyEngine,
    private val configurationManager: ConfigurationManager,
    private val dbRepository: DatabaseInfrastructureRepository
) {
    suspend fun apply(recommendation: StructuredRecommendation): AppResult<AppliedOptimizationReceipt> {
        val evaluation = policyEngine.evaluate(recommendation)
        val now = System.currentTimeMillis()
        val optimizationId = "opt_${UUID.randomUUID().toString().take(8)}"

        if (!evaluation.canExecuteConfigChange || evaluation.verdict != PolicyVerdict.PERMITTED_WITH_APPROVAL) {
            dbRepository.recordOptimizationAudit(
                OptimizationAuditEntity(
                    optimizationId = optimizationId,
                    targetSettingKey = recommendation.targetSettingKey ?: recommendation.action,
                    domain = recommendation.analysisType,
                    previousValue = "-",
                    proposedValue = recommendation.proposedValue ?: "-",
                    policyDecision = evaluation.verdict.name,
                    executionStatus = "REJECTED",
                    reasonCode = evaluation.reasonCode,
                    createdAtMs = now,
                    updatedAtMs = now
                )
            )
            return AppResult.Failure(
                AppError(
                    code = evaluation.reasonCode,
                    component = "OptimizationExecutor",
                    technicalMessage = "PolicyEngine blocked recommendation: ${evaluation.verdict.name}"
                )
            )
        }

        val targetKey = recommendation.targetSettingKey!!
        val proposedValue = recommendation.proposedValue!!
        val previousValue = configurationManager.getString(targetKey)

        return when (val updateResult = configurationManager.update(targetKey, proposedValue)) {
            is AppResult.Success -> {
                dbRepository.recordOptimizationAudit(
                    OptimizationAuditEntity(
                        optimizationId = optimizationId,
                        targetSettingKey = targetKey,
                        domain = recommendation.analysisType,
                        previousValue = previousValue,
                        proposedValue = proposedValue,
                        policyDecision = evaluation.verdict.name,
                        executionStatus = "APPLIED",
                        reasonCode = evaluation.reasonCode,
                        createdAtMs = now,
                        updatedAtMs = now
                    )
                )
                AppResult.Success(
                    AppliedOptimizationReceipt(
                        optimizationId = optimizationId,
                        settingKey = targetKey,
                        previousValue = previousValue,
                        appliedValue = proposedValue,
                        newConfigVersion = updateResult.value.version
                    )
                )
            }
            is AppResult.Failure -> updateResult
        }
    }

    suspend fun rollback(optimizationId: String, settingKey: String): AppResult<String> {
        return when (val rb = configurationManager.rollback(settingKey)) {
            is AppResult.Success -> {
                val now = System.currentTimeMillis()
                dbRepository.recordOptimizationAudit(
                    OptimizationAuditEntity(
                        optimizationId = optimizationId,
                        targetSettingKey = settingKey,
                        domain = "rollback",
                        previousValue = rb.value.previousValue ?: "-",
                        proposedValue = rb.value.currentValue,
                        policyDecision = PolicyVerdict.PERMITTED_WITH_APPROVAL.name,
                        executionStatus = "ROLLED_BACK",
                        reasonCode = "USER_OR_VERIFICATION_ROLLBACK",
                        createdAtMs = now,
                        updatedAtMs = now
                    )
                )
                AppResult.Success(rb.value.currentValue)
            }
            is AppResult.Failure -> rb
        }
    }
}
