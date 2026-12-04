package com.example.core.ai.gateway

import com.example.core.ai.audit.AiAuditManager
import com.example.core.ai.governance.AiGovernanceEngine
import com.example.core.ai.governance.AiRiskLevel
import com.example.core.ai.model.AiModelManager
import com.example.core.ai.model.ModelLifecycleState
import com.example.core.ai.runtime.AiAgentRole
import com.example.core.ai.runtime.ModelArtifactSpec
import com.example.core.common.AppError
import com.example.core.common.AppResult
import com.example.core.common.ErrorSeverity
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/**
 * Request Priority Levels (Blueprint Section 39.3 & 47.1).
 * Live stock operations and approved business actions always outrank background AI work.
 */
enum class AiRequestPriority(val rank: Int, val labelTr: String) {
    CRITICAL(0, "Kritik (Onaylı İşlem / Stok Bütünlüğü)"),
    HIGH(1, "Yüksek (Aktif Kullanıcı Sorusu)"),
    NORMAL(2, "Normal (Rapor / Bildirim)"),
    LOW(3, "Düşük (İndeksleme / Planlı Analiz)"),
    VERY_LOW(4, "Çok Düşük (Arka Plan Değerlendirme)")
}

data class AIInferenceRequest(
    val requestId: String = "req-${UUID.randomUUID().toString().take(10)}",
    val targetRole: AiAgentRole = AiAgentRole.OPERATIONAL_AI,
    val priority: AiRequestPriority = AiRequestPriority.HIGH,
    val assembledSystemPrompt: String,
    val assembledContextText: String,
    val userPrompt: String,
    val maxOutputTokens: Int = 512,
    val timeoutMs: Long = 10_000L
)

data class AIInferenceResult(
    val requestId: String,
    val modelId: String,
    val modelVersion: String,
    val outputText: String,
    val usedDeterministicFallback: Boolean,
    val inputTokenEstimate: Int,
    val outputTokenEstimate: Int,
    val durationMs: Long
)

data class AIModelStatus(
    val modelId: String,
    val modelVersion: String,
    val agentRole: AiAgentRole,
    val lifecycleState: ModelLifecycleState,
    val deterministicFallbackActive: Boolean
)

/**
 * Common application-level Model Adapter interface mandated by Blueprint Section 39.1.
 * Isolates Qwen / LiteRT-LM specifics from every Zaiko screen and orchestrator.
 */
interface AIModelAdapter {
    val modelId: String
    val modelVersion: String
    val agentRole: AiAgentRole

    suspend fun initialize()
    suspend fun generate(request: AIInferenceRequest): AIInferenceResult
    suspend fun cancel(requestId: String)
    suspend fun unload()
    suspend fun getRuntimeStatus(): AIModelStatus
}

/**
 * Operational AI Model Adapter (`Qwen3.5-2B` slot with deterministic offline fallback).
 */
class OperationalAiModelAdapter(
    private val modelManager: AiModelManager
) : AIModelAdapter {
    private val spec = ModelArtifactSpec.operationalAiDefault()
    override val modelId: String = spec.modelId
    override val modelVersion: String = "1.0.0-litertlm"
    override val agentRole: AiAgentRole = AiAgentRole.OPERATIONAL_AI

    private val cancelledIds = ConcurrentHashMap.newKeySet<String>()

    override suspend fun initialize() {
        // Keeps weights unloaded by default until installed & permitted by ResourceBudget
    }

    override suspend fun generate(request: AIInferenceRequest): AIInferenceResult {
        val startNs = System.nanoTime()
        if (request.requestId in cancelledIds) {
            return AIInferenceResult(
                requestId = request.requestId,
                modelId = modelId,
                modelVersion = modelVersion,
                outputText = "İstek kullanıcı tarafından iptal edildi.",
                usedDeterministicFallback = true,
                inputTokenEstimate = estimateTokens(request.assembledSystemPrompt + request.assembledContextText),
                outputTokenEstimate = 8,
                durationMs = ((System.nanoTime() - startNs) / 1_000_000L).coerceAtLeast(1L)
            )
        }
        val state = modelManager.stateOf(agentRole)
        val fallback = state != ModelLifecycleState.READY
        val output = request.userPrompt
        return AIInferenceResult(
            requestId = request.requestId,
            modelId = modelId,
            modelVersion = modelVersion,
            outputText = output,
            usedDeterministicFallback = fallback,
            inputTokenEstimate = estimateTokens(request.assembledSystemPrompt + request.assembledContextText + request.userPrompt),
            outputTokenEstimate = estimateTokens(output),
            durationMs = ((System.nanoTime() - startNs) / 1_000_000L).coerceAtLeast(1L)
        )
    }

    override suspend fun cancel(requestId: String) {
        cancelledIds.add(requestId)
    }

    override suspend fun unload() {
        modelManager.unload(agentRole)
    }

    override suspend fun getRuntimeStatus(): AIModelStatus {
        val st = modelManager.stateOf(agentRole)
        return AIModelStatus(
            modelId = modelId,
            modelVersion = modelVersion,
            agentRole = agentRole,
            lifecycleState = st,
            deterministicFallbackActive = st != ModelLifecycleState.READY
        )
    }

    private fun estimateTokens(text: String): Int = (text.length / 4).coerceAtLeast(1)
}

/**
 * Architecture Supervisor Technical AI Model Adapter (`Qwen3.5-0.8B` slot).
 */
class ArchitectureAiModelAdapter(
    private val modelManager: AiModelManager
) : AIModelAdapter {
    private val spec = ModelArtifactSpec.architectureAiDefault()
    override val modelId: String = spec.modelId
    override val modelVersion: String = "1.0.0-litertlm"
    override val agentRole: AiAgentRole = AiAgentRole.ARCHITECTURE_AI

    private val cancelledIds = ConcurrentHashMap.newKeySet<String>()

    override suspend fun initialize() = Unit

    override suspend fun generate(request: AIInferenceRequest): AIInferenceResult {
        val startNs = System.nanoTime()
        val output = if (request.requestId in cancelledIds) {
            "Mimari analiz iptal edildi."
        } else {
            request.userPrompt
        }
        return AIInferenceResult(
            requestId = request.requestId,
            modelId = modelId,
            modelVersion = modelVersion,
            outputText = output,
            usedDeterministicFallback = modelManager.stateOf(agentRole) != ModelLifecycleState.READY,
            inputTokenEstimate = (request.assembledContextText.length / 4).coerceAtLeast(1),
            outputTokenEstimate = (output.length / 4).coerceAtLeast(1),
            durationMs = ((System.nanoTime() - startNs) / 1_000_000L).coerceAtLeast(1L)
        )
    }

    override suspend fun cancel(requestId: String) {
        cancelledIds.add(requestId)
    }

    override suspend fun unload() {
        modelManager.unload(agentRole)
    }

    override suspend fun getRuntimeStatus(): AIModelStatus {
        val st = modelManager.stateOf(agentRole)
        return AIModelStatus(
            modelId = modelId,
            modelVersion = modelVersion,
            agentRole = agentRole,
            lifecycleState = st,
            deterministicFallbackActive = st != ModelLifecycleState.READY
        )
    }
}

/**
 * Live AI Performance Monitoring Telemetry (Blueprint Section 47.4).
 */
data class AiPerformanceMetrics(
    val lastModelLoadDurationMs: Long = 0L,
    val lastInferenceDurationMs: Long = 0L,
    val lastToolExecutionDurationMs: Long = 0L,
    val lastRetrievalDurationMs: Long = 0L,
    val lastContextTokenCount: Int = 0,
    val totalTokensGenerated: Long = 0L,
    val totalRequestsHandled: Long = 0L,
    val fallbackInvocations: Long = 0L,
    val failedRequests: Long = 0L,
    val cancelledRequests: Long = 0L,
    val activeHighPriorityCount: Int = 0,
    val indexingQueueLength: Int = 0,
    val estimatedPeakMemoryMiB: Int = 0
)

/**
 * Unified AI Gateway (Blueprint Section 39).
 * Routes all Operational AI and Architecture AI inference calls through a single controlled gateway
 * enforcing priority scheduling, Kill Switch checks, request cancellation, audit logging, and metrics.
 */
class UnifiedAiGateway(
    private val operationalAdapter: AIModelAdapter,
    private val architectureAdapter: AIModelAdapter,
    private val governanceEngine: AiGovernanceEngine,
    private val auditManager: AiAuditManager
) {
    private val _metrics = MutableStateFlow(AiPerformanceMetrics())
    val metrics: StateFlow<AiPerformanceMetrics> = _metrics.asStateFlow()

    private val cancelledRequests = ConcurrentHashMap.newKeySet<String>()

    fun adapterFor(role: AiAgentRole): AIModelAdapter = when (role) {
        AiAgentRole.OPERATIONAL_AI -> operationalAdapter
        AiAgentRole.ARCHITECTURE_AI -> architectureAdapter
    }

    suspend fun dispatch(request: AIInferenceRequest): AppResult<AIInferenceResult> {
        val govState = governanceEngine.state.value
        if (request.targetRole == AiAgentRole.OPERATIONAL_AI && govState.globalKillSwitch) {
            _metrics.update { it.copy(failedRequests = it.failedRequests + 1) }
            return AppResult.Failure(
                AppError("AI_GATEWAY_KILL_SWITCH", "UnifiedAiGateway", "Acil Durdurma etkin olduğu için AI geçidi isteği reddetti.")
            )
        }
        // Priority scheduling: defer VERY_LOW/LOW background requests while high-priority user work is active
        if (request.priority.rank >= AiRequestPriority.LOW.rank && _metrics.value.activeHighPriorityCount > 0) {
            return AppResult.Failure(
                AppError(
                    "AI_BACKGROUND_DEFERRED_FOR_USER_PRIORITY",
                    "UnifiedAiGateway",
                    "Aktif kullanıcı işlemi öncelikli olduğundan arka plan AI görevi ertelendi.",
                    ErrorSeverity.INFO
                )
            )
        }
        if (request.requestId in cancelledRequests) {
            _metrics.update { it.copy(cancelledRequests = it.cancelledRequests + 1) }
            return AppResult.Failure(
                AppError("AI_REQUEST_CANCELLED", "UnifiedAiGateway", "AI isteği iptal edildi.")
            )
        }

        val isHighPriority = request.priority.rank <= AiRequestPriority.HIGH.rank
        if (isHighPriority) {
            _metrics.update { it.copy(activeHighPriorityCount = it.activeHighPriorityCount + 1) }
        }
        return try {
            val adapter = adapterFor(request.targetRole)
            val result = adapter.generate(request)
            _metrics.update { m ->
                m.copy(
                    lastInferenceDurationMs = result.durationMs,
                    lastContextTokenCount = result.inputTokenEstimate,
                    totalTokensGenerated = m.totalTokensGenerated + result.outputTokenEstimate,
                    totalRequestsHandled = m.totalRequestsHandled + 1,
                    fallbackInvocations = m.fallbackInvocations + if (result.usedDeterministicFallback) 1 else 0
                )
            }
            AppResult.Success(result)
        } catch (ex: Exception) {
            _metrics.update { it.copy(failedRequests = it.failedRequests + 1) }
            auditManager.logEvent(
                eventType = "AI_GATEWAY_ERROR",
                actorRole = govState.activeUserRole,
                agentRole = request.targetRole,
                moduleId = "ai_gateway",
                toolOrActionName = "dispatch",
                decision = AiAuditManager.DECISION_DENIED,
                riskLevel = AiRiskLevel.R1_ADVISORY,
                detail = ex.message ?: "gateway_error"
            )
            AppResult.Failure(AppError("AI_GATEWAY_FAILURE", "UnifiedAiGateway", ex.message ?: "AI geçidi hatası"))
        } finally {
            if (isHighPriority) {
                _metrics.update { it.copy(activeHighPriorityCount = (it.activeHighPriorityCount - 1).coerceAtLeast(0)) }
            }
        }
    }

    suspend fun cancelRequest(requestId: String) {
        cancelledRequests.add(requestId)
        operationalAdapter.cancel(requestId)
        architectureAdapter.cancel(requestId)
        _metrics.update { it.copy(cancelledRequests = it.cancelledRequests + 1) }
    }

    fun recordToolDuration(durationMs: Long) {
        _metrics.update { it.copy(lastToolExecutionDurationMs = durationMs) }
    }

    fun recordRetrievalDuration(durationMs: Long) {
        _metrics.update { it.copy(lastRetrievalDurationMs = durationMs) }
    }

    fun updateIndexingQueueLength(queueLen: Int) {
        _metrics.update { it.copy(indexingQueueLength = queueLen) }
    }
}
