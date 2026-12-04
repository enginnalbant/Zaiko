package com.example.bootstrap

import com.example.core.common.AppError
import com.example.core.common.AppResult
import com.example.core.common.ErrorManager
import com.example.core.common.ErrorSeverity
import com.example.core.configuration.ConfigProfile
import com.example.core.configuration.ConfigurationManager
import com.example.core.background.BackgroundTaskEngine
import com.example.core.diagnostics.DiagnosticsManager
import com.example.core.events.CoreEvent
import com.example.core.events.EventDispatcher
import com.example.core.lifecycle.ComponentState
import com.example.core.lifecycle.LifecycleManager
import com.example.core.resources.AdaptiveResourceManager
import com.example.core.resources.ResourceEngine
import com.example.core.ai.runtime.AiRuntimeManager
import com.example.core.services.ServiceEngine
import com.example.core.services.ServiceInitializationReport
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

enum class ApplicationLifecycleState {
    UNINITIALIZED,
    INITIALIZING,
    READY,
    DEGRADED,
    RECOVERING,
    SHUTTING_DOWN,
    STOPPED,
    FAILED
}

data class ApplicationReadinessSnapshot(
    val lifecycleState: ApplicationLifecycleState = ApplicationLifecycleState.UNINITIALIZED,
    val isInfrastructureReady: Boolean = false,
    val canStartDependentModules: Boolean = false,
    val criticalFailures: List<String> = emptyList(),
    val degradedComponents: List<String> = emptyList(),
    val startupDurationMs: Long = 0L,
    val initializedServiceCount: Int = 0,
    val activeConfigProfile: ConfigProfile = ConfigProfile.BALANCED,
    val updatedAtMs: Long = 0L
)

/**
 * Phase 2 Application Core Controller (Blueprint Section 2.2.A).
 * Pure lifecycle orchestrator: initializes shared engines and services in deterministic order,
 * exposes readiness gates for dependent modules, coordinates memory pressure response, recovery,
 * and graceful shutdown, and contains zero feature-specific business logic.
 */
class ApplicationCoreController(
    private val serviceEngine: ServiceEngine,
    private val resourceEngine: ResourceEngine,
    private val configurationManager: ConfigurationManager,
    private val backgroundTaskEngine: BackgroundTaskEngine,
    private val aiRuntimeManager: AiRuntimeManager,
    private val lifecycleManager: LifecycleManager,
    private val diagnosticsManager: DiagnosticsManager,
    private val errorManager: ErrorManager,
    private val eventDispatcher: EventDispatcher,
    private val bootstrapExecutor: suspend () -> BootstrapState,
    private val onCoreReady: (suspend () -> Unit)? = null
) {
    private val lifecycleMutex = Mutex()

    private val _readiness = MutableStateFlow(ApplicationReadinessSnapshot())
    val readiness: StateFlow<ApplicationReadinessSnapshot> = _readiness.asStateFlow()

    val currentState: ApplicationLifecycleState
        get() = _readiness.value.lifecycleState

    fun isInfrastructureReady(): Boolean = _readiness.value.isInfrastructureReady

    fun canStartDependentModules(): Boolean = _readiness.value.canStartDependentModules

    /**
     * Prevents dependent feature modules from starting before core infrastructure is ready.
     */
    fun requireReady(requesterId: String): AppResult<Unit> =
        if (canStartDependentModules()) {
            AppResult.Success(Unit)
        } else {
            AppResult.Failure(
                AppError(
                    code = "CORE_INFRASTRUCTURE_NOT_READY",
                    component = "ApplicationCoreController",
                    technicalMessage = "Module '$requesterId' blocked: core state is ${currentState.name}",
                    severity = ErrorSeverity.WARNING
                )
            )
        }

    suspend fun initialize(): ApplicationReadinessSnapshot = lifecycleMutex.withLock {
        val existing = _readiness.value
        if (existing.lifecycleState == ApplicationLifecycleState.READY ||
            existing.lifecycleState == ApplicationLifecycleState.DEGRADED
        ) {
            return existing
        }

        val startNs = System.nanoTime()
        transitionState(ApplicationLifecycleState.INITIALIZING, "CORE_STARTUP_BEGIN")

        val bootstrapState = runCatching { bootstrapExecutor() }.getOrElse { ex ->
            return handleCriticalFailure(
                code = "BOOTSTRAP_UNCAUGHT_EXCEPTION",
                detail = ex.message ?: "Bootstrap threw unexpected exception",
                startNs = startNs
            )
        }

        val failedCriticalSteps = bootstrapState.steps
            .filter { !it.succeeded && it.critical }
            .map { it.stepKey }

        if (failedCriticalSteps.isNotEmpty()) {
            return handleCriticalFailure(
                code = "CRITICAL_BOOTSTRAP_STEP_FAILED",
                detail = "Failed critical steps: ${failedCriticalSteps.joinToString()}",
                startNs = startNs,
                failedItems = failedCriticalSteps
            )
        }

        val serviceReport: ServiceInitializationReport = serviceEngine.initializeAll()
        val missingRequired = ServiceEngine.REQUIRED_CORE_SERVICES
            .filterNot { serviceEngine.isRegistered(it) }

        val criticalFailures = (serviceReport.failedCriticalServices + missingRequired).distinct()
        if (criticalFailures.isNotEmpty() || !serviceReport.allCriticalReady) {
            return handleCriticalFailure(
                code = "CRITICAL_SERVICE_INIT_FAILED",
                detail = "Critical services failed or missing: ${(criticalFailures + serviceReport.dependencyErrors).joinToString()}",
                startNs = startNs,
                failedItems = criticalFailures
            )
        }

        // Select hardware-appropriate starting configuration profile if still at default
        val capabilities = resourceEngine.latestCapabilities.value
        val budget = resourceEngine.currentBudget.value
        if (capabilities != null && budget != null) {
            val recommendedProfile = configurationManager.selectProfileForHardware(capabilities, budget)
            configurationManager.applyProfile(recommendedProfile, initiatedByUser = false)
            backgroundTaskEngine.evaluateResourceBudget(budget)
        }

        val nonCriticalFailedSteps = bootstrapState.steps
            .filter { !it.succeeded && !it.critical }
            .map { it.stepKey }
        val degraded = (serviceReport.failedOptionalServices + nonCriticalFailedSteps).distinct()

        val finalState = if (degraded.isEmpty()) {
            ApplicationLifecycleState.READY
        } else {
            ApplicationLifecycleState.DEGRADED
        }

        val totalMs = ((System.nanoTime() - startNs) / 1_000_000L).coerceAtLeast(1L)
        lifecycleManager.transition(
            "application_core_controller",
            if (finalState == ApplicationLifecycleState.READY) ComponentState.READY else ComponentState.DEGRADED,
            finalState.name
        )

        val snapshot = ApplicationReadinessSnapshot(
            lifecycleState = finalState,
            isInfrastructureReady = true,
            canStartDependentModules = true,
            criticalFailures = emptyList(),
            degradedComponents = degraded,
            startupDurationMs = totalMs,
            initializedServiceCount = serviceReport.initializedOrder.size,
            activeConfigProfile = configurationManager.activeProfile.value,
            updatedAtMs = System.currentTimeMillis()
        )
        publishStateTransition(finalState, if (degraded.isEmpty()) "CORE_READY" else "CORE_READY_DEGRADED")
        _readiness.value = snapshot
        onCoreReady?.invoke()
        snapshot
    }

    /**
     * Coordinates Android memory pressure callbacks across Resource Engine, AI Runtime, and Background Tasks.
     */
    fun onMemoryTrim(trimLevel: Int) {
        if (trimLevel < AdaptiveResourceManager.TRIM_MEMORY_RUNNING_LOW_LEVEL) return
        val updatedBudget = resourceEngine.onMemoryTrim(trimLevel)
        aiRuntimeManager.onMemoryPressure(trimLevel)
        backgroundTaskEngine.cancelAllOptionalTasks("MEMORY_TRIM_$trimLevel")
        if (updatedBudget != null) {
            backgroundTaskEngine.evaluateResourceBudget(updatedBudget)
        }
        diagnosticsManager.recordStructuredEvent(
            eventType = "memory_trim_handled",
            component = "application_core_controller",
            severity = if (trimLevel >= AdaptiveResourceManager.TRIM_MEMORY_RUNNING_CRITICAL_LEVEL) "warning" else "info",
            metadata = mapOf("trim_level" to trimLevel.toString())
        )
    }

    /**
     * Attempts controlled recovery from FAILED or DEGRADED states by re-initializing services and health checks.
     */
    suspend fun recover(): ApplicationReadinessSnapshot = lifecycleMutex.withLock {
        val startNs = System.nanoTime()
        transitionState(ApplicationLifecycleState.RECOVERING, "CORE_RECOVERY_REQUESTED")
        val serviceReport = serviceEngine.initializeAll()
        val missingRequired = ServiceEngine.REQUIRED_CORE_SERVICES.filterNot { serviceEngine.isRegistered(it) }
        val criticalFailures = (serviceReport.failedCriticalServices + missingRequired).distinct()

        if (criticalFailures.isNotEmpty() || !serviceReport.allCriticalReady) {
            return handleCriticalFailure(
                code = "CORE_RECOVERY_FAILED",
                detail = "Recovery failed for: ${criticalFailures.joinToString()}",
                startNs = startNs,
                failedItems = criticalFailures
            )
        }

        val degraded = serviceReport.failedOptionalServices
        val finalState = if (degraded.isEmpty()) ApplicationLifecycleState.READY else ApplicationLifecycleState.DEGRADED
        val elapsedMs = ((System.nanoTime() - startNs) / 1_000_000L).coerceAtLeast(1L)
        lifecycleManager.transition(
            "application_core_controller",
            if (finalState == ApplicationLifecycleState.READY) ComponentState.READY else ComponentState.DEGRADED,
            "RECOVERED"
        )
        publishStateTransition(finalState, "CORE_RECOVERED")
        val snapshot = ApplicationReadinessSnapshot(
            lifecycleState = finalState,
            isInfrastructureReady = true,
            canStartDependentModules = true,
            criticalFailures = emptyList(),
            degradedComponents = degraded,
            startupDurationMs = elapsedMs,
            initializedServiceCount = serviceReport.initializedOrder.size,
            activeConfigProfile = configurationManager.activeProfile.value,
            updatedAtMs = System.currentTimeMillis()
        )
        _readiness.value = snapshot
        snapshot
    }

    /**
     * Graceful teardown: unloads optional AI models, cancels optional tasks, stops services in reverse order.
     */
    suspend fun shutdown(reasonCode: String = "APPLICATION_SHUTDOWN"): ApplicationReadinessSnapshot = lifecycleMutex.withLock {
        transitionState(ApplicationLifecycleState.SHUTTING_DOWN, reasonCode)
        aiRuntimeManager.unload(reasonCode)
        backgroundTaskEngine.cancelAllOptionalTasks(reasonCode)
        serviceEngine.shutdownAll()
        lifecycleManager.transition("application_core_controller", ComponentState.STOPPED, reasonCode)
        publishStateTransition(ApplicationLifecycleState.STOPPED, reasonCode)
        val stopped = _readiness.value.copy(
            lifecycleState = ApplicationLifecycleState.STOPPED,
            isInfrastructureReady = false,
            canStartDependentModules = false,
            updatedAtMs = System.currentTimeMillis()
        )
        _readiness.value = stopped
        stopped
    }

    private fun handleCriticalFailure(
        code: String,
        detail: String,
        startNs: Long,
        failedItems: List<String> = listOf(code)
    ): ApplicationReadinessSnapshot {
        errorManager.report(
            code = code,
            component = "ApplicationCoreController",
            technicalMessage = detail,
            severity = ErrorSeverity.CRITICAL,
            recoverable = false
        )
        diagnosticsManager.recordStructuredEvent(
            eventType = "core_initialization_failed",
            component = "application_core_controller",
            severity = "critical",
            metadata = mapOf("error_code" to code, "detail" to detail)
        )
        eventDispatcher.publish(
            CoreEvent.CoreEngineFailure(
                engineId = "application_core_controller",
                errorCode = code,
                critical = true
            )
        )
        lifecycleManager.transition("application_core_controller", ComponentState.FAILED, code)
        publishStateTransition(ApplicationLifecycleState.FAILED, code)
        val totalMs = ((System.nanoTime() - startNs) / 1_000_000L).coerceAtLeast(1L)
        val failed = ApplicationReadinessSnapshot(
            lifecycleState = ApplicationLifecycleState.FAILED,
            isInfrastructureReady = false,
            canStartDependentModules = false,
            criticalFailures = failedItems,
            degradedComponents = emptyList(),
            startupDurationMs = totalMs,
            initializedServiceCount = 0,
            activeConfigProfile = configurationManager.activeProfile.value,
            updatedAtMs = System.currentTimeMillis()
        )
        _readiness.value = failed
        return failed
    }

    private fun transitionState(target: ApplicationLifecycleState, reasonCode: String) {
        publishStateTransition(target, reasonCode)
        _readiness.value = _readiness.value.copy(
            lifecycleState = target,
            isInfrastructureReady = target == ApplicationLifecycleState.READY || target == ApplicationLifecycleState.DEGRADED,
            canStartDependentModules = target == ApplicationLifecycleState.READY || target == ApplicationLifecycleState.DEGRADED,
            updatedAtMs = System.currentTimeMillis()
        )
    }

    private fun publishStateTransition(target: ApplicationLifecycleState, reasonCode: String) {
        val prev = _readiness.value.lifecycleState
        if (prev != target) {
            eventDispatcher.publish(
                CoreEvent.ApplicationStateChanged(
                    previousState = prev.name,
                    newState = target.name,
                    reasonCode = reasonCode
                )
            )
        }
    }
}
