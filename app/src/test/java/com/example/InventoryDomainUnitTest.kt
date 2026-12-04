package com.example

import com.example.core.database.StockMovementEntity
import com.example.core.services.CorePermissionService
import com.example.core.services.ZaikoActorRole
import com.example.features.inventory.api.StockStatus
import com.example.features.inventory.domain.FixedQuantity
import com.example.features.inventory.domain.MinorMoneyFormatter
import com.example.features.inventory.domain.QuickActionRegistry
import com.example.features.inventory.domain.StockStatusEngine
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Pure JVM domain unit tests for Inventory Stage 1:
 * FixedQuantity exact math, MinorMoneyFormatter, StockStatusEngine (available-stock rule),
 * deterministic coverage threshold rules, and QuickActionRegistry.
 */
class InventoryDomainUnitTest {

    @Test
    fun `fixed quantity and minor money formatter prevent floating point drift and format tr-TR`() {
        assertEquals(24_000L, FixedQuantity.fromWhole(24L))
        assertEquals(1_500L, FixedQuantity.fromDecimalString("1,5"))
        assertEquals(2_250L, FixedQuantity.fromDecimalString("2.25"))
        assertEquals("24", FixedQuantity.formatTurkish(24_000L))
        assertEquals("1,5", FixedQuantity.formatTurkish(1_500L))
        assertEquals("1.250 adet", FixedQuantity.formatWithUnit(1_250_000L, "adet"))

        assertEquals(125_000L, MinorMoneyFormatter.parseTurkishMajorToMinor("1.250,00"))
        assertEquals(125_000L, MinorMoneyFormatter.parseTurkishMajorToMinor("1250"))
        assertEquals("1.250,00 ₺", MinorMoneyFormatter.format(125_000L, "TRY"))

        // 2.5 units @ 125.00 TRY = 312.50 TRY (31250 kuruş exact)
        assertEquals(31_250L, MinorMoneyFormatter.computeLineValueMinor(2_500L, 12_500L))
    }

    @Test
    fun `stock status engine evaluates on AVAILABLE quantity never physical balance alone`() {
        // 100 physical with 95 reserved => 5 available, min=10, reorder=20 => CRITICAL (NOT healthy!)
        val status = StockStatusEngine.evaluate(
            availableMilli = FixedQuantity.fromWhole(5),
            incomingMilli = 0L,
            minimumStockMilli = FixedQuantity.fromWhole(10),
            reorderPointMilli = FixedQuantity.fromWhole(20),
            targetStockMilli = FixedQuantity.fromWhole(50),
            maximumStockMilli = FixedQuantity.fromWhole(100)
        )
        assertEquals(StockStatus.CRITICAL, status)

        // Zero available with incoming stock => INCOMING; zero without incoming => OUT_OF_STOCK
        assertEquals(
            StockStatus.OUT_OF_STOCK,
            StockStatusEngine.evaluate(0L, 0L, 5_000L, 10_000L, 20_000L, 40_000L)
        )
        assertEquals(
            StockStatus.INCOMING,
            StockStatusEngine.evaluate(0L, 10_000L, 5_000L, 10_000L, 20_000L, 40_000L)
        )

        // Between min (10) and reorder (20) => LOW
        assertEquals(
            StockStatus.LOW,
            StockStatusEngine.evaluate(15_000L, 0L, 10_000L, 20_000L, 50_000L, 100_000L)
        )

        // Above max (100) => EXCESS
        assertEquals(
            StockStatus.EXCESS,
            StockStatusEngine.evaluate(120_000L, 0L, 10_000L, 20_000L, 50_000L, 100_000L)
        )

        // Normal band => HEALTHY
        assertEquals(
            StockStatus.HEALTHY,
            StockStatusEngine.evaluate(40_000L, 0L, 10_000L, 20_000L, 50_000L, 100_000L)
        )
    }

    @Test
    fun `deterministic stock insight never fabricates coverage from insufficient movement history`() {
        val now = 10_000_000_000L
        // Only 1 outgoing movement -> insufficient history
        val singleMove = listOf(
            StockMovementEntity(
                id = "m1",
                partId = "p1",
                movementType = StockMovementEntity.TYPE_STOCK_ISSUED,
                quantityMilli = 3_000L,
                idempotencyKey = "k1",
                createdAtMs = now - 1_000L
            )
        )
        val lowData = StockStatusEngine.evaluateDeterministicInsight(
            availableMilli = 30_000L,
            incomingMilli = 0L,
            minimumStockMilli = 5_000L,
            reorderPointMilli = 10_000L,
            targetStockMilli = 40_000L,
            maximumStockMilli = 80_000L,
            movements = singleMove,
            unitSymbol = "adet",
            nowMs = now
        )
        assertFalse(lowData.hasSufficientDemandHistory)
        assertNull(lowData.estimatedCoverageDays)

        // 3 outgoing movements totaling 60 units over 30 days => 2 units/day => 30 avail / 2 = 15 days coverage
        val enoughMoves = (1..3).map { idx ->
            StockMovementEntity(
                id = "m$idx",
                partId = "p1",
                movementType = StockMovementEntity.TYPE_STOCK_ISSUED,
                quantityMilli = 20_000L,
                idempotencyKey = "k$idx",
                createdAtMs = now - idx * 86_400_000L
            )
        }
        val richData = StockStatusEngine.evaluateDeterministicInsight(
            availableMilli = 30_000L,
            incomingMilli = 0L,
            minimumStockMilli = 5_000L,
            reorderPointMilli = 10_000L,
            targetStockMilli = 40_000L,
            maximumStockMilli = 80_000L,
            movements = enoughMoves,
            unitSymbol = "adet",
            nowMs = now
        )
        assertTrue(richData.hasSufficientDemandHistory)
        assertEquals(2_000L, richData.averageDailyDemandMilli)
        assertEquals(15, richData.estimatedCoverageDays)
    }

    @Test
    fun `quick action registry enforces actor permissions and separates primary from secondary actions`() {
        val perms = CorePermissionService()
        val registry = QuickActionRegistry(permissionService = perms)

        val operatorPrimary = registry.primaryActions(ZaikoActorRole.USER_OPERATOR)
        assertEquals(4, operatorPrimary.size)
        assertEquals(
            listOf("Stok Girişi", "Stok Çıkışı", "Ürün Ekle", "Barkod Tara"),
            operatorPrimary.map { it.displayNameTr }
        )

        // Operational AI cannot directly access MUTATE_OPERATIONAL_DATA quick actions
        val aiPrimary = registry.primaryActions(ZaikoActorRole.OPERATIONAL_AI)
        assertTrue(aiPrimary.none { it.actionId == QuickActionRegistry.ACTION_STOCK_OUT })
        assertTrue(aiPrimary.none { it.actionId == QuickActionRegistry.ACTION_STOCK_IN })
    }
}
