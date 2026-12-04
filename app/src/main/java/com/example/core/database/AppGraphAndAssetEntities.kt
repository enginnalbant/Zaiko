package com.example.core.database

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

/**
 * Verified Application Graph Nodes in `zaiko_foundation.db` (Schema v4 via MIGRATION_3_4).
 * Represents authoritative business entities exclusively. Zero AI inference or confidence scores.
 */
@Entity(
    tableName = "app_graph_nodes",
    indices = [
        Index(value = ["entityGlobalId"], unique = true),
        Index(value = ["entityType"]),
        Index(value = ["isActive"])
    ]
)
data class AppGraphNodeEntity(
    @PrimaryKey val nodeId: String,
    val entityGlobalId: String,
    val entityType: String,
    val localEntityId: String,
    val displayLabel: String,
    val metadataJson: String = "{}",
    val isActive: Boolean = true,
    val createdAtMs: Long,
    val updatedAtMs: Long
)

/**
 * Verified Application Graph Edges in `zaiko_foundation.db` (Schema v4 via MIGRATION_3_4).
 * Strictly stores deterministic verified domain relationships (NO AI confidence scores!).
 */
@Entity(
    tableName = "app_graph_edges",
    indices = [
        Index(value = ["sourceNodeId", "relationType"]),
        Index(value = ["targetNodeId", "relationType"]),
        Index(value = ["validUntilMs"])
    ]
)
data class AppGraphEdgeEntity(
    @PrimaryKey val edgeId: String,
    val sourceNodeId: String,
    val relationType: String,
    val targetNodeId: String,
    val sourceEventId: String? = null,
    val validFromMs: Long,
    val validUntilMs: Long? = null,
    val createdAtMs: Long,
    val updatedAtMs: Long
) {
    companion object {
        const val REL_BELONGS_TO_CATEGORY = "BELONGS_TO_CATEGORY"
        const val REL_STORED_AT_LOCATION = "STORED_AT_LOCATION"
        const val REL_SUPPLIED_BY = "SUPPLIED_BY"
        const val REL_MOVED_FROM = "MOVED_FROM"
        const val REL_MOVED_TO = "MOVED_TO"
        const val REL_HAS_ASSET = "HAS_ASSET"
        const val REL_PARENT_CATEGORY = "PARENT_CATEGORY"
        const val REL_PARENT_LOCATION = "PARENT_LOCATION"
    }
}

/**
 * Authoritative provenance records linking each Application Graph edge to exact SQLite records.
 */
@Entity(
    tableName = "app_graph_edge_sources",
    indices = [
        Index(value = ["edgeId"]),
        Index(value = ["sourceTable", "recordId"])
    ]
)
data class AppGraphEdgeSourceEntity(
    @PrimaryKey val sourceRecordId: String,
    val edgeId: String,
    val sourceTable: String,
    val recordId: String,
    val recordedAtMs: Long
)

/**
 * Application Asset Registry (`zaiko_foundation.db` v4).
 * Stores file paths, SHA-256 checksums, dimensions, ownership URIs, and OCR/barcode metadata.
 * Large binary payloads are stored strictly in app-private storage, NEVER as SQLite BLOBs.
 */
@Entity(
    tableName = "app_asset",
    indices = [
        Index(value = ["globalId"], unique = true),
        Index(value = ["sha256Hash"]),
        Index(value = ["ownerEntityType", "ownerEntityId"]),
        Index(value = ["processingStatus"])
    ]
)
data class AppAssetEntity(
    @PrimaryKey val assetId: String,
    val globalId: String,
    val fileName: String,
    val mimeType: String,
    val categoryDir: String,
    val relativePath: String,
    val sha256Hash: String,
    val fileSizeBytes: Long,
    val widthPx: Int? = null,
    val heightPx: Int? = null,
    val sourceType: String,
    val ownerEntityType: String? = null,
    val ownerEntityId: String? = null,
    val assetVersion: Int = 1,
    val processingStatus: String,
    val ocrText: String? = null,
    val extractedBarcode: String? = null,
    val createdAtMs: Long,
    val updatedAtMs: Long
) {
    companion object {
        const val STATUS_READY = "READY"
        const val STATUS_PENDING_INDEX = "PENDING_INDEX"
        const val STATUS_INDEXED = "INDEXED"
        const val STATUS_MISSING_FILE = "MISSING_FILE"
        const val STATUS_HASH_MISMATCH = "HASH_MISMATCH"
    }
}

@Entity(
    tableName = "app_asset_version",
    indices = [Index(value = ["assetId", "versionNumber"], unique = true)]
)
data class AppAssetVersionEntity(
    @PrimaryKey val versionId: String,
    val assetId: String,
    val versionNumber: Int,
    val relativePath: String,
    val sha256Hash: String,
    val fileSizeBytes: Long,
    val createdAtMs: Long
)

/**
 * Searchable Application Screen Registry (`zaiko_foundation.db` v4).
 * Enables Zaiko Intelligence to describe screens accurately without UI guessing.
 */
@Entity(
    tableName = "app_screen_registry",
    indices = [
        Index(value = ["globalId"], unique = true),
        Index(value = ["moduleId"])
    ]
)
data class AppScreenRegistryEntity(
    @PrimaryKey val screenId: String,
    val globalId: String,
    val moduleId: String,
    val screenNameTr: String,
    val descriptionTr: String,
    val route: String,
    val availableActionsJson: String,
    val relatedEntitiesJson: String,
    val searchKeywords: String,
    val helpContentTr: String,
    val updatedAtMs: Long
)

/**
 * Searchable Operational Workflow Definitions (`zaiko_foundation.db` v4).
 * Powers verified Turkish step-by-step explanations ("Stok girişi nasıl yapılır?").
 */
@Entity(
    tableName = "app_workflow_definition",
    indices = [
        Index(value = ["globalId"], unique = true),
        Index(value = ["moduleId"]),
        Index(value = ["relatedScreenId"])
    ]
)
data class AppWorkflowDefinitionEntity(
    @PrimaryKey val workflowId: String,
    val globalId: String,
    val moduleId: String,
    val titleTr: String,
    val purposeTr: String,
    val stepSequenceTr: String,
    val validationRulesTr: String,
    val requiredPermissions: String,
    val relatedScreenId: String,
    val searchKeywords: String,
    val updatedAtMs: Long
)
