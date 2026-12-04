package com.example.core.background

import com.example.core.resources.ResourceBudget
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Six background worker categories specified in Blueprint Section 12.
 * Periodic tasks respect Android WorkManager's 15-minute minimum cadence and resource constraints.
 */
enum class WorkerCategory(
    val workerId: String,
    val priority: WorkerPriority,
    val minimumPeriodicMinutes: Int,
    val requiresCharging: Boolean,
    val requiresLowMemoryFree: Boolean
) {
    HEALTH("zaiko_health_worker", WorkerPriority.NORMAL, 15, false, false),
    BACKUP("zaiko_backup_worker", WorkerPriority.HIGH, 60, false, false),
    DATABASE("zaiko_database_maintenance_worker", WorkerPriority.LOW, 180, true, false),
    AI_ANALYSIS("zaiko_ai_analysis_worker", WorkerPriority.LOW, 60, false, true),
    CLEANUP("zaiko_cleanup_worker", WorkerPriority.LOW, 120, false, false),
    SYNC("zaiko_sync_worker_reserved", WorkerPriority.CONFIGURABLE, 30, false, false)
}

enum class WorkerPriority {
    HIGH,
    NORMAL,
    LOW,
    CONFIGURABLE
}

enum class WorkerRunState {
    REGISTERED,
    DEFERRED_BY_CONSTRAINTS,
    RUNNING,
    SUCCEEDED,
    FAILED,
    RESERVED_DISABLED
}

data class BackgroundTaskDescriptor(
    val category: WorkerCategory,
    val state: WorkerRunState,
    val lastRunMs: Long = 0L,
    val lastNoteCode: String = "READY"
)

/**
 * Constraint-aware background task registry respecting Android execution limits and ResourceBudget.
 */
class BackgroundTaskRegistry {
    private val _tasks = MutableStateFlow(
        WorkerCategory.entries.map { category ->
            BackgroundTaskDescriptor(
                category = category,
                state = if (category == WorkerCategory.SYNC) {
                    WorkerRunState.RESERVED_DISABLED
                } else {
                    WorkerRunState.REGISTERED
                },
                lastNoteCode = if (category == WorkerCategory.SYNC) "FUTURE_PHASE_RESERVED" else "SCHEDULE_CONTRACT_READY"
            )
        }
    )
    val tasks: StateFlow<List<BackgroundTaskDescriptor>> = _tasks.asStateFlow()

    fun evaluateConstraints(budget: ResourceBudget) {
        _tasks.value = _tasks.value.map { descriptor ->
            when (descriptor.category) {
                WorkerCategory.SYNC -> descriptor
                WorkerCategory.AI_ANALYSIS -> {
                    val state = if (budget.aiInferencePermittedNow) {
                        WorkerRunState.REGISTERED
                    } else {
                        WorkerRunState.DEFERRED_BY_CONSTRAINTS
                    }
                    descriptor.copy(
                        state = state,
                        lastNoteCode = if (budget.aiInferencePermittedNow) "ON_DEMAND_ELIGIBLE" else "DEFERRED_RESOURCE_GATE"
                    )
                }
                WorkerCategory.DATABASE, WorkerCategory.CLEANUP -> {
                    val state = if (budget.suspendNonCriticalMaintenance) {
                        WorkerRunState.DEFERRED_BY_CONSTRAINTS
                    } else {
                        WorkerRunState.REGISTERED
                    }
                    descriptor.copy(
                        state = state,
                        lastNoteCode = if (budget.suspendNonCriticalMaintenance) "DEFERRED_LOW_BATTERY_OR_THERMAL" else "READY"
                    )
                }
                else -> descriptor
            }
        }
    }

    fun recordExecution(category: WorkerCategory, succeeded: Boolean, noteCode: String) {
        _tasks.value = _tasks.value.map { descriptor ->
            if (descriptor.category == category) {
                descriptor.copy(
                    state = if (succeeded) WorkerRunState.SUCCEEDED else WorkerRunState.FAILED,
                    lastRunMs = System.currentTimeMillis(),
                    lastNoteCode = noteCode
                )
            } else {
                descriptor
            }
        }
    }
}
