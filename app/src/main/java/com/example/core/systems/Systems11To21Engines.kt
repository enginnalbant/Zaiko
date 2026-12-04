package com.example.core.systems

import org.json.JSONObject
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.roundToLong
import kotlin.math.sqrt

/**
 * ZAIKO SYSTEMS 11–21 — DETERMINISTIC SHARED KOTLIN DOMAIN ENGINES (ANDROID PARITY)
 * Mirrors @zaiko/domain-core and Rust native parity rules with zero binary floating-point money drift.
 */

// ==================== SYSTEM 11: SMART NOTIFICATION ENGINE ====================

enum class ZaikoNotificationPriority { LOW, NORMAL, HIGH, CRITICAL }

data class NotificationDispatchDecision(
    val deliver: Boolean,
    val deferred: Boolean,
    val reason: String,
    val channels: List<String>
)

object SmartNotificationPolicyEngine {
    fun evaluateDispatch(
        priority: ZaikoNotificationPriority,
        dedupKey: String? = null,
        seenKeys: Set<String> = emptySet(),
        hourOfDay: Int = 12,
        quietStartHour: Int = 22,
        quietEndHour: Int = 7,
        allowCriticalQuietBypass: Boolean = true
    ): NotificationDispatchDecision {
        if (dedupKey != null && seenKeys.contains(dedupKey)) {
            return NotificationDispatchDecision(false, false, "DEDUPLICATED", emptyList())
        }
        val inQuiet = if (quietStartHour > quietEndHour) {
            hourOfDay >= quietStartHour || hourOfDay < quietEndHour
        } else {
            hourOfDay in quietStartHour until quietEndHour
        }
        if (inQuiet && !(priority == ZaikoNotificationPriority.CRITICAL && allowCriticalQuietBypass)) {
            return NotificationDispatchDecision(false, true, "QUIET_HOURS_DEFERRED", listOf("in_app"))
        }
        val channels = if (priority == ZaikoNotificationPriority.LOW) {
            listOf("in_app")
        } else {
            listOf("in_app", "android_push", "web_push", "windows_native")
        }
        return NotificationDispatchDecision(true, false, "DISPATCH_NOW", channels)
    }
}

// ==================== SYSTEM 12 & 13: CALENDAR & REMINDER ENGINES ====================

data class CalendarEventItem(
    val id: String,
    val title: String,
    val startMs: Long,
    val endMs: Long,
    val allDay: Boolean = false,
    val sourceEntityRef: String? = null,
    val recurrenceRule: String? = null
)

data class CalendarConflictWarning(
    val firstId: String,
    val secondId: String,
    val overlapMs: Long
)

object SmartCalendarEngine {
    fun detectConflicts(events: List<CalendarEventItem>): List<CalendarConflictWarning> {
        val sorted = events.filter { !it.allDay }.sortedBy { it.startMs }
        val out = mutableListOf<CalendarConflictWarning>()
        for (i in 0 until sorted.size - 1) {
            val curr = sorted[i]
            val next = sorted[i + 1]
            if (next.startMs < curr.endMs) {
                out += CalendarConflictWarning(curr.id, next.id, curr.endMs - next.startMs)
            }
        }
        return out
    }
}

data class ReminderItem(
    val id: String,
    val title: String,
    val status: String = "ACTIVE",
    val recurrenceRule: String? = null,
    val snoozeCount: Int = 0,
    val nextTriggerAtMs: Long
)

object SmartReminderEngine {
    /** Reschedules one occurrence WITHOUT corrupting parent recurrenceRule (Section 13.4). */
    fun snooze(reminder: ReminderItem, snoozeMinutes: Int, nowMs: Long): ReminderItem {
        return reminder.copy(
            status = "SNOOZED",
            snoozeCount = reminder.snoozeCount + 1,
            nextTriggerAtMs = nowMs + snoozeMinutes * 60_000L
        )
    }
}

// ==================== SYSTEM 14: SMART TASK ENGINE ====================

data class TaskChecklistEntry(
    val id: String,
    val label: String,
    val done: Boolean,
    val mandatory: Boolean = true
)

data class SmartTaskItem(
    val id: String,
    val title: String,
    val status: String = "READY",
    val version: Int = 1,
    val checklist: List<TaskChecklistEntry> = emptyList(),
    val dependsOnIds: List<String> = emptyList()
)

data class TaskTransitionResult(
    val ok: Boolean,
    val conflict: Boolean = false,
    val code: String = "OK",
    val reason: String = "",
    val task: SmartTaskItem? = null
)

object SmartTaskEngine {
    private val allowedTransitions = mapOf(
        "BACKLOG" to setOf("READY", "CANCELLED", "ARCHIVED"),
        "READY" to setOf("IN_PROGRESS", "BLOCKED", "CANCELLED"),
        "IN_PROGRESS" to setOf("BLOCKED", "COMPLETED", "CANCELLED", "REJECTED"),
        "BLOCKED" to setOf("READY", "IN_PROGRESS", "CANCELLED"),
        "COMPLETED" to setOf("ARCHIVED"),
        "CANCELLED" to setOf("ARCHIVED", "READY"),
        "REJECTED" to setOf("READY", "ARCHIVED"),
        "ARCHIVED" to emptySet()
    )

    /** DFS cycle detection rejecting dependency cycles (Section 14.4). */
    fun hasDependencyCycle(tasks: List<SmartTaskItem>, fromId: String, dependsOnId: String): Boolean {
        if (fromId == dependsOnId) return true
        val graph = tasks.associate { it.id to it.dependsOnIds.toMutableSet() }.toMutableMap()
        graph.getOrPut(fromId) { mutableSetOf() }.add(dependsOnId)

        val visited = mutableSetOf<String>()
        val stack = ArrayDeque<String>()
        stack.addLast(dependsOnId)
        while (stack.isNotEmpty()) {
            val node = stack.removeLast()
            if (node == fromId) return true
            if (!visited.add(node)) continue
            graph[node]?.forEach { stack.addLast(it) }
        }
        return false
    }

    fun transition(
        task: SmartTaskItem,
        targetStatus: String,
        allTasksById: Map<String, SmartTaskItem> = emptyMap(),
        expectedVersion: Int? = null
    ): TaskTransitionResult {
        if (expectedVersion != null && expectedVersion != task.version) {
            return TaskTransitionResult(
                ok = false,
                conflict = true,
                code = "TASK_VERSION_CONFLICT",
                reason = "Görev sürüm çakışması: beklenen v$expectedVersion, güncel v${task.version}"
            )
        }
        val allowed = allowedTransitions[task.status].orEmpty()
        if (targetStatus !in allowed) {
            return TaskTransitionResult(
                ok = false,
                conflict = (task.status == "COMPLETED" && targetStatus == "CANCELLED") ||
                    (task.status == "CANCELLED" && targetStatus == "COMPLETED"),
                code = "INVALID_TASK_TRANSITION",
                reason = "Geçersiz durum geçişi: ${task.status} -> $targetStatus"
            )
        }
        if (targetStatus == "COMPLETED") {
            val blockers = task.dependsOnIds.filter { depId ->
                val dep = allTasksById[depId]
                dep == null || dep.status != "COMPLETED"
            }
            if (blockers.isNotEmpty()) {
                return TaskTransitionResult(false, false, "BLOCKED_BY_DEPENDENCIES", "Ön koşul görevler tamamlanmadı: $blockers")
            }
            val incompleteMandatory = task.checklist.count { it.mandatory && !it.done }
            if (incompleteMandatory > 0) {
                return TaskTransitionResult(false, false, "MANDATORY_CHECKLIST_INCOMPLETE", "$incompleteMandatory zorunlu kontrol maddesi eksik")
            }
        }
        return TaskTransitionResult(ok = true, task = task.copy(status = targetStatus, version = task.version + 1))
    }
}

// ==================== SYSTEM 15: SMART WIDGET PROJECTION ====================

data class SmartWidgetCard(
    val widgetId: String,
    val titleTr: String,
    val primaryValue: String,
    val badgeTr: String,
    val requiredRoleSet: Set<String>
)

object SmartWidgetProjectionEngine {
    fun projectForRole(
        role: String,
        skuCount: Int,
        criticalCount: Int,
        unreadNotifications: Int,
        openTasks: Int,
        netCashflowMinor: Long
    ): List<SmartWidgetCard> {
        val all = listOf(
            SmartWidgetCard("w_stock", "Stok Sağlığı", "$skuCount SKU", "$criticalCount kritik", setOf("Owner", "Admin", "Manager", "Operator", "Finance", "Accountant", "Viewer")),
            SmartWidgetCard("w_notif", "Akıllı Bildirimler", "$unreadNotifications okunmamış", "Canlı", setOf("Owner", "Admin", "Manager", "Operator", "Finance", "Accountant", "Viewer")),
            SmartWidgetCard("w_tasks", "Görev & SLA", "$openTasks açık", "Döngü Korumalı", setOf("Owner", "Admin", "Manager", "Operator", "Finance", "Accountant", "Viewer")),
            SmartWidgetCard("w_cash", "Net Nakit Akışı", String.format("%,.2f ₺", netCashflowMinor / 100.0), "Finans & Cari", setOf("Owner", "Admin", "Manager", "Finance", "Accountant"))
        )
        return all.filter { role in it.requiredRoleSet }
    }
}

// ==================== SYSTEM 16: SMART CALCULATION ENGINE ====================

data class KdvBreakdownResult(
    val netMinor: Long,
    val discountMinor: Long,
    val discountedNetMinor: Long,
    val vatRateBps: Int,
    val vatMinor: Long,
    val grossMinor: Long
)

data class InventoryMathResult(
    val eoq: Int,
    val safetyStock: Int,
    val reorderPoint: Int
)

object SmartCalculationEngine {
    /** Exact integer minor-unit KDV calculation (HALF_UP, zero floating-point drift). */
    fun computeKdv(netMinor: Long, vatRateBps: Int = 2000, discountBps: Int = 0): KdvBreakdownResult {
        val discount = (netMinor * discountBps + 5000L) / 10_000L
        val discountedNet = netMinor - discount
        val vat = (discountedNet * vatRateBps + 5000L) / 10_000L
        return KdvBreakdownResult(
            netMinor = netMinor,
            discountMinor = discount,
            discountedNetMinor = discountedNet,
            vatRateBps = vatRateBps,
            vatMinor = vat,
            grossMinor = discountedNet + vat
        )
    }

    fun computeWeightedAverageCost(existingQty: Double, existingUnitMinor: Long, incomingQty: Double, incomingUnitMinor: Long): Long {
        val totalMilli = (existingQty * 1000.0).roundToLong() + (incomingQty * 1000.0).roundToLong()
        if (totalMilli <= 0L) return 0L
        val totalVal = (existingQty * 1000.0).roundToLong() * existingUnitMinor +
            (incomingQty * 1000.0).roundToLong() * incomingUnitMinor
        return (totalVal + totalMilli / 2L) / totalMilli
    }

    fun computeInventoryMath(
        annualDemand: Double,
        orderCostMinor: Long,
        holdingCostMinorPerUnitYear: Long,
        avgDailyDemand: Double,
        demandStdDev: Double,
        leadTimeDays: Int,
        serviceLevelZ: Double = 1.65
    ): InventoryMathResult {
        val eoq = if (holdingCostMinorPerUnitYear > 0L) {
            ceil(sqrt((2.0 * annualDemand * orderCostMinor) / holdingCostMinorPerUnitYear)).toInt()
        } else 0
        val safety = ceil(serviceLevelZ * demandStdDev * sqrt(maxOf(1, leadTimeDays).toDouble())).toInt()
        val rop = ceil(avgDailyDemand * leadTimeDays + safety).toInt()
        return InventoryMathResult(eoq = eoq, safetyStock = safety, reorderPoint = rop)
    }
}

// ==================== SYSTEMS 17 & 18: FINANCE, ACCOUNTING & CARİ ====================

data class JournalLineInput(
    val accountCode: String,
    val debitMinor: Long = 0L,
    val creditMinor: Long = 0L
)

data class JournalValidationResult(
    val valid: Boolean,
    val code: String,
    val debitTotalMinor: Long = 0L,
    val creditTotalMinor: Long = 0L
)

object SmartAccountingAndFinanceEngine {
    fun validateJournal(lines: List<JournalLineInput>, periodClosed: Boolean = false): JournalValidationResult {
        if (periodClosed) return JournalValidationResult(false, "ACCOUNTING_PERIOD_CLOSED")
        if (lines.size < 2) return JournalValidationResult(false, "MIN_TWO_LINES_REQUIRED")
        var debit = 0L
        var credit = 0L
        for (line in lines) {
            if (line.accountCode.isBlank()) return JournalValidationResult(false, "MISSING_ACCOUNT_CODE")
            if (line.debitMinor < 0 || line.creditMinor < 0 || (line.debitMinor > 0 && line.creditMinor > 0)) {
                return JournalValidationResult(false, "INVALID_LINE_AMOUNTS")
            }
            debit += line.debitMinor
            credit += line.creditMinor
        }
        return if (debit > 0L && debit == credit) {
            JournalValidationResult(true, "BALANCED", debit, credit)
        } else {
            JournalValidationResult(false, "UNBALANCED_JOURNAL", debit, credit)
        }
    }

    fun validateThreeWayMatch(
        poQty: Double,
        poUnitMinor: Long,
        grnQty: Double,
        invoiceQty: Double,
        invoiceUnitMinor: Long,
        priceTolerancePct: Double = 2.0
    ): Pair<Boolean, String> {
        val qtyOk = grnQty == invoiceQty && grnQty <= poQty
        val diffPct = if (poUnitMinor > 0L) abs((invoiceUnitMinor - poUnitMinor).toDouble() / poUnitMinor * 100.0) else 0.0
        val priceOk = diffPct <= priceTolerancePct
        return if (qtyOk && priceOk) true to "MATCHED_READY_TO_PAY" else false to "HOLD_DISCREPANCY"
    }
}

// ==================== SYSTEM 21: BARCODE & QR RESOLUTION ENGINE ====================

enum class BarcodeResolutionStatus {
    EXACT_MATCH,
    MULTIPLE_MATCHES,
    NO_MATCH,
    INVALID_FORMAT,
    NOT_AUTHORIZED
}

data class ParsedBarcodePayload(
    val format: String,
    val valid: Boolean,
    val raw: String,
    val entityId: String? = null,
    val skuOrGtin: String? = null,
    val blockedExternalUrl: Boolean = false
)

data class BarcodeCandidateItem(
    val partId: String,
    val sku: String,
    val name: String,
    val barcode: String? = null
)

data class BarcodeResolutionOutcome(
    val status: BarcodeResolutionStatus,
    val candidates: List<BarcodeCandidateItem>,
    val parsed: ParsedBarcodePayload?,
    val messageTr: String,
    val autoCommittedTransaction: Boolean = false // Section 21.15: ALWAYS false!
)

object SmartBarcodeResolutionEngine {
    fun parsePayload(rawInput: String): ParsedBarcodePayload {
        val raw = rawInput.trim()
        if (raw.isEmpty()) return ParsedBarcodePayload("UNKNOWN", false, raw)

        // Section 21.5 & 21.15: NEVER auto-open untrusted external http(s) URLs
        if (raw.startsWith("http://", ignoreCase = true) || raw.startsWith("https://", ignoreCase = true)) {
            return ParsedBarcodePayload("EXTERNAL_URL_BLOCKED", false, raw, blockedExternalUrl = true)
        }

        // Section 21.10: Internal Opaque JSON QR {"schema":"zaiko.stock-item","version":1,"entityId":"..."}
        if (raw.startsWith("{") && raw.endsWith("}")) {
            return runCatching {
                val obj = JSONObject(raw)
                val schema = obj.optString("schema")
                val version = obj.optInt("version", -1)
                val entityId = obj.optString("entityId")
                if (schema == "zaiko.stock-item" && version == 1 && entityId.isNotBlank()) {
                    ParsedBarcodePayload("ZAIKO_INTERNAL_QR", true, raw, entityId = entityId)
                } else {
                    ParsedBarcodePayload("JSON_UNKNOWN", false, raw)
                }
            }.getOrElse { ParsedBarcodePayload("JSON_INVALID", false, raw) }
        }

        // EAN-13 with Mod-10 checksum
        if (raw.length == 13 && raw.all { it.isDigit() }) {
            var sum = 0
            for (i in 0 until 12) {
                val d = raw[i] - '0'
                sum += if (i % 2 == 0) d else d * 3
            }
            val check = (10 - (sum % 10)) % 10
            val valid = check == (raw[12] - '0')
            return ParsedBarcodePayload("EAN_13", valid, raw, skuOrGtin = raw)
        }

        return ParsedBarcodePayload("CODE_128", raw.length >= 3, raw, skuOrGtin = raw)
    }

    fun resolve(
        rawInput: String,
        catalog: List<BarcodeCandidateItem>,
        authorized: Boolean = true
    ): BarcodeResolutionOutcome {
        if (!authorized) {
            return BarcodeResolutionOutcome(BarcodeResolutionStatus.NOT_AUTHORIZED, emptyList(), null, "Barkod çözümleme yetkiniz yok.")
        }
        val parsed = parsePayload(rawInput)
        if (!parsed.valid) {
            val msg = if (parsed.blockedExternalUrl) {
                "Güvenlik kuralı: Harici bağlantılar otomatik açılmaz."
            } else {
                "Geçersiz barkod veya QR biçimi."
            }
            return BarcodeResolutionOutcome(BarcodeResolutionStatus.INVALID_FORMAT, emptyList(), parsed, msg)
        }

        val matches = catalog.filter { item ->
            (parsed.entityId != null && item.partId == parsed.entityId) ||
                (parsed.skuOrGtin != null && (
                    item.sku.equals(parsed.skuOrGtin, ignoreCase = true) ||
                        item.barcode.equals(parsed.skuOrGtin, ignoreCase = true)
                    ))
        }
        return when (matches.size) {
            1 -> BarcodeResolutionOutcome(BarcodeResolutionStatus.EXACT_MATCH, matches, parsed, "Eşleşti: ${matches[0].sku}")
            0 -> BarcodeResolutionOutcome(BarcodeResolutionStatus.NO_MATCH, emptyList(), parsed, "Kayıtlı ürün bulunamadı.")
            else -> BarcodeResolutionOutcome(BarcodeResolutionStatus.MULTIPLE_MATCHES, matches, parsed, "${matches.size} aday bulundu; seçim yapın.")
        }
    }
}

/** Section 21.12: Requires N consecutive identical frame readings before emitting a scan result. */
class AndroidBarcodeStabilityFilter(private val requiredConsecutive: Int = 2) {
    private var lastValue: String? = null
    private var streak: Int = 0

    fun pushFrame(code: String): String? {
        val trimmed = code.trim()
        if (trimmed.isEmpty()) return null
        if (trimmed == lastValue) {
            streak += 1
        } else {
            lastValue = trimmed
            streak = 1
        }
        return if (streak >= requiredConsecutive) trimmed else null
    }

    fun reset() {
        lastValue = null
        streak = 0
    }
}
