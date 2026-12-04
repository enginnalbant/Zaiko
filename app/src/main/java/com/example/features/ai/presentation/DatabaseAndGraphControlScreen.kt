package com.example.features.ai.presentation

import androidx.compose.foundation.BorderStroke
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
 * Dual-Database, Dual-Graph, Asset Registry & 4-Agent Control Center (`tr-TR`, Precision Commerce M3).
 * Visually separates Verified Business Facts (`zaiko_foundation.db` v4 Application Graph) from
 * Derived AI Knowledge & Unverified Candidates (`zaiko_ai.db` v3).
 */
@Composable
fun DatabaseAndGraphControlScreen(
    viewModel: AiViewModel,
    onBack: () -> Unit,
    modifier: Modifier = Modifier
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val tokens = ZaikoThemeAccess.tokens
    val dualDb = state.dualDbHealth
    val appGraph = state.appGraphHealth
    val assetReport = state.assetIntegrity
    val knowledgeHealth = state.knowledgeHealth

    LaunchedEffect(Unit) {
        viewModel.refreshDualDatabaseControlCenter()
    }

    Column(
        modifier = modifier
            .fillMaxSize()
            .testTag("database_graph_control_screen")
    ) {
        ZaikoTopAppBar(
            title = "Veritabanı ve Çift Graf Merkezi",
            subtitle = "zaiko_foundation.db v4 • zaiko_ai.db v3 • Fiziksel Ayrım",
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
                // 1. Dual Database Health Summary
                item(key = "dual_db_health") {
                    ZaikoCard(elevated = true) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            ZaikoSectionHeader(
                                title = "Çift Fiziksel Veritabanı Sağlığı",
                                subtitle = "Kurulum: ${dualDb?.installationId ?: "yükleniyor"}",
                                modifier = Modifier.weight(1f)
                            )
                            ZaikoBadge(
                                text = if (dualDb?.physicallySeparated == true) "FİZİKSEL AYRI" else "KONTROL",
                                variant = if (dualDb?.appDb?.integrityOk == true && dualDb.aiDb.integrityOk) {
                                    ZaikoBadgeVariant.SUCCESS
                                } else {
                                    ZaikoBadgeVariant.WARNING
                                }
                            )
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space3)
                        ) {
                            ZaikoKpiCard(
                                label = "zaiko_foundation.db",
                                value = "v${dualDb?.appDb?.schemaVersion ?: 4}",
                                supportingText = "${dualDb?.appDb?.registeredTableCount ?: 22} tablo • ${if (dualDb?.appDb?.integrityOk == true) "OK" else "Bekliyor"}",
                                icon = ZaikoIcons.Inventory,
                                modifier = Modifier.weight(1f)
                            )
                            ZaikoKpiCard(
                                label = "zaiko_ai.db",
                                value = "v${dualDb?.aiDb?.schemaVersion ?: 3}",
                                supportingText = "${dualDb?.aiDb?.registeredTableCount ?: 27} tablo • ${if (dualDb?.aiDb?.integrityOk == true) "OK" else "Bekliyor"}",
                                icon = ZaikoIcons.Ai,
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }

                // 2. Verified Application Graph (Business DB v4 — ZERO AI confidence scores)
                item(key = "application_graph") {
                    ZaikoCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            ZaikoSectionHeader(
                                title = "Uygulama Grafı (Doğrulanmış İş Verisi)",
                                subtitle = "Yapay zeka tahmini içermez • Sınırlı SQLite Recursive CTE",
                                modifier = Modifier.weight(1f)
                            )
                            ZaikoBadge(
                                text = "SIFIR AI SKORU",
                                variant = ZaikoBadgeVariant.INFO
                            )
                        }
                        Text(
                            text = "Aktif Düğüm: ${appGraph?.activeNodeCount ?: 0} • Doğrulanmış İlişki: ${appGraph?.activeEdgeCount ?: 0} • Kaynak Kanıtı: ${appGraph?.edgeSourceCount ?: 0} • Kopuk İlişki: ${appGraph?.orphanedEdgeCount ?: 0}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        ZaikoButton(
                            text = "Uygulama Grafını Uzlaştır",
                            onClick = viewModel::reconcileApplicationGraph,
                            variant = ZaikoButtonVariant.SECONDARY,
                            size = ZaikoButtonSize.SMALL,
                            leadingIcon = ZaikoIcons.Refresh,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }

                // 3. AI Knowledge Graph + Candidate Relationships (strictly isolated from Application Graph)
                item(key = "ai_graph_and_candidates") {
                    ZaikoCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            ZaikoSectionHeader(
                                title = "AI Bilgi Grafı ve Aday İlişkiler",
                                subtitle = "Kaynak URI: ${state.indexedResourceCount} • Idempotent Outbox: ${state.processedSourceEventCount}",
                                modifier = Modifier.weight(1f)
                            )
                            ZaikoBadge(
                                text = "ADAY: ${state.pendingGraphCandidates.size}",
                                variant = if (state.pendingGraphCandidates.isEmpty()) ZaikoBadgeVariant.SUCCESS else ZaikoBadgeVariant.WARNING
                            )
                        }
                        Text(
                            text = "AI Düğüm/İlişki: ${knowledgeHealth?.totalGraphNodes ?: 0}/${knowledgeHealth?.activeGraphEdges ?: 0} • İndeksli Belge: ${knowledgeHealth?.totalDocuments ?: 0}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface
                        )
                        if (state.pendingGraphCandidates.isEmpty()) {
                            Text(
                                text = "Onay bekleyen aday graf ilişkisi bulunmuyor. Tüm doğrulanmamış çıkarımlar aday tablosunda izole tutulur.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        } else {
                            state.pendingGraphCandidates.take(5).forEach { cand ->
                                Surface(
                                    color = MaterialTheme.colorScheme.surfaceVariant,
                                    shape = tokens.shapes.small,
                                    border = BorderStroke(1.dp, tokens.semantic.subtleBorder),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Column(
                                        modifier = Modifier.padding(10.dp),
                                        verticalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(
                                                text = "${cand.sourceNodeId} → ${cand.relationType} → ${cand.targetNodeId}",
                                                style = MaterialTheme.typography.labelMedium,
                                                modifier = Modifier.weight(1f)
                                            )
                                            ZaikoBadge(text = "ADAY İLİŞKİ", variant = ZaikoBadgeVariant.WARNING)
                                        }
                                        Text(
                                            text = "${cand.rationaleTr} (Güven: ${"%.2f".format(cand.confidenceScore)})",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            ZaikoButton(
                                                text = "Onayla",
                                                onClick = { viewModel.promoteGraphCandidate(cand.candidateId) },
                                                variant = ZaikoButtonVariant.PRIMARY,
                                                size = ZaikoButtonSize.SMALL,
                                                modifier = Modifier.weight(1f)
                                            )
                                            ZaikoButton(
                                                text = "Reddet",
                                                onClick = { viewModel.rejectGraphCandidate(cand.candidateId) },
                                                variant = ZaikoButtonVariant.OUTLINED,
                                                size = ZaikoButtonSize.SMALL,
                                                modifier = Modifier.weight(1f)
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // 4. Controlled Asset Storage Registry
                item(key = "asset_registry") {
                    ZaikoCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            ZaikoSectionHeader(
                                title = "Varlık ve Dosya Kayıt Motoru",
                                subtitle = "Uygulama içi izole depolama • SHA-256 doğrulama",
                                modifier = Modifier.weight(1f)
                            )
                            ZaikoBadge(
                                text = "${state.registeredAssets.size} DOSYA",
                                variant = if (assetReport?.allHealthy != false) ZaikoBadgeVariant.SUCCESS else ZaikoBadgeVariant.CRITICAL
                            )
                        }
                        Text(
                            text = if (assetReport != null) {
                                "Doğrulanmış: ${assetReport.verifiedCount}/${assetReport.totalAssets} • Eksik: ${assetReport.missingFileIds.size} • Hash Uyuşmazlığı: ${assetReport.hashMismatchIds.size}"
                            } else {
                                "SQLite içinde büyük ikili BLOB tutulmaz; yalnızca SHA-256 özeti ve dosya URI kaydı saklanır."
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        ZaikoButton(
                            text = "Varlıkları Doğrula (SHA-256)",
                            onClick = viewModel::verifyAllAssets,
                            variant = ZaikoButtonVariant.OUTLINED,
                            size = ZaikoButtonSize.SMALL,
                            leadingIcon = ZaikoIcons.Success,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }

                // 5. Four Cooperating Logical AI Agent Roles & Maintenance Controls
                item(key = "logical_agents_and_maintenance") {
                    ZaikoCard {
                        ZaikoSectionHeader(
                            title = "4 Mantıksal AI Ajan Rolü ve Bakım",
                            subtitle = "Kayıtlı Ekran: ${state.registeredScreenCount} • İş Akışı Rehberi: ${state.registeredWorkflowCount}"
                        )
                        state.logicalAgentStatuses.forEach { st ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(st.role.titleTr, style = MaterialTheme.typography.labelLarge)
                                    Text(
                                        text = st.lastSummaryTr,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                                ZaikoBadge(
                                    text = if (st.active) "AKTİF" else "PASİF",
                                    variant = ZaikoBadgeVariant.SUCCESS
                                )
                            }
                        }

                        state.lastSelfCorrectionReport?.let { sc ->
                            Text(
                                text = "Son Kendi Kendini Düzeltme Taraması: ${sc.detectedIssues.size} sorun, ${sc.repairedDerivedCount} AI indeksi yenilendi (İş DB dokunulmadı: ${!sc.businessDatabaseModified}).",
                                style = MaterialTheme.typography.labelSmall,
                                color = tokens.semantic.brandPrimary
                            )
                        }

                        ZaikoButton(
                            text = "Veri Küratörü Senkronizasyonu",
                            onClick = viewModel::runDataCuratorSync,
                            variant = ZaikoButtonVariant.PRIMARY,
                            size = ZaikoButtonSize.SMALL,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            ZaikoButton(
                                text = "Kendi Kendini Düzeltme",
                                onClick = viewModel::runSelfCorrectionScan,
                                variant = ZaikoButtonVariant.SECONDARY,
                                size = ZaikoButtonSize.SMALL,
                                modifier = Modifier.weight(1f)
                            )
                            ZaikoButton(
                                text = "Veritabanı Koruyucusu",
                                onClick = viewModel::runDatabaseGuardianCheck,
                                variant = ZaikoButtonVariant.OUTLINED,
                                size = ZaikoButtonSize.SMALL,
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }
            }
        }
    }
}
