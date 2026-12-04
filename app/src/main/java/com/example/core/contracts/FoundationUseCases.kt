package com.example.core.contracts

import com.example.architecture.ArchitectureValidationReport
import com.example.architecture.ArchitectureValidator
import com.example.core.ai.inference.StructuredRecommendation
import com.example.core.ai.optimization.AppliedOptimizationReceipt
import com.example.core.ai.optimization.OptimizationExecutor
import com.example.core.ai.supervisor.AiArchitectureSupervisor
import com.example.core.ai.supervisor.SupervisorAnalysisReport
import com.example.core.background.BackgroundTaskRegistry
import com.example.core.background.WorkerCategory
import com.example.core.backup.BackupCoordinator
import com.example.core.backup.BackupExecutionReport
import com.example.core.common.AppResult
import com.example.core.configuration.ConfigEntryState
import com.example.core.configuration.ConfigurationManager
import com.example.core.database.DatabaseInfrastructureRepository
import com.example.core.database.DatabaseIntegrityReport
import com.example.core.diagnostics.DiagnosticsManager

/**
 * Layer 3 Foundation Use Cases enforcing UI -> ViewModel -> UseCase -> Repository -> Database.
 */
class RunHealthCheckUseCase(
    private val dbRepository: DatabaseInfrastructureRepository,
    private val backgroundRegistry: BackgroundTaskRegistry
) : NoArgUseCase<DatabaseIntegrityReport> {
    override suspend operator fun invoke(): AppResult<DatabaseIntegrityReport> {
        val result = dbRepository.runIntegrityCheck()
        when (result) {
            is AppResult.Success -> {
                dbRepository.logDiagnosticEvent(
                    category = "DATABASE_HEALTH",
                    severity = if (result.value.isHealthy) "INFO" else "CRITICAL",
                    eventCode = if (result.value.isHealthy) "HEALTH_CHECK_OK" else "HEALTH_CHECK_FAILED",
                    component = "DatabaseInfrastructureRepository",
                    sanitizedSummary = "PRAGMA quick_check=${result.value.pragmaResult}, schema=v${result.value.schemaVersion}",
                    durationMs = result.value.checkLatencyMs
                )
                backgroundRegistry.recordExecution(
                    category = WorkerCategory.HEALTH,
                    succeeded = result.value.isHealthy,
                    noteCode = if (result.value.isHealthy) "PRAGMA_OK" else "PRAGMA_FAIL"
                )
            }
            is AppResult.Failure -> {
                backgroundRegistry.recordExecution(
                    category = WorkerCategory.HEALTH,
                    succeeded = false,
                    noteCode = result.error.code
                )
            }
        }
        return result
    }
}

class RunEncryptedBackupUseCase(
    private val backupCoordinator: BackupCoordinator,
    private val configurationManager: ConfigurationManager,
    private val diagnosticsManager: DiagnosticsManager,
    private val backgroundRegistry: BackgroundTaskRegistry
) : UseCase<String, BackupExecutionReport> {
    override suspend operator fun invoke(input: String): AppResult<BackupExecutionReport> {
        val configMap = configurationManager.listAll().associate { it.spec.id to it.currentValue }
        val result = backupCoordinator.createAndVerifyBackup(
            recoveryPassword = input,
            configSnapshot = configMap
        )
        when (result) {
            is AppResult.Success -> {
                diagnosticsManager.recordBackupHealth(result.value.restoreDryRunVerified)
                backgroundRegistry.recordExecution(
                    category = WorkerCategory.BACKUP,
                    succeeded = result.value.restoreDryRunVerified,
                    noteCode = if (result.value.restoreDryRunVerified) "BACKUP_VERIFIED" else "BACKUP_VERIFY_FAILED"
                )
            }
            is AppResult.Failure -> {
                diagnosticsManager.recordBackupHealth(false)
                backgroundRegistry.recordExecution(
                    category = WorkerCategory.BACKUP,
                    succeeded = false,
                    noteCode = result.error.code
                )
            }
        }
        return result
    }
}

class RunSupervisorAnalysisUseCase(
    private val diagnosticsManager: DiagnosticsManager,
    private val configurationManager: ConfigurationManager,
    private val architectureValidator: ArchitectureValidator,
    private val supervisor: AiArchitectureSupervisor,
    private val dbRepository: DatabaseInfrastructureRepository
) : NoArgUseCase<SupervisorAnalysisReport> {
    override suspend operator fun invoke(): AppResult<SupervisorAnalysisReport> {
        val configMap = configurationManager.listAll().associate { it.spec.id to it.currentValue }
        val archReport = architectureValidator.validate()
        val snapshot = diagnosticsManager.captureReadOnlySnapshot(configMap)
        val report = supervisor.analyze(snapshot = snapshot, architectureValid = archReport.allPassed)
        dbRepository.logDiagnosticEvent(
            category = "AI_SUPERVISOR",
            severity = "INFO",
            eventCode = "SUPERVISOR_ANALYSIS_COMPLETED",
            component = "AiArchitectureSupervisor",
            sanitizedSummary = "mode=${report.engineModeCode}, recs=${report.recommendations.size}, archOk=${archReport.allPassed}"
        )
        return AppResult.Success(report)
    }
}

class ApplyOptimizationUseCase(
    private val executor: OptimizationExecutor
) : UseCase<StructuredRecommendation, AppliedOptimizationReceipt> {
    override suspend operator fun invoke(input: StructuredRecommendation): AppResult<AppliedOptimizationReceipt> =
        executor.apply(input)
}

data class RollbackRequest(
    val optimizationId: String,
    val settingKey: String
)

class RollbackOptimizationUseCase(
    private val executor: OptimizationExecutor
) : UseCase<RollbackRequest, String> {
    override suspend operator fun invoke(input: RollbackRequest): AppResult<String> =
        executor.rollback(input.optimizationId, input.settingKey)
}

data class ConfigUpdateRequest(
    val key: String,
    val newValue: String
)

class UpdateConfigurationUseCase(
    private val configurationManager: ConfigurationManager
) : UseCase<ConfigUpdateRequest, ConfigEntryState> {
    override suspend operator fun invoke(input: ConfigUpdateRequest): AppResult<ConfigEntryState> =
        configurationManager.update(input.key, input.newValue)
}

class RollbackConfigurationUseCase(
    private val configurationManager: ConfigurationManager
) : UseCase<String, ConfigEntryState> {
    override suspend operator fun invoke(input: String): AppResult<ConfigEntryState> =
        configurationManager.rollback(input)
}

class ValidateArchitectureUseCase(
    private val architectureValidator: ArchitectureValidator
) : NoArgUseCase<ArchitectureValidationReport> {
    override suspend operator fun invoke(): AppResult<ArchitectureValidationReport> =
        AppResult.Success(architectureValidator.validate())
}
