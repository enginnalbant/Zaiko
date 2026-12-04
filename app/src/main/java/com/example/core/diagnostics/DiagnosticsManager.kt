package com.example.core.diagnostics

import com.example.core.common.ErrorManager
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
    val currentConfigValues: Map<String, String>
)

class DiagnosticsManager(
    private val resourceManager: AdaptiveResourceManager,
    private val dbRepository: DatabaseInfrastructureRepository,
    private val securityEngine: SecurityEngine,
    private val lifecycleManager: LifecycleManager,
    private val errorManager: ErrorManager,
    private val eventDispatcher: EventDispatcher
) {
    private val _coldStartupDurationMs = MutableStateFlow(0L)
    val coldStartupDurationMs: StateFlow<Long> = _coldStartupDurationMs.asStateFlow()

    private val _lastBackupVerified = MutableStateFlow<Boolean?>(null)
    val lastBackupVerified: StateFlow<Boolean?> = _lastBackupVerified.asStateFlow()

    fun recordStartupDuration(durationMs: Long) {
        _coldStartupDurationMs.value = durationMs
    }

    fun recordBackupHealth(verified: Boolean) {
        _lastBackupVerified.value = verified
    }

    fun captureReadOnlySnapshot(currentConfig: Map<String, String>): ReadOnlyDiagnosticSnapshot {
        val componentSnapshots = lifecycleManager.snapshots.value
        val failedIds = componentSnapshots
            .filter { it.state == ComponentState.FAILED || it.state == ComponentState.DEGRADED }
            .map { it.componentId }

        return ReadOnlyDiagnosticSnapshot(
            capturedAtMs = System.currentTimeMillis(),
            coldStartupMs = _coldStartupDurationMs.value,
            device = resourceManager.latestCapabilities.value,
            resourceBudget = resourceManager.currentBudget.value,
            queryMetrics = dbRepository.queryMonitor.metrics.value,
            securityStatus = securityEngine.auditStatus(),
            readyEngineCount = lifecycleManager.readyCount(),
            totalEngineCount = lifecycleManager.totalCount(),
            failedEngineIds = failedIds,
            recentErrorCount = errorManager.recentErrors.value.size,
            lastBackupVerified = _lastBackupVerified.value,
            currentConfigValues = currentConfig
        )
    }
}
