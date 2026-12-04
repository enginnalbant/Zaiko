package com.example.core.ai.learning

import com.example.core.ai.access.AiToolRequest
import com.example.core.ai.access.ApplicationDataGateway
import com.example.core.ai.database.AiForecastEvaluationEntity
import com.example.core.ai.database.AiKnowledgeRepository
import com.example.core.ai.database.AiLearningPatternEntity
import com.example.core.ai.database.AiMemoryRecordEntity
import com.example.core.ai.database.AiRecommendationEntity
import com.example.core.ai.database.AiUserFeedbackEntity
import com.example.core.ai.database.AiUserPreferenceEntity
import com.example.core.common.AppResult
import com.example.core.common.CoreJson
import java.util.UUID
import kotlin.math.abs

/**
 * Operational Learning, Calibration & Multi-Layer Memory Engine.
 * Strictly implements operational feedback learning, rejection suppression, preference memory,
 * and forecast error calibration — NEVER performs on-device LLM weight fine-tuning.
 */
class AiLearningEngine(
    private val aiRepository: AiKnowledgeRepository
) {
    suspend fun recordFeedback(
        moduleId: String,
        patternKey: String,
        decision: String, // ACCEPTED, MODIFIED, REJECTED, DEFERRED, HELPFUL, NOT_HELPFUL
        reasonTr: String = "",
        recommendationId: String? = null,
        actionDraftId: String? = null
    ): AiLearningPatternEntity {
        val now = System.currentTimeMillis()
        aiRepository.insertFeedback(
            AiUserFeedbackEntity(
                feedbackId = "fb-${UUID.randomUUID().toString().take(12)}",
                recommendationId = recommendationId,
                actionDraftId = actionDraftId,
                patternKey = patternKey,
                decision = decision,
                reasonTr = reasonTr,
                createdAtMs = now
            )
        )
        if (!recommendationId.isNullOrBlank()) {
            val recStatus = when (decision) {
                DECISION_ACCEPTED, DECISION_HELPFUL -> "ACCEPTED"
                DECISION_MODIFIED -> "MODIFIED"
                DECISION_REJECTED, DECISION_NOT_HELPFUL -> "REJECTED"
                else -> "DEFERRED"
            }
            aiRepository.updateRecommendationStatus(recommendationId, recStatus, now)
        }

        val existing = aiRepository.getLearningPattern(moduleId, patternKey)
        val isPositive = decision == DECISION_ACCEPTED || decision == DECISION_HELPFUL
        val isNegative = decision == DECISION_REJECTED || decision == DECISION_NOT_HELPFUL
        val isModified = decision == DECISION_MODIFIED

        val accepted = (existing?.acceptedCount ?: 0) + if (isPositive) 1 else 0
        val rejected = (existing?.rejectedCount ?: 0) + if (isNegative) 1 else 0
        val modified = (existing?.modifiedCount ?: 0) + if (isModified) 1 else 0
        val total = (accepted + rejected + modified).coerceAtLeast(1)
        val acceptanceRatio = accepted.toDouble() / total.toDouble()

        // Suppress repeatedly rejected noisy recommendations (>= 3 rejections and < 25% acceptance)
        val shouldSuppress = rejected >= 3 && acceptanceRatio < 0.25
        val confidenceDelta = ((acceptanceRatio - 0.5) * 0.3).coerceIn(-0.25, 0.20)

        val updated = AiLearningPatternEntity(
            patternId = existing?.patternId ?: "pat:$moduleId:$patternKey",
            moduleId = moduleId,
            patternKey = patternKey,
            acceptedCount = accepted,
            rejectedCount = rejected,
            modifiedCount = modified,
            suppressionActive = shouldSuppress,
            confidenceAdjustment = confidenceDelta,
            updatedAtMs = now
        )
        aiRepository.upsertLearningPattern(updated)

        // Store calibrated learning event in Evaluation memory layer
        aiRepository.upsertMemoryRecord(
            AiMemoryRecordEntity(
                memoryId = "mem-eval-${UUID.randomUUID().toString().take(10)}",
                memoryLayer = AiMemoryRecordEntity.LAYER_EVALUATION,
                moduleId = moduleId,
                entityId = recommendationId ?: actionDraftId,
                summaryText = "Geri bildirim: $patternKey -> $decision (onay=$accepted, red=$rejected)",
                payloadJson = CoreJson.encodeObject(
                    mapOf(
                        "patternKey" to patternKey,
                        "decision" to decision,
                        "suppressed" to shouldSuppress
                    )
                ),
                importanceScore = if (shouldSuppress) 0.9 else 0.55,
                createdAtMs = now,
                updatedAtMs = now
            )
        )
        return updated
    }

    suspend fun isPatternSuppressed(moduleId: String, patternKey: String): Boolean =
        aiRepository.getLearningPattern(moduleId, patternKey)?.suppressionActive == true

    suspend fun saveUserPreference(
        key: String,
        value: String,
        scope: String = "global",
        explicit: Boolean = true
    ) {
        val now = System.currentTimeMillis()
        aiRepository.upsertPreference(
            AiUserPreferenceEntity(
                preferenceKey = key,
                preferenceValue = value,
                scope = scope,
                source = if (explicit) "EXPLICIT_USER" else "OBSERVED_BEHAVIOR",
                confidence = if (explicit) 1.0 else 0.7,
                updatedAtMs = now
            )
        )
    }

    suspend fun recordOperationalMemory(
        layer: String,
        moduleId: String?,
        entityId: String?,
        summaryText: String,
        payload: Map<String, Any?> = emptyMap(),
        importanceScore: Double = 0.6
    ) {
        val now = System.currentTimeMillis()
        aiRepository.upsertMemoryRecord(
            AiMemoryRecordEntity(
                memoryId = "mem-${layer.lowercase()}-${UUID.randomUUID().toString().take(10)}",
                memoryLayer = layer,
                moduleId = moduleId,
                entityId = entityId,
                summaryText = summaryText,
                payloadJson = CoreJson.encodeObject(payload),
                importanceScore = importanceScore,
                createdAtMs = now,
                updatedAtMs = now
            )
        )
    }

    suspend fun recordForecastEvaluation(
        partId: String,
        predictedDailyDemandMilli: Long,
        actualDailyDemandMilli: Long
    ) {
        aiRepository.insertForecastEvaluation(
            AiForecastEvaluationEntity(
                evaluationId = "fe-${UUID.randomUUID().toString().take(10)}",
                partId = partId,
                predictedDailyDemandMilli = predictedDailyDemandMilli,
                actualDailyDemandMilli = actualDailyDemandMilli,
                absoluteErrorMilli = abs(predictedDailyDemandMilli - actualDailyDemandMilli),
                evaluatedAtMs = System.currentTimeMillis()
            )
        )
    }

    suspend fun listLearningPatterns(): List<AiLearningPatternEntity> =
        aiRepository.listLearningPatterns()

    companion object {
        const val DECISION_ACCEPTED = "ACCEPTED"
        const val DECISION_MODIFIED = "MODIFIED"
        const val DECISION_REJECTED = "REJECTED"
        const val DECISION_DEFERRED = "DEFERRED"
        const val DECISION_HELPFUL = "HELPFUL"
        const val DECISION_NOT_HELPFUL = "NOT_HELPFUL"
    }
}

data class MonitoringAlertItem(
    val recommendationId: String,
    val moduleId: String,
    val partId: String?,
    val patternKey: String,
    val severity: String,
    val titleTr: String,
    val detailTr: String,
    val suppressed: Boolean
)

/**
 * Deterministic Autonomous Monitoring Coordinator.
 * Periodically (or on-demand) scans operational state via ApplicationDataGateway,
 * generates verified recommendations, and suppresses noisy patterns learned via AiLearningEngine.
 */
class AutonomousMonitoringCoordinator(
    private val dataGateway: ApplicationDataGateway,
    private val aiRepository: AiKnowledgeRepository,
    private val learningEngine: AiLearningEngine
) {
    @Suppress("UNCHECKED_CAST")
    suspend fun runInventoryMonitoringCycle(): List<MonitoringAlertItem> {
        val alerts = mutableListOf<MonitoringAlertItem>()
        val now = System.currentTimeMillis()

        val riskResult = dataGateway.executeReadTool(
            AiToolRequest(toolName = "inventory.analyze_stock_risk", moduleId = "inventory")
        )
        if (riskResult is AppResult.Success) {
            val rawAlerts = riskResult.value.structuredData["alerts"] as? List<Map<String, String>> ?: emptyList()
            for (item in rawAlerts) {
                val patternKey = item["patternKey"] ?: "stock_risk:general"
                val suppressed = learningEngine.isPatternSuppressed("inventory", patternKey)
                val partId = item["partId"]
                val recId = "mon-risk-${partId ?: UUID.randomUUID().toString().take(8)}"
                if (!suppressed) {
                    aiRepository.upsertRecommendation(
                        AiRecommendationEntity(
                            recommendationId = recId,
                            moduleId = "inventory",
                            category = "STOCK_RISK",
                            targetEntityId = partId,
                            patternKey = patternKey,
                            titleTr = item["titleTr"].orEmpty(),
                            rationaleTr = item["detailTr"].orEmpty(),
                            evidenceJson = CoreJson.encodeObject(item),
                            confidence = 0.92,
                            status = "OPEN",
                            createdAtMs = now
                        )
                    )
                }
                alerts.add(
                    MonitoringAlertItem(
                        recommendationId = recId,
                        moduleId = "inventory",
                        partId = partId,
                        patternKey = patternKey,
                        severity = item["severity"] ?: "WARNING",
                        titleTr = item["titleTr"].orEmpty(),
                        detailTr = item["detailTr"].orEmpty(),
                        suppressed = suppressed
                    )
                )
            }
        }

        val issuesResult = dataGateway.executeReadTool(
            AiToolRequest(toolName = "inventory.detect_data_issues", moduleId = "inventory")
        )
        if (issuesResult is AppResult.Success) {
            val rawIssues = issuesResult.value.structuredData["alerts"] as? List<Map<String, String>> ?: emptyList()
            for (item in rawIssues) {
                val patternKey = item["patternKey"] ?: "data_quality:general"
                val suppressed = learningEngine.isPatternSuppressed("inventory", patternKey)
                val partId = item["partId"]
                val recId = "mon-dq-${patternKey.hashCode()}-${partId ?: "all"}"
                if (!suppressed) {
                    aiRepository.upsertRecommendation(
                        AiRecommendationEntity(
                            recommendationId = recId,
                            moduleId = "inventory",
                            category = "DATA_QUALITY",
                            targetEntityId = partId,
                            patternKey = patternKey,
                            titleTr = item["titleTr"].orEmpty(),
                            rationaleTr = item["detailTr"].orEmpty(),
                            evidenceJson = CoreJson.encodeObject(item),
                            confidence = 0.95,
                            status = "OPEN",
                            createdAtMs = now
                        )
                    )
                }
                alerts.add(
                    MonitoringAlertItem(
                        recommendationId = recId,
                        moduleId = "inventory",
                        partId = partId,
                        patternKey = patternKey,
                        severity = item["severity"] ?: "WARNING",
                        titleTr = item["titleTr"].orEmpty(),
                        detailTr = item["detailTr"].orEmpty(),
                        suppressed = suppressed
                    )
                )
            }
        }
        return alerts.filterNot { it.suppressed }
    }
}
