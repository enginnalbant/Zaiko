package com.example.features.systems.presentation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.core.systems.BarcodeCandidateItem
import com.example.core.systems.JournalLineInput
import com.example.core.systems.ReminderItem
import com.example.core.systems.SmartAccountingAndFinanceEngine
import com.example.core.systems.SmartCalculationEngine
import com.example.core.systems.SmartNotificationPolicyEngine
import com.example.core.systems.SmartReminderEngine
import com.example.core.systems.SmartTaskEngine
import com.example.core.systems.SmartTaskItem
import com.example.core.systems.SmartWidgetProjectionEngine
import com.example.core.systems.TaskChecklistEntry
import com.example.core.systems.ZaikoNotificationPriority
import com.example.design.components.buttons.ZaikoButton
import com.example.design.components.buttons.ZaikoButtonSize
import com.example.design.components.buttons.ZaikoButtonVariant
import com.example.design.components.cards.ZaikoCard
import com.example.design.components.navigation.ZaikoTopAppBar
import com.example.design.patterns.ZaikoSectionHeader

/**
 * ZAIKO SYSTEMS 11–21 UNIFIED ANDROID CONTROL HUB
 * Exposes Notifications, Calendar, Reminders, Tasks, Permission-Scoped Smart Widgets,
 * Deterministic Calculator, Finance/Cari Double-Entry Accounting, 3-Way Match, and System 21 SmartIdentifierInput.
 */
@Composable
fun Systems11To21HubScreen(
    onBack: () -> Unit
) {
    var selectedRole by remember { mutableStateOf("Owner") }
    var selectedSkuFeedback by remember { mutableStateOf("Henüz ürün seçilmedi") }
    var reminder by remember {
        mutableStateOf(
            ReminderItem(
                id = "rem_and_1",
                title = "Hidrolik Valf Kritik Eşik Kontrolü",
                recurrenceRule = "FREQ=DAILY",
                nextTriggerAtMs = 1_796_400_000_000L
            )
        )
    }
    var task by remember {
        mutableStateOf(
            SmartTaskItem(
                id = "tsk_and_1",
                title = "Raf A-1 Fiziki Sayım Doğrulaması",
                status = "IN_PROGRESS",
                checklist = listOf(
                    TaskChecklistEntry("c1", "Barkod taraması yapıldı", done = true, mandatory = true),
                    TaskChecklistEntry("c2", "Sayım farkı onaylandı", done = false, mandatory = true)
                )
            )
        )
    }
    var taskMessage by remember { mutableStateOf("") }

    val sampleCatalog = remember {
        listOf(
            BarcodeCandidateItem("part_hid_040", "ZKO-4040", "Hidrolik Valf 24V DC", "8690000123452"),
            BarcodeCandidateItem("part_brg_001", "ZKO-1001", "Rulman 6204-2RS", "8690001000401")
        )
    }
    val kdvSample = remember { SmartCalculationEngine.computeKdv(netMinor = 100_000L, vatRateBps = 2000, discountBps = 500) }
    val invMath = remember { SmartCalculationEngine.computeInventoryMath(1200.0, 50_000L, 2_000L, 4.0, 1.5, 7) }
    val journalCheck = remember {
        SmartAccountingAndFinanceEngine.validateJournal(
            listOf(
                JournalLineInput("153", debitMinor = 100_000L),
                JournalLineInput("191", debitMinor = 20_000L),
                JournalLineInput("320", creditMinor = 120_000L)
            )
        )
    }
    val threeWay = remember {
        SmartAccountingAndFinanceEngine.validateThreeWayMatch(20.0, 125_000L, 20.0, 20.0, 126_000L)
    }
    val quietCheck = remember {
        SmartNotificationPolicyEngine.evaluateDispatch(
            priority = ZaikoNotificationPriority.CRITICAL,
            hourOfDay = 23
        )
    }
    val widgets = remember(selectedRole) {
        SmartWidgetProjectionEngine.projectForRole(
            role = selectedRole,
            skuCount = 8,
            criticalCount = 2,
            unreadNotifications = 3,
            openTasks = 2,
            netCashflowMinor = 10_540_000L
        )
    }

    Column(modifier = Modifier.fillMaxSize()) {
        ZaikoTopAppBar(
            title = "Sistemler 11–21 Merkezi",
            subtitle = "Bildirim • Takvim • Görev • Widget • Finans • Cari • Barkod",
            onBackClick = onBack
        )

        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item {
                ZaikoCard(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ZaikoSectionHeader(
                            title = "Sistem 21 • SmartIdentifierInput (Stok Barkod / QR)",
                            subtitle = "Klavye varsayılan açık + Kamera butonu + Ön plan KEYCODE_CAMERA"
                        )
                        SmartIdentifierInput(
                            catalog = sampleCatalog,
                            onCandidateSelected = { cand, src ->
                                selectedSkuFeedback = "Seçildi ($src): ${cand.sku} — ${cand.name}"
                            }
                        )
                        Text(selectedSkuFeedback, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold)
                    }
                }
            }

            item {
                ZaikoCard(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ZaikoSectionHeader(
                            title = "Sistem 15 • Yetki Kapsamlı Akıllı Widgetlar",
                            subtitle = "Rol seçimine göre finans/cari kartları otomatik filtrelenir"
                        )
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            listOf("Owner", "Operator", "Viewer").forEach { role ->
                                FilterChip(
                                    selected = selectedRole == role,
                                    onClick = { selectedRole = role },
                                    label = { Text(role) }
                                )
                            }
                        }
                        widgets.forEach { w ->
                            Text("• ${w.titleTr}: ${w.primaryValue} (${w.badgeTr})", style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                }
            }

            item {
                ZaikoCard(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        ZaikoSectionHeader(
                            title = "Sistem 11, 13 & 14 • Bildirim, Hatırlatıcı & Görev",
                            subtitle = "Kritik sessiz-saat kuralı: ${quietCheck.reason} • Kanallar: ${quietCheck.channels.size}"
                        )
                        Text(
                            "Hatırlatıcı: ${reminder.title} | Durum: ${reminder.status} | Erteleme: ${reminder.snoozeCount} | RRULE: ${reminder.recurrenceRule}",
                            style = MaterialTheme.typography.bodySmall
                        )
                        ZaikoButton(
                            text = "Hatırlatıcıyı 30 dk Ertele (RRULE Korunur)",
                            onClick = { reminder = SmartReminderEngine.snooze(reminder, 30, System.currentTimeMillis()) },
                            variant = ZaikoButtonVariant.SECONDARY,
                            size = ZaikoButtonSize.SMALL
                        )
                        Text("Görev: ${task.title} (${task.status})", style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            ZaikoButton(
                                text = "Zorunlu Maddeyi İşaretle",
                                onClick = {
                                    task = task.copy(checklist = task.checklist.map { it.copy(done = true) })
                                    taskMessage = "Tüm zorunlu kontrol maddeleri tamamlandı."
                                },
                                variant = ZaikoButtonVariant.OUTLINED,
                                size = ZaikoButtonSize.SMALL
                            )
                            ZaikoButton(
                                text = "Görevi Tamamla",
                                onClick = {
                                    val res = SmartTaskEngine.transition(task, "COMPLETED")
                                    if (res.ok && res.task != null) {
                                        task = res.task
                                        taskMessage = "Görev tamamlandı (v${task.version})."
                                    } else {
                                        taskMessage = res.reason
                                    }
                                },
                                variant = ZaikoButtonVariant.PRIMARY,
                                size = ZaikoButtonSize.SMALL
                            )
                        }
                        if (taskMessage.isNotEmpty()) {
                            Text(taskMessage, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
            }

            item {
                ZaikoCard(modifier = Modifier.fillMaxWidth()) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        ZaikoSectionHeader(
                            title = "Sistem 16, 17, 18 & 20 • Hesaplama, Cari/Yevmiye & 3'lü Eşleştirme",
                            subtitle = "Deterministik BigInt/Long kuruş aritmetiği"
                        )
                        Text("KDV (%20, %5 iskonto): Net ${kdvSample.discountedNetMinor / 100.0} ₺ + KDV ${kdvSample.vatMinor / 100.0} ₺ = ${kdvSample.grossMinor / 100.0} ₺", style = MaterialTheme.typography.bodySmall)
                        Text("Stok Planlama: EOQ=${invMath.eoq}, Güvenlik Stoğu=${invMath.safetyStock}, ROP=${invMath.reorderPoint}", style = MaterialTheme.typography.bodySmall)
                        Text("Çift Taraflı Yevmiye: ${journalCheck.code} (Borç=${journalCheck.debitTotalMinor / 100.0} ₺, Alacak=${journalCheck.creditTotalMinor / 100.0} ₺)", style = MaterialTheme.typography.bodySmall)
                        Text("Satın Alma 3'lü Eşleştirme (PO/GRN/Fatura): ${threeWay.second}", style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
    }
}
