package com.example.features.ai.presentation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.core.ai.governance.AiPermissionLevel
import com.example.core.ai.governance.ZaikoUserRole
import com.example.design.components.badges.ZaikoBadge
import com.example.design.components.badges.ZaikoBadgeVariant
import com.example.design.components.buttons.ZaikoButton
import com.example.design.components.buttons.ZaikoButtonSize
import com.example.design.components.buttons.ZaikoButtonVariant
import com.example.design.components.cards.ZaikoCard
import com.example.design.components.inputs.ZaikoToggleRow
import com.example.design.components.navigation.ZaikoTopAppBar
import com.example.design.icons.ZaikoIcons
import com.example.design.patterns.ZaikoSectionHeader
import com.example.design.theme.ZaikoThemeAccess
import com.example.design.tokens.ZaikoNumericTypography

/**
 * Zaiko AI Control Center (Blueprint Part V — Non-Overridable User & Admin Controls).
 * Manages Kill Switch, Read-Only Mode, Approval-Only Mode, Emergency Action Lock,
 * L0-L4 Permission Level, Active User Role Ceiling, Module Access, Safe Memory Reset,
 * and Append-Only SHA-256 Audit Verification.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AiControlCenterScreen(
    viewModel: AiViewModel,
    onBack: () -> Unit,
    modifier: Modifier = Modifier
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    val tokens = ZaikoThemeAccess.tokens
    val gov = state.governanceState
    val effective = gov.effectivePermissionLevel()

    Column(
        modifier = modifier
            .fillMaxSize()
            .testTag("ai_control_center_screen")
    ) {
        ZaikoTopAppBar(
            title = "AI Kontrol Merkezi",
            subtitle = "Yetki, Güvenlik Kilidi ve SHA-256 Denetim Defteri",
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
                    .testTag("ai_control_center_lazy_column"),
                contentPadding = PaddingValues(tokens.spacing.screenHorizontal),
                verticalArrangement = Arrangement.spacedBy(tokens.spacing.space4)
            ) {
                item(key = "emergency_controls") {
                    ZaikoCard(elevated = true) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            ZaikoSectionHeader(
                                title = "Güvenlik ve Acil Durum Kontrolleri",
                                subtitle = "Etkin Yetki Tavanı: ${effective.labelTr}",
                                modifier = Modifier.weight(1f)
                            )
                            ZaikoBadge(
                                text = if (gov.globalKillSwitch) "KAPALI" else effective.code,
                                variant = if (gov.globalKillSwitch) ZaikoBadgeVariant.CRITICAL else ZaikoBadgeVariant.SUCCESS
                            )
                        }

                        ZaikoToggleRow(
                            title = "Global AI Acil Durdurma (Kill Switch)",
                            subtitle = "Tüm yapay zeka okuma, öneri ve taslak işlemlerini anında durdurur",
                            checked = gov.globalKillSwitch,
                            onCheckedChange = viewModel::setGlobalKillSwitch,
                            modifier = Modifier.testTag("ai_kill_switch_toggle")
                        )
                        ZaikoToggleRow(
                            title = "Salt Okunur Mod (Read-Only)",
                            subtitle = "Yapay zeka yalnızca veri okuyabilir ve analiz yapabilir; taslak hazırlayamaz",
                            checked = gov.readOnlyMode,
                            onCheckedChange = viewModel::setReadOnlyMode,
                            modifier = Modifier.testTag("ai_readonly_toggle")
                        )
                        ZaikoToggleRow(
                            title = "Sadece Onaylı İşlem Modu",
                            subtitle = "Her yazma ve düzeltme işlemi için Öncesi/Sonrası kullanıcı onayı zorunlu",
                            checked = gov.approvalOnlyMode,
                            onCheckedChange = viewModel::setApprovalOnlyMode
                        )
                        ZaikoToggleRow(
                            title = "Acil İşlem Kilidi",
                            subtitle = "Bekleyen taslakların uygulanmasını geçici olarak kilitler",
                            checked = gov.emergencyActionLock,
                            onCheckedChange = viewModel::setEmergencyActionLock
                        )
                    }
                }

                item(key = "levels_and_roles") {
                    ZaikoCard {
                        ZaikoSectionHeader(
                            title = "Yetki Seviyesi ve Kullanıcı Rolü",
                            subtitle = "Yapay zeka hiçbir koşulda aktif kullanıcı rolünün yetkisini aşamaz"
                        )
                        Text(
                            text = "Yapay Zeka Yetki Seviyesi (L0 - L4)",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            AiPermissionLevel.entries.forEach { level ->
                                FilterChip(
                                    selected = gov.permissionLevel == level,
                                    onClick = { viewModel.setPermissionLevel(level) },
                                    label = { Text(level.code) }
                                )
                            }
                        }

                        Text(
                            text = "Aktif Kullanıcı Rolü (Maksimum Risk: ${gov.activeUserRole.maxRiskLevel.code})",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            ZaikoUserRole.entries.forEach { role ->
                                FilterChip(
                                    selected = gov.activeUserRole == role,
                                    onClick = { viewModel.setActiveUserRole(role) },
                                    label = { Text(role.labelTr) }
                                )
                            }
                        }
                    }
                }

                item(key = "module_controls") {
                    ZaikoCard {
                        ZaikoSectionHeader(
                            title = "Modül Bazlı Yapay Zeka Erişimi",
                            subtitle = "Kayıtlı modüller için erişimi tek dokunuşla açıp kapatabilirsiniz"
                        )
                        state.moduleCoverage.forEach { mod ->
                            val enabled = mod.moduleId !in gov.disabledModuleIds
                            ZaikoToggleRow(
                                title = mod.displayNameTr,
                                subtitle = "${mod.readToolCount} okuma aracı • ${mod.writeActionCount} onaylı işlem • ${mod.readinessState.labelTr}",
                                checked = enabled,
                                onCheckedChange = { viewModel.setModuleEnabled(mod.moduleId, it) }
                            )
                        }
                    }
                }

                item(key = "memory_and_audit_actions") {
                    ZaikoCard {
                        ZaikoSectionHeader(
                            title = "Bellek Yönetimi ve Denetim Doğrulaması",
                            subtitle = "Değiştirilemez SHA-256 denetim defteri silinemez ve değiştirilemez"
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            ZaikoButton(
                                text = "Zinciri Doğrula (SHA-256)",
                                onClick = viewModel::verifyAuditChain,
                                variant = ZaikoButtonVariant.PRIMARY,
                                size = ZaikoButtonSize.SMALL,
                                leadingIcon = ZaikoIcons.Success,
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("ai_verify_audit_button")
                            )
                            ZaikoButton(
                                text = "Sohbet Belleğini Temizle",
                                onClick = viewModel::clearUserMemory,
                                variant = ZaikoButtonVariant.OUTLINED,
                                size = ZaikoButtonSize.SMALL,
                                leadingIcon = ZaikoIcons.Delete,
                                modifier = Modifier.weight(1f)
                            )
                        }

                        state.auditVerification?.let { ver ->
                            Text(
                                text = if (ver.isValid) {
                                    "Bütünlük Geçerli • ${ver.totalCheckedEvents} kayıt doğrulandı • Son Hash: ${ver.latestHash.take(16)}..."
                                } else {
                                    "KRİTİK: Zincir bozuldu (#${ver.firstBrokenSequenceNo} • ${ver.failureReasonCode})"
                                },
                                style = ZaikoNumericTypography.skuCode,
                                color = if (ver.isValid) tokens.semantic.success else tokens.semantic.critical
                            )
                        }
                    }
                }

                item(key = "audit_header") {
                    ZaikoSectionHeader(
                        title = "Son AI Denetim Kayıtları (${state.auditEvents.size})",
                        subtitle = "Yalnızca eklenebilir SHA-256 zincirli kayıtlar"
                    )
                }

                items(state.auditEvents.take(15), key = { it.eventId }) { audit ->
                    ZaikoCard {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "#${audit.sequenceNo} • ${audit.toolOrActionName}",
                                style = MaterialTheme.typography.titleSmall,
                                modifier = Modifier.weight(1f)
                            )
                            ZaikoBadge(
                                text = audit.decision,
                                variant = when (audit.decision) {
                                    "SECURITY_BLOCKED", "DENIED", "REJECTED" -> ZaikoBadgeVariant.CRITICAL
                                    "DRAFTED" -> ZaikoBadgeVariant.WARNING
                                    else -> ZaikoBadgeVariant.SUCCESS
                                }
                            )
                        }
                        Text(
                            text = "Rol: ${audit.actorRole} • Risk: ${audit.riskLevel} • ${audit.sanitizedDetail}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        HorizontalDivider(color = tokens.semantic.divider)
                        Text(
                            text = "SHA-256: ${audit.entryHash.take(24)}...",
                            style = ZaikoNumericTypography.skuCode,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        }
    }
}
