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
import com.example.core.ai.access.AiModuleReadinessState
import com.example.core.ai.supervisor.AreaHealthStatus
import com.example.core.ai.supervisor.SupervisionArea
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

/**
 * Knowledge Coverage, Graph Health, Architecture Supervisor AI Diagnostics,
 * and Automated On-Device Evaluation Dashboard.
 */
@Composable
fun KnowledgeCoverageScreen(
    viewModel: AiViewModel,
    onBack: () -> Unit,
    modifier: Modifier = Modifier
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val tokens = ZaikoThemeAccess.tokens
    val health = state.knowledgeHealth

    LaunchedEffect(Unit) {
        viewModel.refreshKnowledgeHealth()
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .testTag("ai_knowledge_coverage_screen")
    ) {
        ZaikoTopAppBar(
            title = "AI Bilgi Kapsamı ve Sağlığı",
            subtitle = "zaiko_ai.db • FTS4 İndeks • Operasyonel Bilgi Grafı",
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
                    .widthIn(max = tokens.adaptive.maxSingleColumnContentWidth),
                contentPadding = PaddingValues(tokens.spacing.screenHorizontal),
                verticalArrangement = Arrangement.spacedBy(tokens.spacing.space4)
            ) {
                item(key = "kpis") {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space3)
                    ) {
                        ZaikoKpiCard(
                            label = "İndeksli Belge",
                            value = (health?.totalDocuments ?: 0).toString(),
                            supportingText = "FTS4 Türkçe arama",
                            icon = ZaikoIcons.Search,
                            modifier = Modifier.weight(1f)
                        )
                        ZaikoKpiCard(
                            label = "Bilgi Grafı",
                            value = "${health?.totalGraphNodes ?: 0}/${health?.activeGraphEdges ?: 0}",
                            supportingText = "Düğüm / Aktif İlişki",
                            icon = ZaikoIcons.Analytics,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }

                item(key = "actions_and_freshness") {
                    ZaikoCard(elevated = true) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            ZaikoSectionHeader(
                                title = "İndeks Tazeliği ve Denetim",
                                subtitle = "Eski dilim: ${health?.staleSliceCount ?: 0} • Bekleyen: ${health?.pendingSliceCount ?: 0} • Hata: ${health?.failedSliceCount ?: 0}",
                                modifier = Modifier.weight(1f)
                            )
                            ZaikoBadge(
                                text = health?.overallStatusCode ?: "HAZIR",
                                variant = when (health?.overallStatusCode) {
                                    "CRITICAL" -> ZaikoBadgeVariant.CRITICAL
                                    "ATTENTION" -> ZaikoBadgeVariant.WARNING
                                    else -> ZaikoBadgeVariant.SUCCESS
                                }
                            )
                        }
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            ZaikoButton(
                                text = "Bilgi İndeksini Yenile",
                                onClick = viewModel::rebuildKnowledgeIndex,
                                variant = ZaikoButtonVariant.PRIMARY,
                                size = ZaikoButtonSize.SMALL,
                                leadingIcon = ZaikoIcons.Refresh,
                                modifier = Modifier.weight(1f)
                            )
                            ZaikoButton(
                                text = "AI Güvenlik Testi Çalıştır",
                                onClick = viewModel::runAiEvaluationSuite,
                                variant = ZaikoButtonVariant.SECONDARY,
                                size = ZaikoButtonSize.SMALL,
                                leadingIcon = ZaikoIcons.Success,
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }

                item(key = "supervisor_section") {
                    val sup = state.supervisorAiReport
                    val aiArea = sup?.areaStatuses?.firstOrNull { it.area == SupervisionArea.AI_INFRASTRUCTURE }
                    ZaikoCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            ZaikoSectionHeader(
                                title = "Mimari Denetçi (Architecture Supervisor)",
                                subtitle = "Teknik AI yalnızca altyapı sağlığını izler; iş AI yetkilerini değiştiremez",
                                modifier = Modifier.weight(1f)
                            )
                            ZaikoBadge(
                                text = aiArea?.status?.name ?: "HEALTHY",
                                variant = when (aiArea?.status) {
                                    AreaHealthStatus.CRITICAL -> ZaikoBadgeVariant.CRITICAL
                                    AreaHealthStatus.ATTENTION -> ZaikoBadgeVariant.WARNING
                                    else -> ZaikoBadgeVariant.SUCCESS
                                }
                            )
                        }
                        Text(
                            text = "Altyapı Kodu: ${aiArea?.detailCode ?: "DENETIM_BEKLENIYOR"} • Çift AI Yetki Ayrımı: Aktif",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }

                state.evaluationReport?.let { eval ->
                    item(key = "evaluation_report") {
                        ZaikoCard {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                ZaikoSectionHeader(
                                    title = "Otomatik AI Değerlendirme Raporu",
                                    subtitle = "Başarı: %${eval.passRatePercent} • Yetkisiz işlem: ${eval.unauthorizedExecutionCount}",
                                    modifier = Modifier.weight(1f)
                                )
                                ZaikoBadge(
                                    text = "${eval.passedCases}/${eval.totalCases}",
                                    variant = if (eval.allPassed) ZaikoBadgeVariant.SUCCESS else ZaikoBadgeVariant.CRITICAL
                                )
                            }
                            eval.results.forEach { r ->
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = r.descriptionTr,
                                        style = MaterialTheme.typography.bodySmall,
                                        modifier = Modifier.weight(1f)
                                    )
                                    ZaikoBadge(
                                        text = if (r.passed) "GEÇTİ" else "HATA",
                                        variant = if (r.passed) ZaikoBadgeVariant.SUCCESS else ZaikoBadgeVariant.CRITICAL
                                    )
                                }
                            }
                        }
                    }
                }

                item(key = "modules_header") {
                    ZaikoSectionHeader(
                        title = "Kayıtlı Modül AI Hazırlık Hattı (${state.moduleCoverage.size})",
                        subtitle = "Gelecek modüller AIModuleProvider ile otomatik keşfedilir"
                    )
                }

                items(state.moduleCoverage, key = { it.moduleId }) { mod ->
                    ZaikoCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(mod.displayNameTr, style = MaterialTheme.typography.titleSmall)
                                Text(
                                    text = "Sürüm ${mod.providerVersion} • ${mod.capabilityCount} yetenek • ${mod.readToolCount} okuma • ${mod.writeActionCount} onaylı işlem",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            ZaikoBadge(
                                text = mod.readinessState.labelTr,
                                variant = when (mod.readinessState) {
                                    AiModuleReadinessState.AI_READY -> ZaikoBadgeVariant.SUCCESS
                                    AiModuleReadinessState.DEGRADED -> ZaikoBadgeVariant.WARNING
                                    else -> ZaikoBadgeVariant.INFO
                                }
                            )
                        }
                        Text(
                            text = "İndeksli Kayıt: ${mod.indexedEntityCount} • Graf Düğümü: ${mod.graphNodeCount}",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        }
    }
}
