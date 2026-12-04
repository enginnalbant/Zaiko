package com.example

import android.content.Context
import androidx.sqlite.db.SupportSQLiteDatabase
import androidx.sqlite.db.SupportSQLiteOpenHelper
import androidx.sqlite.db.framework.FrameworkSQLiteOpenHelperFactory
import androidx.test.core.app.ApplicationProvider
import com.example.bootstrap.DependencyContainer
import com.example.core.common.AppResult
import com.example.core.configuration.InMemoryConfigPersistence
import com.example.core.database.MigrationRegistry
import com.example.core.modules.ModuleLifecycleState
import com.example.features.inventory.api.InventoryFilter
import com.example.features.inventory.api.StockStatus
import com.example.features.inventory.data.CreateProductCommand
import com.example.features.inventory.data.InventoryRepository
import com.example.features.inventory.data.StockAdjustmentCommand
import com.example.features.inventory.data.StockInCommand
import com.example.features.inventory.data.StockOutCommand
import com.example.features.inventory.data.StockTransferCommand
import com.example.features.inventory.domain.FixedQuantity
import com.example.features.inventory.integration.InventoryModule
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * End-to-end Android/Robolectric integration tests for Phase 3 ModuleRegistry + Phase 4 Room Schema v3
 * + Inventory Stage 1 transactional operations, ledger reconstruction, Turkish search, and MIGRATION_2_3.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class InventoryIntegrationRobolectricTest {

    private lateinit var context: Context
    private lateinit var container: DependencyContainer

    @Before
    fun setUp() {
        context = ApplicationProvider.getApplicationContext()
        container = DependencyContainer(
            appContext = context,
            configStoreOverride = InMemoryConfigPersistence(),
            inMemoryDatabaseForTests = true
        )
    }

    @After
    fun tearDown() {
        container.closeForTests()
    }

    @Test
    fun `core initialization activates inventory module and registers Turkish offline search provider`() = runTest {
        container.coreController.initialize()

        assertEquals(ModuleLifecycleState.ACTIVE, container.moduleRegistry.stateOf(InventoryModule.MODULE_ID))

        val created = container.createProductWithOpeningStockUseCase(
            CreateProductCommand(
                name = "Şarj Kablosu USB-C",
                sku = "ELE-0010",
                categoryId = "cat_elec",
                unitId = InventoryRepository.DEFAULT_UNIT_PIECE_ID,
                openingQuantityMilli = FixedQuantity.fromWhole(20),
                minimumStockMilli = FixedQuantity.fromWhole(5),
                reorderPointMilli = FixedQuantity.fromWhole(10),
                referenceUnitCostMinor = 15_000L
            )
        )
        assertTrue("Expected product creation success: $created", created is AppResult.Success)

        // Turkish-normalized search via shared CoreSearchService
        val hits = container.searchService.search("sarj")
        assertEquals(1, hits.size)
        assertEquals("Şarj Kablosu USB-C", hits.first().document.title)

        // Duplicate SKU must be rejected
        val dupSku = container.createProductWithOpeningStockUseCase(
            CreateProductCommand(
                name = "Başka Ürün",
                sku = "ele-0010",
                unitId = InventoryRepository.DEFAULT_UNIT_PIECE_ID
            )
        )
        assertTrue(dupSku is AppResult.Failure)
        assertEquals("DUPLICATE_SKU", (dupSku as AppResult.Failure).error.code)
    }

    @Test
    fun `transactional stock operations preserve immutable ledger integrity and enforce idempotency`() = runTest {
        container.coreController.initialize()

        val prod = (container.createProductWithOpeningStockUseCase(
            CreateProductCommand(
                name = "12V Endüstriyel Röle",
                sku = "ELE-0100",
                categoryId = "cat_elec",
                unitId = InventoryRepository.DEFAULT_UNIT_PIECE_ID,
                openingQuantityMilli = FixedQuantity.fromWhole(20),
                openingLocationId = InventoryRepository.DEFAULT_LOCATION_MAIN_ID,
                minimumStockMilli = FixedQuantity.fromWhole(5),
                reorderPointMilli = FixedQuantity.fromWhole(12),
                targetStockMilli = FixedQuantity.fromWhole(40),
                referenceUnitCostMinor = 12_500L
            )
        ) as AppResult.Success).value

        // 1. Stock In (+15 -> 35) with explicit idempotency key
        val stockInCmd = StockInCommand(
            partId = prod.partId,
            locationId = InventoryRepository.DEFAULT_LOCATION_MAIN_ID,
            quantityMilli = FixedQuantity.fromWhole(15),
            reason = "İlk tedarik girişi",
            idempotencyKey = "idem_in_001"
        )
        val in1 = container.executeStockInUseCase(stockInCmd)
        assertTrue(in1 is AppResult.Success)
        assertEquals(FixedQuantity.fromWhole(35), (in1 as AppResult.Success).value.resultingAvailableMilli)

        // Duplicate tap with same idempotencyKey must NOT double-add stock
        val in2 = container.executeStockInUseCase(stockInCmd)
        assertTrue(in2 is AppResult.Success)
        assertTrue((in2 as AppResult.Success).value.deduplicated)
        assertEquals(FixedQuantity.fromWhole(35), in2.value.resultingAvailableMilli)

        // 2. Stock Out exceeding available stock must be rejected
        val invalidOut = container.executeStockOutUseCase(
            StockOutCommand(
                partId = prod.partId,
                locationId = InventoryRepository.DEFAULT_LOCATION_MAIN_ID,
                quantityMilli = FixedQuantity.fromWhole(50),
                reason = "Fazla çıkış denemesi"
            )
        )
        assertTrue(invalidOut is AppResult.Failure)
        assertEquals("INSUFFICIENT_AVAILABLE_STOCK", (invalidOut as AppResult.Failure).error.code)

        // 3. Valid Stock Out (-10 -> 25)
        val validOut = container.executeStockOutUseCase(
            StockOutCommand(
                partId = prod.partId,
                locationId = InventoryRepository.DEFAULT_LOCATION_MAIN_ID,
                quantityMilli = FixedQuantity.fromWhole(10),
                reason = "Üretim hattı tüketimi"
            )
        )
        assertTrue(validOut is AppResult.Success)
        assertEquals(FixedQuantity.fromWhole(25), (validOut as AppResult.Success).value.resultingAvailableMilli)

        // 4. Stock Transfer: same location rejected, cross-location preserves total inventory (25)
        val sameLocTransfer = container.executeStockTransferUseCase(
            StockTransferCommand(
                partId = prod.partId,
                sourceLocationId = InventoryRepository.DEFAULT_LOCATION_MAIN_ID,
                destinationLocationId = InventoryRepository.DEFAULT_LOCATION_MAIN_ID,
                quantityMilli = FixedQuantity.fromWhole(5)
            )
        )
        assertTrue(sameLocTransfer is AppResult.Failure)
        assertEquals("TRANSFER_SAME_LOCATION", (sameLocTransfer as AppResult.Failure).error.code)

        val validTransfer = container.executeStockTransferUseCase(
            StockTransferCommand(
                partId = prod.partId,
                sourceLocationId = InventoryRepository.DEFAULT_LOCATION_MAIN_ID,
                destinationLocationId = "loc_a1",
                quantityMilli = FixedQuantity.fromWhole(8)
            )
        )
        assertTrue(validTransfer is AppResult.Success)

        // 5. Stock Adjustment on loc_a1: counted 6 instead of 8 (-2 adjustment out -> total 23)
        val adj = container.executeStockAdjustmentUseCase(
            StockAdjustmentCommand(
                partId = prod.partId,
                locationId = "loc_a1",
                countedPhysicalMilli = FixedQuantity.fromWhole(6),
                reason = "Fiziksel sayım farkı"
            )
        )
        assertTrue(adj is AppResult.Success)

        // Verify Product Detail totals: 17 in Main + 6 in A1 = 23 total, 6 immutable movements recorded
        val detail = container.observeProductDetailUseCase(prod.partId).first()!!
        assertEquals(FixedQuantity.fromWhole(23), detail.summary.physicalMilli)
        assertEquals(FixedQuantity.fromWhole(23), detail.summary.availableMilli)
        assertEquals(2, detail.locations.size)
        assertEquals(6, detail.movements.size) // opening + in + out + transfer_out + transfer_in + adj_out

        // Verify StockBalance matches reconstructed immutable StockMovement ledger 100%
        val integrity = container.verifyStockLedgerIntegrityUseCase()
        assertTrue(integrity is AppResult.Success)
        val report = (integrity as AppResult.Success).value
        assertTrue("Expected zero ledger drift: ${report.discrepancies}", report.isConsistent)
        assertEquals(2, report.checkedBalanceCount)

        // Verify KPI & critical filter behavior
        val overview = container.observeInventoryOverviewUseCase(InventoryFilter(statuses = setOf(StockStatus.HEALTHY))).first()
        assertEquals(1, overview.kpis.totalActiveProducts)
        assertEquals(FixedQuantity.fromWhole(23), overview.kpis.totalPhysicalMilli)
        assertEquals(1, overview.products.size)
    }

    @Test
    fun `non destructive migration 2 to 3 preserves v2 outbox data and creates all 10 inventory tables`() {
        val dbName = "zaiko_migration_v2_v3_test.db"
        context.deleteDatabase(dbName)

        val config = SupportSQLiteOpenHelper.Configuration.builder(context)
            .name(dbName)
            .callback(object : SupportSQLiteOpenHelper.Callback(2) {
                override fun onCreate(db: SupportSQLiteDatabase) {
                    db.execSQL(
                        """
                        CREATE TABLE IF NOT EXISTS `schema_metadata` (
                            `id` INTEGER NOT NULL,
                            `schemaVersion` INTEGER NOT NULL,
                            `architectureVersion` TEXT NOT NULL,
                            `lastIntegrityStatus` TEXT NOT NULL,
                            `lastIntegrityCheckMs` INTEGER NOT NULL,
                            `updatedAtMs` INTEGER NOT NULL,
                            PRIMARY KEY(`id`)
                        )
                        """.trimIndent()
                    )
                    MigrationRegistry.MIGRATION_1_2.migrate(db)
                    db.execSQL("INSERT INTO `schema_metadata` VALUES (1, 2, '2.0.0', 'OK', 1000, 1000)")
                    db.execSQL(
                        "INSERT INTO `event_outbox` VALUES ('evt_v2', 'CONFIG_UPDATED', 'Config', 'k', 1, NULL, '{}', 'PENDING', 1500, NULL)"
                    )
                }

                override fun onUpgrade(db: SupportSQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit
            })
            .build()

        val helper = FrameworkSQLiteOpenHelperFactory().create(config)
        try {
            val db = helper.writableDatabase
            MigrationRegistry.MIGRATION_2_3.migrate(db)

            // Existing v2 outbox row preserved
            db.query("SELECT eventType FROM event_outbox WHERE eventId = 'evt_v2'").use { c ->
                assertTrue(c.moveToFirst())
                assertEquals("CONFIG_UPDATED", c.getString(0))
            }

            // Verify all 10 new inventory tables exist in sqlite_master
            val foundTables = mutableSetOf<String>()
            db.query("SELECT name FROM sqlite_master WHERE type = 'table'").use { c ->
                while (c.moveToNext()) foundTables.add(c.getString(0))
            }
            com.example.core.database.ZaikoFoundationDatabase.ALLOWED_INVENTORY_TABLES.forEach { expectedTable ->
                assertTrue("Expected table '$expectedTable' created by MIGRATION_2_3", expectedTable in foundTables)
            }
            assertFalse(foundTables.isEmpty())
        } finally {
            helper.close()
            context.deleteDatabase(dbName)
        }
    }
}
