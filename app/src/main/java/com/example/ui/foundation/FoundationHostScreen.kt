package com.example.ui.foundation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.R
import com.example.localization.TurkishLocalization
import com.example.ui.theme.LocalZaikoDesignSystem

/**
 * Single Turkish foundation host screen for Zaiko (Phase 1).
 * No feature pages, stock tables, or multi-screen navigation exist in this foundation phase.
 */
@Composable
fun FoundationHostScreen(
    viewModel: FoundationViewModel
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }
    val context = LocalContext.current
    val tokens = LocalZaikoDesignSystem.current

    LaunchedEffect(viewModel) {
        viewModel.feedback.collect { event ->
            val message = when (event) {
                is FoundationFeedback.HealthCheckOk ->
                    context.getString(R.string.msg_health_check_ok, event.pragma, event.latencyMs)
                is FoundationFeedback.HealthCheckFailed ->
                    context.getString(R.string.msg_health_check_failed, event.errorCode)
                is FoundationFeedback.BackupVerified ->
                    context.getString(
                        R.string.msg_backup_ok,
                        TurkishLocalization.formatBytes(event.sizeBytes),
                        event.hashPrefix
                    )
                is FoundationFeedback.BackupFailed ->
                    context.getString(R.string.msg_backup_failed, event.errorCode)
                is FoundationFeedback.SupervisorCompleted ->
                    context.getString(R.string.msg_supervisor_ok, event.recommendationCount)
                is FoundationFeedback.OptimizationApplied ->
                    context.getString(R.string.msg_optimization_applied, event.settingKey, event.newValue, event.version)
                is FoundationFeedback.OptimizationRolledBack ->
                    context.getString(R.string.msg_optimization_rolled_back, event.restoredValue)
                is FoundationFeedback.ConfigUpdated ->
                    context.getString(R.string.msg_config_updated, event.settingKey, event.newValue)
                is FoundationFeedback.ConfigRolledBack ->
                    context.getString(R.string.msg_config_rolled_back, event.settingKey, event.restoredValue)
                is FoundationFeedback.ConfigError ->
                    context.getString(R.string.msg_config_error, event.errorCode)
                is FoundationFeedback.ArchitectureValidated ->
                    context.getString(R.string.msg_arch_audit_ok, event.passed, event.total)
                FoundationFeedback.TelemetryRefreshed ->
                    context.getString(R.string.msg_telemetry_refreshed)
            }
            snackbarHostState.showSnackbar(message)
        }
    }

    Scaffold(
        modifier = Modifier
            .fillMaxSize()
            .testTag("foundation_host_screen"),
        contentWindowInsets = WindowInsets.safeDrawing,
        snackbarHost = { SnackbarHost(hostState = snackbarHostState) }
    ) { innerPadding ->
        BoxWithConstraints(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentAlignment = Alignment.TopCenter
        ) {
            val maxContentWidth = tokens.adaptive.maxSingleColumnWidth
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .widthIn(max = maxContentWidth)
            ) {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(tokens.spacing.md),
                    verticalArrangement = Arrangement.spacedBy(tokens.spacing.md)
                ) {
                    item(key = "hero") {
                        HeroFoundationHeader(
                            uiState = uiState,
                            onRefreshClick = viewModel::refreshTelemetry
                        )
                    }
                    item(key = "actions") {
                        VerificationActionsCard(
                            uiState = uiState,
                            onRunHealthCheck = viewModel::runHealthCheck,
                            onOpenBackupDialog = viewModel::openBackupDialog,
                            onRunSupervisor = viewModel::runSupervisorAnalysis,
                            onRunArchitectureAudit = viewModel::runArchitectureValidation
                        )
                    }
                    item(key = "device") {
                        DeviceIntelligenceCard(
                            capabilities = uiState.deviceCapabilities,
                            budget = uiState.resourceBudget
                        )
                    }
                    item(key = "supervisor") {
                        SupervisorPolicyCard(
                            report = uiState.supervisorReport,
                            onApply = viewModel::applyRecommendation,
                            onRollback = viewModel::rollbackRecommendation
                        )
                    }
                    item(key = "config") {
                        DynamicConfigCard(
                            entries = uiState.configEntries,
                            configVersion = uiState.configVersion,
                            onStepInt = viewModel::stepIntConfiguration,
                            onRollback = viewModel::rollbackConfiguration
                        )
                    }
                    item(key = "telemetry") {
                        InfrastructureTelemetryCard(
                            queryMetrics = uiState.queryMetrics,
                            securityStatus = uiState.securityStatus,
                            backupRecords = uiState.backupRecords
                        )
                    }
                    item(key = "architecture") {
                        ArchitectureManifestCard(report = uiState.architectureReport)
                    }
                }
            }
        }
    }

    if (uiState.showBackupDialog) {
        EncryptedBackupPasswordDialog(
            onDismiss = viewModel::dismissBackupDialog,
            onConfirm = viewModel::runEncryptedBackup
        )
    }
}
