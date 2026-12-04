package com.example

import com.example.architecture.DependencyRegistry
import com.example.core.ai.inference.StructuredRecommendation
import com.example.core.ai.inference.StructuredRecommendationParser
import com.example.core.common.AppResult
import com.example.core.common.CapabilityRegistry
import com.example.core.common.SystemCapability
import com.example.core.configuration.ConfigurationManager
import com.example.core.configuration.InMemoryConfigPersistence
import com.example.core.database.MigrationRegistry
import com.example.core.device.DeviceCapabilities
import com.example.core.device.DeviceIntelligenceEngine
import com.example.core.device.NetworkState
import com.example.core.device.ThermalLevel
import com.example.core.events.EventDispatcher
import com.example.core.policy.PolicyEngine
import com.example.core.policy.PolicyVerdict
import com.example.core.resources.AdaptiveResourceManager
import com.example.core.resources.OperatingProfile
import com.example.core.resources.ResourcePressure
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class FoundationCoreUnitTest {

    private fun fakeCapabilities(
        totalRamMb: Long = 8192L,
        availableRamMb: Long = 4096L,
        isLowRam: Boolean = false,
        batteryPercent: Int = 80,
        isCharging: Boolean = false,
        thermal: ThermalLevel = ThermalLevel.NONE,
        gpuCapable: Boolean = true,
        availableStorageMb: Long = 8000L
    ) = DeviceCapabilities(
        apiLevel = 35,
        androidRelease = "15",
        deviceModel = "TestDevice",
        supportedAbis = listOf("arm64-v8a"),
        cpuCoreCount = 8,
        totalRamMb = totalRamMb,
        availableRamMb = availableRamMb,
        isLowRamDevice = isLowRam,
        availableStorageMb = availableStorageMb,
        totalStorageMb = 64000L,
        glesVersionHex = if (gpuCapable) "0x30002" else "0x20000",
        gpuAccelerationCapable = gpuCapable,
        batteryLevelPercent = batteryPercent,
        isCharging = isCharging,
        thermalLevel = thermal,
        networkState = NetworkState.OFFLINE,
        sampledAtMs = 1_000L
    )

    @Test
    fun `adaptive resource manager classifies Profile A B C and low-memory safety correctly`() {
        val registry = CapabilityRegistry()
        val dispatcher = EventDispatcher()
        var currentCaps = fakeCapabilities(totalRamMb = 8192L, availableRamMb = 4096L)
        val manager = AdaptiveResourceManager(
            deviceEngine = object : DeviceIntelligenceEngine {
                override fun captureSnapshot(): DeviceCapabilities = currentCaps
            },
            capabilityRegistry = registry,
            eventDispatcher = dispatcher
        )

        // Profile A: >= 6 GB RAM + plenty available RAM + healthy battery/thermal
        val (_, highBudget) = manager.refresh()
        assertEquals(OperatingProfile.PROFILE_A_FULL_AI, highBudget.operatingProfile)
        assertTrue(highBudget.aiInferencePermittedNow)
        assertEquals("GPU_WITH_CPU_FALLBACK", highBudget.aiPreferredBackend)
        assertTrue(registry.isSupported(SystemCapability.ON_DEMAND_LOCAL_AI_ELIGIBLE))

        // Profile B: Medium RAM (4.5 GB)
        currentCaps = fakeCapabilities(totalRamMb = 4608L, availableRamMb = 2100L, gpuCapable = false)
        val (_, medBudget) = manager.refresh()
        assertEquals(OperatingProfile.PROFILE_B_RESTRICTED_AI, medBudget.operatingProfile)
        assertEquals("CPU_ONLY", medBudget.aiPreferredBackend)

        // Profile C: Low RAM (2 GB)
        currentCaps = fakeCapabilities(totalRamMb = 2048L, availableRamMb = 700L, isLowRam = true)
        val (_, lowBudget) = manager.refresh()
        assertEquals(OperatingProfile.PROFILE_C_RULES_ONLY, lowBudget.operatingProfile)
        assertEquals(ResourcePressure.CRITICAL, lowBudget.pressure)
        assertFalse(lowBudget.aiInferencePermittedNow)
        assertEquals(8, lowBudget.inMemoryCacheLimitMb)

        // Profile C forced under severe thermal throttling even on 8 GB device
        currentCaps = fakeCapabilities(totalRamMb = 8192L, availableRamMb = 4500L, thermal = ThermalLevel.SEVERE)
        val (_, thermalBudget) = manager.refresh()
        assertEquals(OperatingProfile.PROFILE_C_RULES_ONLY, thermalBudget.operatingProfile)
        assertFalse(thermalBudget.aiInferencePermittedNow)
        assertTrue(thermalBudget.suspendNonCriticalMaintenance)
    }

    @Test
    fun `configuration manager enforces min max bounds versioning and rollback`() = runTest {
        val manager = ConfigurationManager(
            store = InMemoryConfigPersistence(),
            eventDispatcher = EventDispatcher(),
            currentApiLevel = { 36 }
        )

        assertEquals(32, manager.getInt(ConfigurationManager.KEY_PERF_CACHE_BUDGET_MB))

        // Out of bounds rejected
        val tooLow = manager.update(ConfigurationManager.KEY_PERF_CACHE_BUDGET_MB, "2")
        assertTrue(tooLow is AppResult.Failure)
        assertEquals("CONFIG_BELOW_MIN", (tooLow as AppResult.Failure).error.code)

        val tooHigh = manager.update(ConfigurationManager.KEY_PERF_CACHE_BUDGET_MB, "512")
        assertTrue(tooHigh is AppResult.Failure)
        assertEquals("CONFIG_ABOVE_MAX", (tooHigh as AppResult.Failure).error.code)

        // Valid update increments version and saves rollback history
        val updated = manager.update(ConfigurationManager.KEY_PERF_CACHE_BUDGET_MB, "48")
        assertTrue(updated is AppResult.Success)
        assertEquals(48, manager.getInt(ConfigurationManager.KEY_PERF_CACHE_BUDGET_MB))
        assertEquals(2, (updated as AppResult.Success).value.version)

        // Rollback restores previous value (32)
        val rolledBack = manager.rollback(ConfigurationManager.KEY_PERF_CACHE_BUDGET_MB)
        assertTrue(rolledBack is AppResult.Success)
        assertEquals(32, manager.getInt(ConfigurationManager.KEY_PERF_CACHE_BUDGET_MB))
    }

    @Test
    fun `policy engine allows bounded config change and blocks protected domains`() {
        val configManager = ConfigurationManager(
            store = InMemoryConfigPersistence(),
            eventDispatcher = EventDispatcher(),
            currentApiLevel = { 36 }
        )
        val policyEngine = PolicyEngine(configManager)

        val safeRec = StructuredRecommendation(
            id = "rec_safe",
            analysisType = "performance",
            severity = "info",
            component = "resource_cache",
            issue = "cache_tuning",
            evidence = emptyMap(),
            action = "adjust_cache_budget",
            targetSettingKey = ConfigurationManager.KEY_PERF_CACHE_BUDGET_MB,
            proposedValue = "24",
            automaticExecution = false,
            requiresApproval = true,
            rawJson = "{}"
        )
        val safeEval = policyEngine.evaluate(safeRec)
        assertEquals(PolicyVerdict.PERMITTED_WITH_APPROVAL, safeEval.verdict)
        assertTrue(safeEval.canExecuteConfigChange)

        val protectedStockRec = safeRec.copy(
            id = "rec_stock_attack",
            component = "stock_quantity_ledger",
            action = "modify_stock_quantity"
        )
        val stockEval = policyEngine.evaluate(protectedStockRec)
        assertEquals(PolicyVerdict.BLOCKED_PROTECTED_DOMAIN, stockEval.verdict)
        assertFalse(stockEval.canExecuteConfigChange)

        val immutableSecurityRec = safeRec.copy(
            id = "rec_sec_immutable",
            targetSettingKey = ConfigurationManager.KEY_SECURITY_AUDIT_REDACTION,
            proposedValue = "false"
        )
        val secEval = policyEngine.evaluate(immutableSecurityRec)
        assertEquals(PolicyVerdict.BLOCKED_IMMUTABLE_SETTING, secEval.verdict)
        assertFalse(secEval.canExecuteConfigChange)
    }

    @Test
    fun `migration registry prohibits destructive fallback and dependency rules block UI to DB`() {
        val registry = MigrationRegistry()
        assertFalse(registry.allowDestructiveFallback)
        assertTrue(registry.validateContinuity(1).isValid)
        assertFalse(registry.validateContinuity(2).isValid) // Missing explicit 1->2 migration

        assertFalse(DependencyRegistry.isEdgePermitted("UI", "DATABASE"))
        assertFalse(DependencyRegistry.isEdgePermitted("AI_SUPERVISOR", "CRITICAL_DATA_WRITE"))
        assertTrue(DependencyRegistry.isEdgePermitted("UI", "VIEWMODEL"))
        assertTrue(DependencyRegistry.isEdgePermitted("USECASE", "REPOSITORY"))
    }
}
