package com.example.core.database

import androidx.room.Dao
import androidx.room.Entity
import androidx.room.Index
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query

/**
 * Additive Room v5 Entities (MIGRATION_4_5) for Zaiko Inventory Expansion (Workstreams C, E, F).
 * Strictly preserves all v1..v4 operational tables and never mixes AI inference tables into app DB.
 */
@Entity(
    tableName = "inv_product_identifier",
    indices = [
        Index(value = ["partId"]),
        Index(value = ["normalizedValue"])
    ]
)
data class ProductIdentifierEntity(
    @PrimaryKey val identifierId: String,
    val partId: String,
    val identifierType: String,
    val rawValue: String,
    val normalizedValue: String,
    val supplierId: String?,
    val isPrimary: Boolean,
    val status: String,
    val createdAtMs: Long
)

@Entity(tableName = "inv_attribute_definition")
data class AttributeDefinitionEntity(
    @PrimaryKey val attributeKey: String,
    val labelTr: String,
    val dataType: String,
    val unit: String,
    val allowedValuesJson: String,
    val categoryCode: String?,
    val required: Boolean,
    val createdAtMs: Long
)

@Entity(
    tableName = "inv_stock_saved_view",
    indices = [Index(value = ["scope"])]
)
data class StockSavedViewEntity(
    @PrimaryKey val viewId: String,
    val ownerUserId: String,
    val scope: String,
    val nameTr: String,
    val filtersJson: String,
    val sortJson: String,
    val columnsJson: String,
    val updatedAtMs: Long
)

@Entity(
    tableName = "inv_movement_draft",
    indices = [Index(value = ["status"])]
)
data class MovementDraftEntity(
    @PrimaryKey val draftId: String,
    val movementType: String,
    val sourceLocationId: String?,
    val destinationLocationId: String?,
    val referenceNo: String,
    val reason: String,
    val linesJson: String,
    val status: String,
    val idempotencyKey: String?,
    val createdAtMs: Long,
    val updatedAtMs: Long
)

@Dao
interface InventoryExpansionDao {
    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertIdentifier(entity: ProductIdentifierEntity)

    @Query("SELECT * FROM inv_product_identifier WHERE partId = :partId AND status = 'ACTIVE'")
    suspend fun getIdentifiersForPart(partId: String): List<ProductIdentifierEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAttributeDefinition(entity: AttributeDefinitionEntity)

    @Query("SELECT * FROM inv_attribute_definition ORDER BY labelTr ASC")
    suspend fun getAllAttributeDefinitions(): List<AttributeDefinitionEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertSavedView(entity: StockSavedViewEntity)

    @Query("SELECT * FROM inv_stock_saved_view ORDER BY updatedAtMs DESC")
    suspend fun getAllSavedViews(): List<StockSavedViewEntity>

    @Query("DELETE FROM inv_stock_saved_view WHERE viewId = :viewId")
    suspend fun deleteSavedView(viewId: String)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertMovementDraft(entity: MovementDraftEntity)

    @Query("SELECT * FROM inv_movement_draft ORDER BY updatedAtMs DESC")
    suspend fun getAllMovementDrafts(): List<MovementDraftEntity>
}
