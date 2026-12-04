package com.example.core.modules

import com.example.bootstrap.ApplicationCoreController
import com.example.core.common.AppError
import com.example.core.common.AppResult
import com.example.core.common.ErrorManager
import com.example.core.common.ErrorSeverity
import com.example.core.contracts.ModuleContract
import com.example.core.events.CoreEvent
import com.example.core.events.EventDispatcher
import com.example.core.lifecycle.ComponentState
import com.example.core.lifecycle.LifecycleManager
import com.example.core.services.ServiceEngine
import com.example.core.services.ZaikoPermission
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.concurrent.ConcurrentHashMap

/**
 * Explicit feature module lifecycle (Blueprint Section 3.6):
 * REGISTERED -> DEPENDENCY_CHECK -> INITIALIZING -> READY -> ACTIVE -> SUSPENDED / STOPPED / FAILED
 */
enum class ModuleLifecycleState {
    REGISTERED,
    DEPENDENCY_CHECK,
    INITIALIZING,
    READY,
    ACTIVE,
    SUSPENDED,
    STOPPED,
    FAILED
}

/**
 * Descriptive metadata for a registered Zaiko feature module (Blueprint Section 3.4).
 * Descriptive only — never bypasses PermissionService authorization.
 */
data class ModuleManifest(
    val moduleId: String,
    val moduleName: String,
    val moduleVersion: String,
    val apiVersion: String,
    val dependencies: Set<String>,
    val capabilities: Set<String>,
    val requiredPermissions: Set<ZaikoPermission>,
    val lifecycleState: ModuleLifecycleState = ModuleLifecycleState.REGISTERED
)

/**
 * Contract implemented by every independent feature module in Zaiko's Modular Monolith.
 */
interface ZaikoFeatureModule : ModuleContract {
    val moduleName: String
    val moduleVersion: String
    val apiVersion: String
    val capabilities: Set<String>
    val requiredPermissions: Set<ZaikoPermission>

    suspend fun initialize(): AppResult<Unit>
    suspend fun activate(): AppResult<Unit> = AppResult.Success(Unit)
    suspend fun suspendModule(): AppResult<Unit> = AppResult.Success(Unit)
    suspend fun stop(): AppResult<Unit> = AppResult.Success(Unit)

    fun toManifest(state: ModuleLifecycleState): ModuleManifest = ModuleManifest(
        moduleId = moduleId,
        moduleName = moduleName,
        moduleVersion = moduleVersion,
        apiVersion = apiVersion,
        dependencies = declaredDependencies,
        capabilities = capabilities,
        requiredPermissions = requiredPermissions,
        lifecycleState = state
    )
}

data class ModuleBootstrapSummary(
    val allSucceeded: Boolean,
    val activatedModuleIds: List<String>,
    val failedModuleIds: Map<String, String>
)

/**
 * Centralized Phase 3 Module Registry & Lifecycle Manager (Blueprint Sections 3.4 & 3.6).
 * Enforces core readiness gating, dependency verification, isolated initialization, suspension, and teardown.
 */
class ModuleRegistry(
    private val serviceEngine: ServiceEngine,
    private val lifecycleManager: LifecycleManager,
    private val errorManager: ErrorManager,
    private val eventDispatcher: EventDispatcher,
    private val coreReadinessCheck: (String) -> AppResult<Unit>
) {
    private val modules = ConcurrentHashMap<String, ZaikoFeatureModule>()
    private val states = ConcurrentHashMap<String, ModuleLifecycleState>()

    private val _manifests = MutableStateFlow<List<ModuleManifest>>(emptyList())
    val manifests: StateFlow<List<ModuleManifest>> = _manifests.asStateFlow()

    fun register(module: ZaikoFeatureModule): AppResult<ModuleManifest> {
        if (modules.containsKey(module.moduleId)) {
            return AppResult.Failure(
                AppError(
                    code = "MODULE_ALREADY_REGISTERED",
                    component = "ModuleRegistry",
                    technicalMessage = "Module '${module.moduleId}' is already registered",
                    severity = ErrorSeverity.WARNING
                )
            )
        }
        modules[module.moduleId] = module
        states[module.moduleId] = ModuleLifecycleState.REGISTERED
        lifecycleManager.transition("module.${module.moduleId}", ComponentState.UNINITIALIZED, "REGISTERED")
        publishManifests()
        return AppResult.Success(module.toManifest(ModuleLifecycleState.REGISTERED))
    }

    fun registeredContracts(): List<ModuleContract> =
        modules.values.sortedBy { it.moduleId }

    fun stateOf(moduleId: String): ModuleLifecycleState? = states[moduleId]

    fun isActive(moduleId: String): Boolean = states[moduleId] == ModuleLifecycleState.ACTIVE

    fun manifestOf(moduleId: String): ModuleManifest? {
        val mod = modules[moduleId] ?: return null
        return mod.toManifest(states[moduleId] ?: ModuleLifecycleState.REGISTERED)
    }

    /**
     * Initializes and activates a single module after verifying core readiness and declared dependencies.
     */
    suspend fun initializeAndActivate(moduleId: String): AppResult<ModuleManifest> {
        val module = modules[moduleId] ?: return AppResult.Failure(
            AppError("MODULE_NOT_FOUND", "ModuleRegistry", "Module '$moduleId' is not registered")
        )

        // 1. Core readiness gate
        val coreReady = coreReadinessCheck(moduleId)
        if (coreReady is AppResult.Failure) {
            return coreReady
        }

        // 2. Dependency check
        transition(moduleId, ModuleLifecycleState.DEPENDENCY_CHECK, "CHECKING_DEPENDENCIES")
        val missingDeps = module.declaredDependencies.filter { dep ->
            if (dep.startsWith("core.service.")) {
                !serviceEngine.isRegistered(dep)
            } else {
                val depState = states[dep]
                depState != ModuleLifecycleState.READY && depState != ModuleLifecycleState.ACTIVE
            }
        }
        if (missingDeps.isNotEmpty()) {
            val code = "MODULE_MISSING_DEPENDENCY"
            val msg = "Module '$moduleId' missing ready dependencies: ${missingDeps.joinToString()}"
            failModule(moduleId, code, msg)
            return AppResult.Failure(AppError(code, "ModuleRegistry", msg, ErrorSeverity.ERROR))
        }

        // 3. Initialize
        transition(moduleId, ModuleLifecycleState.INITIALIZING, "INITIALIZING")
        val initOutcome = runCatching { module.initialize() }.getOrElse { ex ->
            AppResult.Failure(
                AppError("MODULE_INIT_EXCEPTION", moduleId, ex.message ?: "Module initialization threw exception")
            )
        }
        if (initOutcome is AppResult.Failure) {
            failModule(moduleId, initOutcome.error.code, initOutcome.error.technicalMessage)
            return initOutcome
        }
        transition(moduleId, ModuleLifecycleState.READY, "READY")

        // 4. Activate
        val activateOutcome = runCatching { module.activate() }.getOrElse { ex ->
            AppResult.Failure(
                AppError("MODULE_ACTIVATE_EXCEPTION", moduleId, ex.message ?: "Module activation threw exception")
            )
        }
        if (activateOutcome is AppResult.Failure) {
            failModule(moduleId, activateOutcome.error.code, activateOutcome.error.technicalMessage)
            return activateOutcome
        }
        transition(moduleId, ModuleLifecycleState.ACTIVE, "ACTIVE")
        return AppResult.Success(module.toManifest(ModuleLifecycleState.ACTIVE))
    }

    suspend fun initializeAll(): ModuleBootstrapSummary {
        val activated = mutableListOf<String>()
        val failed = linkedMapOf<String, String>()
        val order = computeModuleOrder()
        for (id in order) {
            when (val res = initializeAndActivate(id)) {
                is AppResult.Success -> activated.add(id)
                is AppResult.Failure -> failed[id] = res.error.code
            }
        }
        return ModuleBootstrapSummary(
            allSucceeded = failed.isEmpty(),
            activatedModuleIds = activated,
            failedModuleIds = failed
        )
    }

    suspend fun suspendModule(moduleId: String, reasonCode: String = "SUSPENDED"): AppResult<Unit> {
        val module = modules[moduleId] ?: return AppResult.Failure(
            AppError("MODULE_NOT_FOUND", "ModuleRegistry", "Module '$moduleId' is not registered")
        )
        val res = runCatching { module.suspendModule() }.getOrElse { ex ->
            AppResult.Failure(AppError("MODULE_SUSPEND_FAILED", moduleId, ex.message ?: "Suspend failed"))
        }
        if (res is AppResult.Success) {
            transition(moduleId, ModuleLifecycleState.SUSPENDED, reasonCode)
        }
        return res
    }

    suspend fun stopModule(moduleId: String, reasonCode: String = "STOPPED"): AppResult<Unit> {
        val module = modules[moduleId] ?: return AppResult.Failure(
            AppError("MODULE_NOT_FOUND", "ModuleRegistry", "Module '$moduleId' is not registered")
        )
        val res = runCatching { module.stop() }.getOrElse { ex ->
            AppResult.Failure(AppError("MODULE_STOP_FAILED", moduleId, ex.message ?: "Stop failed"))
        }
        transition(moduleId, ModuleLifecycleState.STOPPED, reasonCode)
        return res
    }

    private fun failModule(moduleId: String, code: String, message: String) {
        transition(moduleId, ModuleLifecycleState.FAILED, code)
        errorManager.report(
            code = code,
            component = "module.$moduleId",
            technicalMessage = message,
            severity = ErrorSeverity.ERROR
        )
    }

    private fun transition(moduleId: String, next: ModuleLifecycleState, detailCode: String) {
        val prev = states[moduleId] ?: ModuleLifecycleState.REGISTERED
        states[moduleId] = next
        val coreState = when (next) {
            ModuleLifecycleState.REGISTERED -> ComponentState.UNINITIALIZED
            ModuleLifecycleState.DEPENDENCY_CHECK, ModuleLifecycleState.INITIALIZING -> ComponentState.INITIALIZING
            ModuleLifecycleState.READY, ModuleLifecycleState.ACTIVE -> ComponentState.READY
            ModuleLifecycleState.SUSPENDED -> ComponentState.DEGRADED
            ModuleLifecycleState.STOPPED -> ComponentState.STOPPED
            ModuleLifecycleState.FAILED -> ComponentState.FAILED
        }
        lifecycleManager.transition("module.$moduleId", coreState, detailCode)
        publishManifests()
        if (prev != next) {
            eventDispatcher.publish(
                CoreEvent.ModuleLifecycleChanged(
                    moduleId = moduleId,
                    previousState = prev.name,
                    newState = next.name,
                    detailCode = detailCode
                )
            )
        }
    }

    private fun publishManifests() {
        _manifests.value = modules.values
            .sortedBy { it.moduleId }
            .map { it.toManifest(states[it.moduleId] ?: ModuleLifecycleState.REGISTERED) }
    }

    private fun computeModuleOrder(): List<String> {
        val ids = modules.keys.sorted()
        val visited = mutableSetOf<String>()
        val visiting = mutableSetOf<String>()
        val ordered = mutableListOf<String>()
        fun dfs(id: String) {
            if (id in visited || id in visiting) return
            visiting.add(id)
            modules[id]?.declaredDependencies
                ?.filter { !it.startsWith("core.service.") && modules.containsKey(it) }
                ?.sorted()
                ?.forEach { dfs(it) }
            visiting.remove(id)
            visited.add(id)
            ordered.add(id)
        }
        ids.forEach { dfs(it) }
        return ordered
    }
}
