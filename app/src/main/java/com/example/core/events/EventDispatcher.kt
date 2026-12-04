package com.example.core.events

import com.example.core.common.AppResult
import com.example.core.common.CoreJson
import com.example.core.common.SensitiveDataRedactor
import com.example.core.contracts.DomainEvent
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import java.util.UUID
import java.util.concurrent.CopyOnWriteArrayList

/**
 * Typed core events dispatched across layers without tight coupling.
 * Every event carries eventId, eventType, timestamp, sourceComponent, entityId, payloadVersion,
 * correlationId, and persistence policy per Blueprint Section 2.2.F.
 */
sealed interface CoreEvent : DomainEvent {

    fun toPayloadJson(): String

    data class BootstrapStepCompleted(
        val stepIndex: Int,
        val stepKey: String,
        val durationMs: Long,
        override val eventId: String = UUID.randomUUID().toString(),
        override val entityId: String? = stepKey,
        override val payloadVersion: Int = 1,
        override val correlationId: String? = null,
        override val requiresPersistence: Boolean = false,
        override val occurredAtMs: Long = System.currentTimeMillis()
    ) : CoreEvent {
        override val eventType: String = "BOOTSTRAP_STEP_COMPLETED"
        override val sourceComponent: String = "StartupCoordinator"
        override fun toPayloadJson(): String = CoreJson.encodeObject(
            linkedMapOf("stepIndex" to stepIndex, "stepKey" to stepKey, "durationMs" to durationMs)
        )
    }

    data class ApplicationStateChanged(
        val previousState: String,
        val newState: String,
        val reasonCode: String,
        override val eventId: String = UUID.randomUUID().toString(),
        override val entityId: String? = "application_core",
        override val payloadVersion: Int = 1,
        override val correlationId: String? = null,
        override val requiresPersistence: Boolean = true,
        override val occurredAtMs: Long = System.currentTimeMillis()
    ) : CoreEvent {
        override val eventType: String = "APPLICATION_STATE_CHANGED"
        override val sourceComponent: String = "ApplicationCoreController"
        override fun toPayloadJson(): String = CoreJson.encodeObject(
            linkedMapOf("previousState" to previousState, "newState" to newState, "reasonCode" to reasonCode)
        )
    }

    data class DeviceProfileEvaluated(
        val operatingProfileCode: String,
        val availableRamMb: Long,
        val batteryPercent: Int,
        override val eventId: String = UUID.randomUUID().toString(),
        override val entityId: String? = operatingProfileCode,
        override val payloadVersion: Int = 1,
        override val correlationId: String? = null,
        override val requiresPersistence: Boolean = false,
        override val occurredAtMs: Long = System.currentTimeMillis()
    ) : CoreEvent {
        override val eventType: String = "DEVICE_PROFILE_EVALUATED"
        override val sourceComponent: String = "AdaptiveResourceManager"
        override fun toPayloadJson(): String = CoreJson.encodeObject(
            linkedMapOf(
                "operatingProfileCode" to operatingProfileCode,
                "availableRamMb" to availableRamMb,
                "batteryPercent" to batteryPercent
            )
        )
    }

    data class DatabaseQueryMeasured(
        val operationName: String,
        val durationMs: Long,
        val succeeded: Boolean,
        override val eventId: String = UUID.randomUUID().toString(),
        override val entityId: String? = operationName,
        override val payloadVersion: Int = 1,
        override val correlationId: String? = null,
        override val requiresPersistence: Boolean = false,
        override val occurredAtMs: Long = System.currentTimeMillis()
    ) : CoreEvent {
        override val eventType: String = "DATABASE_QUERY_MEASURED"
        override val sourceComponent: String = "QueryMonitor"
        override fun toPayloadJson(): String = CoreJson.encodeObject(
            linkedMapOf("operationName" to operationName, "durationMs" to durationMs, "succeeded" to succeeded)
        )
    }

    data class DatabaseSlowQuery(
        val operationName: String,
        val durationMs: Long,
        val thresholdMs: Long,
        override val eventId: String = UUID.randomUUID().toString(),
        override val entityId: String? = operationName,
        override val payloadVersion: Int = 1,
        override val correlationId: String? = null,
        override val requiresPersistence: Boolean = true,
        override val occurredAtMs: Long = System.currentTimeMillis()
    ) : CoreEvent {
        override val eventType: String = "DATABASE_SLOW_QUERY"
        override val sourceComponent: String = "QueryMonitor"
        override fun toPayloadJson(): String = CoreJson.encodeObject(
            linkedMapOf("operationName" to operationName, "durationMs" to durationMs, "thresholdMs" to thresholdMs)
        )
    }

    data class ConfigurationUpdated(
        val key: String,
        val previousValue: String,
        val newValue: String,
        val version: Int,
        val isRollback: Boolean,
        override val eventId: String = UUID.randomUUID().toString(),
        override val entityId: String? = key,
        override val payloadVersion: Int = 1,
        override val correlationId: String? = null,
        override val requiresPersistence: Boolean = true,
        override val occurredAtMs: Long = System.currentTimeMillis()
    ) : CoreEvent {
        override val eventType: String = if (isRollback) "CONFIG_ROLLED_BACK" else "CONFIG_UPDATED"
        override val sourceComponent: String = "ConfigurationManager"
        override fun toPayloadJson(): String = CoreJson.encodeObject(
            linkedMapOf(
                "key" to key,
                "previousValue" to SensitiveDataRedactor.redact(previousValue, 120),
                "newValue" to SensitiveDataRedactor.redact(newValue, 120),
                "version" to version,
                "isRollback" to isRollback
            )
        )
    }

    data class ConfigProfileApplied(
        val previousProfile: String,
        val newProfile: String,
        val initiatedByUser: Boolean,
        override val eventId: String = UUID.randomUUID().toString(),
        override val entityId: String? = newProfile,
        override val payloadVersion: Int = 1,
        override val correlationId: String? = null,
        override val requiresPersistence: Boolean = true,
        override val occurredAtMs: Long = System.currentTimeMillis()
    ) : CoreEvent {
        override val eventType: String = "CONFIG_PROFILE_APPLIED"
        override val sourceComponent: String = "ConfigurationManager"
        override fun toPayloadJson(): String = CoreJson.encodeObject(
            linkedMapOf(
                "previousProfile" to previousProfile,
                "newProfile" to newProfile,
                "initiatedByUser" to initiatedByUser
            )
        )
    }

    data class BackupCompleted(
        val archiveId: String,
        val verified: Boolean,
        val sizeBytes: Long,
        override val eventId: String = UUID.randomUUID().toString(),
        override val entityId: String? = archiveId,
        override val payloadVersion: Int = 1,
        override val correlationId: String? = null,
        override val requiresPersistence: Boolean = true,
        override val occurredAtMs: Long = System.currentTimeMillis()
    ) : CoreEvent {
        override val eventType: String = "BACKUP_COMPLETED"
        override val sourceComponent: String = "BackupCoordinator"
        override fun toPayloadJson(): String = CoreJson.encodeObject(
            linkedMapOf("archiveId" to archiveId, "verified" to verified, "sizeBytes" to sizeBytes)
        )
    }

    data class MemoryPressureSignal(
        val trimLevel: Int,
        override val eventId: String = UUID.randomUUID().toString(),
        override val entityId: String? = "memory",
        override val payloadVersion: Int = 1,
        override val correlationId: String? = null,
        override val requiresPersistence: Boolean = false,
        override val occurredAtMs: Long = System.currentTimeMillis()
    ) : CoreEvent {
        override val eventType: String = "MEMORY_PRESSURE_SIGNAL"
        override val sourceComponent: String = "ZaikoApplication"
        override fun toPayloadJson(): String = CoreJson.encodeObject(linkedMapOf("trimLevel" to trimLevel))
    }

    data class BackgroundTaskStatusChanged(
        val taskCategory: String,
        val status: String,
        val noteCode: String,
        val durationMs: Long = 0L,
        override val eventId: String = UUID.randomUUID().toString(),
        override val entityId: String? = taskCategory,
        override val payloadVersion: Int = 1,
        override val correlationId: String? = null,
        override val requiresPersistence: Boolean = true,
        override val occurredAtMs: Long = System.currentTimeMillis()
    ) : CoreEvent {
        override val eventType: String = "BACKGROUND_TASK_STATUS_CHANGED"
        override val sourceComponent: String = "BackgroundTaskEngine"
        override fun toPayloadJson(): String = CoreJson.encodeObject(
            linkedMapOf(
                "taskCategory" to taskCategory,
                "status" to status,
                "noteCode" to noteCode,
                "durationMs" to durationMs
            )
        )
    }

    data class CoreEngineFailure(
        val engineId: String,
        val errorCode: String,
        val critical: Boolean,
        override val eventId: String = UUID.randomUUID().toString(),
        override val entityId: String? = engineId,
        override val payloadVersion: Int = 1,
        override val correlationId: String? = null,
        override val requiresPersistence: Boolean = true,
        override val occurredAtMs: Long = System.currentTimeMillis()
    ) : CoreEvent {
        override val eventType: String = "CORE_ENGINE_FAILURE"
        override val sourceComponent: String = engineId
        override fun toPayloadJson(): String = CoreJson.encodeObject(
            linkedMapOf("engineId" to engineId, "errorCode" to errorCode, "critical" to critical)
        )
    }

    data class AiRecommendationCreated(
        val recommendationId: String,
        val agentRole: String,
        val analysisType: String,
        override val eventId: String = UUID.randomUUID().toString(),
        override val entityId: String? = recommendationId,
        override val payloadVersion: Int = 1,
        override val correlationId: String? = null,
        override val requiresPersistence: Boolean = true,
        override val occurredAtMs: Long = System.currentTimeMillis()
    ) : CoreEvent {
        override val eventType: String = "AI_RECOMMENDATION_CREATED"
        override val sourceComponent: String = agentRole
        override fun toPayloadJson(): String = CoreJson.encodeObject(
            linkedMapOf(
                "recommendationId" to recommendationId,
                "agentRole" to agentRole,
                "analysisType" to analysisType
            )
        )
    }

    data class ModuleLifecycleChanged(
        val moduleId: String,
        val previousState: String,
        val newState: String,
        val detailCode: String,
        override val eventId: String = UUID.randomUUID().toString(),
        override val entityId: String? = moduleId,
        override val payloadVersion: Int = 1,
        override val correlationId: String? = null,
        override val requiresPersistence: Boolean = true,
        override val occurredAtMs: Long = System.currentTimeMillis()
    ) : CoreEvent {
        override val eventType: String = "MODULE_LIFECYCLE_CHANGED"
        override val sourceComponent: String = "ModuleLifecycleManager"
        override fun toPayloadJson(): String = CoreJson.encodeObject(
            linkedMapOf(
                "moduleId" to moduleId,
                "previousState" to previousState,
                "newState" to newState,
                "detailCode" to detailCode
            )
        )
    }

    data class OperationalDomainEvent(
        override val eventType: String,
        override val sourceComponent: String,
        override val entityId: String?,
        val attributes: Map<String, Any?> = emptyMap(),
        override val eventId: String = UUID.randomUUID().toString(),
        override val payloadVersion: Int = 1,
        override val correlationId: String? = null,
        override val requiresPersistence: Boolean = true,
        override val occurredAtMs: Long = System.currentTimeMillis()
    ) : CoreEvent {
        override fun toPayloadJson(): String = CoreJson.encodeObject(attributes)
    }
}

data class EventOutboxRecord(
    val eventId: String,
    val eventType: String,
    val sourceComponent: String,
    val entityId: String?,
    val payloadVersion: Int,
    val correlationId: String?,
    val payloadJson: String,
    val status: String = STATUS_PENDING,
    val occurredAtMs: Long,
    val processedAtMs: Long? = null
) {
    companion object {
        const val STATUS_PENDING = "PENDING"
        const val STATUS_PROCESSED = "PROCESSED"
        const val STATUS_FAILED = "FAILED"
    }
}

interface EventOutboxStore {
    suspend fun persist(record: EventOutboxRecord): AppResult<Unit>
    suspend fun listPending(limit: Int = 50): List<EventOutboxRecord>
    suspend fun markProcessed(eventId: String, processedAtMs: Long = System.currentTimeMillis()): AppResult<Unit>
    suspend fun countPending(): Int
}

class InMemoryEventOutboxStore : EventOutboxStore {
    private val records = CopyOnWriteArrayList<EventOutboxRecord>()

    override suspend fun persist(record: EventOutboxRecord): AppResult<Unit> {
        records.removeIf { it.eventId == record.eventId }
        records.add(record)
        return AppResult.Success(Unit)
    }

    override suspend fun listPending(limit: Int): List<EventOutboxRecord> =
        records.filter { it.status == EventOutboxRecord.STATUS_PENDING }
            .sortedBy { it.occurredAtMs }
            .take(limit)

    override suspend fun markProcessed(eventId: String, processedAtMs: Long): AppResult<Unit> {
        val idx = records.indexOfFirst { it.eventId == eventId }
        if (idx >= 0) {
            records[idx] = records[idx].copy(
                status = EventOutboxRecord.STATUS_PROCESSED,
                processedAtMs = processedAtMs
            )
        }
        return AppResult.Success(Unit)
    }

    override suspend fun countPending(): Int =
        records.count { it.status == EventOutboxRecord.STATUS_PENDING }

    fun allRecords(): List<EventOutboxRecord> = records.toList()
}

/**
 * Phase 2 Event Engine: typed non-blocking in-memory event bus paired with durable outbox
 * persistence for important operational and core events.
 */
class EventDispatcher(
    private var outboxStore: EventOutboxStore? = null,
    private val persistenceScope: CoroutineScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
) {
    private val _events = MutableSharedFlow<CoreEvent>(
        replay = 16,
        extraBufferCapacity = 64,
        onBufferOverflow = BufferOverflow.DROP_OLDEST
    )
    val events: SharedFlow<CoreEvent> = _events.asSharedFlow()

    private val _persistedEventCount = MutableStateFlow(0L)
    val persistedEventCount: StateFlow<Long> = _persistedEventCount.asStateFlow()

    fun attachOutboxStore(store: EventOutboxStore) {
        this.outboxStore = store
    }

    fun hasOutboxStore(): Boolean = outboxStore != null

    /**
     * Publishes immediately to in-memory observers and asynchronously persists important events
     * if an EventOutboxStore is attached.
     */
    fun publish(event: CoreEvent) {
        _events.tryEmit(event)
        val store = outboxStore
        if (event.requiresPersistence && store != null) {
            persistenceScope.launch {
                val res = store.persist(event.toOutboxRecord())
                if (res is AppResult.Success) {
                    _persistedEventCount.value = _persistedEventCount.value + 1
                }
            }
        }
    }

    /**
     * Publishes to in-memory observers and durably persists before returning (for transactional workflows & tests).
     */
    suspend fun publishAndPersist(event: CoreEvent): AppResult<Unit> {
        _events.tryEmit(event)
        val store = outboxStore ?: return AppResult.Success(Unit)
        val result = store.persist(event.toOutboxRecord())
        if (result is AppResult.Success) {
            _persistedEventCount.value = _persistedEventCount.value + 1
        }
        return result
    }

    suspend fun pendingOutboxEvents(limit: Int = 50): List<EventOutboxRecord> =
        outboxStore?.listPending(limit) ?: emptyList()

    suspend fun acknowledgeOutboxEvent(eventId: String): AppResult<Unit> =
        outboxStore?.markProcessed(eventId) ?: AppResult.Success(Unit)

    private fun CoreEvent.toOutboxRecord(): EventOutboxRecord = EventOutboxRecord(
        eventId = eventId,
        eventType = eventType,
        sourceComponent = sourceComponent,
        entityId = entityId,
        payloadVersion = payloadVersion,
        correlationId = correlationId,
        payloadJson = toPayloadJson(),
        status = EventOutboxRecord.STATUS_PENDING,
        occurredAtMs = occurredAtMs
    )
}
