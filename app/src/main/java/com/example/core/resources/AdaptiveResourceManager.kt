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
    val reasonCodes: List<String>,
    val architectureAiPermitted: Boolean = aiInferencePermittedNow,
    val operationalAiPermitted: Boolean = operatingProfile == OperatingProfile.PROFILE_A_FULL_AI && aiInferencePermittedNow,
    val delayNonEssentialBackups: Boolean = suspendNonCriticalMaintenance,
    val limitTemporaryFiles: Boolean = false,
    val reduceBackgroundConcurrency: Boolean = pressure == ResourcePressure.CONSTRAINED || pressure == ResourcePressure.CRITICAL,
    val activeMemoryTrimLevel: Int = 0
)

/**
 * Controlled interface for the Phase 2 Resource Management Engine.
 */
interface ResourceEngine {
    val latestCapabilities: StateFlow<DeviceCapabilities?>
    val currentBudget: StateFlow<ResourceBudget?>
    fun refresh(): Pair<DeviceCapabilities, ResourceBudget>
    fun evaluate(capabilities: DeviceCapabilities): ResourceBudget
    fun onMemoryTrim(trimLevel: Int): ResourceBudget?
    fun recordActiveWorkloadCount(activeJobs: Int)
}

/**
 * Rule-based Adaptive Resource Manager evaluating live device telemetry and Android lifecycle
 * callbacks (without tight hardware polling loops) to compute safe memory, concurrency, storage,
 * backup, and dual-AI eligibility budgets.
 */
class AdaptiveResourceManager(
    private val deviceEngine: DeviceIntelligenceEngine,
    private val capabilityRegistry: CapabilityRegistry,
    private val eventDispatcher: EventDispatcher
) : ResourceEngine {
    private val _latestCapabilities = MutableStateFlow<DeviceCapabilities?>(null)
    override val latestCapabilities: StateFlow<DeviceCapabilities?> = _latestCapabilities.asStateFlow()

    private val _currentBudget = MutableStateFlow<ResourceBudget?>(null)
    override val currentBudget: StateFlow<ResourceBudget?> = _currentBudget.asStateFlow()

    @Volatile
    private var activeWorkloadCount: Int = 0

    @Volatile
    private var lastMemoryTrimLevel: Int = 0

    override fun refresh(): Pair<DeviceCapabilities, ResourceBudget> {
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

    override fun recordActiveWorkloadCount(activeJobs: Int) {
        activeWorkloadCount = activeJobs.coerceAtLeast(0)
        val caps = _latestCapabilities.value ?: return
        val updated = evaluate(caps)
        _currentBudget.value = updated
        syncCapabilities(caps, updated)
    }

    /**
     * Reacts to Android ComponentCallbacks2.onTrimMemory signals by tightening cache limits,
     * suspending optional AI inference, and deferring non-critical background work.
     */
    override fun onMemoryTrim(trimLevel: Int): ResourceBudget? {
        lastMemoryTrimLevel = trimLevel
        eventDispatcher.publish(CoreEvent.MemoryPressureSignal(trimLevel))

        val current = _currentBudget.value ?: return null
        val severeTrim = trimLevel >= TRIM_MEMORY_RUNNING_CRITICAL_LEVEL
        val moderateTrim = trimLevel >= TRIM_MEMORY_RUNNING_LOW_LEVEL
        if (!moderateTrim) return current

        val nextPressure = if (severeTrim) ResourcePressure.CRITICAL else maxOf(current.pressure, ResourcePressure.CONSTRAINED)
        val nextCacheMb = if (severeTrim) 8 else minOf(current.inMemoryCacheLimitMb, 16)
        val nextJobs = if (severeTrim) 1 else minOf(current.maxConcurrentBackgroundJobs, 1)
        val nextReasons = (current.reasonCodes.filterNot { it == "OPTIMAL_CONDITIONS" } + "MEMORY_TRIM_LEVEL_$trimLevel").distinct()

        val tightened = current.copy(
            operatingProfile = if (severeTrim) OperatingProfile.PROFILE_C_RULES_ONLY else current.operatingProfile,
            pressure = nextPressure,
            maxConcurrentBackgroundJobs = nextJobs,
            inMemoryCacheLimitMb = nextCacheMb,
            aiInferencePermittedNow = false,
            architectureAiPermitted = false,
            operationalAiPermitted = false,
            aiPreferredBackend = "NONE_RULES_ONLY",
            suspendNonCriticalMaintenance = true,
            delayNonEssentialBackups = true,
            reduceBackgroundConcurrency = true,
            activeMemoryTrimLevel = trimLevel,
            reasonCodes = nextReasons
        )
        _currentBudget.value = tightened
        _latestCapabilities.value?.let { syncCapabilities(it, tightened) }
        return tightened
    }

    /**
     * Pure deterministic evaluation function — directly unit-testable across simulated hardware tiers.
     */
    override fun evaluate(capabilities: DeviceCapabilities): ResourceBudget {
        val reasons = mutableListOf<String>()

        val lowBattery = capabilities.batteryLevelPercent in 0..LOW_BATTERY_THRESHOLD_PERCENT && !capabilities.isCharging
        val criticalBattery = capabilities.batteryLevelPercent in 0..CRITICAL_BATTERY_THRESHOLD_PERCENT && !capabilities.isCharging
        val thermalConstrained = capabilities.thermalLevel == ThermalLevel.SEVERE || capabilities.thermalLevel == ThermalLevel.CRITICAL
        val lowStorage = capabilities.availableStorageMb in 1..LOW_STORAGE_THRESHOLD_MB
        val lowAvailableRam = capabilities.availableRamMb in 1 until MIN_AVAILABLE_RAM_FOR_AI_MB
        val highCpuWorkload = activeWorkloadCount >= capabilities.cpuCoreCount.coerceAtLeast(2)

        if (lowBattery) reasons.add("LOW_BATTERY")
        if (thermalConstrained) reasons.add("THERMAL_THROTTLING")
        if (lowStorage) reasons.add("LOW_STORAGE")
        if (capabilities.isLowRamDevice) reasons.add("ANDROID_LOW_RAM_FLAG")
        if (lowAvailableRam) reasons.add("LOW_AVAILABLE_RAM")
        if (highCpuWorkload) reasons.add("HIGH_CONCURRENT_WORKLOAD")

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
            thermalConstrained || lowBattery || lowStorage || lowAvailableRam || highCpuWorkload ->
                ResourcePressure.CONSTRAINED
            effectiveProfile == OperatingProfile.PROFILE_B_RESTRICTED_AI ->
                ResourcePressure.MODERATE
            else -> ResourcePressure.NORMAL
        }

        val baseJobs = when (pressure) {
            ResourcePressure.CRITICAL -> 1
            ResourcePressure.CONSTRAINED -> 1
            ResourcePressure.MODERATE -> 2
            ResourcePressure.NORMAL -> (capabilities.cpuCoreCount / 2).coerceIn(2, 4)
        }
        val maxJobs = if (highCpuWorkload) 1 else baseJobs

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

        val architectureAiPermitted = effectiveProfile != OperatingProfile.PROFILE_C_RULES_ONLY &&
            !lowBattery &&
            !thermalConstrained &&
            !lowStorage &&
            capabilities.availableRamMb >= MIN_AVAILABLE_RAM_FOR_AI_MB

        // Operational AI (Qwen3.5-2B ~1.97 GB) requires Profile A headroom plus adequate storage
        val operationalAiPermitted = architectureAiPermitted &&
            effectiveProfile == OperatingProfile.PROFILE_A_FULL_AI &&
            capabilities.availableRamMb >= FULL_AI_MIN_AVAILABLE_RAM_MB &&
            (capabilities.availableStorageMb == 0L || capabilities.availableStorageMb >= MIN_STORAGE_FOR_OPERATIONAL_AI_MB)

        val aiPermitted = architectureAiPermitted

        val preferredBackend = when {
            !aiPermitted -> "NONE_RULES_ONLY"
            capabilities.gpuAccelerationCapable -> "GPU_WITH_CPU_FALLBACK"
            else -> "CPU_ONLY"
        }

        val suspendMaintenance = lowBattery || thermalConstrained || lowStorage
        val delayBackups = criticalBattery || thermalConstrained || lowStorage

        return ResourceBudget(
            operatingProfile = effectiveProfile,
            pressure = pressure,
            maxConcurrentBackgroundJobs = maxJobs,
            inMemoryCacheLimitMb = cacheLimitMb,
            maxDbParallelQueries = dbParallel,
            aiInferencePermittedNow = aiPermitted,
            aiPreferredBackend = preferredBackend,
            suspendNonCriticalMaintenance = suspendMaintenance,
            reasonCodes = reasons.ifEmpty { listOf("OPTIMAL_CONDITIONS") },
            architectureAiPermitted = architectureAiPermitted,
            operationalAiPermitted = operationalAiPermitted,
            delayNonEssentialBackups = delayBackups,
            limitTemporaryFiles = lowStorage,
            reduceBackgroundConcurrency = pressure == ResourcePressure.CONSTRAINED ||
                pressure == ResourcePressure.CRITICAL ||
                highCpuWorkload,
            activeMemoryTrimLevel = lastMemoryTrimLevel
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
        /** 6 GB candidate threshold for Profile A Full AI */
        const val FULL_AI_CANDIDATE_RAM_MB = 6144L
        const val MEDIUM_RAM_THRESHOLD_MB = 4096L
        /** Runtime headroom for lightweight Architecture AI (Qwen3.5-0.8B) and Operational AI (Qwen3.5-2B) */
        const val FULL_AI_MIN_AVAILABLE_RAM_MB = 2200L
        const val MIN_AVAILABLE_RAM_FOR_AI_MB = 1800L
        const val MIN_STORAGE_FOR_OPERATIONAL_AI_MB = 2500L
        const val LOW_BATTERY_THRESHOLD_PERCENT = 20
        const val CRITICAL_BATTERY_THRESHOLD_PERCENT = 10
        const val LOW_STORAGE_THRESHOLD_MB = 512L

        /** Android ComponentCallbacks2 trim level constants kept framework-free for pure JVM tests */
        const val TRIM_MEMORY_RUNNING_LOW_LEVEL = 10
        const val TRIM_MEMORY_RUNNING_CRITICAL_LEVEL = 15
    }
}
