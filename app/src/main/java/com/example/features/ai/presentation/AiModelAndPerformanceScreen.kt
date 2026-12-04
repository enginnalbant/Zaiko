package com.example.features.ai.presentation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.core.ai.model.ModelLifecycleState
import com.example.core.ai.runtime.AiAgentRole
import com.example.design.components.badges.ZaikoBadge
import com.example.design.components.badges.ZaikoBadgeVariant
import com.example.design.components.buttons.ZaikoButton
import com.example.design.components.buttons.ZaikoButtonSize
import com.example.design.components.buttons.ZaikoButtonVariant
import com.example.design.components.cards.ZaikoCard
import com.example.design.components.cards.ZaikoKpiCard
import com.example.design.components.navigation.ZaikoTopAppBar
import com.example.design.icons.ZaikoIcons
import com.example.design.patterns.ZaikoSectionHeader
import com.example.design.theme.ZaikoThemeAccess
import com.example.design.tokens.ZaikoNumericTypography

/**
 * Advanced AI Model Lifecycle Manager, Admin Performance Dashboard, Durable Workflows,
 * Knowledge Reconciliation, and Verified AI Backup Console (Blueprint Parts XII, XIV, XV, XVII, XVIII).
 */
@Composable
fun AiModelAndPerformanceScreen(
    viewModel: AiViewModel,
    onBack: () -> Unit,
    modifier: Modifier = Modifier
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val tokens = ZaikoThemeAccess.tokens
    val perf = state.performanceMetrics

    LaunchedEffect(Unit) {
        viewModel.refreshModelAndRuntimeDashboard()
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .testTag("ai_model_performance_screen")
    ) {
        ZaikoTopAppBar(
            title = "AI Model, Performans ve Yedekleme",
            subtitle = "Model Yaşam Döngüsü • Kalıcı İş Akışları • Doğrulanmış Yedek",
            onBackClick = onBack
        )

        if (state.statusBannerTr != null) {
            Surface(
                color = MaterialTheme.colorScheme.secondaryContainer,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = state.statusBannerTr.orEmpty(),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSecondaryContainer,
                    modifier = Modifier.padding(horizontal = tokens.spacing.screenHorizontal, vertical = 8.dp)
                )
            }
        }

        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .widthIn(max = tokens.adaptive.maxSingleColumnContentWidth)
                    .testTag("ai_model_performance_lazy_column"),
                contentPadding = PaddingValues(tokens.spacing.screenHorizontal),
                verticalArrangement = Arrangement.spacedBy(tokens.spacing.space4)
            ) {
                // Section 47.4: AI Performance Telemetry KPIs
                item(key = "perf_kpis") {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space3)
                    ) {
                        ZaikoKpiCard(
                            label = "Çıkarım / Araç",
                            value = "${perf.lastInferenceDurationMs}/${perf.lastToolExecutionDurationMs} ms",
                            supportingText = "Toplam istek: ${perf.totalRequestsHandled}",
                            icon = ZaikoIcons.Analytics,
                            modifier = Modifier.weight(1f)
                        )
                        ZaikoKpiCard(
                            label = "Bağlam / Yedek Mod",
                            value = "${perf.lastContextTokenCount} tok",
                            supportingText = "Deterministik: ${perf.fallbackInvocations}",
                            icon = ZaikoIcons.Ai,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }

                // Section 38.6: Model Package Management (both dual-AI slots)
                item(key = "models_header") {
                    ZaikoSectionHeader(
                        title = "Çift AI Model Yönetimi (LiteRT-LM)",
                        subtitle = "Model kaldırma veya güncelleme asla stok kayıtlarını veya denetim defterini silmez"
                    )
                }

                items(state.modelSlotSummaries, key = { it.agentRole.roleId }) { slot ->
                    val roleTitle = if (slot.agentRole == AiAgentRole.OPERATIONAL_AI) {
                        "Zaiko Intelligence • Operasyonel AI (Qwen3.5-2B)"
                    } else {
                        "Architecture Supervisor • Teknik AI (Qwen3.5-0.8B)"
                    }
                    ZaikoCard(elevated = true) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(roleTitle, style = MaterialTheme.typography.titleSmall)
                                Text(
                                    text = slot.activePackage?.let { pkg ->
                                        "Sürüm ${pkg.version} • ${pkg.quantization} • SHA-256: ${pkg.sha256Checksum.take(12)}..."
                                    } ?: "Yerel ağırlık paketi kurulu değil • Çevrimdışı deterministik mod etkin",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            ZaikoBadge(
                                text = slot.currentState.labelTr,
                                variant = when (slot.currentState) {
                                    ModelLifecycleState.READY, ModelLifecycleState.INSTALLED -> ZaikoBadgeVariant.SUCCESS
                                    ModelLifecycleState.FAILED -> ZaikoBadgeVariant.CRITICAL
                                    else -> ZaikoBadgeVariant.INFO
                                }
                            )
                        }

                        slot.previousKnownGood?.let { prev ->
                            Text(
                                text = "Geri dönüş için korunan bilinen iyi sürüm: ${prev.version}",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            ZaikoButton(
                                text = "Bellekten Kaldır",
                                onClick = { viewModel.unloadModel(slot.agentRole) },
                                variant = ZaikoButtonVariant.OUTLINED,
                                size = ZaikoButtonSize.SMALL,
                                modifier = Modifier.weight(1f)
                            )
                            if (slot.previousKnownGood != null) {
                                ZaikoButton(
                                    text = "Önceki Sürüme Dön",
                                    onClick = { viewModel.rollbackModel(slot.agentRole) },
                                    variant = ZaikoButtonVariant.SECONDARY,
                                    size = ZaikoButtonSize.SMALL,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                            slot.activePackage?.let { pkg ->
                                ZaikoButton(
                                    text = "Paketi Sil",
                                    onClick = { viewModel.removeModelPackage(pkg.packageId) },
                                    variant = ZaikoButtonVariant.DESTRUCTIVE,
                                    size = ZaikoButtonSize.SMALL,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        }
                    }
                }

                // Section 44 & 46: Reconciliation, Safe Rebuild & Verified AI Backup
                item(key = "maintenance_and_backup") {
                    ZaikoCard {
                        ZaikoSectionHeader(
                            title = "Bilgi Senkronizasyonu ve AI Yedekleme",
                            subtitle = "Outbox eşitleme, denetim/öğrenme korumalı yeniden kurulum ve SHA-256 yedek"
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            ZaikoButton(
                                text = "Outbox Eşitle",
                                onClick = viewModel::reconcileKnowledgeFromOutbox,
                                variant = ZaikoButtonVariant.SECONDARY,
                                size = ZaikoButtonSize.SMALL,
                                leadingIcon = ZaikoIcons.Refresh,
                                modifier = Modifier.weight(1f)
                            )
                            ZaikoButton(
                                text = "Güvenli Yeniden Kur",
                                onClick = viewModel::safeRebuildDerivedKnowledge,
                                variant = ZaikoButtonVariant.OUTLINED,
                                size = ZaikoButtonSize.SMALL,
                                modifier = Modifier.weight(1f)
                            )
                        }
                        ZaikoButton(
                            text = "Doğrulanmış AI Yedeği Oluştur (SHA-256)",
                            onClick = viewModel::createVerifiedAiBackup,
                            variant = ZaikoButtonVariant.PRIMARY,
                            size = ZaikoButtonSize.SMALL,
                            leadingIcon = ZaikoIcons.Export,
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("ai_create_backup_button")
                        )
                        state.lastBackupManifest?.let { bak ->
                            HorizontalDivider(color = tokens.semantic.divider)
                            Text(
                                text = "Yedek: ${bak.backupId} • Denetim: ${bak.protectedAuditEventCount} • Model İkilisi Hariç • SHA-256: ${bak.sha256Hex.take(16)}...",
                                style = ZaikoNumericTypography.skuCode,
                                color = tokens.semantic.success
                            )
                        }
                    }
                }

                // Section 42: Durable Multi-Step Workflow Tasks
                item(key = "workflows_header") {
                    ZaikoSectionHeader(
                        title = "Kalıcı Çok Adımlı İş Akışları (${state.workflowTasks.size})",
                        subtitle = "Uygulama kapansa veya model kaldırılsa bile kontrol noktaları korunur"
                    )
                }

                items(state.workflowTasks.take(10), key = { it.taskId }) { task ->
                    ZaikoCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = task.objectiveTr,
                                style = MaterialTheme.typography.bodyMedium,
                                modifier = Modifier.weight(1f)
                            )
                            ZaikoBadge(
                                text = task.state,
                                variant = when (task.state) {
                                    "COMPLETED" -> ZaikoBadgeVariant.SUCCESS
                                    "WAITING_FOR_APPROVAL" -> ZaikoBadgeVariant.WARNING
                                    "FAILED" -> ZaikoBadgeVariant.CRITICAL
                                    else -> ZaikoBadgeVariant.INFO
                                }
                            )
                        }
                        Text(
                            text = "Görev: ${task.taskId} • Yetki: ${task.permissionsSnapshot}",
                            style = ZaikoNumericTypography.skuCode,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        }
    }
}
