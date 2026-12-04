package com.example.bootstrap

import com.example.core.events.CoreEvent
import com.example.core.lifecycle.ComponentState
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class BootstrapStepRecord(
    val stepIndex: Int,
    val stepKey: String,
    val succeeded: Boolean,
    val durationMs: Long
)

data class BootstrapState(
    val isCompleted: Boolean = false,
    val totalColdStartupMs: Long = 0L,
    val aiEvaluationDispatchedAsync: Boolean = false,
    val steps: List<BootstrapStepRecord> = emptyList()
)

/**
 * Executes Blueprint Section 4.1's deterministic 7-step application startup sequence.
 * Step 6 evaluates AI availability asynchronously so app startup never blocks on model checks.
 */
class StartupCoordinator(
    private val container: DependencyContainer,
    private val asyncScope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
) {
    private val _state = MutableStateFlow(BootstrapState())
    val state: StateFlow<BootstrapState> = _state.asStateFlow()

    suspend fun bootstrap(): BootstrapState {
        if (_state.value.isCompleted) return _state.value

        val bootstrapStartNs = System.nanoTime()
        val completedSteps = mutableListOf<BootstrapStepRecord>()

        suspend fun runStep(index: Int, key: String, block: suspend () -> Unit) {
            val stepStartNs = System.nanoTime()
            val ok = runCatching { block() }.isSuccess
            val elapsedMs = ((System.nanoTime() - stepStartNs) / 1_000_000L).coerceAtLeast(0L)
            completedSteps.add(BootstrapStepRecord(index, key, ok, elapsedMs))
            container.eventDispatcher.publish(CoreEvent.BootstrapStepCompleted(index, key, elapsedMs))
        }

        // Step 1: Initialize Android application & runtime metadata
        runStep(1, "INIT_APPLICATION") {
            container.lifecycleManager.transition("bootstrap", ComponentState.INITIALIZING)
            container.registerAllCoreServices()
            container.lifecycleManager.transition("version_manager", ComponentState.READY)
        }

        // Step 2: Detect device capabilities
        var initialBudget = container.adaptiveResourceManager.currentBudget.value
        runStep(2, "DETECT_DEVICE_CAPABILITIES") {
            container.lifecycleManager.transition("device_intelligence", ComponentState.INITIALIZING)
            val (_, budget) = container.adaptiveResourceManager.refresh()
            initialBudget = budget
            container.lifecycleManager.transition("device_intelligence", ComponentState.READY)
            container.lifecycleManager.transition("adaptive_resource_manager", ComponentState.READY)
        }

        // Step 3: Initialize core infrastructure (Room DB, DataStore, Security)
        runStep(3, "INIT_CORE_INFRASTRUCTURE") {
            container.lifecycleManager.transition("security_engine", ComponentState.INITIALIZING)
            container.securityEngine.initialize()
            container.lifecycleManager.transition("security_engine", ComponentState.READY)

            container.lifecycleManager.transition("database_engine", ComponentState.INITIALIZING)
            container.dbRepository.initializeMetadata(container.versionManager.versions.architectureVersion)
            container.lifecycleManager.transition("database_engine", ComponentState.READY)

            container.lifecycleManager.transition("backup_engine", ComponentState.READY)
        }

        // Step 4: Load system policies & dynamic configuration
        runStep(4, "LOAD_SYSTEM_POLICIES") {
            container.lifecycleManager.transition("configuration_engine", ComponentState.INITIALIZING)
            container.configurationManager.load()
            container.lifecycleManager.transition("configuration_engine", ComponentState.READY)
            container.lifecycleManager.transition("policy_engine", ComponentState.READY)
            initialBudget?.let { container.backgroundTaskRegistry.evaluateConstraints(it) }
            container.lifecycleManager.transition("background_registry", ComponentState.READY)
        }

        // Step 5: Initialize diagnostics & architecture registry
        runStep(5, "INIT_DIAGNOSTICS") {
            container.lifecycleManager.transition("diagnostics_engine", ComponentState.READY)
            container.lifecycleManager.transition("architecture_validator", ComponentState.READY)
            container.dbRepository.logDiagnosticEvent(
                category = "BOOTSTRAP",
                severity = "INFO",
                eventCode = "APP_BOOTSTRAP_INITIALIZED",
                component = "StartupCoordinator",
                sanitizedSummary = "profile=${initialBudget?.operatingProfile?.code ?: "UNKNOWN"}, services=${container.serviceRegistry.count()}"
            )
        }

        // Step 6: Evaluate AI availability asynchronously without blocking startup
        var aiDispatched = false
        runStep(6, "EVALUATE_AI_AVAILABILITY_ASYNC") {
            aiDispatched = true
            asyncScope.launch {
                val budget = container.adaptiveResourceManager.currentBudget.value
                    ?: container.adaptiveResourceManager.refresh().second
                container.aiRuntimeManager.evaluateAvailability(budget)
                container.lifecycleManager.transition("ai_runtime_contracts", ComponentState.READY)
                container.lifecycleManager.transition("ai_supervisor", ComponentState.READY)
            }
        }

        // Step 7: Start the application immediately without waiting for AI model load
        runStep(7, "START_APPLICATION") {
            container.lifecycleManager.transition("bootstrap", ComponentState.READY)
        }

        val totalMs = ((System.nanoTime() - bootstrapStartNs) / 1_000_000L).coerceAtLeast(1L)
        container.diagnosticsManager.recordStartupDuration(totalMs)

        val finalState = BootstrapState(
            isCompleted = true,
            totalColdStartupMs = totalMs,
            aiEvaluationDispatchedAsync = aiDispatched,
            steps = completedSteps
        )
        _state.value = finalState
        return finalState
    }
}
