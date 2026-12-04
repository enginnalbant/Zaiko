package com.example.core.background

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.Data
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.example.core.common.AppError
import com.example.core.common.AppResult
import com.example.core.common.ErrorSeverity
import com.example.core.diagnostics.DiagnosticsManager
import com.example.core.events.CoreEvent
import com.example.core.events.EventDispatcher
import com.example.core.resources.ResourceBudget
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

/**
 * Seven background task categories specified by Blueprint Section 2.2.G.
 * Critical operational flows never depend on these workers being immediately available.
 */
enum class BackgroundTaskCategory(
    val uniqueWorkName: String,
    val priority: WorkerPriority,
    val isOptional: Boolean,
    val defaultBackoffSeconds: Long,
    val defaultMaxRetries: Int
) {
    ESSENTIAL_DATA_MAINTENANCE(
        uniqueWorkName = "zaiko_essential_data_maintenance",
        priority = WorkerPriority.NORMAL,
        isOptional = false,
        defaultBackoffSeconds = 60L,
        defaultMaxRetries = 3
    ),
    BACKUP_AND_VERIFICATION(
        uniqueWorkName = "zaiko_backup_and_verification",
        priority = WorkerPriority.HIGH,
        isOptional = false,
        defaultBackoffSeconds = 120L,
        defaultMaxRetries = 3
    ),
    AI_STOCK_ANALYSIS(
        uniqueWorkName = "zaiko_ai_stock_analysis",
        priority = WorkerPriority.LOW,
        isOptional = true,
        defaultBackoffSeconds = 300L,
        defaultMaxRetries = 2
    ),
    ARCHITECTURE_ANALYSIS(
        uniqueWorkName = "zaiko_architecture_analysis",
        priority = WorkerPriority.LOW,
        isOptional = true,
        defaultBackoffSeconds = 300L,
        defaultMaxRetries = 2
    ),
    CACHE_CLEANUP(
        uniqueWorkName = "zaiko_cache_cleanup",
        priority = WorkerPriority.LOW,
        isOptional = true,
        defaultBackoffSeconds = 180L,
        defaultMaxRetries = 2
    ),
    REPORT_GENERATION(
        uniqueWorkName = "zaiko_report_generation",
        priority = WorkerPriority.NORMAL,
        isOptional = true,
        defaultBackoffSeconds = 120L,
        defaultMaxRetries = 2
    ),
    OPTIONAL_SYNCHRONIZATION(
        uniqueWorkName = "zaiko_optional_sync",
        priority = WorkerPriority.CONFIGURABLE,
        isOptional = true,
        defaultBackoffSeconds = 300L,
        defaultMaxRetries = 3
    )
}

enum class ScheduledTaskState {
    IDLE,
    ENQUEUED,
    DEFERRED_BY_CONSTRAINTS,
    RUNNING,
    SUCCEEDED,
    FAILED,
    CANCELLED
}

data class TaskScheduleRequest(
    val category: BackgroundTaskCategory,
    val initialDelayMs: Long = 0L,
    val maxRetries: Int = category.defaultMaxRetries,
    val requiresCharging: Boolean = false,
    val requiresBatteryNotLow: Boolean = category.isOptional,
    val requiresStorageNotLow: Boolean = true,
    val requiresNetwork: Boolean = category == BackgroundTaskCategory.OPTIONAL_SYNCHRONIZATION,
    val inputParameters: Map<String, String> = emptyMap()
)

data class ScheduledTaskHandle(
    val taskId: String,
    val category: BackgroundTaskCategory,
    val state: ScheduledTaskState,
    val initialDelayMs: Long,
    val maxRetries: Int,
    val enqueuedAtMs: Long,
    val noteCode: String
)

/**
 * Pluggable scheduler backend enabling Android WorkManager in production and deterministic
 * in-memory verification in pure JVM tests.
 */
interface TaskSchedulerBackend {
    fun enqueueOneTime(request: TaskScheduleRequest): AppResult<String>
    fun cancelUnique(uniqueWorkName: String): AppResult<Unit>
    fun cancelAllByTag(tag: String): AppResult<Unit>
}

/**
 * Pure JVM deterministic backend for independent core testing and WorkManager-unavailable fallback.
 */
class InMemoryTaskSchedulerBackend : TaskSchedulerBackend {
    private val activeWork = ConcurrentHashMap<String, TaskScheduleRequest>()
    val cancelledWorkNames = mutableListOf<String>()

    override fun enqueueOneTime(request: TaskScheduleRequest): AppResult<String> {
        activeWork[request.category.uniqueWorkName] = request
        return AppResult.Success("mem_${request.category.name.lowercase()}_${UUID.randomUUID().toString().take(6)}")
    }

    override fun cancelUnique(uniqueWorkName: String): AppResult<Unit> {
        activeWork.remove(uniqueWorkName)
        cancelledWorkNames.add(uniqueWorkName)
        return AppResult.Success(Unit)
    }

    override fun cancelAllByTag(tag: String): AppResult<Unit> {
        val toRemove = activeWork.keys.filter { it.contains(tag, ignoreCase = true) || tag == TAG_OPTIONAL }
        toRemove.forEach {
            activeWork.remove(it)
            cancelledWorkNames.add(it)
        }
        return AppResult.Success(Unit)
    }

    fun isEnqueued(category: BackgroundTaskCategory): Boolean =
        activeWork.containsKey(category.uniqueWorkName)

    companion object {
        const val TAG_OPTIONAL = "zaiko_optional_task"
    }
}

/**
 * Lightweight WorkManager worker dispatching core deferrable maintenance jobs.
 * Never performs feature-specific business logic directly.
 */
class ZaikoCoreCoroutineWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val categoryName = inputData.getString(KEY_TASK_CATEGORY) ?: return Result.failure()
        val maxRetries = inputData.getInt(KEY_MAX_RETRIES, 2)
        return runCatching {
            // Core worker hook: validates category identity and executes safe no-op/maintenance handshake.
            BackgroundTaskCategory.valueOf(categoryName)
            Result.success(
                Data.Builder()
                    .putString(KEY_TASK_CATEGORY, categoryName)
                    .putLong(KEY_COMPLETED_AT_MS, System.currentTimeMillis())
                    .build()
            )
        }.getOrElse {
            if (runAttemptCount < maxRetries) Result.retry() else Result.failure()
        }
    }

    companion object {
        const val KEY_TASK_CATEGORY = "zaiko_task_category"
        const val KEY_MAX_RETRIES = "zaiko_max_retries"
        const val KEY_COMPLETED_AT_MS = "zaiko_completed_at_ms"
    }
}

/**
 * Android WorkManager-backed persistent scheduler supporting delays, constraints, exponential
 * backoff retries, and centralized cancellation.
 */
class WorkManagerTaskSchedulerBackend(
    private val context: Context
) : TaskSchedulerBackend {

    override fun enqueueOneTime(request: TaskScheduleRequest): AppResult<String> = runCatching {
        val constraints = Constraints.Builder()
            .setRequiresCharging(request.requiresCharging)
            .setRequiresBatteryNotLow(request.requiresBatteryNotLow)
            .setRequiresStorageNotLow(request.requiresStorageNotLow)
            .setRequiredNetworkType(if (request.requiresNetwork) NetworkType.CONNECTED else NetworkType.NOT_REQUIRED)
            .build()

        val dataBuilder = Data.Builder()
            .putString(ZaikoCoreCoroutineWorker.KEY_TASK_CATEGORY, request.category.name)
            .putInt(ZaikoCoreCoroutineWorker.KEY_MAX_RETRIES, request.maxRetries)
        request.inputParameters.forEach { (k, v) -> dataBuilder.putString(k, v) }

        val workRequestBuilder = OneTimeWorkRequestBuilder<ZaikoCoreCoroutineWorker>()
            .setConstraints(constraints)
            .setInputData(dataBuilder.build())
            .setBackoffCriteria(
                BackoffPolicy.EXPONENTIAL,
                request.category.defaultBackoffSeconds.coerceAtLeast(10L),
                TimeUnit.SECONDS
            )
            .addTag(request.category.uniqueWorkName)

        if (request.category.isOptional) {
            workRequestBuilder.addTag(InMemoryTaskSchedulerBackend.TAG_OPTIONAL)
        }
        if (request.initialDelayMs > 0L) {
            workRequestBuilder.setInitialDelay(request.initialDelayMs, TimeUnit.MILLISECONDS)
        }

        val workRequest = workRequestBuilder.build()
        WorkManager.getInstance(context).enqueueUniqueWork(
            request.category.uniqueWorkName,
            ExistingWorkPolicy.REPLACE,
            workRequest
        )
        AppResult.Success(workRequest.id.toString())
    }.getOrElse { ex ->
        AppResult.Failure(
            AppError(
                code = "WORKMANAGER_ENQUEUE_FAILED",
                component = "WorkManagerTaskSchedulerBackend",
                technicalMessage = ex.message ?: "WorkManager unavailable",
                severity = ErrorSeverity.WARNING
            )
        )
    }

    override fun cancelUnique(uniqueWorkName: String): AppResult<Unit> = runCatching {
        WorkManager.getInstance(context).cancelUniqueWork(uniqueWorkName)
        AppResult.Success(Unit)
    }.getOrElse { ex ->
        AppResult.Failure(
            AppError(
                code = "WORKMANAGER_CANCEL_FAILED",
                component = "WorkManagerTaskSchedulerBackend",
                technicalMessage = ex.message ?: "WorkManager cancellation failed",
                severity = ErrorSeverity.WARNING
            )
        )
    }

    override fun cancelAllByTag(tag: String): AppResult<Unit> = runCatching {
        WorkManager.getInstance(context).cancelAllWorkByTag(tag)
        AppResult.Success(Unit)
    }.getOrElse { ex ->
        AppResult.Failure(
            AppError(
                code = "WORKMANAGER_CANCEL_TAG_FAILED",
                component = "WorkManagerTaskSchedulerBackend",
                technicalMessage = ex.message ?: "WorkManager tag cancellation failed",
                severity = ErrorSeverity.WARNING
            )
        )
    }
}

/**
 * Centralized Phase 2 Background Task Engine managing WorkManager scheduling, resource-aware
 * deferral, retries, cancellation, and diagnostics reporting.
 */
class BackgroundTaskEngine(
    private val backend: TaskSchedulerBackend,
    private val legacyRegistry: BackgroundTaskRegistry,
    private val eventDispatcher: EventDispatcher,
    private val diagnosticsManager: DiagnosticsManager? = null
) {
    private val _taskHandles = MutableStateFlow<Map<BackgroundTaskCategory, ScheduledTaskHandle>>(
        BackgroundTaskCategory.entries.associateWith { category ->
            ScheduledTaskHandle(
                taskId = category.uniqueWorkName,
                category = category,
                state = ScheduledTaskState.IDLE,
                initialDelayMs = 0L,
                maxRetries = category.defaultMaxRetries,
                enqueuedAtMs = 0L,
                noteCode = "READY"
            )
        }
    )
    val taskHandles: StateFlow<Map<BackgroundTaskCategory, ScheduledTaskHandle>> = _taskHandles.asStateFlow()

    fun schedule(
        request: TaskScheduleRequest,
        budget: ResourceBudget? = null
    ): AppResult<ScheduledTaskHandle> {
        val now = System.currentTimeMillis()
        val deferralReason = checkResourceDeferral(request.category, budget)
        if (deferralReason != null) {
            val deferred = ScheduledTaskHandle(
                taskId = request.category.uniqueWorkName,
                category = request.category,
                state = ScheduledTaskState.DEFERRED_BY_CONSTRAINTS,
                initialDelayMs = request.initialDelayMs,
                maxRetries = request.maxRetries,
                enqueuedAtMs = now,
                noteCode = deferralReason
            )
            _taskHandles.value = _taskHandles.value + (request.category to deferred)
            eventDispatcher.publish(
                CoreEvent.BackgroundTaskStatusChanged(
                    taskCategory = request.category.name,
                    status = deferred.state.name,
                    noteCode = deferralReason
                )
            )
            return AppResult.Success(deferred)
        }

        return when (val enqueueResult = backend.enqueueOneTime(request)) {
            is AppResult.Success -> {
                val handle = ScheduledTaskHandle(
                    taskId = enqueueResult.value,
                    category = request.category,
                    state = ScheduledTaskState.ENQUEUED,
                    initialDelayMs = request.initialDelayMs,
                    maxRetries = request.maxRetries,
                    enqueuedAtMs = now,
                    noteCode = "ENQUEUED"
                )
                _taskHandles.value = _taskHandles.value + (request.category to handle)
                eventDispatcher.publish(
                    CoreEvent.BackgroundTaskStatusChanged(
                        taskCategory = request.category.name,
                        status = handle.state.name,
                        noteCode = "ENQUEUED"
                    )
                )
                AppResult.Success(handle)
            }
            is AppResult.Failure -> enqueueResult
        }
    }

    fun cancel(category: BackgroundTaskCategory, reasonCode: String = "CANCELLED_BY_REQUEST"): AppResult<Unit> {
        val result = backend.cancelUnique(category.uniqueWorkName)
        val current = _taskHandles.value.getValue(category)
        _taskHandles.value = _taskHandles.value + (
            category to current.copy(
                state = ScheduledTaskState.CANCELLED,
                noteCode = reasonCode
            )
        )
        diagnosticsManager?.recordBackgroundTaskExecution(
            category = category.name,
            succeeded = true,
            durationMs = 0L,
            cancelled = true
        )
        eventDispatcher.publish(
            CoreEvent.BackgroundTaskStatusChanged(
                taskCategory = category.name,
                status = ScheduledTaskState.CANCELLED.name,
                noteCode = reasonCode
            )
        )
        return result
    }

    fun cancelAllOptionalTasks(reasonCode: String = "RESOURCE_PRESSURE_CANCELLATION"): Int {
        backend.cancelAllByTag(InMemoryTaskSchedulerBackend.TAG_OPTIONAL)
        var cancelledCount = 0
        val updated = _taskHandles.value.toMutableMap()
        BackgroundTaskCategory.entries.filter { it.isOptional }.forEach { category ->
            val current = updated.getValue(category)
            if (current.state == ScheduledTaskState.ENQUEUED || current.state == ScheduledTaskState.RUNNING) {
                backend.cancelUnique(category.uniqueWorkName)
                updated[category] = current.copy(
                    state = ScheduledTaskState.CANCELLED,
                    noteCode = reasonCode
                )
                diagnosticsManager?.recordBackgroundTaskExecution(
                    category = category.name,
                    succeeded = true,
                    durationMs = 0L,
                    cancelled = true
                )
                cancelledCount++
            }
        }
        _taskHandles.value = updated
        return cancelledCount
    }

    fun evaluateResourceBudget(budget: ResourceBudget) {
        legacyRegistry.evaluateConstraints(budget)
        if (budget.suspendNonCriticalMaintenance || !budget.aiInferencePermittedNow) {
            val updated = _taskHandles.value.toMutableMap()
            BackgroundTaskCategory.entries.forEach { category ->
                val reason = checkResourceDeferral(category, budget)
                if (reason != null) {
                    val current = updated.getValue(category)
                    if (current.state == ScheduledTaskState.ENQUEUED) {
                        backend.cancelUnique(category.uniqueWorkName)
                    }
                    updated[category] = current.copy(
                        state = ScheduledTaskState.DEFERRED_BY_CONSTRAINTS,
                        noteCode = reason
                    )
                }
            }
            _taskHandles.value = updated
        }
    }

    fun recordCompletion(
        category: BackgroundTaskCategory,
        succeeded: Boolean,
        durationMs: Long,
        noteCode: String
    ) {
        val current = _taskHandles.value.getValue(category)
        val nextState = if (succeeded) ScheduledTaskState.SUCCEEDED else ScheduledTaskState.FAILED
        _taskHandles.value = _taskHandles.value + (
            category to current.copy(
                state = nextState,
                noteCode = noteCode
            )
        )
        diagnosticsManager?.recordBackgroundTaskExecution(
            category = category.name,
            succeeded = succeeded,
            durationMs = durationMs
        )
        eventDispatcher.publish(
            CoreEvent.BackgroundTaskStatusChanged(
                taskCategory = category.name,
                status = nextState.name,
                noteCode = noteCode,
                durationMs = durationMs
            )
        )
    }

    private fun checkResourceDeferral(
        category: BackgroundTaskCategory,
        budget: ResourceBudget?
    ): String? {
        if (budget == null) return null
        return when (category) {
            BackgroundTaskCategory.AI_STOCK_ANALYSIS ->
                if (!budget.operationalAiPermitted) "DEFERRED_OPERATIONAL_AI_GATE" else null
            BackgroundTaskCategory.ARCHITECTURE_ANALYSIS ->
                if (!budget.architectureAiPermitted) "DEFERRED_ARCHITECTURE_AI_GATE" else null
            BackgroundTaskCategory.CACHE_CLEANUP,
            BackgroundTaskCategory.REPORT_GENERATION,
            BackgroundTaskCategory.OPTIONAL_SYNCHRONIZATION ->
                if (budget.suspendNonCriticalMaintenance) "DEFERRED_RESOURCE_PRESSURE" else null
            BackgroundTaskCategory.BACKUP_AND_VERIFICATION ->
                if (budget.delayNonEssentialBackups) "DEFERRED_NON_ESSENTIAL_BACKUP" else null
            BackgroundTaskCategory.ESSENTIAL_DATA_MAINTENANCE -> null
        }
    }
}
