package com.example.core.resources

import com.example.core.common.CapabilityRegistry
import com.example.core.common.SystemCapability
import com.example.core.device.DeviceCapabilities
import com.example.core.device.DeviceIntelligenceEngine
import com.example.core.device.NetworkState
import com.example.core.device.ThermalLevel
import com.example.core.events.CoreEvent
import com.example.core.events.EventDispatcher
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Three adaptive operating profiles defined by the Zaiko blueprint.
 * All stock operations remain fully functional even under PROFILE_C_RULES_ONLY.
 */
enum class OperatingProfile(val code: String) {
    PROFILE_A_FULL_AI("PROFILE_A_FULL_AI"),
    PROFILE_B_RESTRICTED_AI("PROFILE_B_RESTRICTED_AI"),
    PROFILE_C_RULES_ONLY("PROFILE_C_RULES_ONLY")
}

enum class ResourcePressure {
    NORMAL,
    MODERATE,
    CONSTRAINED,
    CRITICAL
}

data class ResourceBudget(
    val operatingProfile: OperatingProfile,
    val pressure: ResourcePressure,
    val maxConcurrentBackgroundJobs: Int,
    val inMemoryCacheLimitMb: Int,
    val maxDbParallelQueries: Int,
    val aiInferencePermittedNow: Boolean,
    val aiPreferredBackend: String,
    val suspendNonCriticalMaintenance: Boolean,
    val reasonCodes: List<String>
)

/**
 * Rule-based Adaptive Resource Manager evaluating live device telemetry to compute
 * safe memory, concurrency, cache, and on-device AI eligibility budgets.
 */
class AdaptiveResourceManager(
    private val deviceEngine: DeviceIntelligenceEngine,
    private val capabilityRegistry: CapabilityRegistry,
    private val eventDispatcher: EventDispatcher
) {
    private val _latestCapabilities = MutableStateFlow<DeviceCapabilities?>(null)
    val latestCapabilities: StateFlow<DeviceCapabilities?> = _latestCapabilities.asStateFlow()

    private val _currentBudget = MutableStateFlow<ResourceBudget?>(null)
    val currentBudget: StateFlow<ResourceBudget?> = _currentBudget.asStateFlow()

    fun refresh(): Pair<DeviceCapabilities, ResourceBudget> {
        val snapshot = deviceEngine.captureSnapshot()
        val budget = evaluate(snapshot)
        _latestCapabilities.value = snapshot
        _currentBudget.value = budget
        syncCapabilities(snapshot, budget)
        eventDispatcher.publish(
            CoreEvent.DeviceProfileEvaluated(
                operatingProfileCode = budget.operatingProfile.code,
                availableRamMb = snapshot.availableRamMb,
                batteryPercent = snapshot.batteryLevelPercent
            )
        )
        return snapshot to budget
    }

    /**
     * Pure deterministic evaluation function — directly unit-testable across simulated hardware tiers.
     */
    fun evaluate(capabilities: DeviceCapabilities): ResourceBudget {
        val reasons = mutableListOf<String>()

        val lowBattery = capabilities.batteryLevelPercent in 0..LOW_BATTERY_THRESHOLD_PERCENT && !capabilities.isCharging
        val criticalBattery = capabilities.batteryLevelPercent in 0..CRITICAL_BATTERY_THRESHOLD_PERCENT && !capabilities.isCharging
        val thermalConstrained = capabilities.thermalLevel == ThermalLevel.SEVERE || capabilities.thermalLevel == ThermalLevel.CRITICAL
        val lowStorage = capabilities.availableStorageMb in 1..LOW_STORAGE_THRESHOLD_MB
        val lowAvailableRam = capabilities.availableRamMb in 1 until MIN_AVAILABLE_RAM_FOR_AI_MB

        if (lowBattery) reasons.add("LOW_BATTERY")
        if (thermalConstrained) reasons.add("THERMAL_THROTTLING")
        if (lowStorage) reasons.add("LOW_STORAGE")
        if (capabilities.isLowRamDevice) reasons.add("ANDROID_LOW_RAM_FLAG")
        if (lowAvailableRam) reasons.add("LOW_AVAILABLE_RAM")

        val hardwareTierProfile = when {
            capabilities.isLowRamDevice || capabilities.totalRamMb < MEDIUM_RAM_THRESHOLD_MB -> {
                reasons.add("RAM_BELOW_4GB")
                OperatingProfile.PROFILE_C_RULES_ONLY
            }
            capabilities.totalRamMb >= FULL_AI_CANDIDATE_RAM_MB &&
                capabilities.availableRamMb >= FULL_AI_MIN_AVAILABLE_RAM_MB -> {
                OperatingProfile.PROFILE_A_FULL_AI
            }
            else -> {
                reasons.add("MEDIUM_MEMORY_TIER")
                OperatingProfile.PROFILE_B_RESTRICTED_AI
            }
        }

        val effectiveProfile = when {
            criticalBattery || thermalConstrained || lowAvailableRam -> OperatingProfile.PROFILE_C_RULES_ONLY
            lowBattery && hardwareTierProfile == OperatingProfile.PROFILE_A_FULL_AI -> OperatingProfile.PROFILE_B_RESTRICTED_AI
            else -> hardwareTierProfile
        }

        val pressure = when {
            criticalBattery || capabilities.thermalLevel == ThermalLevel.CRITICAL || capabilities.isLowRamDevice ->
                ResourcePressure.CRITICAL
            thermalConstrained || lowBattery || lowStorage || lowAvailableRam ->
                ResourcePressure.CONSTRAINED
            effectiveProfile == OperatingProfile.PROFILE_B_RESTRICTED_AI ->
                ResourcePressure.MODERATE
            else -> ResourcePressure.NORMAL
        }

        val maxJobs = when (pressure) {
            ResourcePressure.CRITICAL -> 1
            ResourcePressure.CONSTRAINED -> 1
            ResourcePressure.MODERATE -> 2
            ResourcePressure.NORMAL -> (capabilities.cpuCoreCount / 2).coerceIn(2, 4)
        }

        val cacheLimitMb = when (pressure) {
            ResourcePressure.CRITICAL -> 8
            ResourcePressure.CONSTRAINED -> 16
            ResourcePressure.MODERATE -> 32
            ResourcePressure.NORMAL -> if (capabilities.totalRamMb >= FULL_AI_CANDIDATE_RAM_MB) 64 else 32
        }

        val dbParallel = when (pressure) {
            ResourcePressure.CRITICAL, ResourcePressure.CONSTRAINED -> 1
            ResourcePressure.MODERATE -> 2
            ResourcePressure.NORMAL -> 3
        }

        val aiPermitted = effectiveProfile != OperatingProfile.PROFILE_C_RULES_ONLY &&
            !lowBattery &&
            !thermalConstrained &&
            !lowStorage &&
            capabilities.availableRamMb >= MIN_AVAILABLE_RAM_FOR_AI_MB

        val preferredBackend = when {
            !aiPermitted -> "NONE_RULES_ONLY"
            capabilities.gpuAccelerationCapable -> "GPU_WITH_CPU_FALLBACK"
            else -> "CPU_ONLY"
        }

        return ResourceBudget(
            operatingProfile = effectiveProfile,
            pressure = pressure,
            maxConcurrentBackgroundJobs = maxJobs,
            inMemoryCacheLimitMb = cacheLimitMb,
            maxDbParallelQueries = dbParallel,
            aiInferencePermittedNow = aiPermitted,
            aiPreferredBackend = preferredBackend,
            suspendNonCriticalMaintenance = lowBattery || thermalConstrained || lowStorage,
            reasonCodes = reasons.ifEmpty { listOf("OPTIMAL_CONDITIONS") }
        )
    }

    private fun syncCapabilities(capabilities: DeviceCapabilities, budget: ResourceBudget) {
        capabilityRegistry.updateAll(
            mapOf(
                SystemCapability.OFFLINE_SQLITE_STORAGE to true,
                SystemCapability.ANDROID_KEYSTORE_CRYPTO to true,
                SystemCapability.PORTABLE_ENCRYPTED_BACKUP to true,
                SystemCapability.GPU_COMPUTE_AVAILABLE to capabilities.gpuAccelerationCapable,
                SystemCapability.THERMAL_API_SUPPORTED to (capabilities.apiLevel >= 29),
                SystemCapability.ON_DEMAND_LOCAL_AI_ELIGIBLE to (budget.operatingProfile == OperatingProfile.PROFILE_A_FULL_AI && budget.aiInferencePermittedNow),
                SystemCapability.RESTRICTED_LOCAL_AI_ELIGIBLE to (budget.operatingProfile != OperatingProfile.PROFILE_C_RULES_ONLY && budget.aiInferencePermittedNow),
                SystemCapability.BACKGROUND_MAINTENANCE_ELIGIBLE to !budget.suspendNonCriticalMaintenance,
                SystemCapability.NETWORK_REACHABLE to (capabilities.networkState == NetworkState.WIFI ||
                    capabilities.networkState == NetworkState.CELLULAR ||
                    capabilities.networkState == NetworkState.OTHER_ONLINE)
            )
        )
    }

    companion object {
        /** Blueprint Section 6.3: 6 GB candidate threshold for Profile A Full AI */
        const val FULL_AI_CANDIDATE_RAM_MB = 6144L
        const val MEDIUM_RAM_THRESHOLD_MB = 4096L
        /** Qwen3-0.6B INT4 benchmarks show ~1.9 GB peak RAM; require safe runtime headroom */
        const val FULL_AI_MIN_AVAILABLE_RAM_MB = 2200L
        const val MIN_AVAILABLE_RAM_FOR_AI_MB = 1800L
        const val LOW_BATTERY_THRESHOLD_PERCENT = 20
        const val CRITICAL_BATTERY_THRESHOLD_PERCENT = 10
        const val LOW_STORAGE_THRESHOLD_MB = 512L
    }
}
