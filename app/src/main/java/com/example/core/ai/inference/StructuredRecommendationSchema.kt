package com.example.core.ai.inference

import com.example.core.common.AppError
import com.example.core.common.AppResult
import org.json.JSONObject

/**
 * Structured recommendation contract modeled directly from Blueprint Section 7.3.
 * Invalid, incomplete, or contradictory JSON payloads are strictly rejected.
 */
data class StructuredRecommendation(
    val id: String,
    val analysisType: String,
    val severity: String,
    val component: String,
    val issue: String,
    val evidence: Map<String, String>,
    val action: String,
    val targetSettingKey: String?,
    val proposedValue: String?,
    val automaticExecution: Boolean,
    val requiresApproval: Boolean,
    val rawJson: String
)

object StructuredRecommendationParser {
    private val ALLOWED_SEVERITIES = setOf("info", "warning", "critical")
    private val ALLOWED_ANALYSIS_TYPES = setOf(
        "architecture",
        "engines",
        "modules",
        "database",
        "performance",
        "security",
        "backup"
    )

    fun serialize(rec: StructuredRecommendation): String {
        val evidenceObj = JSONObject()
        rec.evidence.forEach { (k, v) -> evidenceObj.put(k, v) }
        val recommendationObj = JSONObject().apply {
            put("action", rec.action)
            if (rec.targetSettingKey != null) put("target_setting", rec.targetSettingKey)
            if (rec.proposedValue != null) put("proposed_value", rec.proposedValue)
            put("automatic_execution", rec.automaticExecution)
        }
        return JSONObject().apply {
            put("id", rec.id)
            put("analysis_type", rec.analysisType)
            put("severity", rec.severity)
            put("component", rec.component)
            put("issue", rec.issue)
            put("evidence", evidenceObj)
            put("recommendation", recommendationObj)
            put("requires_approval", rec.requiresApproval)
        }.toString(2)
    }

    fun parseAndValidate(jsonString: String): AppResult<StructuredRecommendation> {
        return runCatching {
            val root = JSONObject(jsonString)
            val analysisType = root.optString("analysis_type").trim().lowercase()
            val severity = root.optString("severity").trim().lowercase()
            val component = root.optString("component").trim().lowercase()
            val issue = root.optString("issue").trim()
            val recObj = root.optJSONObject("recommendation")
            val evidenceObj = root.optJSONObject("evidence")

            if (analysisType !in ALLOWED_ANALYSIS_TYPES) {
                return AppResult.Failure(
                    AppError("SCHEMA_INVALID_ANALYSIS_TYPE", "StructuredRecommendationParser", "Unsupported analysis_type: $analysisType")
                )
            }
            if (severity !in ALLOWED_SEVERITIES) {
                return AppResult.Failure(
                    AppError("SCHEMA_INVALID_SEVERITY", "StructuredRecommendationParser", "Unsupported severity: $severity")
                )
            }
            if (component.isEmpty() || issue.isEmpty() || recObj == null || evidenceObj == null) {
                return AppResult.Failure(
                    AppError("SCHEMA_MISSING_REQUIRED_FIELDS", "StructuredRecommendationParser", "Missing required recommendation fields")
                )
            }
            val action = recObj.optString("action").trim()
            if (action.isEmpty()) {
                return AppResult.Failure(
                    AppError("SCHEMA_MISSING_ACTION", "StructuredRecommendationParser", "Recommendation action is empty")
                )
            }
            val autoExec = recObj.optBoolean("automatic_execution", false)
            val requiresApproval = root.optBoolean("requires_approval", true)
            // Contradiction check: cannot request both automatic execution and mandatory approval
            if (autoExec && requiresApproval) {
                return AppResult.Failure(
                    AppError("SCHEMA_CONTRADICTORY_EXECUTION", "StructuredRecommendationParser", "automatic_execution=true conflicts with requires_approval=true")
                )
            }

            val evidenceMap = linkedMapOf<String, String>()
            val keys = evidenceObj.keys()
            while (keys.hasNext()) {
                val key = keys.next()
                evidenceMap[key] = evidenceObj.opt(key)?.toString().orEmpty()
            }

            val targetSetting = recObj.optString("target_setting").takeIf { it.isNotBlank() }
            val proposedValue = recObj.optString("proposed_value").takeIf { it.isNotBlank() }
            val id = root.optString("id").ifBlank { "rec_${System.currentTimeMillis()}" }

            AppResult.Success(
                StructuredRecommendation(
                    id = id,
                    analysisType = analysisType,
                    severity = severity,
                    component = component,
                    issue = issue,
                    evidence = evidenceMap,
                    action = action,
                    targetSettingKey = targetSetting,
                    proposedValue = proposedValue,
                    automaticExecution = autoExec,
                    requiresApproval = requiresApproval,
                    rawJson = root.toString(2)
                )
            )
        }.getOrElse { ex ->
            AppResult.Failure(
                AppError(
                    code = "SCHEMA_MALFORMED_JSON",
                    component = "StructuredRecommendationParser",
                    technicalMessage = ex.message ?: "Invalid JSON structure"
                )
            )
        }
    }
}
