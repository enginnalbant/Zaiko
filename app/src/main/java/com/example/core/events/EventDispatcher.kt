package com.example.core.events

import com.example.core.contracts.DomainEvent
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow

/**
 * Typed core events dispatched across layers without tight coupling.
 */
sealed interface CoreEvent : DomainEvent {
    data class BootstrapStepCompleted(
        val stepIndex: Int,
        val stepKey: String,
        val durationMs: Long,
        override val occurredAtMs: Long = System.currentTimeMillis()
    ) : CoreEvent {
        override val eventType: String = "BOOTSTRAP_STEP_COMPLETED"
        override val sourceComponent: String = "StartupCoordinator"
    }

    data class DeviceProfileEvaluated(
        val operatingProfileCode: String,
        val availableRamMb: Long,
        val batteryPercent: Int,
        override val occurredAtMs: Long = System.currentTimeMillis()
    ) : CoreEvent {
        override val eventType: String = "DEVICE_PROFILE_EVALUATED"
        override val sourceComponent: String = "AdaptiveResourceManager"
    }

    data class DatabaseQueryMeasured(
        val operationName: String,
        val durationMs: Long,
        val succeeded: Boolean,
        override val occurredAtMs: Long = System.currentTimeMillis()
    ) : CoreEvent {
        override val eventType: String = "DATABASE_QUERY_MEASURED"
        override val sourceComponent: String = "QueryMonitor"
    }

    data class ConfigurationUpdated(
        val key: String,
        val previousValue: String,
        val newValue: String,
        val version: Int,
        val isRollback: Boolean,
        override val occurredAtMs: Long = System.currentTimeMillis()
    ) : CoreEvent {
        override val eventType: String = if (isRollback) "CONFIG_ROLLED_BACK" else "CONFIG_UPDATED"
        override val sourceComponent: String = "ConfigurationManager"
    }

    data class BackupCompleted(
        val archiveId: String,
        val verified: Boolean,
        val sizeBytes: Long,
        override val occurredAtMs: Long = System.currentTimeMillis()
    ) : CoreEvent {
        override val eventType: String = "BACKUP_COMPLETED"
        override val sourceComponent: String = "BackupCoordinator"
    }

    data class MemoryPressureSignal(
        val trimLevel: Int,
        override val occurredAtMs: Long = System.currentTimeMillis()
    ) : CoreEvent {
        override val eventType: String = "MEMORY_PRESSURE_SIGNAL"
        override val sourceComponent: String = "ZaikoApplication"
    }
}

/**
 * Lightweight, non-blocking typed event bus for event-driven runtime observation.
 */
class EventDispatcher {
    private val _events = MutableSharedFlow<CoreEvent>(
        replay = 16,
        extraBufferCapacity = 64,
        onBufferOverflow = BufferOverflow.DROP_OLDEST
    )
    val events: SharedFlow<CoreEvent> = _events.asSharedFlow()

    fun publish(event: CoreEvent) {
        _events.tryEmit(event)
    }
}
