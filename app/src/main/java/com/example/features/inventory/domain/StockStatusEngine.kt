package com.example.features.inventory.domain

import com.example.core.database.StockMovementEntity
import com.example.features.inventory.api.DeterministicStockInsight
import com.example.features.inventory.api.StockStatus
import com.example.localization.TurkishLocalization
import kotlin.math.abs
import kotlin.math.ceil

/**
 * Exact fixed-point quantity utilities (milli-units: 1000L == 1.000).
 * Eliminates IEEE-754 binary floating-point rounding drift in inventory quantities (Blueprint Section 4.7).
 */
object FixedQuantity {
    const val SCALE: Long = 1_000L

    fun fromWhole(whole: Long): Long = whole * SCALE

    fun fromDecimalString(raw: String): Long? {
        val cleaned = raw.trim().replace(',', '.')
        if (cleaned.isEmpty()) return null
        val negative = cleaned.startsWith("-")
        val unsigned = cleaned.removePrefix("-").removePrefix("+")
        val parts = unsigned.split('.')
        if (parts.size > 2) return null
        val wholePart = parts[0].ifEmpty { "0" }.toLongOrNull() ?: return null
        val fracStr = if (parts.size == 2) parts[1].take(3).padEnd(3, '0') else "000"
        val fracPart = fracStr.toLongOrNull() ?: return null
        val combined = wholePart * SCALE + fracPart
        return if (negative) -combined else combined
    }

    fun formatTurkish(milliUnits: Long): String {
        val absVal = abs(milliUnits)
        val whole = absVal / SCALE
        val frac = absVal % SCALE
        val sign = if (milliUnits < 0L) "−" else ""
        return if (frac == 0L) {
            "$sign${TurkishLocalization.formatInteger(whole)}"
        } else {
            val decimals = when {
                frac % 100L == 0L -> 1
                frac % 10L == 0L -> 2
                else -> 3
            }
            "$sign${TurkishLocalization.formatDecimal(absVal / SCALE.toDouble(), decimals)}"
        }
    }

    fun formatWithUnit(milliUnits: Long, unitSymbol: String): String =
        "${formatTurkish(milliUnits)} $unitSymbol".trim()
}

/**
 * Exact integer minor-unit currency formatter (e.g. 125000L TRY -> "1.250,00 ₺").
 */
object MinorMoneyFormatter {
    fun parseTurkishMajorToMinor(raw: String): Long? {
        val cleaned = raw.trim().replace(" ", "")
        if (cleaned.isEmpty()) return null
        val normalized = if (cleaned.contains(',')) {
            cleaned.replace(".", "").replace(',', '.')
        } else {
            cleaned
        }
        val parts = normalized.split('.')
        if (parts.size > 2) return null
        val major = parts[0].ifEmpty { "0" }.toLongOrNull() ?: return null
        if (major < 0L) return null
        val minorStr = if (parts.size == 2) parts[1].take(2).padEnd(2, '0') else "00"
        val minor = minorStr.toLongOrNull() ?: return null
        return major * 100L + minor
    }

    fun format(minorUnits: Long, currencyCode: String): String {
        val majorDouble = minorUnits / 100.0
        val symbol = when (currencyCode.uppercase()) {
            "TRY" -> "₺"
            "USD" -> "$"
            "EUR" -> "€"
            else -> currencyCode.uppercase()
        }
        return "${TurkishLocalization.formatDecimal(majorDouble, 2)} $symbol"
    }

    /**
     * Exact value calculation: (quantityMilli * unitCostMinor) / 1000 rounded to nearest minor unit.
     */
    fun computeLineValueMinor(quantityMilli: Long, unitCostMinor: Long): Long {
        if (quantityMilli <= 0L || unitCostMinor <= 0L) return 0L
        return (quantityMilli * unitCostMinor + (FixedQuantity.SCALE / 2L)) / FixedQuantity.SCALE
    }
}

/**
 * Centralized deterministic Stock Status Engine (Blueprint Section 8.5).
 * Always evaluates stock health from AVAILABLE quantity (onHand - reserved), never raw physical stock.
 */
object StockStatusEngine {

    fun evaluate(
        availableMilli: Long,
        incomingMilli: Long,
        minimumStockMilli: Long,
        reorderPointMilli: Long,
        targetStockMilli: Long,
        maximumStockMilli: Long
    ): StockStatus {
        val safeAvailable = availableMilli.coerceAtLeast(0L)
        if (safeAvailable <= 0L) {
            return if (incomingMilli > 0L) StockStatus.INCOMING else StockStatus.OUT_OF_STOCK
        }

        // Critical: at or below minimum stock, or below 50% of reorder point when minimum isn't set
        val effectiveCriticalThreshold = when {
            minimumStockMilli > 0L -> minimumStockMilli
            reorderPointMilli > 0L -> reorderPointMilli / 2L
            else -> 0L
        }
        if (effectiveCriticalThreshold > 0L && safeAvailable <= effectiveCriticalThreshold) {
            return StockStatus.CRITICAL
        }

        // Low: at or below reorder point
        val effectiveLowThreshold = maxOf(reorderPointMilli, minimumStockMilli)
        if (effectiveLowThreshold > 0L && safeAvailable <= effectiveLowThreshold) {
            return StockStatus.LOW
        }

        // Excess: above configured maximum stock (or > 150% of target stock if max not explicitly set)
        val effectiveExcessThreshold = when {
            maximumStockMilli > 0L -> maximumStockMilli
            targetStockMilli > 0L -> (targetStockMilli * 3L) / 2L
            else -> 0L
        }
        if (effectiveExcessThreshold > 0L && safeAvailable > effectiveExcessThreshold) {
            return StockStatus.EXCESS
        }

        return StockStatus.HEALTHY
    }

    /**
     * Deterministic stock coverage & replenishment insight using verified movement history.
     * Never fabricates demand coverage when insufficient outgoing history exists (Blueprint Section 13.3).
     */
    fun evaluateDeterministicInsight(
        availableMilli: Long,
        incomingMilli: Long,
        minimumStockMilli: Long,
        reorderPointMilli: Long,
        targetStockMilli: Long,
        maximumStockMilli: Long,
        movements: List<StockMovementEntity>,
        unitSymbol: String,
        nowMs: Long = System.currentTimeMillis()
    ): DeterministicStockInsight {
        val status = evaluate(
            availableMilli = availableMilli,
            incomingMilli = incomingMilli,
            minimumStockMilli = minimumStockMilli,
            reorderPointMilli = reorderPointMilli,
            targetStockMilli = targetStockMilli,
            maximumStockMilli = maximumStockMilli
        )

        val windowDays = 30L
        val windowStartMs = nowMs - (windowDays * 24L * 60L * 60L * 1000L)
        val outgoingMovements = movements.filter {
            it.movementType == StockMovementEntity.TYPE_STOCK_ISSUED && it.createdAtMs >= windowStartMs
        }

        val hasSufficientHistory = outgoingMovements.size >= 3
        val avgDailyDemandMilli = if (hasSufficientHistory) {
            outgoingMovements.sumOf { it.quantityMilli } / windowDays
        } else {
            null
        }

        val coverageDays = if (avgDailyDemandMilli != null && avgDailyDemandMilli > 0L) {
            ceil(availableMilli.coerceAtLeast(0L).toDouble() / avgDailyDemandMilli.toDouble()).toInt()
        } else {
            null
        }

        val effectiveTarget = when {
            targetStockMilli > 0L -> targetStockMilli
            reorderPointMilli > 0L -> reorderPointMilli * 2L
            minimumStockMilli > 0L -> minimumStockMilli * 2L
            else -> 0L
        }
        val suggestedOrderMilli = if (effectiveTarget > 0L) {
            (effectiveTarget - availableMilli.coerceAtLeast(0L) - incomingMilli.coerceAtLeast(0L)).coerceAtLeast(0L)
        } else {
            0L
        }

        val explanationTr = when {
            status == StockStatus.OUT_OF_STOCK ->
                "Kullanılabilir stok tükenmiş durumda. Acil stok girişi veya tedarik planlaması önerilir."
            status == StockStatus.CRITICAL ->
                "Kullanılabilir stok kritik eşiğin altında (${FixedQuantity.formatWithUnit(availableMilli, unitSymbol)}). Yenileme öncelikli değerlendirilmelidir."
            status == StockStatus.LOW ->
                "Mevcut stok sipariş eşiğine ulaştı. Hedef seviyeye ulaşmak için ${FixedQuantity.formatWithUnit(suggestedOrderMilli, unitSymbol)} yenileme planlanabilir."
            status == StockStatus.EXCESS ->
                "Stok miktarı tanımlı hedef/maksimum seviyenin üzerinde. Yeni alım öncesinde tüketim hızı gözden geçirilmelidir."
            !hasSufficientHistory ->
                "Talep tahmini için yeterli geçmiş çıkış hareketi henüz oluşmadı (en az 3 çıkış kaydı gereklidir)."
            else ->
                "Mevcut stok dengeli seviyede. Son 30 günlük çıkış verisine göre tahmini kapsam: ${coverageDays ?: 0} gün."
        }

        return DeterministicStockInsight(
            riskLevel = status,
            suggestedOrderQtyMilli = suggestedOrderMilli,
            averageDailyDemandMilli = avgDailyDemandMilli,
            estimatedCoverageDays = coverageDays,
            hasSufficientDemandHistory = hasSufficientHistory,
            explanationTr = explanationTr,
            computedAtMs = nowMs
        )
    }
}
