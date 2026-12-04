package com.example.core.database

import androidx.room.Entity
import androidx.room.ForeignKey
import androidx.room.Index
import androidx.room.PrimaryKey

/**
 * Phase 4 Inventory & Procurement Relational Database Entities (Room Schema v3).
 * Follows InvenTree's proven separation principle:
 * Part (product definition) != StockItem (physical stock) != StockBalance (projection) != StockMovement (immutable ledger).
 * Quantities use fixed-point milli-units (1000L = 1.000) and prices use integer minor units (e.g. kuruş).
 */

@Entity(
    tableName = "part_category",
    indices = [
        Index(value = ["code"], unique = true),
        Index(value = ["parentCategoryId"])
    ]
)
data class PartCategoryEntity(
    @PrimaryKey val id: String,
    val parentCategoryId: String? = null,
    val code: String,
    val name: String,
    val description: String = "",
    val isActive: Boolean = true,
    val createdAtMs: Long
)

@Entity(
    tableName = "unit_of_measure",
    indices = [Index(value = ["code"], unique = true)]
)
data class UnitOfMeasureEntity(
    @PrimaryKey val id: String,
    val code: String,
    val nameTr: String,
    val symbol: String,
    val allowsDecimal: Boolean = false,
    val createdAtMs: Long
)

@Entity(
    tableName = "stock_location",
    indices = [
        Index(value = ["locationCode"], unique = true),
        Index(value = ["parentLocationId"])
    ]
)
data class StockLocationEntity(
    @PrimaryKey val id: String,
    val parentLocationId: String? = null,
    val locationCode: String,
    val name: String,
    val description: String = "",
    val isActive: Boolean = true,
    val createdAtMs: Long
)

@Entity(
    tableName = "supplier",
    indices = [Index(value = ["supplierCode"], unique = true)]
)
data class SupplierEntity(
    @PrimaryKey val id: String,
    val supplierCode: String,
    val companyName: String,
    val contactName: String = "",
    val phone: String = "",
    val email: String = "",
    val defaultCurrency: String = "TRY",
    val leadTimeDays: Int = 7,
    val isActive: Boolean = true,
    val createdAtMs: Long
)

@Entity(
    tableName = "part",
    foreignKeys = [
        ForeignKey(
            entity = PartCategoryEntity::class,
            parentColumns = ["id"],
            childColumns = ["categoryId"],
            onDelete = ForeignKey.SET_NULL
        ),
        ForeignKey(
            entity = UnitOfMeasureEntity::class,
            parentColumns = ["id"],
            childColumns = ["unitId"],
            onDelete = ForeignKey.RESTRICT
        )
    ],
    indices = [
        Index(value = ["sku"], unique = true),
        Index(value = ["primaryBarcode"]),
        Index(value = ["categoryId"]),
        Index(value = ["unitId"]),
        Index(value = ["normalizedSearchText"]),
        Index(value = ["isActive"])
    ]
)
data class PartEntity(
    @PrimaryKey val id: String,
    val sku: String,
    val name: String,
    val normalizedSearchText: String,
    val description: String = "",
    val categoryId: String? = null,
    val unitId: String,
    val primaryBarcode: String? = null,
    val manufacturer: String = "",
    val manufacturerCode: String = "",
    val minimumStockMilli: Long = 0L,
    val maximumStockMilli: Long = 0L,
    val reorderPointMilli: Long = 0L,
    val targetStockMilli: Long = 0L,
    val referenceUnitCostMinor: Long? = null,
    val currencyCode: String = "TRY",
    val isActive: Boolean = true,
    val isArchived: Boolean = false,
    val createdAtMs: Long,
    val updatedAtMs: Long
)

@Entity(
    tableName = "stock_item",
    foreignKeys = [
        ForeignKey(
            entity = PartEntity::class,
            parentColumns = ["id"],
            childColumns = ["partId"],
            onDelete = ForeignKey.RESTRICT
        ),
        ForeignKey(
            entity = StockLocationEntity::class,
            parentColumns = ["id"],
            childColumns = ["locationId"],
            onDelete = ForeignKey.RESTRICT
        )
    ],
    indices = [
        Index(value = ["partId"]),
        Index(value = ["locationId"]),
        Index(value = ["supplierId"]),
        Index(value = ["status"])
    ]
)
data class StockItemEntity(
    @PrimaryKey val id: String,
    val partId: String,
    val locationId: String,
    val supplierId: String? = null,
    val quantityOnHandMilli: Long,
    val quantityReservedMilli: Long = 0L,
    val status: String = STATUS_ACTIVE,
    val unitCostMinor: Long? = null,
    val currencyCode: String = "TRY",
    val receivedAtMs: Long,
    val updatedAtMs: Long
) {
    companion object {
        const val STATUS_ACTIVE = "ACTIVE"
        const val STATUS_QUARANTINED = "QUARANTINED"
        const val STATUS_DEPLETED = "DEPLETED"
    }
}

/**
 * Calculated operational projection updated in the same transaction as every StockMovement.
 * Always reconstructible from the immutable stock_movement ledger.
 */
@Entity(
    tableName = "stock_balance",
    foreignKeys = [
        ForeignKey(
            entity = PartEntity::class,
            parentColumns = ["id"],
            childColumns = ["partId"],
            onDelete = ForeignKey.RESTRICT
        ),
        ForeignKey(
            entity = StockLocationEntity::class,
            parentColumns = ["id"],
            childColumns = ["locationId"],
            onDelete = ForeignKey.RESTRICT
        )
    ],
    indices = [
        Index(value = ["partId", "locationId"], unique = true),
        Index(value = ["locationId"])
    ]
)
data class StockBalanceEntity(
    @PrimaryKey val id: String,
    val partId: String,
    val locationId: String,
    val onHandMilli: Long,
    val reservedMilli: Long,
    val availableMilli: Long,
    val incomingMilli: Long = 0L,
    val lastMovementAtMs: Long
) {
    companion object {
        fun compositeId(partId: String, locationId: String): String = "$partId::$locationId"
    }
}

/**
 * Immutable Stock Movement Ledger.
 * Records are append-only; corrections create offsetting adjustment movements referencing the original.
 */
@Entity(
    tableName = "stock_movement",
    foreignKeys = [
        ForeignKey(
            entity = PartEntity::class,
            parentColumns = ["id"],
            childColumns = ["partId"],
            onDelete = ForeignKey.RESTRICT
        )
    ],
    indices = [
        Index(value = ["partId", "createdAtMs"]),
        Index(value = ["stockItemId", "createdAtMs"]),
        Index(value = ["movementType"]),
        Index(value = ["referenceId", "referenceType"]),
        Index(value = ["idempotencyKey"], unique = true)
    ]
)
data class StockMovementEntity(
    @PrimaryKey val id: String,
    val partId: String,
    val stockItemId: String? = null,
    val movementType: String,
    val quantityMilli: Long,
    val sourceLocationId: String? = null,
    val destinationLocationId: String? = null,
    val unitCostMinor: Long? = null,
    val currencyCode: String = "TRY",
    val referenceId: String? = null,
    val referenceType: String? = null,
    val reason: String = "",
    val createdBy: String = "USER_OPERATOR",
    val idempotencyKey: String,
    val createdAtMs: Long
) {
    companion object {
        const val TYPE_OPENING_BALANCE = "OPENING_BALANCE"
        const val TYPE_STOCK_RECEIVED = "STOCK_RECEIVED"
        const val TYPE_STOCK_ISSUED = "STOCK_ISSUED"
        const val TYPE_ADJUSTMENT_IN = "STOCK_ADJUSTMENT_IN"
        const val TYPE_ADJUSTMENT_OUT = "STOCK_ADJUSTMENT_OUT"
        const val TYPE_TRANSFER_OUT = "STOCK_TRANSFER_OUT"
        const val TYPE_TRANSFER_IN = "STOCK_TRANSFER_IN"
        const val TYPE_RESERVED = "STOCK_RESERVED"
        const val TYPE_RELEASED = "STOCK_RELEASED"
        const val TYPE_RETURNED = "STOCK_RETURNED"
    }
}

@Entity(
    tableName = "supplier_part",
    foreignKeys = [
        ForeignKey(
            entity = PartEntity::class,
            parentColumns = ["id"],
            childColumns = ["partId"],
            onDelete = ForeignKey.CASCADE
        ),
        ForeignKey(
            entity = SupplierEntity::class,
            parentColumns = ["id"],
            childColumns = ["supplierId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [
        Index(value = ["supplierId", "partId"], unique = true),
        Index(value = ["partId"]),
        Index(value = ["supplierSku"])
    ]
)
data class SupplierPartEntity(
    @PrimaryKey val id: String,
    val partId: String,
    val supplierId: String,
    val supplierSku: String = "",
    val minimumOrderQtyMilli: Long = 1000L,
    val packSizeMilli: Long = 1000L,
    val leadTimeDays: Int = 7,
    val lastPurchasePriceMinor: Long? = null,
    val currencyCode: String = "TRY",
    val isPreferred: Boolean = false,
    val updatedAtMs: Long
)

@Entity(
    tableName = "part_attribute",
    foreignKeys = [
        ForeignKey(
            entity = PartEntity::class,
            parentColumns = ["id"],
            childColumns = ["partId"],
            onDelete = ForeignKey.CASCADE
        )
    ],
    indices = [
        Index(value = ["partId", "attributeKey"], unique = true)
    ]
)
data class PartAttributeEntity(
    @PrimaryKey val id: String,
    val partId: String,
    val attributeKey: String,
    val labelTr: String,
    val dataType: String = "TEXT",
    val valueText: String,
    val unit: String = "",
    val updatedAtMs: Long
)
