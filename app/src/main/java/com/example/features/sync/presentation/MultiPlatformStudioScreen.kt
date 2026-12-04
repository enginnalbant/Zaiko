package com.example.features.sync.presentation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.bootstrap.DependencyContainer
import com.example.design.adaptive.ZaikoApprovalStampBanner
import com.example.design.adaptive.ZaikoIntelligentLayoutEngine
import com.example.design.adaptive.ZaikoWaveStaggerItem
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
import com.example.design.theme.ThemeController
import com.example.design.theme.ZaikoColorGamutMode
import com.example.design.theme.ZaikoThemeAccess
import com.example.design.theme.ZaikoThemeMode
import com.example.design.tokens.ZaikoFontTreePreset
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

/**
 * Unified Multi-Platform Sync, Display-P3 Gamut, OLED True-Black, Wide Font Tree,
 * High-FPS & Adaptive Form-Factor Studio Screen for Android.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun MultiPlatformStudioScreen(
    container: DependencyContainer,
    themeController: ThemeController,
    onBack: () -> Unit
) {
    val tokens = ZaikoThemeAccess.tokens
    val uiPrefs by themeController.preferences.collectAsStateWithLifecycle()
    val syncStatus by container.multiPlatformSyncEngine.status.collectAsStateWithLifecycle()
    val displayTelemetry = remember { container.displayAndHighFpsEngine.captureTelemetry() }
    val scope = rememberCoroutineScope()

    var endpointDraft by remember(syncStatus.endpointUrl) { mutableStateOf(syncStatus.endpointUrl) }
    var approvalBanner by remember { mutableStateOf<String?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .testTag("multiplatform_studio_screen")
    ) {
        ZaikoTopAppBar(
            title = "Çoklu Platform • Ekran & Renk Stüdyosu",
            subtitle = "Android • Web PWA • Windows (Tauri 2) Ortak Altyapı & DCI-P3 / OLED",
            onBackClick = onBack
        )

        BoxWithConstraints(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
            val layoutSpec = ZaikoIntelligentLayoutEngine.evaluate(
                widthDp = maxWidth.value.roundToInt(),
                heightDp = maxHeight.value.roundToInt(),
                density = uiPrefs.listDensity
            )

            LazyColumn(
                modifier = Modifier
                    .fillMaxSize()
                    .widthIn(max = layoutSpec.maxSingleColumnWidth),
                contentPadding = PaddingValues(layoutSpec.horizontalGutter),
                verticalArrangement = Arrangement.spacedBy(tokens.spacing.space4)
            ) {
                if (approvalBanner != null) {
                    item {
                        ZaikoApprovalStampBanner(messageTr = approvalBanner!!)
                    }
                }

                // 1. Multi-Platform Real-Time Sync Hub Card
                item {
                    ZaikoWaveStaggerItem(index = 0) {
                        ZaikoCard(elevated = true) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                ZaikoSectionHeader(
                                    title = "Çoklu İstemci Senkronizasyon Motoru",
                                    subtitle = "Idempotent Komut Zarfı + Opaque Cursor (Asla LWW kullanılmaz)"
                                )
                                ZaikoBadge(
                                    text = if (syncStatus.isReachable) "CANLI" else "ÇEVRİMDIŞI HAZIR",
                                    variant = if (syncStatus.isReachable) ZaikoBadgeVariant.SUCCESS else ZaikoBadgeVariant.INFO
                                )
                            }

                            Text(
                                text = "${syncStatus.lastSyncSummaryTr} • Cursor: ${syncStatus.lastAckedCursor} • Kuyruk: ${syncStatus.queuedCount} • Kabul: ${syncStatus.acceptedCount}",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )

                            OutlinedTextField(
                                value = endpointDraft,
                                onValueChange = { endpointDraft = it },
                                label = { Text("Merkez Sunucu Adresi (/v1)") },
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth()
                            )

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(tokens.spacing.space2)
                            ) {
                                ZaikoButton(
                                    text = "Merkezle Eşitle",
                                    onClick = {
                                        container.multiPlatformSyncEngine.updateEndpoint(endpointDraft)
                                        scope.launch {
                                            container.multiPlatformSyncEngine.syncNow()
                                            approvalBanner = container.multiPlatformSyncEngine.status.value.lastSyncSummaryTr
                                        }
                                    },
                                    variant = ZaikoButtonVariant.PRIMARY,
                                    size = ZaikoButtonSize.SMALL,
                                    leadingIcon = ZaikoIcons.Refresh,
                                    modifier = Modifier.weight(1f)
                                )
                                ZaikoButton(
                                    text = "Test Komutu Kuyrukla",
                                    onClick = {
                                        val item = container.multiPlatformSyncEngine.enqueueCommand(
                                            commandType = "STOCK_RECEIPT",
                                            aggregateType = "product",
                                            aggregateId = "part_hid_040",
                                            summaryTr = "HID-040 +2 adet Android saha mal kabul",
                                            payload = mapOf(
                                                "partId" to "part_hid_040",
                                                "locationId" to "loc_main_wh",
                                                "quantityMilli" to 2000L,
                                                "reason" to "Android el terminali girişi"
                                            )
                                        )
                                        approvalBanner = "Idempotent komut kuyruğa eklendi (${item.envelope.idempotencyKey})"
                                    },
                                    variant = ZaikoButtonVariant.SECONDARY,
                                    size = ZaikoButtonSize.SMALL,
                                    modifier = Modifier.weight(1f)
                                )
                            }
                        }
                    }
                }

                // 2. Display-P3 / DCI-P3 Gamut & OLED True-Black Card
                item {
                    ZaikoWaveStaggerItem(index = 1) {
                        ZaikoCard {
                            ZaikoSectionHeader(
                                title = "DCI-P3 / Display-P3 Gamut ve OLED Tam Siyah (#000000)",
                                subtitle = "Aktif Gamut: ${if (tokens.isDisplayP3Active) "Display-P3 Geniş Gamut" else "sRGB"} • OLED Modu: ${if (tokens.isOledTrueBlack) "Tam Siyah Aktif" else "Kapalı"}"
                            )

                            Text("Tema Modu", style = MaterialTheme.typography.labelMedium)
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                FilterChip(
                                    selected = uiPrefs.themeMode == ZaikoThemeMode.LIGHT,
                                    onClick = { themeController.setThemeMode(ZaikoThemeMode.LIGHT) },
                                    label = { Text("Açık") }
                                )
                                FilterChip(
                                    selected = uiPrefs.themeMode == ZaikoThemeMode.DARK,
                                    onClick = { themeController.setThemeMode(ZaikoThemeMode.DARK) },
                                    label = { Text("Koyu Graphite") }
                                )
                                FilterChip(
                                    selected = uiPrefs.themeMode == ZaikoThemeMode.OLED_TRUE_BLACK,
                                    onClick = { themeController.setThemeMode(ZaikoThemeMode.OLED_TRUE_BLACK) },
                                    label = { Text("OLED Tam Siyah") },
                                    modifier = Modifier.testTag("chip_oled_true_black")
                                )
                                FilterChip(
                                    selected = uiPrefs.themeMode == ZaikoThemeMode.FOLLOW_SYSTEM,
                                    onClick = { themeController.setThemeMode(ZaikoThemeMode.FOLLOW_SYSTEM) },
                                    label = { Text("Sistem") }
                                )
                            }

                            Text("Renk Uzayı / Gamut", style = MaterialTheme.typography.labelMedium)
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                ZaikoColorGamutMode.entries.forEach { mode ->
                                    FilterChip(
                                        selected = uiPrefs.colorGamutMode == mode,
                                        onClick = { themeController.setColorGamutMode(mode) },
                                        label = { Text(mode.labelTr) }
                                    )
                                }
                            }

                            ZaikoToggleRow(
                                title = "WCAG AAA Yüksek Kontrast",
                                subtitle = "Metin ve kenarlık kontrastını maksimum seviyeye çıkarır",
                                checked = uiPrefs.highContrast,
                                onCheckedChange = themeController::setHighContrast
                            )
                        }
                    }
                }

                // 3. 6-Branch Wide Font Tree Card
                item {
                    ZaikoWaveStaggerItem(index = 2) {
                        ZaikoCard {
                            ZaikoSectionHeader(
                                title = "Geniş Font Ağacı (6 Yazı Tipi Dalı + Tabular Numerals)",
                                subtitle = "Seçili: ${uiPrefs.fontTreePreset.labelTr} • ${uiPrefs.fontTreePreset.categoryTr}"
                            )
                            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                ZaikoFontTreePreset.entries.forEach { preset ->
                                    FilterChip(
                                        selected = uiPrefs.fontTreePreset == preset,
                                        onClick = { themeController.setFontTreePreset(preset) },
                                        label = { Text(preset.labelTr) }
                                    )
                                }
                            }
                            val currentScale = uiPrefs.fontScaleOverride ?: 1.0f
                            Text(
                                text = "Yazı Boyutu Ölçeği: %${(currentScale * 100).roundToInt()}",
                                style = MaterialTheme.typography.labelMedium
                            )
                            Slider(
                                value = currentScale,
                                onValueChange = { themeController.setFontScaleOverride(it) },
                                valueRange = 0.85f..1.35f
                            )
                        }
                    }
                }

                // 4. High-FPS Refresh & Adaptive Screen Sizing Telemetry Card
                item {
                    ZaikoWaveStaggerItem(index = 3) {
                        ZaikoCard {
                            ZaikoSectionHeader(
                                title = "Yüksek FPS & Akıllı Ekran Boyutlandırma Telemetrisi",
                                subtitle = displayTelemetry.displayTierLabelTr
                            )
                            Text(
                                text = "Form Faktörü: ${layoutSpec.formFactor.labelTr} • Bölme Sayısı: ${layoutSpec.paneCount} • KPI Sütunu: ${layoutSpec.kpiColumns}",
                                style = MaterialTheme.typography.bodyMedium
                            )
                            Text(
                                text = "Desteklenen Maksimum Yenileme: ${displayTelemetry.maxSupportedRefreshHz} Hz (Kare Bütçesi: ${displayTelemetry.frameBudgetMs} ms) • Yoğunluk: ${displayTelemetry.densityDpi} dpi",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            ZaikoButton(
                                text = "Onay Mührü ve Etkileşim Koreografisini Test Et",
                                onClick = {
                                    approvalBanner = "Onay mührü, yay fiziği ve çizgisel checkmark animasyonu doğrulandı!"
                                },
                                variant = ZaikoButtonVariant.SECONDARY,
                                size = ZaikoButtonSize.SMALL,
                                leadingIcon = ZaikoIcons.Success,
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                    }
                }
            }
        }
    }
}
