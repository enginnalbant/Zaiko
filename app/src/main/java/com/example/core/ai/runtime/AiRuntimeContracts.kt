package com.example.core.ai.runtime

import com.example.core.resources.OperatingProfile
import com.example.core.resources.ResourceBudget
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Independent AI agent slots per Blueprint Section 5.1.
 * Both models remain optional, independently controllable, and unloaded by default.
 */
enum class AiAgentRole(val roleId: String) {
    ARCHITECTURE_AI("architecture_ai"),
    OPERATIONAL_AI("operational_ai")
}

/**
 * Isolated on-device AI model artifact descriptor supporting Qwen3.5-0.8B (Architecture AI)
 * and Qwen3.5-2B (Operational AI) on LiteRT-LM.
 */
data class ModelArtifactSpec(
    val agentRole: AiAgentRole = AiAgentRole.ARCHITECTURE_AI,
    val modelId: String = "qwen3.5-0.8b-int4-int8",
    val runtimeEngine: String = "LiteRT-LM",
    val minRuntimeVersion: String = "0.20.0",
    val artifactExtension: String = ".litertlm",
    val publishedSizeMiB: Int = 487,
    val estimatedPeakRamMiB: Int = 1800,
    val licenseId: String = "Apache-2.0",
    val supportedPrimaryLocale: String = "tr-TR",
    val requiresSha256Verification: Boolean = true,
    val allowsExecutableCodeDownload: Boolean = false
) {
    companion object {
        fun architectureAiDefault(): ModelArtifactSpec = ModelArtifactSpec(
            agentRole = AiAgentRole.ARCHITECTURE_AI,
            modelId = "qwen3.5-0.8b-int4-int8",
            minRuntimeVersion = "0.20.0",
            publishedSizeMiB = 487,
            estimatedPeakRamMiB = 1800
        )

        fun operationalAiDefault(): ModelArtifactSpec = ModelArtifactSpec(
            agentRole = AiAgentRole.OPERATIONAL_AI,
            modelId = "qwen3.5-2b-int8",
            minRuntimeVersion = "0.20.0",
            publishedSizeMiB = 2017,
            estimatedPeakRamMiB = 3400
        )
    }
}

enum class AiModelLifecycleState {
    DISABLED,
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
 * Ensures both Architecture AI and Operational AI stay decoupled, optional, and safe when disabled.
 */
interface AiRuntimeManager {
    val status: StateFlow<AiRuntimeStatus>
    val agentStatuses: StateFlow<Map<AiAgentRole, AiRuntimeStatus>>
    fun evaluateAvailability(budget: ResourceBudget): AiRuntimeStatus
    fun evaluateAllAgents(budget: ResourceBudget, modelsEnabled: Boolean = false): Map<AiAgentRole, AiRuntimeStatus>
    suspend fun loadOnDemand(budget: ResourceBudget, role: AiAgentRole = AiAgentRole.ARCHITECTURE_AI): Boolean
    suspend fun unload(reasonCode: String, role: AiAgentRole? = null)
    fun onMemoryPressure(trimLevel: Int)
    fun areBothModelsDisabled(): Boolean
}

/**
 * Phase 2 isolated dual-AI runtime manager.
 * Keeps both Qwen3.5-0.8B and Qwen3.5-2B disabled/unloaded by default so the entire core
 * operates deterministically with zero LLM dependency.
 */
class IsolatedContractAiRuntimeManager(
    private val architectureSpec: ModelArtifactSpec = ModelArtifactSpec.architectureAiDefault(),
    private val operationalSpec: ModelArtifactSpec = ModelArtifactSpec.operationalAiDefault()
) : AiRuntimeManager {

    private fun initialStatus(spec: ModelArtifactSpec): AiRuntimeStatus = AiRuntimeStatus(
        spec = spec,
        lifecycleState = AiModelLifecycleState.DISABLED,
        modelInstalled = false,
        verifiedSha256 = false,
        activeOperatingProfile = OperatingProfile.PROFILE_C_RULES_ONLY,
        preferredBackend = "NONE_RULES_ONLY",
        activeModeCode = "RULES_ONLY_SUPERVISOR"
    )

    private val _agentStatuses = MutableStateFlow(
        mapOf(
            AiAgentRole.ARCHITECTURE_AI to initialStatus(architectureSpec),
            AiAgentRole.OPERATIONAL_AI to initialStatus(operationalSpec)
        )
    )
    override val agentStatuses: StateFlow<Map<AiAgentRole, AiRuntimeStatus>> = _agentStatuses.asStateFlow()

    private val _status = MutableStateFlow(initialStatus(architectureSpec))
    override val status: StateFlow<AiRuntimeStatus> = _status.asStateFlow()

    override fun evaluateAvailability(budget: ResourceBudget): AiRuntimeStatus {
        val all = evaluateAllAgents(budget, modelsEnabled = false)
        return all.getValue(AiAgentRole.ARCHITECTURE_AI)
    }

    override fun evaluateAllAgents(
        budget: ResourceBudget,
        modelsEnabled: Boolean
    ): Map<AiAgentRole, AiRuntimeStatus> {
        val archPermitted = modelsEnabled && budget.architectureAiPermitted
        val opPermitted = modelsEnabled && budget.operationalAiPermitted

        val archNext = _agentStatuses.value.getValue(AiAgentRole.ARCHITECTURE_AI).copy(
            lifecycleState = when {
                !modelsEnabled -> AiModelLifecycleState.DISABLED
                archPermitted -> AiModelLifecycleState.NOT_INSTALLED
                else -> AiModelLifecycleState.SUSPENDED_RESOURCE_PRESSURE
            },
            activeOperatingProfile = budget.operatingProfile,
            preferredBackend = if (archPermitted) budget.aiPreferredBackend else "NONE_RULES_ONLY",
            activeModeCode = "RULES_ONLY_SUPERVISOR"
        )
        val opNext = _agentStatuses.value.getValue(AiAgentRole.OPERATIONAL_AI).copy(
            lifecycleState = when {
                !modelsEnabled -> AiModelLifecycleState.DISABLED
                opPermitted -> AiModelLifecycleState.NOT_INSTALLED
                else -> AiModelLifecycleState.SUSPENDED_RESOURCE_PRESSURE
            },
            activeOperatingProfile = budget.operatingProfile,
            preferredBackend = if (opPermitted) budget.aiPreferredBackend else "NONE_RULES_ONLY",
            activeModeCode = "DETERMINISTIC_RULES_FALLBACK"
        )

        val updated = mapOf(
            AiAgentRole.ARCHITECTURE_AI to archNext,
            AiAgentRole.OPERATIONAL_AI to opNext
        )
        _agentStatuses.value = updated
        _status.value = archNext
        return updated
    }

    override suspend fun loadOnDemand(budget: ResourceBudget, role: AiAgentRole): Boolean {
        // Phase 2 ships without bundled model weights; returns false cleanly without error.
        evaluateAllAgents(budget, modelsEnabled = false)
        return false
    }

    override suspend fun unload(reasonCode: String, role: AiAgentRole?) {
        val current = _agentStatuses.value.toMutableMap()
        val targets = if (role != null) listOf(role) else AiAgentRole.entries
        targets.forEach { target ->
            val st = current.getValue(target)
            current[target] = st.copy(
                lifecycleState = when {
                    st.modelInstalled -> AiModelLifecycleState.UNLOADED
                    st.lifecycleState == AiModelLifecycleState.DISABLED -> AiModelLifecycleState.DISABLED
                    else -> AiModelLifecycleState.NOT_INSTALLED
                }
            )
        }
        _agentStatuses.value = current
        _status.value = current.getValue(AiAgentRole.ARCHITECTURE_AI)
    }

    override fun onMemoryPressure(trimLevel: Int) {
        val updated = _agentStatuses.value.mapValues { (_, st) ->
            st.copy(lifecycleState = AiModelLifecycleState.SUSPENDED_RESOURCE_PRESSURE)
        }
        _agentStatuses.value = updated
        _status.value = updated.getValue(AiAgentRole.ARCHITECTURE_AI)
    }

    override fun areBothModelsDisabled(): Boolean =
        _agentStatuses.value.values.all {
            !it.modelInstalled && it.lifecycleState != AiModelLifecycleState.READY
        }
}
