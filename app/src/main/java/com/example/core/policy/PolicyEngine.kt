package com.example.core.policy

import com.example.core.ai.inference.StructuredRecommendation
import com.example.core.common.AppResult
import com.example.core.configuration.ConfigurationManager

enum class PolicyVerdict {
    PERMITTED_WITH_APPROVAL,
    ADVISORY_ONLY,
    BLOCKED_PROTECTED_DOMAIN,
    BLOCKED_IMMUTABLE_SETTING,
    BLOCKED_OUT_OF_BOUNDS
}

data class PolicyEvaluation(
    val recommendationId: String,
    val verdict: PolicyVerdict,
    val canExecuteConfigChange: Boolean,
    val reasonCode: String
)

/**
 * Deterministic Policy Engine enforcing Blueprint Section 7.2 guardrails.
 * AI can observe and propose; PolicyEngine decides what is permitted.
 */
class PolicyEngine(
    private val configurationManager: ConfigurationManager
) {
    fun evaluate(recommendation: StructuredRecommendation): PolicyEvaluation {
        val actionLower = recommendation.action.lowercase()
        val componentLower = recommendation.component.lowercase()
        val settingLower = recommendation.targetSettingKey?.lowercase().orEmpty()

        // 1. Hard block on all 10 protected operational & security domains
        val hitsProtectedDomain = PROTECTED_KEYWORDS.any { token ->
            actionLower.contains(token) ||
                componentLower.contains(token) ||
                settingLower.contains(token)
        }
        if (hitsProtectedDomain) {
            return PolicyEvaluation(
                recommendationId = recommendation.id,
                verdict = PolicyVerdict.BLOCKED_PROTECTED_DOMAIN,
                canExecuteConfigChange = false,
                reasonCode = "PROTECTED_DOMAIN_IMMUTABLE"
            )
        }

        // 2. Advisory-only recommendations without a target config mutation
        val targetKey = recommendation.targetSettingKey
        val proposedValue = recommendation.proposedValue
        if (targetKey == null || proposedValue == null) {
            return PolicyEvaluation(
                recommendationId = recommendation.id,
                verdict = PolicyVerdict.ADVISORY_ONLY,
                canExecuteConfigChange = false,
                reasonCode = "ADVISORY_OBSERVATION_ONLY"
            )
        }

        // 3. Validate that the target setting exists and is explicitly AI-modifiable
        val entry = configurationManager.getEntry(targetKey)
            ?: return PolicyEvaluation(
                recommendationId = recommendation.id,
                verdict = PolicyVerdict.BLOCKED_IMMUTABLE_SETTING,
                canExecuteConfigChange = false,
                reasonCode = "UNKNOWN_CONFIGURATION_KEY"
            )

        if (!entry.spec.aiModifiable) {
            return PolicyEvaluation(
                recommendationId = recommendation.id,
                verdict = PolicyVerdict.BLOCKED_IMMUTABLE_SETTING,
                canExecuteConfigChange = false,
                reasonCode = "SETTING_NOT_AI_MODIFIABLE"
            )
        }

        // 4. Validate min/max bounds and compatibility constraints
        val validation = configurationManager.validateValue(entry.spec, proposedValue)
        if (validation is AppResult.Failure) {
            return PolicyEvaluation(
                recommendationId = recommendation.id,
                verdict = PolicyVerdict.BLOCKED_OUT_OF_BOUNDS,
                canExecuteConfigChange = false,
                reasonCode = validation.error.code
            )
        }

        return PolicyEvaluation(
            recommendationId = recommendation.id,
            verdict = PolicyVerdict.PERMITTED_WITH_APPROVAL,
            canExecuteConfigChange = true,
            reasonCode = "BOUNDED_REVERSIBLE_CONFIG_CHANGE"
        )
    }

    companion object {
        val PROTECTED_KEYWORDS = setOf(
            "drop_table",
            "alter_schema",
            "schema_modify",
            "stock_quantity",
            "stock_movement",
            "financial_record",
            "transaction_history",
            "encryption_key",
            "keystore",
            "permission_grant",
            "backup_delete",
            "source_code",
            "library_install"
        )
    }
}
