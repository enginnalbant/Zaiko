package com.example

import com.example.core.common.AppError
import com.example.core.common.AppResult
import com.example.core.common.ErrorManager
import com.example.core.common.ServiceRegistry
import com.example.core.events.EventDispatcher
import com.example.core.lifecycle.LifecycleManager
import com.example.core.modules.ModuleLifecycleState
import com.example.core.modules.ModuleRegistry
import com.example.core.modules.ZaikoFeatureModule
import com.example.core.services.BaseManagedCoreService
import com.example.core.services.ServiceDescriptor
import com.example.core.services.ServiceEngine
import com.example.core.services.ZaikoPermission
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Pure JVM tests for Phase 3 Module Infrastructure (ModuleRegistry, core readiness gate,
 * dependency checks, topological activation, suspension, teardown, and failure isolation).
 */
class Phase3ModuleInfrastructureUnitTest {

    private fun fakeModule(
        id: String,
        deps: Set<String> = emptySet(),
        failInit: Boolean = false,
        onInit: () -> Unit = {}
    ): ZaikoFeatureModule = object : ZaikoFeatureModule {
        override val moduleId: String = id
        override val moduleName: String = "Module $id"
        override val moduleVersion: String = "1.0.0"
        override val apiVersion: String = "1"
        override val contractVersion: String = "1.0.0"
        override val requiredCapabilities: Set<String> = emptySet()
        override val declaredDependencies: Set<String> = deps
        override val capabilities: Set<String> = setOf("$id.read")
        override val requiredPermissions: Set<ZaikoPermission> = setOf(ZaikoPermission.READ_INVENTORY_SUMMARY)

        override suspend fun initialize(): AppResult<Unit> {
            onInit()
            return if (failInit) AppResult.Failure(AppError("INIT_BOOM", id, "Simulated failure"))
            else AppResult.Success(Unit)
        }
    }

    @Test
    fun `module registry blocks startup before core ready and checks dependencies before activation`() = runTest {
        val serviceRegistry = ServiceRegistry()
        val lifecycleManager = LifecycleManager()
        val errorManager = ErrorManager()
        val dispatcher = EventDispatcher()
        val serviceEngine = ServiceEngine(serviceRegistry, lifecycleManager, errorManager, dispatcher)

        serviceEngine.register(
            object : BaseManagedCoreService(ServiceDescriptor(ServiceEngine.SERVICE_DATABASE, "DB")) {}
        )

        var coreIsReady = false
        val registry = ModuleRegistry(
            serviceEngine = serviceEngine,
            lifecycleManager = lifecycleManager,
            errorManager = errorManager,
            eventDispatcher = dispatcher,
            coreReadinessCheck = { req ->
                if (coreIsReady) AppResult.Success(Unit)
                else AppResult.Failure(AppError("CORE_INFRASTRUCTURE_NOT_READY", "Core", "Blocked $req"))
            }
        )

        val initOrder = mutableListOf<String>()
        val inv = fakeModule("inventory", deps = setOf(ServiceEngine.SERVICE_DATABASE)) { initOrder.add("inventory") }
        val dash = fakeModule("dashboard", deps = setOf("inventory")) { initOrder.add("dashboard") }
        val brokenDep = fakeModule("broken", deps = setOf("core.service.nonexistent"))

        assertTrue(registry.register(dash) is AppResult.Success)
        assertTrue(registry.register(inv) is AppResult.Success)
        assertTrue(registry.register(brokenDep) is AppResult.Success)

        // Duplicate module ID rejected
        assertTrue(registry.register(inv) is AppResult.Failure)

        // Core not ready -> activation blocked cleanly
        val blocked = registry.initializeAndActivate("inventory")
        assertTrue(blocked is AppResult.Failure)
        assertEquals("CORE_INFRASTRUCTURE_NOT_READY", (blocked as AppResult.Failure).error.code)
        assertEquals(ModuleLifecycleState.REGISTERED, registry.stateOf("inventory"))

        // Core ready -> topological init activates inventory before dashboard; broken module isolated as FAILED
        coreIsReady = true
        val summary = registry.initializeAll()
        assertFalse(summary.allSucceeded)
        assertEquals(listOf("inventory", "dashboard"), initOrder)
        assertEquals(ModuleLifecycleState.ACTIVE, registry.stateOf("inventory"))
        assertEquals(ModuleLifecycleState.ACTIVE, registry.stateOf("dashboard"))
        assertEquals(ModuleLifecycleState.FAILED, registry.stateOf("broken"))
        assertEquals("MODULE_MISSING_DEPENDENCY", summary.failedModuleIds["broken"])

        // Suspend and stop transitions
        assertTrue(registry.suspendModule("dashboard") is AppResult.Success)
        assertEquals(ModuleLifecycleState.SUSPENDED, registry.stateOf("dashboard"))
        assertTrue(registry.stopModule("dashboard") is AppResult.Success)
        assertEquals(ModuleLifecycleState.STOPPED, registry.stateOf("dashboard"))
    }
}
