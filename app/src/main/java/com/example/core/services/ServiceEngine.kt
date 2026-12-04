package com.example.core.services

import com.example.core.common.AppError
import com.example.core.common.AppResult
import com.example.core.common.ErrorManager
import com.example.core.common.ErrorSeverity
import com.example.core.common.ServiceRegistry
import com.example.core.contracts.ValidationResult
import com.example.core.events.CoreEvent
import com.example.core.events.EventDispatcher
import com.example.core.lifecycle.ComponentState
import com.example.core.lifecycle.LifecycleManager
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.concurrent.ConcurrentHashMap

enum class ServiceLifecycleState {
    REGISTERED,
    INITIALIZING,
    READY,
    DEGRADED,
    STOPPED,
    FAILED
}

data class ServiceDescriptor(
    val serviceId: String,
    val contractName: String,
    val version: String = "2.0.0",
    val dependencies: Set<String> = emptySet(),
    val isCritical: Boolean = true
)

/**
 * Every shared core service exposes an explicit contract, lifecycle, dependencies, and health check.
 */
interface ManagedCoreService {
    val descriptor: ServiceDescriptor
    val lifecycleState: StateFlow<ServiceLifecycleState>
    suspend fun start(): AppResult<Unit>
    suspend fun stop(): AppResult<Unit>
    suspend fun healthCheck(): ValidationResult
}

data class ServiceInitializationReport(
    val allCriticalReady: Boolean,
    val initializedOrder: List<String>,
    val failedCriticalServices: List<String>,
    val failedOptionalServices: List<String>,
    val dependencyErrors: List<String>
)

/**
 * Base class reducing lifecycle boilerplate for managed core services.
 */
abstract class BaseManagedCoreService(
    override val descriptor: ServiceDescriptor
) : ManagedCoreService {
    protected val mutableState = MutableStateFlow(ServiceLifecycleState.REGISTERED)
    override val lifecycleState: StateFlow<ServiceLifecycleState> = mutableState.asStateFlow()

    override suspend fun start(): AppResult<Unit> {
        mutableState.value = ServiceLifecycleState.INITIALIZING
        return runCatching { onStart() }.fold(
            onSuccess = { result ->
                mutableState.value = if (result is AppResult.Success) {
                    ServiceLifecycleState.READY
                } else {
                    ServiceLifecycleState.FAILED
                }
                result
            },
            onFailure = { ex ->
                mutableState.value = ServiceLifecycleState.FAILED
                AppResult.Failure(
                    AppError(
                        code = "SERVICE_START_EXCEPTION",
                        component = descriptor.serviceId,
                        technicalMessage = ex.message ?: "Service start threw exception",
                        severity = if (descriptor.isCritical) ErrorSeverity.CRITICAL else ErrorSeverity.WARNING
                    )
                )
            }
        )
    }

    override suspend fun stop(): AppResult<Unit> {
        return runCatching { onStop() }.fold(
            onSuccess = {
                mutableState.value = ServiceLifecycleState.STOPPED
                AppResult.Success(Unit)
            },
            onFailure = { ex ->
                mutableState.value = ServiceLifecycleState.STOPPED
                AppResult.Failure(
                    AppError(
                        code = "SERVICE_STOP_EXCEPTION",
                        component = descriptor.serviceId,
                        technicalMessage = ex.message ?: "Service stop threw exception",
                        severity = ErrorSeverity.WARNING
                    )
                )
            }
        )
    }

    override suspend fun healthCheck(): ValidationResult =
        if (lifecycleState.value == ServiceLifecycleState.READY) {
            ValidationResult.valid()
        } else {
            ValidationResult.invalid(
                errorCode = "SERVICE_NOT_READY",
                detail = "${descriptor.serviceId} is ${lifecycleState.value}"
            )
        }

    protected open suspend fun onStart(): AppResult<Unit> = AppResult.Success(Unit)
    protected open suspend fun onStop() {}
}

/**
 * Phase 2 Service Management Engine (Blueprint Section 2.2.C).
 * Resolves dependency order, validates contracts, isolates failures, and exposes typed services.
 */
class ServiceEngine(
    private val serviceRegistry: ServiceRegistry,
    private val lifecycleManager: LifecycleManager,
    private val errorManager: ErrorManager,
    private val eventDispatcher: EventDispatcher
) {
    private val managedServices = ConcurrentHashMap<String, ManagedCoreService>()
    private val _descriptors = MutableStateFlow<List<ServiceDescriptor>>(emptyList())
    val descriptors: StateFlow<List<ServiceDescriptor>> = _descriptors.asStateFlow()

    private var lastInitializedOrder: List<String> = emptyList()

    fun register(service: ManagedCoreService) {
        val id = service.descriptor.serviceId
        managedServices[id] = service
        serviceRegistry.register(id, service)
        _descriptors.value = managedServices.values.map { it.descriptor }.sortedBy { it.serviceId }
    }

    @Suppress("UNCHECKED_CAST")
    fun <T : Any> resolve(serviceId: String, type: Class<T>): T? {
        val candidate = managedServices[serviceId] ?: return serviceRegistry.resolve(serviceId, type)
        return if (type.isInstance(candidate)) candidate as T else null
    }

    fun isRegistered(serviceId: String): Boolean = managedServices.containsKey(serviceId)

    fun registeredServiceIds(): Set<String> = managedServices.keys.toSet()

    fun count(): Int = managedServices.size

    suspend fun initializeAll(): ServiceInitializationReport {
        val dependencyErrors = mutableListOf<String>()
        val failedCritical = mutableListOf<String>()
        val failedOptional = mutableListOf<String>()
        val readyIds = mutableSetOf<String>()
        val orderResult = computeTopologicalOrder(dependencyErrors)

        val initialized = mutableListOf<String>()
        for (serviceId in orderResult) {
            val service = managedServices[serviceId] ?: continue
            val missingOrUnreadyDeps = service.descriptor.dependencies.filter { it !in readyIds }
            if (missingOrUnreadyDeps.isNotEmpty()) {
                val errMsg = "Service $serviceId blocked by unready dependencies: $missingOrUnreadyDeps"
                dependencyErrors.add(errMsg)
                markServiceFailure(service, "SERVICE_DEPENDENCY_UNREADY", errMsg, failedCritical, failedOptional)
                continue
            }

            lifecycleManager.transition(serviceId, ComponentState.INITIALIZING)
            when (val res = service.start()) {
                is AppResult.Success -> {
                    readyIds.add(serviceId)
                    initialized.add(serviceId)
                    lifecycleManager.transition(serviceId, ComponentState.READY)
                }
                is AppResult.Failure -> {
                    markServiceFailure(service, res.error.code, res.error.technicalMessage, failedCritical, failedOptional)
                }
            }
        }

        lastInitializedOrder = initialized
        return ServiceInitializationReport(
            allCriticalReady = failedCritical.isEmpty() && dependencyErrors.none { it.startsWith("CYCLE:") },
            initializedOrder = initialized,
            failedCriticalServices = failedCritical,
            failedOptionalServices = failedOptional,
            dependencyErrors = dependencyErrors
        )
    }

    suspend fun shutdownAll() {
        val shutdownOrder = if (lastInitializedOrder.isNotEmpty()) {
            lastInitializedOrder.reversed()
        } else {
            managedServices.keys.sortedDescending()
        }
        for (serviceId in shutdownOrder) {
            val service = managedServices[serviceId] ?: continue
            service.stop()
            lifecycleManager.transition(serviceId, ComponentState.STOPPED)
        }
    }

    suspend fun healthCheckAll(): Map<String, ValidationResult> =
        managedServices.keys.sorted().associateWith { id ->
            val service = managedServices[id]
            if (service == null) {
                ValidationResult.invalid("SERVICE_MISSING", "Missing service $id")
            } else {
                service.healthCheck()
            }
        }

    private fun markServiceFailure(
        service: ManagedCoreService,
        errorCode: String,
        message: String,
        failedCritical: MutableList<String>,
        failedOptional: MutableList<String>
    ) {
        val id = service.descriptor.serviceId
        val isCritical = service.descriptor.isCritical
        if (isCritical) {
            failedCritical.add(id)
            lifecycleManager.transition(id, ComponentState.FAILED, errorCode)
        } else {
            failedOptional.add(id)
            lifecycleManager.transition(id, ComponentState.DEGRADED, errorCode)
        }
        errorManager.report(
            code = errorCode,
            component = id,
            technicalMessage = message,
            severity = if (isCritical) ErrorSeverity.CRITICAL else ErrorSeverity.WARNING,
            recoverable = !isCritical
        )
        eventDispatcher.publish(
            CoreEvent.CoreEngineFailure(
                engineId = id,
                errorCode = errorCode,
                critical = isCritical
            )
        )
    }

    private fun computeTopologicalOrder(dependencyErrors: MutableList<String>): List<String> {
        val ids = managedServices.keys.sorted()
        val visited = mutableSetOf<String>()
        val visiting = mutableSetOf<String>()
        val ordered = mutableListOf<String>()

        fun dfs(id: String) {
            if (id in visited) return
            if (id in visiting) {
                dependencyErrors.add("CYCLE: Circular service dependency involving $id")
                return
            }
            visiting.add(id)
            val deps = managedServices[id]?.descriptor?.dependencies.orEmpty().sorted()
            for (dep in deps) {
                if (!managedServices.containsKey(dep)) {
                    dependencyErrors.add("MISSING: Service $id depends on unregistered service $dep")
                } else {
                    dfs(dep)
                }
            }
            visiting.remove(id)
            visited.add(id)
            ordered.add(id)
        }

        ids.forEach { dfs(it) }
        return ordered
    }

    companion object {
        const val SERVICE_DATABASE = "core.service.database"
        const val SERVICE_CONFIGURATION = "core.service.configuration"
        const val SERVICE_NOTIFICATION = "core.service.notification"
        const val SERVICE_LOGGING = "core.service.logging"
        const val SERVICE_VALIDATION = "core.service.validation"
        const val SERVICE_FILE = "core.service.file"
        const val SERVICE_BACKUP = "core.service.backup"
        const val SERVICE_SEARCH = "core.service.search"
        const val SERVICE_PERMISSION = "core.service.permission"
        const val SERVICE_AI_GATEWAY = "core.service.ai_gateway"

        val REQUIRED_CORE_SERVICES: Set<String> = setOf(
            SERVICE_DATABASE,
            SERVICE_CONFIGURATION,
            SERVICE_NOTIFICATION,
            SERVICE_LOGGING,
            SERVICE_VALIDATION,
            SERVICE_FILE,
            SERVICE_BACKUP,
            SERVICE_SEARCH,
            SERVICE_PERMISSION,
            SERVICE_AI_GATEWAY
        )
    }
}
