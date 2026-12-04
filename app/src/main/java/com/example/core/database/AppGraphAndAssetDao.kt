package com.example.core.database

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query

@Dao
interface AppGraphAndAssetDao {

    // --- Application Graph ---

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertGraphNode(node: AppGraphNodeEntity)

    @Query("SELECT * FROM app_graph_nodes WHERE nodeId = :nodeId LIMIT 1")
    suspend fun getGraphNode(nodeId: String): AppGraphNodeEntity?

    @Query("SELECT * FROM app_graph_nodes WHERE isActive = 1 ORDER BY entityType ASC, displayLabel ASC")
    suspend fun listActiveGraphNodes(): List<AppGraphNodeEntity>

    @Query("SELECT COUNT(*) FROM app_graph_nodes WHERE isActive = 1")
    suspend fun countActiveGraphNodes(): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertGraphEdge(edge: AppGraphEdgeEntity)

    @Query("SELECT * FROM app_graph_edges WHERE validUntilMs IS NULL ORDER BY updatedAtMs DESC")
    suspend fun listActiveGraphEdges(): List<AppGraphEdgeEntity>

    @Query("SELECT * FROM app_graph_edges WHERE edgeId = :edgeId LIMIT 1")
    suspend fun getGraphEdge(edgeId: String): AppGraphEdgeEntity?

    @Query("SELECT COUNT(*) FROM app_graph_edges WHERE validUntilMs IS NULL")
    suspend fun countActiveGraphEdges(): Int

    @Query("SELECT COUNT(*) FROM app_graph_edges WHERE validUntilMs IS NOT NULL")
    suspend fun countHistoricalGraphEdges(): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertGraphEdgeSource(source: AppGraphEdgeSourceEntity)

    @Query("SELECT COUNT(*) FROM app_graph_edge_sources")
    suspend fun countEdgeSources(): Int

    @Query(
        """
        SELECT COUNT(*) FROM app_graph_edges e
        WHERE e.sourceNodeId NOT IN (SELECT nodeId FROM app_graph_nodes)
           OR e.targetNodeId NOT IN (SELECT nodeId FROM app_graph_nodes)
        """
    )
    suspend fun countOrphanedGraphEdges(): Int

    @Query("DELETE FROM app_graph_edge_sources")
    suspend fun clearAllEdgeSources()

    @Query("DELETE FROM app_graph_edges")
    suspend fun clearAllGraphEdges()

    @Query("DELETE FROM app_graph_nodes")
    suspend fun clearAllGraphNodes()

    // --- Asset Registry ---

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAsset(asset: AppAssetEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAssetVersion(version: AppAssetVersionEntity)

    @Query("SELECT * FROM app_asset WHERE assetId = :assetId LIMIT 1")
    suspend fun getAsset(assetId: String): AppAssetEntity?

    @Query("SELECT * FROM app_asset WHERE sha256Hash = :sha256 LIMIT 1")
    suspend fun findAssetBySha256(sha256: String): AppAssetEntity?

    @Query(
        """
        SELECT * FROM app_asset
        WHERE sha256Hash = :sha256
          AND ((ownerEntityType IS NULL AND :ownerEntityType IS NULL) OR ownerEntityType = :ownerEntityType)
          AND ((ownerEntityId IS NULL AND :ownerEntityId IS NULL) OR ownerEntityId = :ownerEntityId)
        LIMIT 1
        """
    )
    suspend fun findAssetBySha256AndOwner(
        sha256: String,
        ownerEntityType: String?,
        ownerEntityId: String?
    ): AppAssetEntity?

    @Query("SELECT * FROM app_asset ORDER BY updatedAtMs DESC")
    suspend fun listAllAssets(): List<AppAssetEntity>

    @Query("SELECT * FROM app_asset_version WHERE assetId = :assetId ORDER BY versionNumber DESC")
    suspend fun listAssetVersions(assetId: String): List<AppAssetVersionEntity>

    @Query("UPDATE app_asset SET processingStatus = :status, updatedAtMs = :updatedAtMs WHERE assetId = :assetId")
    suspend fun updateAssetStatus(assetId: String, status: String, updatedAtMs: Long)

    // --- Searchable Screen & Workflow Registries ---

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertScreen(screen: AppScreenRegistryEntity)

    @Query("SELECT * FROM app_screen_registry ORDER BY screenNameTr ASC")
    suspend fun listAllScreens(): List<AppScreenRegistryEntity>

    @Query("SELECT COUNT(*) FROM app_screen_registry")
    suspend fun countScreens(): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertWorkflow(workflow: AppWorkflowDefinitionEntity)

    @Query("SELECT * FROM app_workflow_definition ORDER BY titleTr ASC")
    suspend fun listAllWorkflows(): List<AppWorkflowDefinitionEntity>

    @Query("SELECT COUNT(*) FROM app_workflow_definition")
    suspend fun countWorkflows(): Int
}
