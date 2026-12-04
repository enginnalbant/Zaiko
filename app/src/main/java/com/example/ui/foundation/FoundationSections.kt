package com.example.ui.foundation

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.spring
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.EnhancedEncryption
import androidx.compose.material.icons.filled.Error
import androidx.compose.material.icons.filled.HealthAndSafety
import androidx.compose.material.icons.filled.Memory
import androidx.compose.material.icons.filled.Psychology
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Restore
import androidx.compose.material.icons.filled.Security
import androidx.compose.material.icons.filled.Storage
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.filled.VerifiedUser
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material.icons.outlined.Architecture
import androidx.compose.material.icons.outlined.CloudOff
import androidx.compose.material.icons.outlined.Code
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.architecture.ArchitectureValidationReport
import com.example.core.ai.inference.StructuredRecommendation
import com.example.core.ai.supervisor.AreaHealthStatus
import com.example.core.ai.supervisor.EvaluatedRecommendation
import com.example.core.ai.supervisor.SupervisionArea
import com.example.core.ai.supervisor.SupervisorAnalysisReport
import com.example.core.backup.PortableBackupCrypto
import com.example.core.configuration.ConfigEntryState
import com.example.core.configuration.ConfigValueType
import com.example.core.database.BackupRecordEntity
import com.example.core.database.QueryMetricsSnapshot
import com.example.core.device.DeviceCapabilities
import com.example.core.device.NetworkState
import com.example.core.device.ThermalLevel
import com.example.core.policy.PolicyVerdict
import com.example.core.resources.OperatingProfile
import com.example.core.resources.ResourceBudget
import com.example.core.resources.ResourcePressure
import com.example.core.security.SecurityStatusSnapshot
import com.example.localization.TurkishLocalization
import com.example.ui.theme.LocalZaikoDesignSystem
import com.example.ui.theme.ZaikoMonoStyles

@Composable
fun HeroFoundationHeader(
    uiState: FoundationUiState,
    onRefreshClick: () -> Unit
) {
    val tokens = LocalZaikoDesignSystem.current
    val heroBrush = Brush.linearGradient(
        colors = listOf(tokens.semantic.heroGradientStart, tokens.semantic.heroGradientEnd)
    )

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(MaterialTheme.shapes.large)
            .background(heroBrush)
            .padding(tokens.spacing.md)
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(tokens.spacing.sm)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(tokens.spacing.xs),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        StatusChip(
                            text = stringResource(R.string.phase_badge),
                            containerColor = Color.White.copy(alpha = 0.14f),
                            contentColor = Color.White
                        )
                        StatusChip(
                            text = stringResource(R.string.offline_ready_badge),
                            containerColor = tokens.semantic.healthy.copy(alpha = 0.28f),
                            contentColor = Color.White,
                            icon = Icons.Outlined.CloudOff
                        )
                    }
                    Spacer(modifier = Modifier.height(tokens.spacing.xs))
                    Text(
                        text = stringResource(R.string.app_name),
                        style = MaterialTheme.typography.headlineMedium,
                        color = Color.White
                    )
                    Text(
                        text = stringResource(R.string.host_subtitle),
                        style = MaterialTheme.typography.bodySmall,
                        color = Color.White.copy(alpha = 0.82f)
                    )
                }

                IconButton(
                    onClick = onRefreshClick,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("refresh_telemetry_button")
                ) {
                    Icon(
                        imageVector = Icons.Filled.Refresh,
                        contentDescription = stringResource(R.string.cd_refresh_telemetry),
                        tint = Color.White
                    )
                }
            }

            HorizontalDivider(color = Color.White.copy(alpha = 0.16f))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(tokens.spacing.xs)
            ) {
                HeroMetricTile(
                    label = stringResource(R.string.metric_cold_startup),
                    value = TurkishLocalization.formatDurationMs(uiState.bootstrapState.totalColdStartupMs),
                    modifier = Modifier.weight(1f)
                )
                HeroMetricTile(
                    label = stringResource(R.string.metric_active_services),
                    value = uiState.registeredServiceCount.toString(),
                    modifier = Modifier.weight(1f)
                )
                HeroMetricTile(
                    label = stringResource(R.string.metric_schema_version),
                    value = "v${com.example.core.database.ZaikoFoundationDatabase.CURRENT_SCHEMA_VERSION}",
                    modifier = Modifier.weight(1f)
                )
            }

            val profileLabel = when (uiState.resourceBudget?.operatingProfile) {
                OperatingProfile.PROFILE_A_FULL_AI -> stringResource(R.string.profile_a_label)
                OperatingProfile.PROFILE_B_RESTRICTED_AI -> stringResource(R.string.profile_b_label)
                else -> stringResource(R.string.profile_c_label)
            }
            val pressureLabel = when (uiState.resourceBudget?.pressure) {
                ResourcePressure.NORMAL -> stringResource(R.string.pressure_normal)
                ResourcePressure.MODERATE -> stringResource(R.string.pressure_moderate)
                ResourcePressure.CONSTRAINED -> stringResource(R.string.pressure_constrained)
                ResourcePressure.CRITICAL -> stringResource(R.string.pressure_critical)
                null -> stringResource(R.string.status_unknown)
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = profileLabel,
                    style = MaterialTheme.typography.titleSmall,
                    color = Color.White,
                    modifier = Modifier.testTag("active_profile_label")
                )
                StatusChip(
                    text = pressureLabel,
                    containerColor = Color.White.copy(alpha = 0.16f),
                    contentColor = Color.White
                )
            }
        }
    }
}

@Composable
private fun HeroMetricTile(
    label: String,
    value: String,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier,
        shape = MaterialTheme.shapes.small,
        color = Color.White.copy(alpha = 0.10f)
    ) {
        Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp)) {
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                color = Color.White.copy(alpha = 0.78f),
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Spacer(modifier = Modifier.height(2.dp))
            Text(
                text = value,
                style = ZaikoMonoStyles.metricValue,
                color = Color.White
            )
        }
    }
}

@Composable
fun VerificationActionsCard(
    uiState: FoundationUiState,
    onRunHealthCheck: () -> Unit,
    onOpenBackupDialog: () -> Unit,
    onRunSupervisor: () -> Unit,
    onRunArchitectureAudit: () -> Unit
) {
    val tokens = LocalZaikoDesignSystem.current
    ElevatedCard(
        modifier = Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.medium
    ) {
        Column(
            modifier = Modifier.padding(tokens.spacing.md),
            verticalArrangement = Arrangement.spacedBy(tokens.spacing.sm)
        ) {
            SectionTitleRow(
                icon = Icons.Filled.VerifiedUser,
                title = stringResource(R.string.section_verification_actions)
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(tokens.spacing.xs)
            ) {
                ActionButton(
                    label = stringResource(R.string.action_health_check),
                    icon = Icons.Filled.HealthAndSafety,
                    busy = uiState.isHealthCheckBusy,
                    onClick = onRunHealthCheck,
                    modifier = Modifier
                        .weight(1f)
                        .testTag("run_health_check_button")
                )
                ActionButton(
                    label = stringResource(R.string.action_encrypted_backup),
                    icon = Icons.Filled.EnhancedEncryption,
                    busy = uiState.isBackupBusy,
                    onClick = onOpenBackupDialog,
                    modifier = Modifier
                        .weight(1f)
                        .testTag("open_backup_dialog_button")
                )
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(tokens.spacing.xs)
            ) {
                ActionButton(
                    label = stringResource(R.string.action_supervisor_analysis),
                    icon = Icons.Filled.Psychology,
                    busy = uiState.isSupervisorBusy,
                    onClick = onRunSupervisor,
                    modifier = Modifier
                        .weight(1f)
                        .testTag("run_supervisor_button")
                )
                ActionButton(
                    label = stringResource(R.string.action_architecture_audit),
                    icon = Icons.Outlined.Architecture,
                    busy = uiState.isArchitectureBusy,
                    onClick = onRunArchitectureAudit,
                    modifier = Modifier
                        .weight(1f)
                        .testTag("run_architecture_validation_button")
                )
            }
        }
    }
}

@Composable
private fun ActionButton(
    label: String,
    icon: ImageVector,
    busy: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    FilledTonalButton(
        onClick = onClick,
        enabled = !busy,
        modifier = modifier.height(52.dp),
        shape = MaterialTheme.shapes.small
    ) {
        if (busy) {
            CircularProgressIndicator(
                modifier = Modifier.size(18.dp),
                strokeWidth = 2.dp
            )
        } else {
            Icon(
                imageVector = icon,
                contentDescription = null,
                modifier = Modifier.size(18.dp)
            )
        }
        Spacer(modifier = Modifier.width(6.dp))
        Text(
            text = label,
            style = MaterialTheme.typography.labelLarge,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
fun DeviceIntelligenceCard(
    capabilities: DeviceCapabilities?,
    budget: ResourceBudget?
) {
    val tokens = LocalZaikoDesignSystem.current
    OutlinedCard(
        modifier = Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.medium,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
    ) {
        Column(
            modifier = Modifier.padding(tokens.spacing.md),
            verticalArrangement = Arrangement.spacedBy(tokens.spacing.sm)
        ) {
            SectionTitleRow(
                icon = Icons.Filled.Memory,
                title = stringResource(R.string.section_device_intelligence)
            )

            if (capabilities != null) {
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            text = stringResource(R.string.label_memory_usage),
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Text(
                            text = stringResource(
                                R.string.label_ram_detail,
                                TurkishLocalization.formatMegabytes(capabilities.availableRamMb),
                                TurkishLocalization.formatMegabytes(capabilities.totalRamMb)
                            ),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                    }
                    LinearProgressIndicator(
                        progress = { capabilities.ramUsageRatio },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(8.dp)
                            .clip(MaterialTheme.shapes.extraSmall),
                        color = if (capabilities.ramUsageRatio > 0.8f) {
                            tokens.semantic.warning
                        } else {
                            MaterialTheme.colorScheme.primary
                        }
                    )
                }

                MetricKeyValueRow(
                    label = stringResource(R.string.label_android_api),
                    value = "API ${capabilities.apiLevel} (Android ${capabilities.androidRelease})"
                )
                MetricKeyValueRow(
                    label = stringResource(R.string.label_cpu_abi),
                    value = "${stringResource(R.string.label_cpu_cores_value, capabilities.cpuCoreCount)} • ${capabilities.supportedAbis.firstOrNull() ?: "N/A"}"
                )
                MetricKeyValueRow(
                    label = stringResource(R.string.label_gpu_accel),
                    value = if (capabilities.gpuAccelerationCapable) {
                        "${stringResource(R.string.status_supported)} (${capabilities.glesVersionHex})"
                    } else {
                        stringResource(R.string.status_cpu_fallback)
                    }
                )
                MetricKeyValueRow(
                    label = stringResource(R.string.label_storage),
                    value = "${TurkishLocalization.formatMegabytes(capabilities.availableStorageMb)} / ${TurkishLocalization.formatMegabytes(capabilities.totalStorageMb)}"
                )
                val batteryText = if (capabilities.batteryLevelPercent >= 0) {
                    val stateLabel = if (capabilities.isCharging) {
                        stringResource(R.string.status_charging)
                    } else {
                        stringResource(R.string.status_on_battery)
                    }
                    "%${capabilities.batteryLevelPercent} • $stateLabel"
                } else {
                    stringResource(R.string.status_unknown)
                }
                MetricKeyValueRow(
                    label = stringResource(R.string.label_battery),
                    value = batteryText
                )
                MetricKeyValueRow(
                    label = stringResource(R.string.label_thermal),
                    value = thermalLabel(capabilities.thermalLevel)
                )
                MetricKeyValueRow(
                    label = stringResource(R.string.label_network),
                    value = networkLabel(capabilities.networkState)
                )
            }

            if (budget != null) {
                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(tokens.spacing.xs)
                ) {
                    BudgetChip(
                        label = stringResource(R.string.label_cache_budget),
                        value = "${budget.inMemoryCacheLimitMb} MB",
                        modifier = Modifier.weight(1f)
                    )
                    BudgetChip(
                        label = stringResource(R.string.label_bg_jobs),
                        value = "${budget.maxConcurrentBackgroundJobs}",
                        modifier = Modifier.weight(1f)
                    )
                    BudgetChip(
                        label = stringResource(R.string.label_db_parallel),
                        value = "${budget.maxDbParallelQueries}",
                        modifier = Modifier.weight(1f)
                    )
                }
                MetricKeyValueRow(
                    label = stringResource(R.string.label_ai_backend),
                    value = budget.aiPreferredBackend
                )
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SupervisorPolicyCard(
    report: SupervisorAnalysisReport?,
    onApply: (StructuredRecommendation) -> Unit,
    onRollback: (EvaluatedRecommendation) -> Unit
) {
    val tokens = LocalZaikoDesignSystem.current
    OutlinedCard(
        modifier = Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.medium,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
    ) {
        Column(
            modifier = Modifier.padding(tokens.spacing.md),
            verticalArrangement = Arrangement.spacedBy(tokens.spacing.sm)
        ) {
            SectionTitleRow(
                icon = Icons.Filled.Psychology,
                title = stringResource(R.string.section_ai_supervisor)
            )
            Surface(
                shape = MaterialTheme.shapes.small,
                color = MaterialTheme.colorScheme.surfaceVariant
            ) {
                Text(
                    text = stringResource(R.string.ai_runtime_contract_summary),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                )
            }

            if (report == null) {
                Text(
                    text = stringResource(R.string.ai_supervisor_empty_hint),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            } else {
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    report.areaStatuses.forEach { areaStatus ->
                        val (bg, fg) = when (areaStatus.status) {
                            AreaHealthStatus.HEALTHY -> tokens.semantic.healthyContainer to tokens.semantic.healthy
                            AreaHealthStatus.ATTENTION -> tokens.semantic.warningContainer to tokens.semantic.warning
                            AreaHealthStatus.CRITICAL -> tokens.semantic.criticalContainer to tokens.semantic.critical
                        }
                        StatusChip(
                            text = supervisionAreaLabel(areaStatus.area),
                            containerColor = bg,
                            contentColor = fg
                        )
                    }
                }

                report.recommendations.forEach { evaluated ->
                    RecommendationCard(
                        item = evaluated,
                        onApply = { onApply(evaluated.recommendation) },
                        onRollback = { onRollback(evaluated) }
                    )
                }
            }
        }
    }
}

@Composable
private fun RecommendationCard(
    item: EvaluatedRecommendation,
    onApply: () -> Unit,
    onRollback: () -> Unit
) {
    val tokens = LocalZaikoDesignSystem.current
    var showJson by remember(item.recommendation.id) { mutableStateOf(false) }

    val (verdictLabel, verdictBg, verdictFg) = when (item.policyEvaluation.verdict) {
        PolicyVerdict.PERMITTED_WITH_APPROVAL -> Triple(
            stringResource(R.string.verdict_permitted),
            tokens.semantic.healthyContainer,
            tokens.semantic.healthy
        )
        PolicyVerdict.ADVISORY_ONLY -> Triple(
            stringResource(R.string.verdict_advisory),
            MaterialTheme.colorScheme.primaryContainer,
            MaterialTheme.colorScheme.onPrimaryContainer
        )
        PolicyVerdict.BLOCKED_PROTECTED_DOMAIN -> Triple(
            stringResource(R.string.verdict_blocked_protected),
            tokens.semantic.criticalContainer,
            tokens.semantic.critical
        )
        PolicyVerdict.BLOCKED_IMMUTABLE_SETTING -> Triple(
            stringResource(R.string.verdict_blocked_immutable),
            tokens.semantic.warningContainer,
            tokens.semantic.warning
        )
        PolicyVerdict.BLOCKED_OUT_OF_BOUNDS -> Triple(
            stringResource(R.string.verdict_blocked_bounds),
            tokens.semantic.criticalContainer,
            tokens.semantic.critical
        )
    }

    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .testTag("recommendation_card_${item.recommendation.component}"),
        shape = MaterialTheme.shapes.small,
        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = item.recommendation.issue,
                    style = ZaikoMonoStyles.metricValue,
                    color = MaterialTheme.colorScheme.onSurface,
                    modifier = Modifier.weight(1f)
                )
                StatusChip(text = verdictLabel, containerColor = verdictBg, contentColor = verdictFg)
            }

            if (item.recommendation.targetSettingKey != null && item.recommendation.proposedValue != null) {
                Text(
                    text = "${item.recommendation.targetSettingKey} → ${item.recommendation.proposedValue}",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.primary
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                TextButton(
                    onClick = { showJson = !showJson },
                    modifier = Modifier.minimumInteractiveComponentSize()
                ) {
                    Icon(Icons.Outlined.Code, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text(stringResource(R.string.btn_view_json))
                }

                Spacer(modifier = Modifier.weight(1f))

                if (item.policyEvaluation.canExecuteConfigChange) {
                    if (item.appliedOptimizationId == null || item.rolledBack) {
                        Button(
                            onClick = onApply,
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("apply_recommendation_button")
                        ) {
                            Text(stringResource(R.string.btn_apply_optimization))
                        }
                    } else {
                        OutlinedButton(
                            onClick = onRollback,
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("rollback_recommendation_button")
                        ) {
                            Icon(Icons.Filled.Restore, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(4.dp))
                            Text(stringResource(R.string.btn_rollback_optimization))
                        }
                    }
                }
            }

            AnimatedVisibility(
                visible = showJson,
                enter = expandVertically(spring()) + fadeIn(),
                exit = shrinkVertically(spring()) + fadeOut()
            ) {
                Surface(
                    shape = MaterialTheme.shapes.extraSmall,
                    color = MaterialTheme.colorScheme.surface
                ) {
                    Text(
                        text = item.recommendation.rawJson,
                        style = ZaikoMonoStyles.codeBlock,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(8.dp)
                    )
                }
            }
        }
    }
}

@Composable
fun DynamicConfigCard(
    entries: List<ConfigEntryState>,
    configVersion: Int,
    onStepInt: (String, Int) -> Unit,
    onRollback: (String) -> Unit
) {
    val tokens = LocalZaikoDesignSystem.current
    OutlinedCard(
        modifier = Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.medium,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
    ) {
        Column(
            modifier = Modifier.padding(tokens.spacing.md),
            verticalArrangement = Arrangement.spacedBy(tokens.spacing.sm)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                SectionTitleRow(
                    icon = Icons.Filled.Tune,
                    title = stringResource(R.string.section_dynamic_config),
                    modifier = Modifier.weight(1f)
                )
                StatusChip(
                    text = stringResource(R.string.config_version_badge, configVersion),
                    containerColor = MaterialTheme.colorScheme.primaryContainer,
                    contentColor = MaterialTheme.colorScheme.onPrimaryContainer
                )
            }

            entries.forEachIndexed { idx, entry ->
                if (idx > 0) {
                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f))
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = entry.spec.id,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        val boundsHint = if (entry.spec.minInt != null && entry.spec.maxInt != null) {
                            "${entry.spec.domain.name} • v${entry.version} • ${stringResource(R.string.label_bounds, entry.spec.minInt, entry.spec.maxInt)}"
                        } else {
                            "${entry.spec.domain.name} • v${entry.version}"
                        }
                        Text(
                            text = boundsHint,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }

                    Row(
                        horizontalArrangement = Arrangement.spacedBy(4.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        if (entry.spec.valueType == ConfigValueType.INT && entry.spec.aiModifiable) {
                            val step = if ((entry.spec.maxInt ?: 0) >= 64) 8 else 1
                            FilledTonalIconButton(
                                onClick = { onStepInt(entry.spec.id, -step) },
                                modifier = Modifier.size(36.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Remove,
                                    contentDescription = stringResource(R.string.cd_decrease_setting),
                                    modifier = Modifier.size(16.dp)
                                )
                            }
                            Text(
                                text = entry.currentValue,
                                style = ZaikoMonoStyles.metricValue,
                                color = MaterialTheme.colorScheme.primary,
                                modifier = Modifier.padding(horizontal = 4.dp)
                            )
                            FilledTonalIconButton(
                                onClick = { onStepInt(entry.spec.id, step) },
                                modifier = Modifier.size(36.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Add,
                                    contentDescription = stringResource(R.string.cd_increase_setting),
                                    modifier = Modifier.size(16.dp)
                                )
                            }
                        } else {
                            Text(
                                text = entry.currentValue,
                                style = ZaikoMonoStyles.metricValue,
                                color = MaterialTheme.colorScheme.onSurface
                            )
                        }

                        if (entry.canRollback) {
                            TextButton(
                                onClick = { onRollback(entry.spec.id) },
                                modifier = Modifier.testTag("rollback_config_${entry.spec.id}")
                            ) {
                                Text(stringResource(R.string.btn_rollback))
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun InfrastructureTelemetryCard(
    queryMetrics: QueryMetricsSnapshot,
    securityStatus: SecurityStatusSnapshot?,
    backupRecords: List<BackupRecordEntity>
) {
    val tokens = LocalZaikoDesignSystem.current
    OutlinedCard(
        modifier = Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.medium,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
    ) {
        Column(
            modifier = Modifier.padding(tokens.spacing.md),
            verticalArrangement = Arrangement.spacedBy(tokens.spacing.sm)
        ) {
            SectionTitleRow(
                icon = Icons.Filled.Storage,
                title = stringResource(R.string.section_infra_telemetry)
            )

            MetricKeyValueRow(
                label = stringResource(R.string.label_db_integrity),
                value = if (queryMetrics.lastIntegrityOk) stringResource(R.string.status_ok) else stringResource(R.string.status_risk)
            )
            MetricKeyValueRow(
                label = stringResource(R.string.label_db_queries),
                value = TurkishLocalization.formatInteger(queryMetrics.totalQueries.toLong())
            )
            MetricKeyValueRow(
                label = stringResource(R.string.label_db_avg_latency),
                value = TurkishLocalization.formatDurationMs(queryMetrics.averageLatencyMs)
            )
            if (securityStatus != null) {
                MetricKeyValueRow(
                    label = stringResource(R.string.label_keystore),
                    value = "${stringResource(R.string.status_active)} (${securityStatus.keystoreProviderName})"
                )
                MetricKeyValueRow(
                    label = stringResource(R.string.label_permission_audit),
                    value = if (securityStatus.permissionAuditPassed) stringResource(R.string.status_ok) else stringResource(R.string.status_risk)
                )
            }

            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            Text(
                text = stringResource(R.string.label_recent_backups),
                style = MaterialTheme.typography.titleSmall,
                color = MaterialTheme.colorScheme.onSurface
            )

            if (backupRecords.isEmpty()) {
                Text(
                    text = stringResource(R.string.empty_backups_hint),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            } else {
                backupRecords.take(3).forEach { record ->
                    val verified = record.verificationStatus == "VERIFIED"
                    Surface(
                        shape = MaterialTheme.shapes.small,
                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f)
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 10.dp, vertical = 8.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "${record.archiveId} • ${TurkishLocalization.formatBytes(record.sizeBytes)}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurface
                                )
                                Text(
                                    text = "SHA-256: ${record.sha256Hex.take(16)}… • ${TurkishLocalization.formatTimestamp(record.createdAtMs)}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            StatusChip(
                                text = stringResource(if (verified) R.string.backup_verified_badge else R.string.backup_failed_badge),
                                containerColor = if (verified) tokens.semantic.healthyContainer else tokens.semantic.criticalContainer,
                                contentColor = if (verified) tokens.semantic.healthy else tokens.semantic.critical
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun ArchitectureManifestCard(
    report: ArchitectureValidationReport?
) {
    val tokens = LocalZaikoDesignSystem.current
    OutlinedCard(
        modifier = Modifier.fillMaxWidth(),
        shape = MaterialTheme.shapes.medium,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant)
    ) {
        Column(
            modifier = Modifier.padding(tokens.spacing.md),
            verticalArrangement = Arrangement.spacedBy(tokens.spacing.sm)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                SectionTitleRow(
                    icon = Icons.Filled.Security,
                    title = stringResource(R.string.section_architecture_manifest),
                    modifier = Modifier.weight(1f)
                )
                if (report != null) {
                    StatusChip(
                        text = stringResource(if (report.allPassed) R.string.arch_all_passed else R.string.arch_has_warnings),
                        containerColor = if (report.allPassed) tokens.semantic.healthyContainer else tokens.semantic.criticalContainer,
                        contentColor = if (report.allPassed) tokens.semantic.healthy else tokens.semantic.critical
                    )
                }
            }

            report?.checks?.forEach { check ->
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        imageVector = if (check.passed) Icons.Filled.CheckCircle else Icons.Filled.Error,
                        contentDescription = null,
                        tint = if (check.passed) tokens.semantic.healthy else tokens.semantic.critical,
                        modifier = Modifier.size(18.dp)
                    )
                    Text(
                        text = check.checkId,
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.weight(1f)
                    )
                    Text(
                        text = check.detailCode,
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }

            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            Surface(
                shape = MaterialTheme.shapes.small,
                color = MaterialTheme.colorScheme.surfaceVariant
            ) {
                Column(modifier = Modifier.padding(12.dp)) {
                    Text(
                        text = stringResource(R.string.reserved_modules_title),
                        style = MaterialTheme.typography.titleSmall,
                        color = MaterialTheme.colorScheme.onSurface
                    )
                    Spacer(modifier = Modifier.height(2.dp))
                    Text(
                        text = stringResource(R.string.reserved_modules_list),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }
    }
}

@Composable
fun EncryptedBackupPasswordDialog(
    onDismiss: () -> Unit,
    onConfirm: (String) -> Unit
) {
    var password by remember { mutableStateOf("") }
    var showError by remember { mutableStateOf(false) }

    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(Icons.Filled.EnhancedEncryption, contentDescription = null) },
        title = { Text(stringResource(R.string.dialog_backup_title)) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    text = stringResource(R.string.dialog_backup_description),
                    style = MaterialTheme.typography.bodyMedium
                )
                OutlinedTextField(
                    value = password,
                    onValueChange = {
                        password = it
                        if (showError && it.length >= PortableBackupCrypto.MIN_PASSWORD_LENGTH) {
                            showError = false
                        }
                    },
                    label = { Text(stringResource(R.string.dialog_backup_password_label)) },
                    visualTransformation = PasswordVisualTransformation(),
                    isError = showError,
                    supportingText = if (showError) {
                        { Text(stringResource(R.string.dialog_backup_password_error)) }
                    } else null,
                    singleLine = true,
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("backup_password_input")
                )
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    if (password.length >= PortableBackupCrypto.MIN_PASSWORD_LENGTH) {
                        onConfirm(password)
                    } else {
                        showError = true
                    }
                },
                modifier = Modifier.testTag("confirm_backup_button")
            ) {
                Text(stringResource(R.string.dialog_start_backup))
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text(stringResource(R.string.dialog_cancel))
            }
        }
    )
}

@Composable
private fun SectionTitleRow(
    icon: ImageVector,
    title: String,
    modifier: Modifier = Modifier
) {
    Row(
        modifier = modifier,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = MaterialTheme.colorScheme.primary,
            modifier = Modifier.size(20.dp)
        )
        Text(
            text = title,
            style = MaterialTheme.typography.titleMedium,
            color = MaterialTheme.colorScheme.onSurface
        )
    }
}

@Composable
private fun StatusChip(
    text: String,
    containerColor: Color,
    contentColor: Color,
    icon: ImageVector? = null
) {
    Surface(
        shape = MaterialTheme.shapes.extraSmall,
        color = containerColor
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (icon != null) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = contentColor,
                    modifier = Modifier.size(13.dp)
                )
            }
            Text(
                text = text,
                style = MaterialTheme.typography.labelMedium,
                color = contentColor,
                fontWeight = FontWeight.SemiBold
            )
        }
    }
}

@Composable
private fun BudgetChip(
    label: String,
    value: String,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier,
        shape = MaterialTheme.shapes.small,
        color = MaterialTheme.colorScheme.surfaceVariant
    ) {
        Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp)) {
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = value,
                style = ZaikoMonoStyles.metricValue,
                color = MaterialTheme.colorScheme.primary
            )
        }
    }
}

@Composable
private fun MetricKeyValueRow(label: String, value: String) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
        Text(
            text = value,
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurface
        )
    }
}

@Composable
private fun thermalLabel(level: ThermalLevel): String = when (level) {
    ThermalLevel.NONE -> stringResource(R.string.thermal_none)
    ThermalLevel.LIGHT -> stringResource(R.string.thermal_light)
    ThermalLevel.MODERATE -> stringResource(R.string.thermal_moderate)
    ThermalLevel.SEVERE -> stringResource(R.string.thermal_severe)
    ThermalLevel.CRITICAL -> stringResource(R.string.thermal_critical)
    ThermalLevel.UNKNOWN -> stringResource(R.string.status_unknown)
}

@Composable
private fun networkLabel(state: NetworkState): String = when (state) {
    NetworkState.OFFLINE -> stringResource(R.string.network_offline)
    NetworkState.WIFI -> stringResource(R.string.network_wifi)
    NetworkState.CELLULAR -> stringResource(R.string.network_cellular)
    NetworkState.OTHER_ONLINE -> stringResource(R.string.network_other)
    NetworkState.UNKNOWN -> stringResource(R.string.status_unknown)
}

@Composable
private fun supervisionAreaLabel(area: SupervisionArea): String = when (area) {
    SupervisionArea.ARCHITECTURE -> stringResource(R.string.area_architecture)
    SupervisionArea.ENGINES -> stringResource(R.string.area_engines)
    SupervisionArea.MODULES -> stringResource(R.string.area_modules)
    SupervisionArea.DATABASE -> stringResource(R.string.area_database)
    SupervisionArea.PERFORMANCE -> stringResource(R.string.area_performance)
    SupervisionArea.SECURITY -> stringResource(R.string.area_security)
    SupervisionArea.BACKUP -> stringResource(R.string.area_backup)
    SupervisionArea.AI_INFRASTRUCTURE -> "Yapay Zeka Altyapısı"
}
