package com.example.core.diagnostics

import com.example.core.common.CoreJson
import com.example.core.common.ErrorManager
import com.example.core.common.ErrorSeverity
import com.example.core.common.SensitiveDataRedactor
import com.example.core.database.DatabaseInfrastructureRepository
import com.example.core.database.QueryMetricsSnapshot
import com.example.core.device.DeviceCapabilities
import com.example.core.events.EventDispatcher
import com.example.core.lifecycle.ComponentState
import com.example.core.lifecycle.LifecycleManager
import com.example.core.resources.AdaptiveResourceManager
import com.example.core.resources.ResourceBudget
import com.example.core.security.SecurityEngine
import com.example.core.security.SecurityStatusSnapshot
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * Structured diagnostic record following Blueprint Section 2.2.D:
 * { "event_type": "database_slow_query", "component": "...", "severity": "warning", "duration_ms": 340, "timestamp": "..." }
 * Sensitive values (passwords, keys, tokens, secrets) are strictly redacted before creation.
 */
data class StructuredDiagnosticRecord(
    val eventType: String,
    val component: String,
    val severity: String,
    val durationMs: Long? = null,
    val timestamp: String,
    val occurredAtMs: Long,
    val metadata: Map<String, String> = emptyMap()
) {
    fun toJson(): String {
        val fields = linkedMapOf<String, Any?>(
            "event_type" to eventType,
            "component" to component,
            "severity" to severity
        )
        if (durationMs != null) {
            fields["duration_ms"] = durationMs
        }
        fields["timestamp"] = timestamp
        metadata.forEach { (k, v) ->
            fields[k] = SensitiveDataRedactor.redact(v, maxLength = 160)
        }
        return CoreJson.encodeObject(fields)
    }
}

data class BackgroundTaskMetrics(
    val totalExecutions: Int = 0,
    val succeededExecutions: Int = 0,
    val failedExecutions: Int = 0,
    val cancelledTasks: Int = 0,
    val averageDurationMs: Long = 0L
)

data class AiInferenceMetrics(
    val totalInvocations: Int = 0,
    val failedInvocations: Int = 0,
    val averageLatencyMs: Long = 0L,
    val lastLatencyMs: Long = 0L,
    val lastModeCode: String = "DISABLED"
)

data class PerformanceTelemetrySnapshot(
    val capturedAtMs: Long,
    val coldStartupMs: Long,
    val queryMetrics: QueryMetricsSnapshot,
    val failedDbTransactions: Int,
    val usedMemoryMb: Long,
    val availableMemoryMb: Long,
    val ramUsageRatio: Float,
    val backgroundTaskMetrics: BackgroundTaskMetrics,
    val aiInferenceMetrics: AiInferenceMetrics,
    val errorFrequenciesByComponent: Map<String, Int>,
    val errorFrequenciesBySeverity: Map<ErrorSeverity, Int>,
    val cacheUsedMb: Int,
    val cacheBudgetMb: Int,
    val appSandboxStorageBytes: Long,
    val databaseSizeBytes: Long
)

/**
 * Read-only diagnostic projection passed to the AI Architecture Supervisor.
 * Never grants direct database handles, filesystem paths, or encryption keys.
 */
data class ReadOnlyDiagnosticSnapshot(
    val capturedAtMs: Long,
    val coldStartupMs: Long,
    val device: DeviceCapabilities?,
    val resourceBudget: ResourceBudget?,
    val queryMetrics: QueryMetricsSnapshot,
    val securityStatus: SecurityStatusSnapshot,
    val readyEngineCount: Int,
    val totalEngineCount: Int,
    val failedEngineIds: List<String>,
    val recentErrorCount: Int,
    val lastBackupVerified: Boolean?,
    val currentConfigValues: Map<String, String>,
    val performanceTelemetry: PerformanceTelemetrySnapshot? = null
)

/**
 * Phase 2 Performance & Diagnostics Engine monitoring all 10 mandated health signals and
 * producing structured, sanitized JSON diagnostic records.
 */
class DiagnosticsManager(
    private val resourceManager: AdaptiveResourceManager,
    private val dbRepository: DatabaseInfrastructureRepository?,
    private val securityEngine: SecurityEngine?,
    private val lifecycleManager: LifecycleManager,
    private val errorManager: ErrorManager,
    private val eventDispatcher: EventDispatcher,
    private val maxStructuredRecords: Int = 200
) {
    private val _coldStartupDurationMs = MutableStateFlow(0L)
    val coldStartupDurationMs: StateFlow<Long> = _coldStartupDurationMs.asStateFlow()

    private val _lastBackupVerified = MutableStateFlow<Boolean?>(null)
    val lastBackupVerified: StateFlow<Boolean?> = _lastBackupVerified.asStateFlow()

    private val _structuredRecords = MutableStateFlow<List<StructuredDiagnosticRecord>>(emptyList())
    val structuredRecords: StateFlow<List<StructuredDiagnosticRecord>> = _structuredRecords.asStateFlow()

    private val _backgroundTaskMetrics = MutableStateFlow(BackgroundTaskMetrics())
    val backgroundTaskMetrics: StateFlow<BackgroundTaskMetrics> = _backgroundTaskMetrics.asStateFlow()

    private val _aiInferenceMetrics = MutableStateFlow(AiInferenceMetrics())
    val aiInferenceMetrics: StateFlow<AiInferenceMetrics> = _aiInferenceMetrics.asStateFlow()

    private val _cacheUsedMb = MutableStateFlow(0)
    val cacheUsedMb: StateFlow<Int> = _cacheUsedMb.asStateFlow()

    private val _sandboxStorageBytes = MutableStateFlow(0L)
    val sandboxStorageBytes: StateFlow<Long> = _sandboxStorageBytes.asStateFlow()

    private val _failedDbTransactions = MutableStateFlow(0)
    val failedDbTransactions: StateFlow<Int> = _failedDbTransactions.asStateFlow()

    private var totalBgDurationMs: Long = 0L
    private var totalAiLatencyMs: Long = 0L

    fun recordStartupDuration(durationMs: Long) {
        _coldStartupDurationMs.value = durationMs
        recordStructuredEvent(
            eventType = "app_startup_completed",
            component = "application_core_controller",
            severity = "info",
            durationMs = durationMs
        )
    }

    fun recordBackupHealth(verified: Boolean) {
        _lastBackupVerified.value = verified
        recordStructuredEvent(
            eventType = if (verified) "backup_verified" else "backup_verification_failed",
            component = "backup_service",
            severity = if (verified) "info" else "error"
        )
    }

    fun recordSlowQuery(operationName: String, durationMs: Long, thresholdMs: Long) {
        recordStructuredEvent(
            eventType = "database_slow_query",
            component = "database_service",
            severity = "warning",
            durationMs = durationMs,
            metadata = mapOf(
                "operation" to operationName,
                "threshold_ms" to thresholdMs.toString()
            )
        )
    }

    fun recordFailedTransaction(component: String, errorCode: String) {
        _failedDbTransactions.value = _failedDbTransactions.value + 1
        recordStructuredEvent(
            eventType = "database_transaction_failed",
            component = component,
            severity = "error",
            metadata = mapOf("error_code" to errorCode)
        )
    }

    fun recordBackgroundTaskExecution(
        category: String,
        succeeded: Boolean,
        durationMs: Long,
        cancelled: Boolean = false
    ) {
        val current = _backgroundTaskMetrics.value
        val nextTotal = if (cancelled) current.totalExecutions else current.totalExecutions + 1
        val nextSucceeded = current.succeededExecutions + if (!cancelled && succeeded) 1 else 0
        val nextFailed = current.failedExecutions + if (!cancelled && !succeeded) 1 else 0
        val nextCancelled = current.cancelledTasks + if (cancelled) 1 else 0
        if (!cancelled) totalBgDurationMs += durationMs.coerceAtLeast(0L)
        val avg = if (nextTotal > 0) totalBgDurationMs / nextTotal else 0L

        _backgroundTaskMetrics.value = BackgroundTaskMetrics(
            totalExecutions = nextTotal,
            succeededExecutions = nextSucceeded,
            failedExecutions = nextFailed,
            cancelledTasks = nextCancelled,
            averageDurationMs = avg
        )

        recordStructuredEvent(
            eventType = when {
                cancelled -> "background_task_cancelled"
                succeeded -> "background_task_succeeded"
                else -> "background_task_failed"
            },
            component = "background_task_engine",
            severity = if (succeeded || cancelled) "info" else "warning",
            durationMs = if (cancelled) null else durationMs,
            metadata = mapOf("task_category" to category)
        )
    }

    fun recordAiInference(
        agentRole: String,
        succeeded: Boolean,
        latencyMs: Long,
        modeCode: String
    ) {
        val current = _aiInferenceMetrics.value
        val nextTotal = current.totalInvocations + 1
        val nextFailed = current.failedInvocations + if (succeeded) 0 else 1
        totalAiLatencyMs += latencyMs.coerceAtLeast(0L)
        val avg = if (nextTotal > 0) totalAiLatencyMs / nextTotal else 0L

        _aiInferenceMetrics.value = AiInferenceMetrics(
            totalInvocations = nextTotal,
            failedInvocations = nextFailed,
            averageLatencyMs = avg,
            lastLatencyMs = latencyMs.coerceAtLeast(0L),
            lastModeCode = modeCode
        )

        recordStructuredEvent(
            eventType = if (succeeded) "ai_inference_completed" else "ai_inference_failed",
            component = agentRole,
            severity = if (succeeded) "info" else "warning",
            durationMs = latencyMs,
            metadata = mapOf("mode" to modeCode)
        )
    }

    fun recordCacheUtilization(usedMb: Int) {
        _cacheUsedMb.value = usedMb.coerceAtLeast(0)
    }

    fun recordSandboxStorageBytes(bytes: Long) {
        _sandboxStorageBytes.value = bytes.coerceAtLeast(0L)
    }

    /**
     * Records a sanitized structured diagnostic event. Secrets/passwords/keys are always redacted.
     */
    fun recordStructuredEvent(
        eventType: String,
        component: String,
        severity: String,
        durationMs: Long? = null,
        metadata: Map<String, String> = emptyMap(),
        occurredAtMs: Long = System.currentTimeMillis()
    ): StructuredDiagnosticRecord {
        val sanitizedMetadata = metadata.mapValues { (_, v) ->
            SensitiveDataRedactor.redact(v, maxLength = 160)
        }
        val record = StructuredDiagnosticRecord(
            eventType = eventType.trim().lowercase(Locale.US),
            component = SensitiveDataRedactor.redact(component.trim(), maxLength = 80),
            severity = severity.trim().lowercase(Locale.US),
            durationMs = durationMs,
            timestamp = formatIsoUtc(occurredAtMs),
            occurredAtMs = occurredAtMs,
            metadata = sanitizedMetadata
        )
        _structuredRecords.value = (_structuredRecords.value + record).takeLast(maxStructuredRecords)
        return record
    }

    fun capturePerformanceTelemetry(): PerformanceTelemetrySnapshot {
        val device = resourceManager.latestCapabilities.value
        val budget = resourceManager.currentBudget.value
        val queryMetrics = dbRepository?.queryMonitor?.metrics?.value ?: QueryMetricsSnapshot()
        val usedMem = if (device != null) (device.totalRamMb - device.availableRamMb).coerceAtLeast(0L) else 0L
        val dbSize = dbRepository?.databaseSizeBytes() ?: 0L

        return PerformanceTelemetrySnapshot(
            capturedAtMs = System.currentTimeMillis(),
            coldStartupMs = _coldStartupDurationMs.value,
            queryMetrics = queryMetrics,
            failedDbTransactions = _failedDbTransactions.value + queryMetrics.failedQueries,
            usedMemoryMb = usedMem,
            availableMemoryMb = device?.availableRamMb ?: 0L,
            ramUsageRatio = device?.ramUsageRatio ?: 0f,
            backgroundTaskMetrics = _backgroundTaskMetrics.value,
            aiInferenceMetrics = _aiInferenceMetrics.value,
            errorFrequenciesByComponent = errorManager.frequencyByComponent(),
            errorFrequenciesBySeverity = errorManager.frequencyBySeverity(),
            cacheUsedMb = _cacheUsedMb.value,
            cacheBudgetMb = budget?.inMemoryCacheLimitMb ?: 32,
            appSandboxStorageBytes = _sandboxStorageBytes.value,
            databaseSizeBytes = dbSize
        )
    }

    fun captureReadOnlySnapshot(currentConfig: Map<String, String>): ReadOnlyDiagnosticSnapshot {
        val componentSnapshots = lifecycleManager.snapshots.value
        val failedIds = componentSnapshots
            .filter { it.state == ComponentState.FAILED || it.state == ComponentState.DEGRADED }
            .map { it.componentId }

        val security = securityEngine?.auditStatus() ?: SecurityStatusSnapshot(
            sandboxIsolated = true,
            keystoreActive = false,
            keystoreProviderName = "UNAVAILABLE_IN_JVM_TEST",
            permissionAuditPassed = true,
            declaredPermissions = emptyList(),
            forbiddenPermissionsDetected = emptyList(),
            dynamicCodeLoadingDisabled = true
        )

        return ReadOnlyDiagnosticSnapshot(
            capturedAtMs = System.currentTimeMillis(),
            coldStartupMs = _coldStartupDurationMs.value,
            device = resourceManager.latestCapabilities.value,
            resourceBudget = resourceManager.currentBudget.value,
            queryMetrics = dbRepository?.queryMonitor?.metrics?.value ?: QueryMetricsSnapshot(),
            securityStatus = security,
            readyEngineCount = lifecycleManager.readyCount(),
            totalEngineCount = lifecycleManager.totalCount(),
            failedEngineIds = failedIds,
            recentErrorCount = errorManager.recentErrors.value.size,
            lastBackupVerified = _lastBackupVerified.value,
            currentConfigValues = currentConfig,
            performanceTelemetry = capturePerformanceTelemetry()
        )
    }

    private fun formatIsoUtc(epochMs: Long): String {
        val sdf = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US)
        sdf.timeZone = TimeZone.getTimeZone("UTC")
        return sdf.format(Date(epochMs))
    }
}
