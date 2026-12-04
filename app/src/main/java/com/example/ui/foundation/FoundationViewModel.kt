package com.example.ui.foundation

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.example.architecture.ArchitectureValidationReport
import com.example.bootstrap.BootstrapState
import com.example.bootstrap.DependencyContainer
import com.example.core.ai.inference.StructuredRecommendation
import com.example.core.ai.runtime.AiRuntimeStatus
import com.example.core.ai.supervisor.EvaluatedRecommendation
import com.example.core.ai.supervisor.SupervisorAnalysisReport
import com.example.core.common.AppResult
import com.example.core.configuration.ConfigEntryState
import com.example.core.contracts.ConfigUpdateRequest
import com.example.core.contracts.RollbackRequest
import com.example.core.database.BackupRecordEntity
import com.example.core.database.DatabaseIntegrityReport
import com.example.core.database.DiagnosticEventEntity
import com.example.core.database.QueryMetricsSnapshot
import com.example.core.device.DeviceCapabilities
import com.example.core.resources.ResourceBudget
import com.example.core.security.SecurityStatusSnapshot
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/**
 * Typed feedback events resolved into Turkish strings strictly in the UI layer.
 */
sealed interface FoundationFeedback {
    data class HealthCheckOk(val pragma: String, val latencyMs: Long) : FoundationFeedback
    data class HealthCheckFailed(val errorCode: String) : FoundationFeedback
    data class BackupVerified(val sizeBytes: Long, val hashPrefix: String) : FoundationFeedback
    data class BackupFailed(val errorCode: String) : FoundationFeedback
    data class SupervisorCompleted(val recommendationCount: Int) : FoundationFeedback
    data class OptimizationApplied(val settingKey: String, val newValue: String, val version: Int) : FoundationFeedback
    data class OptimizationRolledBack(val restoredValue: String) : FoundationFeedback
    data class ConfigUpdated(val settingKey: String, val newValue: String) : FoundationFeedback
    data class ConfigRolledBack(val settingKey: String, val restoredValue: String) : FoundationFeedback
    data class ConfigError(val errorCode: String) : FoundationFeedback
    data class ArchitectureValidated(val passed: Int, val total: Int) : FoundationFeedback
    data object TelemetryRefreshed : FoundationFeedback
}

data class FoundationUiState(
    val bootstrapState: BootstrapState = BootstrapState(),
    val registeredServiceCount: Int = 0,
    val deviceCapabilities: DeviceCapabilities? = null,
    val resourceBudget: ResourceBudget? = null,
    val aiRuntimeStatus: AiRuntimeStatus? = null,
    val queryMetrics: QueryMetricsSnapshot = QueryMetricsSnapshot(),
    val securityStatus: SecurityStatusSnapshot? = null,
    val lastIntegrityReport: DatabaseIntegrityReport? = null,
    val backupRecords: List<BackupRecordEntity> = emptyList(),
    val recentDiagnostics: List<DiagnosticEventEntity> = emptyList(),
    val configEntries: List<ConfigEntryState> = emptyList(),
    val configVersion: Int = 1,
    val supervisorReport: SupervisorAnalysisReport? = null,
    val architectureReport: ArchitectureValidationReport? = null,
    val isHealthCheckBusy: Boolean = false,
    val isBackupBusy: Boolean = false,
    val isSupervisorBusy: Boolean = false,
    val isArchitectureBusy: Boolean = false,
    val showBackupDialog: Boolean = false
)

/**
 * Unidirectional StateFlow ViewModel for Zaiko's single foundation host screen.
 * Strictly communicates via Layer 3 Use Cases and read-only Flows — zero direct DAO calls.
 */
class FoundationViewModel(
    private val container: DependencyContainer
) : ViewModel() {

    private val _uiState = MutableStateFlow(FoundationUiState())
    val uiState: StateFlow<FoundationUiState> = _uiState.asStateFlow()

    private val _feedback = MutableSharedFlow<FoundationFeedback>(
        extraBufferCapacity = 8,
        onBufferOverflow = BufferOverflow.DROP_OLDEST
    )
    val feedback: SharedFlow<FoundationFeedback> = _feedback.asSharedFlow()

    init {
        observeCoreFlows()
        ensureBootstrapAndInitialSnapshot()
    }

    private fun observeCoreFlows() {
        viewModelScope.launch {
            container.startupCoordinator.state.collect { boot ->
                _uiState.update {
                    it.copy(
                        bootstrapState = boot,
                        registeredServiceCount = container.serviceRegistry.count(),
                        securityStatus = container.securityEngine.auditStatus()
                    )
                }
            }
        }
        viewModelScope.launch {
            container.adaptiveResourceManager.latestCapabilities.collect { caps ->
                _uiState.update { it.copy(deviceCapabilities = caps) }
            }
        }
        viewModelScope.launch {
            container.adaptiveResourceManager.currentBudget.collect { budget ->
                _uiState.update { it.copy(resourceBudget = budget) }
            }
        }
        viewModelScope.launch {
            container.aiRuntimeManager.status.collect { status ->
                _uiState.update { it.copy(aiRuntimeStatus = status) }
            }
        }
        viewModelScope.launch {
            container.queryMonitor.metrics.collect { metrics ->
                _uiState.update { it.copy(queryMetrics = metrics) }
            }
        }
        viewModelScope.launch {
            container.configurationManager.entries.collect { entryMap ->
                val sorted = entryMap.values.sortedWith(compareBy({ it.spec.domain.ordinal }, { it.spec.id }))
                _uiState.update {
                    it.copy(
                        configEntries = sorted,
                        configVersion = container.configurationManager.configVersion.value
                    )
                }
            }
        }
        viewModelScope.launch {
            container.dbRepository.backupRecords.collect { records ->
                _uiState.update { it.copy(backupRecords = records) }
            }
        }
        viewModelScope.launch {
            container.dbRepository.recentDiagnostics.collect { logs ->
                _uiState.update { it.copy(recentDiagnostics = logs) }
            }
        }
    }

    private fun ensureBootstrapAndInitialSnapshot() {
        viewModelScope.launch {
            if (!container.coreController.isInfrastructureReady()) {
                container.coreController.initialize()
            }
            val archResult = container.validateArchitectureUseCase()
            if (archResult is AppResult.Success) {
                _uiState.update {
                    it.copy(
                        architectureReport = archResult.value,
                        securityStatus = container.securityEngine.auditStatus(),
                        registeredServiceCount = container.serviceRegistry.count()
                    )
                }
            }
        }
    }

    fun refreshTelemetry() {
        viewModelScope.launch {
            val (_, budget) = container.adaptiveResourceManager.refresh()
            container.backgroundTaskEngine.evaluateResourceBudget(budget)
            val modelsEnabled = container.configurationManager.getBoolean(
                com.example.core.configuration.ConfigurationManager.KEY_AI_MODELS_ENABLED
            )
            container.aiRuntimeManager.evaluateAllAgents(budget, modelsEnabled = modelsEnabled)
            _uiState.update {
                it.copy(
                    securityStatus = container.securityEngine.auditStatus(),
                    registeredServiceCount = container.serviceRegistry.count()
                )
            }
            _feedback.tryEmit(FoundationFeedback.TelemetryRefreshed)
        }
    }

    fun runHealthCheck() {
        if (_uiState.value.isHealthCheckBusy) return
        viewModelScope.launch {
            _uiState.update { it.copy(isHealthCheckBusy = true) }
            when (val result = container.runHealthCheckUseCase()) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(lastIntegrityReport = result.value) }
                    _feedback.tryEmit(
                        FoundationFeedback.HealthCheckOk(
                            pragma = result.value.pragmaResult,
                            latencyMs = result.value.checkLatencyMs
                        )
                    )
                }
                is AppResult.Failure -> {
                    _feedback.tryEmit(FoundationFeedback.HealthCheckFailed(result.error.code))
                }
            }
            _uiState.update { it.copy(isHealthCheckBusy = false) }
        }
    }

    fun openBackupDialog() {
        _uiState.update { it.copy(showBackupDialog = true) }
    }

    fun dismissBackupDialog() {
        _uiState.update { it.copy(showBackupDialog = false) }
    }

    fun runEncryptedBackup(password: String) {
        if (_uiState.value.isBackupBusy) return
        viewModelScope.launch {
            _uiState.update { it.copy(isBackupBusy = true, showBackupDialog = false) }
            when (val result = container.runEncryptedBackupUseCase(password)) {
                is AppResult.Success -> {
                    _feedback.tryEmit(
                        FoundationFeedback.BackupVerified(
                            sizeBytes = result.value.sizeBytes,
                            hashPrefix = result.value.sha256Hex.take(12)
                        )
                    )
                }
                is AppResult.Failure -> {
                    _feedback.tryEmit(FoundationFeedback.BackupFailed(result.error.code))
                }
            }
            _uiState.update { it.copy(isBackupBusy = false) }
        }
    }

    fun runSupervisorAnalysis() {
        if (_uiState.value.isSupervisorBusy) return
        viewModelScope.launch {
            _uiState.update { it.copy(isSupervisorBusy = true) }
            when (val result = container.runSupervisorAnalysisUseCase()) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(supervisorReport = result.value) }
                    _feedback.tryEmit(FoundationFeedback.SupervisorCompleted(result.value.recommendations.size))
                }
                is AppResult.Failure -> {
                    _feedback.tryEmit(FoundationFeedback.ConfigError(result.error.code))
                }
            }
            _uiState.update { it.copy(isSupervisorBusy = false) }
        }
    }

    fun applyRecommendation(recommendation: StructuredRecommendation) {
        viewModelScope.launch {
            when (val result = container.applyOptimizationUseCase(recommendation)) {
                is AppResult.Success -> {
                    val receipt = result.value
                    _uiState.update { state ->
                        val updatedReport = state.supervisorReport?.let { report ->
                            report.copy(
                                recommendations = report.recommendations.map { item ->
                                    if (item.recommendation.id == recommendation.id) {
                                        item.copy(appliedOptimizationId = receipt.optimizationId, rolledBack = false)
                                    } else item
                                }
                            )
                        }
                        state.copy(supervisorReport = updatedReport)
                    }
                    _feedback.tryEmit(
                        FoundationFeedback.OptimizationApplied(
                            settingKey = receipt.settingKey,
                            newValue = receipt.appliedValue,
                            version = receipt.newConfigVersion
                        )
                    )
                }
                is AppResult.Failure -> {
                    _feedback.tryEmit(FoundationFeedback.ConfigError(result.error.code))
                }
            }
        }
    }

    fun rollbackRecommendation(item: EvaluatedRecommendation) {
        val optId = item.appliedOptimizationId ?: return
        val settingKey = item.recommendation.targetSettingKey ?: return
        viewModelScope.launch {
            when (val result = container.rollbackOptimizationUseCase(RollbackRequest(optId, settingKey))) {
                is AppResult.Success -> {
                    _uiState.update { state ->
                        val updatedReport = state.supervisorReport?.let { report ->
                            report.copy(
                                recommendations = report.recommendations.map { rec ->
                                    if (rec.recommendation.id == item.recommendation.id) {
                                        rec.copy(rolledBack = true)
                                    } else rec
                                }
                            )
                        }
                        state.copy(supervisorReport = updatedReport)
                    }
                    _feedback.tryEmit(FoundationFeedback.OptimizationRolledBack(result.value))
                }
                is AppResult.Failure -> {
                    _feedback.tryEmit(FoundationFeedback.ConfigError(result.error.code))
                }
            }
        }
    }

    fun stepIntConfiguration(key: String, delta: Int) {
        val currentVal = container.configurationManager.getInt(key)
        val proposed = (currentVal + delta).toString()
        viewModelScope.launch {
            when (val result = container.updateConfigurationUseCase(ConfigUpdateRequest(key, proposed))) {
                is AppResult.Success -> {
                    _feedback.tryEmit(FoundationFeedback.ConfigUpdated(key, result.value.currentValue))
                }
                is AppResult.Failure -> {
                    _feedback.tryEmit(FoundationFeedback.ConfigError(result.error.code))
                }
            }
        }
    }

    fun rollbackConfiguration(key: String) {
        viewModelScope.launch {
            when (val result = container.rollbackConfigurationUseCase(key)) {
                is AppResult.Success -> {
                    _feedback.tryEmit(FoundationFeedback.ConfigRolledBack(key, result.value.currentValue))
                }
                is AppResult.Failure -> {
                    _feedback.tryEmit(FoundationFeedback.ConfigError(result.error.code))
                }
            }
        }
    }

    fun runArchitectureValidation() {
        if (_uiState.value.isArchitectureBusy) return
        viewModelScope.launch {
            _uiState.update { it.copy(isArchitectureBusy = true) }
            when (val result = container.validateArchitectureUseCase()) {
                is AppResult.Success -> {
                    val report = result.value
                    _uiState.update { it.copy(architectureReport = report) }
                    val passedCount = report.checks.count { it.passed }
                    _feedback.tryEmit(FoundationFeedback.ArchitectureValidated(passedCount, report.checks.size))
                }
                is AppResult.Failure -> {
                    _feedback.tryEmit(FoundationFeedback.ConfigError(result.error.code))
                }
            }
            _uiState.update { it.copy(isArchitectureBusy = false) }
        }
    }

    class Factory(private val container: DependencyContainer) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            return FoundationViewModel(container) as T
        }
    }
}
