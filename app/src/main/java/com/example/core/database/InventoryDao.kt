package com.example.core.database

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update
import kotlinx.coroutines.flow.Flow

/**
 * Projection row used to verify StockBalance consistency against the immutable StockMovement ledger.
 */
data class LedgerMovementProjection(
    val partId: String,
    val locationId: String,
    val movementType: String,
    val quantityMilli: Long
)

/**
 * Room DAO for Inventory persistence.
 * Strictly internal to repositories — UI and ViewModels never access this DAO directly.
 * Note: StockMovement has NO update or delete methods to enforce ledger immutability.
 */
@Dao
interface InventoryDao {

    // --- Categories ---
    @Query("SELECT * FROM part_category WHERE isActive = 1 ORDER BY name ASC")
    fun observeCategories(): Flow<List<PartCategoryEntity>>

    @Query("SELECT * FROM part_category WHERE isActive = 1 ORDER BY name ASC")
    suspend fun getActiveCategories(): List<PartCategoryEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertCategory(category: PartCategoryEntity)

    @Query("SELECT COUNT(*) FROM part_category")
    suspend fun countCategories(): Int

    // --- Units of Measure ---
    @Query("SELECT * FROM unit_of_measure ORDER BY nameTr ASC")
    fun observeUnits(): Flow<List<UnitOfMeasureEntity>>

    @Query("SELECT * FROM unit_of_measure ORDER BY nameTr ASC")
    suspend fun getAllUnits(): List<UnitOfMeasureEntity>

    @Query("SELECT * FROM unit_of_measure WHERE id = :unitId LIMIT 1")
    suspend fun getUnitById(unitId: String): UnitOfMeasureEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertUnit(unit: UnitOfMeasureEntity)

    @Query("SELECT COUNT(*) FROM unit_of_measure")
    suspend fun countUnits(): Int

    // --- Stock Locations ---
    @Query("SELECT * FROM stock_location WHERE isActive = 1 ORDER BY locationCode ASC")
    fun observeLocations(): Flow<List<StockLocationEntity>>

    @Query("SELECT * FROM stock_location WHERE isActive = 1 ORDER BY locationCode ASC")
    suspend fun getActiveLocations(): List<StockLocationEntity>

    @Query("SELECT * FROM stock_location WHERE id = :locationId LIMIT 1")
    suspend fun getLocationById(locationId: String): StockLocationEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertLocation(location: StockLocationEntity)

    @Query("SELECT COUNT(*) FROM stock_location")
    suspend fun countLocations(): Int

    // --- Suppliers ---
    @Query("SELECT * FROM supplier WHERE isActive = 1 ORDER BY companyName ASC")
    fun observeSuppliers(): Flow<List<SupplierEntity>>

    @Query("SELECT * FROM supplier WHERE isActive = 1 ORDER BY companyName ASC")
    suspend fun getActiveSuppliers(): List<SupplierEntity>

    @Query("SELECT * FROM supplier WHERE id = :supplierId LIMIT 1")
    suspend fun getSupplierById(supplierId: String): SupplierEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertSupplier(supplier: SupplierEntity)

    // --- Parts (Product Catalog) ---
    @Query("SELECT * FROM part ORDER BY updatedAtMs DESC")
    fun observeAllParts(): Flow<List<PartEntity>>

    @Query("SELECT * FROM part ORDER BY updatedAtMs DESC")
    suspend fun getAllParts(): List<PartEntity>

    @Query("SELECT * FROM part WHERE id = :partId LIMIT 1")
    fun observePartById(partId: String): Flow<PartEntity?>

    @Query("SELECT * FROM part WHERE id = :partId LIMIT 1")
    suspend fun getPartById(partId: String): PartEntity?

    @Query("SELECT * FROM part WHERE UPPER(sku) = UPPER(:sku) LIMIT 1")
    suspend fun getPartBySku(sku: String): PartEntity?

    @Query("SELECT * FROM part WHERE primaryBarcode = :barcode LIMIT 1")
    suspend fun getPartByBarcode(barcode: String): PartEntity?

    @Query("SELECT * FROM part WHERE isActive = 1 AND isArchived = 0 AND normalizedSearchText LIKE '%' || :normalizedQuery || '%' ORDER BY name ASC LIMIT :limit")
    suspend fun searchPartsNormalized(normalizedQuery: String, limit: Int = 50): List<PartEntity>

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertPart(part: PartEntity)

    @Update
    suspend fun updatePart(part: PartEntity)

    // --- Stock Items ---
    @Query("SELECT * FROM stock_item WHERE partId = :partId ORDER BY updatedAtMs DESC")
    fun observeStockItemsByPart(partId: String): Flow<List<StockItemEntity>>

    @Query("SELECT * FROM stock_item WHERE partId = :partId AND locationId = :locationId AND status = 'ACTIVE' LIMIT 1")
    suspend fun findActiveStockItem(partId: String, locationId: String): StockItemEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertStockItem(item: StockItemEntity)

    // --- Stock Balances ---
    @Query("SELECT * FROM stock_balance")
    fun observeAllBalances(): Flow<List<StockBalanceEntity>>

    @Query("SELECT * FROM stock_balance")
    suspend fun getAllBalances(): List<StockBalanceEntity>

    @Query("SELECT * FROM stock_balance WHERE partId = :partId")
    fun observeBalancesForPart(partId: String): Flow<List<StockBalanceEntity>>

    @Query("SELECT * FROM stock_balance WHERE partId = :partId AND locationId = :locationId LIMIT 1")
    suspend fun getBalance(partId: String, locationId: String): StockBalanceEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertBalance(balance: StockBalanceEntity)

    // --- Immutable Stock Movements (Append-Only: No Update / No Delete) ---
    @Query("SELECT * FROM stock_movement ORDER BY createdAtMs DESC LIMIT :limit")
    fun observeRecentMovements(limit: Int = 30): Flow<List<StockMovementEntity>>

    @Query("SELECT * FROM stock_movement WHERE partId = :partId ORDER BY createdAtMs DESC LIMIT :limit")
    fun observeMovementsForPart(partId: String, limit: Int = 100): Flow<List<StockMovementEntity>>

    @Query("SELECT * FROM stock_movement WHERE idempotencyKey = :key LIMIT 1")
    suspend fun getMovementByIdempotencyKey(key: String): StockMovementEntity?

    @Query("SELECT * FROM stock_movement ORDER BY createdAtMs ASC")
    suspend fun getAllMovementsChronological(): List<StockMovementEntity>

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insertMovement(movement: StockMovementEntity)

    // --- Supplier Parts ---
    @Query("SELECT * FROM supplier_part")
    fun observeAllSupplierParts(): Flow<List<SupplierPartEntity>>

    @Query("SELECT * FROM supplier_part")
    suspend fun getAllSupplierParts(): List<SupplierPartEntity>

    @Query("SELECT * FROM supplier_part WHERE partId = :partId ORDER BY isPreferred DESC, updatedAtMs DESC")
    fun observeSupplierPartsForPart(partId: String): Flow<List<SupplierPartEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertSupplierPart(supplierPart: SupplierPartEntity)

    // --- Part Attributes ---
    @Query("SELECT * FROM part_attribute WHERE partId = :partId ORDER BY labelTr ASC")
    fun observeAttributesForPart(partId: String): Flow<List<PartAttributeEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAttribute(attribute: PartAttributeEntity)
}
