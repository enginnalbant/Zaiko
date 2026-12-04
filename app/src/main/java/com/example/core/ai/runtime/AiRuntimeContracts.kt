package com.example.core.ai.runtime

import com.example.core.resources.OperatingProfile
import com.example.core.resources.ResourceBudget
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Isolated on-device AI model artifact descriptor matching Blueprint Section 6.1 (Qwen3-0.6B INT4 / LiteRT-LM).
 */
data class ModelArtifactSpec(
    val modelId: String = "qwen3-0.6b-int4",
    val runtimeEngine: String = "LiteRT-LM",
    val artifactExtension: String = ".litertlm",
    val publishedSizeMiB: Int = 328,
    val estimatedPeakRamMiB: Int = 1900,
    val licenseId: String = "Apache-2.0",
    val supportedPrimaryLocale: String = "tr-TR",
    val requiresSha256Verification: Boolean = true,
    val allowsExecutableCodeDownload: Boolean = false
)

enum class AiModelLifecycleState {
    NOT_INSTALLED,
    UNLOADED,
    LOADING,
    READY,
    UNLOADING,
    SUSPENDED_RESOURCE_PRESSURE
}

data class AiRuntimeStatus(
    val spec: ModelArtifactSpec,
    val lifecycleState: AiModelLifecycleState,
    val modelInstalled: Boolean,
    val verifiedSha256: Boolean,
    val activeOperatingProfile: OperatingProfile,
    val preferredBackend: String,
    val activeModeCode: String
)

/**
 * Isolated runtime contract — no other module may talk to LiteRT-LM directly.
 * Ensures Qwen3 can be swapped or upgraded without touching the rest of the codebase.
 */
interface AiRuntimeManager {
    val status: StateFlow<AiRuntimeStatus>
    fun evaluateAvailability(budget: ResourceBudget): AiRuntimeStatus
    suspend fun loadOnDemand(budget: ResourceBudget): Boolean
    suspend fun unload(reasonCode: String)
    fun onMemoryPressure(trimLevel: Int)
}

/**
 * Phase 1 isolated runtime contract implementation.
 * Keeps the local LLM unloaded/optional and delegates supervision to the deterministic rules engine
 * so the app operates 100% reliably with zero LLM dependency.
 */
class IsolatedContractAiRuntimeManager(
    private val spec: ModelArtifactSpec = ModelArtifactSpec()
) : AiRuntimeManager {

    private val _status = MutableStateFlow(
        AiRuntimeStatus(
            spec = spec,
            lifecycleState = AiModelLifecycleState.NOT_INSTALLED,
            modelInstalled = false,
            verifiedSha256 = false,
            activeOperatingProfile = OperatingProfile.PROFILE_C_RULES_ONLY,
            preferredBackend = "NONE_RULES_ONLY",
            activeModeCode = "RULES_ONLY_SUPERVISOR"
        )
    )
    override val status: StateFlow<AiRuntimeStatus> = _status.asStateFlow()

    override fun evaluateAvailability(budget: ResourceBudget): AiRuntimeStatus {
        val next = _status.value.copy(
            lifecycleState = if (budget.aiInferencePermittedNow) {
                AiModelLifecycleState.NOT_INSTALLED
            } else {
                AiModelLifecycleState.SUSPENDED_RESOURCE_PRESSURE
            },
            activeOperatingProfile = budget.operatingProfile,
            preferredBackend = budget.aiPreferredBackend,
            activeModeCode = "RULES_ONLY_SUPERVISOR"
        )
        _status.value = next
        return next
    }

    override suspend fun loadOnDemand(budget: ResourceBudget): Boolean {
        // Phase 1 intentionally ships without a bundled 328 MiB model; always returns false cleanly.
        evaluateAvailability(budget)
        return false
    }

    override suspend fun unload(reasonCode: String) {
        _status.value = _status.value.copy(
            lifecycleState = if (_status.value.modelInstalled) {
                AiModelLifecycleState.UNLOADED
            } else {
                AiModelLifecycleState.NOT_INSTALLED
            }
        )
    }

    override fun onMemoryPressure(trimLevel: Int) {
        _status.value = _status.value.copy(
            lifecycleState = AiModelLifecycleState.SUSPENDED_RESOURCE_PRESSURE
        )
    }
}
