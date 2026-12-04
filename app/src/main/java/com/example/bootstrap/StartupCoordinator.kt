package com.example.bootstrap

import com.example.core.common.ErrorSeverity
import com.example.core.database.RoomEventOutboxStore
import com.example.core.events.CoreEvent
import com.example.core.lifecycle.ComponentState
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

data class BootstrapStepRecord(
    val stepIndex: Int,
    val stepKey: String,
    val succeeded: Boolean,
    val durationMs: Long,
    val critical: Boolean = true,
    val errorCode: String? = null
)

data class BootstrapState(
    val isCompleted: Boolean = false,
    val hasCriticalFailure: Boolean = false,
    val totalColdStartupMs: Long = 0L,
    val aiEvaluationDispatchedAsync: Boolean = false,
    val steps: List<BootstrapStepRecord> = emptyList()
)

/**
 * Executes Zaiko's deterministic 7-step application startup sequence with mutex protection,
 * explicit failure reporting, and non-blocking async AI availability evaluation.
 */
class StartupCoordinator(
    private val container: DependencyContainer,
    private val asyncScope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
) {
    private val bootstrapMutex = Mutex()
    private val _state = MutableStateFlow(BootstrapState())
    val state: StateFlow<BootstrapState> = _state.asStateFlow()

    suspend fun bootstrap(): BootstrapState = bootstrapMutex.withLock {
        if (_state.value.isCompleted && !_state.value.hasCriticalFailure) return _state.value

        val bootstrapStartNs = System.nanoTime()
        val completedSteps = mutableListOf<BootstrapStepRecord>()
        var criticalFailed = false

        suspend fun runStep(
            index: Int,
            key: String,
            componentId: String,
            critical: Boolean = true,
            block: suspend () -> Unit
        ) {
            val stepStartNs = System.nanoTime()
            val outcome = runCatching { block() }
            val elapsedMs = ((System.nanoTime() - stepStartNs) / 1_000_000L).coerceAtLeast(0L)
            val ok = outcome.isSuccess
            val errCode = outcome.exceptionOrNull()?.let { ex ->
                val code = "BOOTSTRAP_${key}_FAILED"
                if (critical) criticalFailed = true
                container.lifecycleManager.transition(
                    componentId,
                    if (critical) ComponentState.FAILED else ComponentState.DEGRADED,
                    code
                )
                container.errorManager.report(
                    code = code,
                    component = componentId,
                    technicalMessage = ex.message ?: "Bootstrap step $key failed",
                    severity = if (critical) ErrorSeverity.CRITICAL else ErrorSeverity.WARNING,
                    recoverable = !critical
                )
                container.eventDispatcher.publish(
                    CoreEvent.CoreEngineFailure(
                        engineId = componentId,
                        errorCode = code,
                        critical = critical
                    )
                )
                code
            }
            completedSteps.add(
                BootstrapStepRecord(
                    stepIndex = index,
                    stepKey = key,
                    succeeded = ok,
                    durationMs = elapsedMs,
                    critical = critical,
                    errorCode = errCode
                )
            )
            container.eventDispatcher.publish(CoreEvent.BootstrapStepCompleted(index, key, elapsedMs))
        }

        // Step 1: Initialize Android application & register core services
        runStep(1, "INIT_APPLICATION", componentId = "bootstrap", critical = true) {
            container.lifecycleManager.transition("bootstrap", ComponentState.INITIALIZING)
            container.registerAllCoreServices()
            container.lifecycleManager.transition("version_manager", ComponentState.READY)
        }

        // Step 2: Detect device capabilities & compute initial adaptive resource budget
        var initialBudget = container.adaptiveResourceManager.currentBudget.value
        runStep(2, "DETECT_DEVICE_CAPABILITIES", componentId = "device_intelligence", critical = true) {
            container.lifecycleManager.transition("device_intelligence", ComponentState.INITIALIZING)
            val (_, budget) = container.adaptiveResourceManager.refresh()
            initialBudget = budget
            container.lifecycleManager.transition("device_intelligence", ComponentState.READY)
            container.lifecycleManager.transition("adaptive_resource_manager", ComponentState.READY)
        }

        // Step 3: Initialize core infrastructure (Room DB v2, Event Outbox, Security, Backup)
        runStep(3, "INIT_CORE_INFRASTRUCTURE", componentId = "database_engine", critical = true) {
            container.lifecycleManager.transition("security_engine", ComponentState.INITIALIZING)
            container.securityEngine.initialize()
            container.lifecycleManager.transition("security_engine", ComponentState.READY)

            container.lifecycleManager.transition("database_engine", ComponentState.INITIALIZING)
            container.dbRepository.initializeMetadata(container.versionManager.versions.architectureVersion)
            container.applicationScreenWorkflowRegistry.seedDefaultsIfEmpty()
            if (!container.eventDispatcher.hasOutboxStore()) {
                container.eventDispatcher.attachOutboxStore(RoomEventOutboxStore(container.dbRepository))
            }
            container.lifecycleManager.transition("database_engine", ComponentState.READY)
            container.lifecycleManager.transition("event_engine", ComponentState.READY)
            container.lifecycleManager.transition("backup_engine", ComponentState.READY)
        }

        // Step 4: Load system policies, centralized configuration & background task constraints
        runStep(4, "LOAD_SYSTEM_POLICIES", componentId = "configuration_engine", critical = true) {
            container.lifecycleManager.transition("configuration_engine", ComponentState.INITIALIZING)
            container.configurationManager.load()
            container.lifecycleManager.transition("configuration_engine", ComponentState.READY)
            container.lifecycleManager.transition("policy_engine", ComponentState.READY)
            initialBudget?.let { container.backgroundTaskEngine.evaluateResourceBudget(it) }
            container.lifecycleManager.transition("background_registry", ComponentState.READY)
            container.lifecycleManager.transition("background_task_engine", ComponentState.READY)
        }

        // Step 5: Initialize diagnostics, performance telemetry & architecture validator
        runStep(5, "INIT_DIAGNOSTICS", componentId = "diagnostics_engine", critical = false) {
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

        // Step 6: Evaluate dual AI availability & initialize AI knowledge index asynchronously without blocking startup
        var aiDispatched = false
        runStep(6, "EVALUATE_AI_AVAILABILITY_ASYNC", componentId = "ai_runtime_contracts", critical = false) {
            aiDispatched = true
            asyncScope.launch {
                runCatching {
                    val budget = container.adaptiveResourceManager.currentBudget.value
                        ?: container.adaptiveResourceManager.refresh().second
                    val modelsEnabled = container.configurationManager.getBoolean(
                        com.example.core.configuration.ConfigurationManager.KEY_AI_MODELS_ENABLED
                    )
                    val statuses = container.aiRuntimeManager.evaluateAllAgents(budget, modelsEnabled = modelsEnabled)
                    val now = System.currentTimeMillis()
                    statuses.values.forEach { st ->
                        container.aiKnowledgeRepository.upsertModel(
                            com.example.core.ai.database.AiModelRegistryEntity(
                                modelId = st.spec.modelId,
                                agentRole = st.spec.agentRole.roleId,
                                runtimeEngine = st.spec.runtimeEngine,
                                minRuntimeVersion = st.spec.minRuntimeVersion,
                                publishedSizeMiB = st.spec.publishedSizeMiB,
                                estimatedPeakRamMiB = st.spec.estimatedPeakRamMiB,
                                licenseId = st.spec.licenseId,
                                sha256Expected = null,
                                installed = st.modelInstalled,
                                verified = st.verifiedSha256,
                                lifecycleState = st.lifecycleState.name,
                                updatedAtMs = now
                            )
                        )
                    }
                    container.promptManagementEngine.seedDefaultsIfEmpty()
                    container.aiCapabilityRegistry.syncRegistriesToDatabase()
                    container.applicationGraphEngine.reconcileFromRelationalTables()
                    container.aiKnowledgeIndexer.startEventSubscription()
                    container.aiKnowledgeIndexer.rebuildAllModules()
                    container.aiAgentRolesCoordinator.runDataCuratorSync()
                    container.lifecycleManager.transition("ai_runtime_contracts", ComponentState.READY)
                    container.lifecycleManager.transition("ai_supervisor", ComponentState.READY)
                    container.lifecycleManager.transition("zaiko_intelligence", ComponentState.READY)
                }
            }
        }

        // Step 7: Mark bootstrap ready without waiting for AI model load
        runStep(7, "START_APPLICATION", componentId = "bootstrap", critical = true) {
            container.lifecycleManager.transition(
                "bootstrap",
                if (criticalFailed) ComponentState.FAILED else ComponentState.READY
            )
        }

        val totalMs = ((System.nanoTime() - bootstrapStartNs) / 1_000_000L).coerceAtLeast(1L)
        container.diagnosticsManager.recordStartupDuration(totalMs)

        val finalState = BootstrapState(
            isCompleted = !criticalFailed,
            hasCriticalFailure = criticalFailed,
            totalColdStartupMs = totalMs,
            aiEvaluationDispatchedAsync = aiDispatched,
            steps = completedSteps
        )
        _state.value = finalState
        finalState
    }

    fun cancelAsyncTasks() {
        asyncScope.coroutineContext[kotlinx.coroutines.Job]?.let { job ->
            job.children.forEach { it.cancel() }
        }
    }
}
