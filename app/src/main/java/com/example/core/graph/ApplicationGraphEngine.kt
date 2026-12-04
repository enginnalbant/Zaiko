package com.example.core.graph

import androidx.room.withTransaction
import com.example.core.common.CoreJson
import com.example.core.database.AppGraphEdgeEntity
import com.example.core.database.AppGraphEdgeSourceEntity
import com.example.core.database.AppGraphNodeEntity
import com.example.core.database.PartCategoryEntity
import com.example.core.database.PartEntity
import com.example.core.database.StockLocationEntity
import com.example.core.database.StockMovementEntity
import com.example.core.database.SupplierEntity
import com.example.core.database.UniversalRecordIdentity
import com.example.core.database.ZaikoEntityType
import com.example.core.database.ZaikoFoundationDatabase
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

data class AppGraphTraversalHit(
    val nodeId: String,
    val entityGlobalId: String,
    val entityType: String,
    val displayLabel: String,
    val relationType: String,
    val direction: String,
    val hopDepth: Int,
    val pathNodes: List<String>,
    val sourceTable: String?
)

data class AppGraphHealthReport(
    val activeNodeCount: Int,
    val activeEdgeCount: Int,
    val historicalEdgeCount: Int,
    val edgeSourceCount: Int,
    val orphanedEdgeCount: Int,
    val containsZeroAiConfidenceScores: Boolean = true,
    val healthy: Boolean
)

data class AppGraphReconciliationReport(
    val nodesUpserted: Int,
    val edgesUpserted: Int,
    val sourcesUpserted: Int,
    val reconciledAtMs: Long
)

/**
 * Verified Business Application Graph Engine inside `zaiko_foundation.db` (Schema v4).
 *
 * Strictly stores deterministic, verified business entity nodes and relationships with provenance
 * in `app_graph_nodes`, `app_graph_edges`, and `app_graph_edge_sources`.
 * Zero AI confidence scores, speculative guesses, or LLM outputs ever enter this graph.
 *
 * Multi-hop traversals use bounded SQLite recursive CTEs (`WITH RECURSIVE`) with explicit
 * depth limits and cycle protection.
 */
class ApplicationGraphEngine(
    private val database: ZaikoFoundationDatabase
) {
    private val graphDao = database.appGraphAndAssetDao()
    private val inventoryDao = database.inventoryDao()

    suspend fun upsertVerifiedNode(
        entityType: ZaikoEntityType,
        localEntityId: String,
        displayLabel: String,
        metadataJson: String = "{}",
        isActive: Boolean = true,
        nowMs: Long = System.currentTimeMillis()
    ): String {
        val nodeId = UniversalRecordIdentity.nodeIdFor(entityType, localEntityId)
        val globalId = UniversalRecordIdentity.buildUri(entityType, localEntityId)
        val existing = graphDao.getGraphNode(nodeId)
        graphDao.upsertGraphNode(
            AppGraphNodeEntity(
                nodeId = nodeId,
                entityGlobalId = globalId,
                entityType = entityType.graphNodeType,
                localEntityId = localEntityId,
                displayLabel = displayLabel,
                metadataJson = metadataJson,
                isActive = isActive,
                createdAtMs = existing?.createdAtMs ?: nowMs,
                updatedAtMs = nowMs
            )
        )
        return nodeId
    }

    suspend fun upsertVerifiedEdge(
        sourceNodeId: String,
        relationType: String,
        targetNodeId: String,
        sourceTable: String,
        recordId: String,
        sourceEventId: String? = null,
        validFromMs: Long = System.currentTimeMillis()
    ): String {
        val edgeId = "$sourceNodeId|$relationType|$targetNodeId"
        val existing = graphDao.getGraphEdge(edgeId)
        graphDao.upsertGraphEdge(
            AppGraphEdgeEntity(
                edgeId = edgeId,
                sourceNodeId = sourceNodeId,
                relationType = relationType,
                targetNodeId = targetNodeId,
                sourceEventId = sourceEventId ?: existing?.sourceEventId,
                validFromMs = existing?.validFromMs ?: validFromMs,
                validUntilMs = null,
                createdAtMs = existing?.createdAtMs ?: validFromMs,
                updatedAtMs = validFromMs
            )
        )
        graphDao.upsertGraphEdgeSource(
            AppGraphEdgeSourceEntity(
                sourceRecordId = "src:$edgeId:$sourceTable:$recordId",
                edgeId = edgeId,
                sourceTable = sourceTable,
                recordId = recordId,
                recordedAtMs = validFromMs
            )
        )
        return edgeId
    }

    /**
     * Transaction-scoped sync called from InventoryRepository inside `createProductWithOpeningStock`.
     */
    suspend fun syncProductCreatedInsideTx(
        part: PartEntity,
        category: PartCategoryEntity?,
        openingLocation: StockLocationEntity?,
        movementId: String?,
        nowMs: Long
    ) {
        val partNodeId = upsertVerifiedNode(
            entityType = ZaikoEntityType.PRODUCT,
            localEntityId = part.id,
            displayLabel = "${part.name} (${part.sku})",
            metadataJson = CoreJson.encodeObject(mapOf("sku" to part.sku)),
            isActive = part.isActive && !part.isArchived,
            nowMs = nowMs
        )

        if (category != null) {
            val catNodeId = upsertVerifiedNode(
                entityType = ZaikoEntityType.CATEGORY,
                localEntityId = category.id,
                displayLabel = category.name,
                metadataJson = CoreJson.encodeObject(mapOf("code" to category.code)),
                isActive = category.isActive,
                nowMs = nowMs
            )
            upsertVerifiedEdge(
                sourceNodeId = partNodeId,
                relationType = AppGraphEdgeEntity.REL_BELONGS_TO_CATEGORY,
                targetNodeId = catNodeId,
                sourceTable = "part",
                recordId = part.id,
                validFromMs = nowMs
            )
        }

        if (openingLocation != null) {
            val locNodeId = upsertVerifiedNode(
                entityType = ZaikoEntityType.LOCATION,
                localEntityId = openingLocation.id,
                displayLabel = "${openingLocation.name} (${openingLocation.locationCode})",
                metadataJson = CoreJson.encodeObject(mapOf("code" to openingLocation.locationCode)),
                isActive = openingLocation.isActive,
                nowMs = nowMs
            )
            upsertVerifiedEdge(
                sourceNodeId = partNodeId,
                relationType = AppGraphEdgeEntity.REL_STORED_AT_LOCATION,
                targetNodeId = locNodeId,
                sourceTable = "stock_balance",
                recordId = "${part.id}_${openingLocation.id}",
                sourceEventId = movementId,
                validFromMs = nowMs
            )
        }
    }

    /**
     * Transaction-scoped sync called from InventoryRepository inside stock in / out / transfer.
     */
    suspend fun syncStockMovementInsideTx(
        part: PartEntity,
        sourceLoc: StockLocationEntity?,
        destLoc: StockLocationEntity?,
        supplier: SupplierEntity?,
        movement: StockMovementEntity
    ) {
        val nowMs = movement.createdAtMs
        val partNodeId = upsertVerifiedNode(
            entityType = ZaikoEntityType.PRODUCT,
            localEntityId = part.id,
            displayLabel = "${part.name} (${part.sku})",
            metadataJson = CoreJson.encodeObject(mapOf("sku" to part.sku)),
            isActive = part.isActive && !part.isArchived,
            nowMs = nowMs
        )
        val movNodeId = upsertVerifiedNode(
            entityType = ZaikoEntityType.STOCK_MOVEMENT,
            localEntityId = movement.id,
            displayLabel = "${movement.movementType} (${part.sku})",
            metadataJson = CoreJson.encodeObject(
                mapOf("movementType" to movement.movementType, "qtyMilli" to movement.quantityMilli)
            ),
            isActive = true,
            nowMs = nowMs
        )

        if (sourceLoc != null) {
            val srcLocNodeId = upsertVerifiedNode(
                entityType = ZaikoEntityType.LOCATION,
                localEntityId = sourceLoc.id,
                displayLabel = "${sourceLoc.name} (${sourceLoc.locationCode})",
                isActive = sourceLoc.isActive,
                nowMs = nowMs
            )
            upsertVerifiedEdge(
                sourceNodeId = movNodeId,
                relationType = AppGraphEdgeEntity.REL_MOVED_FROM,
                targetNodeId = srcLocNodeId,
                sourceTable = "stock_movement",
                recordId = movement.id,
                sourceEventId = movement.id,
                validFromMs = nowMs
            )
        }

        if (destLoc != null) {
            val dstLocNodeId = upsertVerifiedNode(
                entityType = ZaikoEntityType.LOCATION,
                localEntityId = destLoc.id,
                displayLabel = "${destLoc.name} (${destLoc.locationCode})",
                isActive = destLoc.isActive,
                nowMs = nowMs
            )
            upsertVerifiedEdge(
                sourceNodeId = partNodeId,
                relationType = AppGraphEdgeEntity.REL_STORED_AT_LOCATION,
                targetNodeId = dstLocNodeId,
                sourceTable = "stock_balance",
                recordId = "${part.id}_${destLoc.id}",
                sourceEventId = movement.id,
                validFromMs = nowMs
            )
            upsertVerifiedEdge(
                sourceNodeId = movNodeId,
                relationType = AppGraphEdgeEntity.REL_MOVED_TO,
                targetNodeId = dstLocNodeId,
                sourceTable = "stock_movement",
                recordId = movement.id,
                sourceEventId = movement.id,
                validFromMs = nowMs
            )
        }

        if (supplier != null) {
            val supNodeId = upsertVerifiedNode(
                entityType = ZaikoEntityType.SUPPLIER,
                localEntityId = supplier.id,
                displayLabel = supplier.companyName,
                metadataJson = CoreJson.encodeObject(mapOf("supplierCode" to supplier.supplierCode)),
                isActive = supplier.isActive,
                nowMs = nowMs
            )
            upsertVerifiedEdge(
                sourceNodeId = partNodeId,
                relationType = AppGraphEdgeEntity.REL_SUPPLIED_BY,
                targetNodeId = supNodeId,
                sourceTable = "supplier_part",
                recordId = "${supplier.id}:${part.id}",
                sourceEventId = movement.id,
                validFromMs = nowMs
            )
        }
    }

    /**
     * Executes a SQLite recursive CTE (`WITH RECURSIVE`) traversal over verified Application Graph
     * edges with explicit depth bounding and cycle prevention (`instr(visited_path, ...) = 0`).
     */
    suspend fun traverseMultiHopRecursive(
        startNodeId: String,
        maxDepth: Int = 3,
        activeOnly: Boolean = true,
        limit: Int = 50
    ): List<AppGraphTraversalHit> = withContext(Dispatchers.IO) {
        val safeDepth = maxDepth.coerceIn(1, 5)
        val safeLimit = limit.coerceIn(1, 200)
        val activeFlag = if (activeOnly) 1 else 0

        val sql = """
            WITH RECURSIVE graph_walk(current_node, prev_node, relation_type, direction, depth, visited_path, edge_id) AS (
                SELECT
                    CASE WHEN e.sourceNodeId = ? THEN e.targetNodeId ELSE e.sourceNodeId END,
                    ?,
                    e.relationType,
                    CASE WHEN e.sourceNodeId = ? THEN 'OUT' ELSE 'IN' END,
                    1,
                    '|' || ? || '|' || (CASE WHEN e.sourceNodeId = ? THEN e.targetNodeId ELSE e.sourceNodeId END) || '|',
                    e.edgeId
                FROM app_graph_edges e
                WHERE (e.sourceNodeId = ? OR e.targetNodeId = ?)
                  AND (? = 0 OR e.validUntilMs IS NULL)
                UNION ALL
                SELECT
                    CASE WHEN e.sourceNodeId = w.current_node THEN e.targetNodeId ELSE e.sourceNodeId END,
                    w.current_node,
                    e.relationType,
                    CASE WHEN e.sourceNodeId = w.current_node THEN 'OUT' ELSE 'IN' END,
                    w.depth + 1,
                    w.visited_path || (CASE WHEN e.sourceNodeId = w.current_node THEN e.targetNodeId ELSE e.sourceNodeId END) || '|',
                    e.edgeId
                FROM app_graph_edges e
                JOIN graph_walk w ON (e.sourceNodeId = w.current_node OR e.targetNodeId = w.current_node)
                WHERE w.depth < ?
                  AND (? = 0 OR e.validUntilMs IS NULL)
                  AND instr(
                      w.visited_path,
                      '|' || (CASE WHEN e.sourceNodeId = w.current_node THEN e.targetNodeId ELSE e.sourceNodeId END) || '|'
                  ) = 0
            )
            SELECT
                w.current_node,
                n.entityGlobalId,
                n.entityType,
                n.displayLabel,
                w.relation_type,
                w.direction,
                w.depth,
                w.visited_path,
                (SELECT s.sourceTable FROM app_graph_edge_sources s WHERE s.edgeId = w.edge_id LIMIT 1) AS sourceTable
            FROM graph_walk w
            JOIN app_graph_nodes n ON n.nodeId = w.current_node
            WHERE (? = 0 OR n.isActive = 1)
            ORDER BY w.depth ASC, n.displayLabel ASC
            LIMIT 250
        """.trimIndent()

        val args = arrayOf<Any>(
            startNodeId,
            startNodeId,
            startNodeId,
            startNodeId,
            startNodeId,
            startNodeId,
            startNodeId,
            activeFlag,
            safeDepth,
            activeFlag,
            activeFlag
        )

        val deduped = linkedMapOf<Triple<String, String, String>, AppGraphTraversalHit>()
        database.openHelper.readableDatabase.query(sql, args).use { cursor ->
            while (cursor.moveToNext()) {
                val nodeId = cursor.getString(0)
                val globalId = cursor.getString(1)
                val entityType = cursor.getString(2)
                val displayLabel = cursor.getString(3)
                val relationType = cursor.getString(4)
                val direction = cursor.getString(5)
                val depth = cursor.getInt(6)
                val pathRaw = cursor.getString(7)
                val sourceTable = if (cursor.isNull(8)) null else cursor.getString(8)

                val key = Triple(nodeId, relationType, direction)
                val existing = deduped[key]
                if (existing == null || depth < existing.hopDepth) {
                    val pathList = pathRaw.split('|').filter { it.isNotBlank() }
                    deduped[key] = AppGraphTraversalHit(
                        nodeId = nodeId,
                        entityGlobalId = globalId,
                        entityType = entityType,
                        displayLabel = displayLabel,
                        relationType = relationType,
                        direction = direction,
                        hopDepth = depth,
                        pathNodes = pathList,
                        sourceTable = sourceTable
                    )
                }
            }
        }
        deduped.values.sortedWith(compareBy<AppGraphTraversalHit> { it.hopDepth }.thenBy { it.displayLabel }).take(safeLimit)
    }

    /**
     * Deterministically rebuilds verified Application Graph nodes, edges, and provenance sources
     * strictly from authoritative relational tables in `zaiko_foundation.db`.
     */
    suspend fun reconcileFromRelationalTables(): AppGraphReconciliationReport = withContext(Dispatchers.IO) {
        val now = System.currentTimeMillis()
        var nodes = 0
        var edges = 0
        var sources = 0

        database.withTransaction {
            graphDao.clearAllEdgeSources()
            graphDao.clearAllGraphEdges()
            graphDao.clearAllGraphNodes()

            val categories = inventoryDao.getActiveCategories()
            val locations = inventoryDao.getActiveLocations()
            val suppliers = inventoryDao.getActiveSuppliers()
            val parts = inventoryDao.getAllParts()
            val balances = inventoryDao.getAllBalances()
            val supplierParts = inventoryDao.getAllSupplierParts()
            val assets = graphDao.listAllAssets()

            for (cat in categories) {
                upsertVerifiedNode(
                    entityType = ZaikoEntityType.CATEGORY,
                    localEntityId = cat.id,
                    displayLabel = cat.name,
                    metadataJson = CoreJson.encodeObject(mapOf("code" to cat.code)),
                    isActive = cat.isActive,
                    nowMs = now
                )
                nodes++
            }
            for (cat in categories) {
                val parentId = cat.parentCategoryId ?: continue
                if (categories.any { it.id == parentId }) {
                    upsertVerifiedEdge(
                        sourceNodeId = UniversalRecordIdentity.nodeIdFor(ZaikoEntityType.CATEGORY, cat.id),
                        relationType = AppGraphEdgeEntity.REL_PARENT_CATEGORY,
                        targetNodeId = UniversalRecordIdentity.nodeIdFor(ZaikoEntityType.CATEGORY, parentId),
                        sourceTable = "part_category",
                        recordId = cat.id,
                        validFromMs = cat.createdAtMs
                    )
                    edges++
                    sources++
                }
            }

            for (loc in locations) {
                upsertVerifiedNode(
                    entityType = ZaikoEntityType.LOCATION,
                    localEntityId = loc.id,
                    displayLabel = "${loc.name} (${loc.locationCode})",
                    metadataJson = CoreJson.encodeObject(mapOf("code" to loc.locationCode)),
                    isActive = loc.isActive,
                    nowMs = now
                )
                nodes++
            }
            for (loc in locations) {
                val parentId = loc.parentLocationId ?: continue
                if (locations.any { it.id == parentId }) {
                    upsertVerifiedEdge(
                        sourceNodeId = UniversalRecordIdentity.nodeIdFor(ZaikoEntityType.LOCATION, loc.id),
                        relationType = AppGraphEdgeEntity.REL_PARENT_LOCATION,
                        targetNodeId = UniversalRecordIdentity.nodeIdFor(ZaikoEntityType.LOCATION, parentId),
                        sourceTable = "stock_location",
                        recordId = loc.id,
                        validFromMs = loc.createdAtMs
                    )
                    edges++
                    sources++
                }
            }

            for (sup in suppliers) {
                upsertVerifiedNode(
                    entityType = ZaikoEntityType.SUPPLIER,
                    localEntityId = sup.id,
                    displayLabel = sup.companyName,
                    metadataJson = CoreJson.encodeObject(mapOf("supplierCode" to sup.supplierCode)),
                    isActive = sup.isActive,
                    nowMs = now
                )
                nodes++
            }

            for (part in parts) {
                val partNodeId = upsertVerifiedNode(
                    entityType = ZaikoEntityType.PRODUCT,
                    localEntityId = part.id,
                    displayLabel = "${part.name} (${part.sku})",
                    metadataJson = CoreJson.encodeObject(mapOf("sku" to part.sku)),
                    isActive = part.isActive && !part.isArchived,
                    nowMs = now
                )
                nodes++
                val catId = part.categoryId
                if (!catId.isNullOrBlank() && categories.any { it.id == catId }) {
                    upsertVerifiedEdge(
                        sourceNodeId = partNodeId,
                        relationType = AppGraphEdgeEntity.REL_BELONGS_TO_CATEGORY,
                        targetNodeId = UniversalRecordIdentity.nodeIdFor(ZaikoEntityType.CATEGORY, catId),
                        sourceTable = "part",
                        recordId = part.id,
                        validFromMs = part.createdAtMs
                    )
                    edges++
                    sources++
                }
            }

            for (bal in balances) {
                if (parts.any { it.id == bal.partId } && locations.any { it.id == bal.locationId }) {
                    upsertVerifiedEdge(
                        sourceNodeId = UniversalRecordIdentity.nodeIdFor(ZaikoEntityType.PRODUCT, bal.partId),
                        relationType = AppGraphEdgeEntity.REL_STORED_AT_LOCATION,
                        targetNodeId = UniversalRecordIdentity.nodeIdFor(ZaikoEntityType.LOCATION, bal.locationId),
                        sourceTable = "stock_balance",
                        recordId = bal.id,
                        validFromMs = bal.lastMovementAtMs
                    )
                    edges++
                    sources++
                }
            }

            for (sp in supplierParts) {
                if (parts.any { it.id == sp.partId } && suppliers.any { it.id == sp.supplierId }) {
                    upsertVerifiedEdge(
                        sourceNodeId = UniversalRecordIdentity.nodeIdFor(ZaikoEntityType.PRODUCT, sp.partId),
                        relationType = AppGraphEdgeEntity.REL_SUPPLIED_BY,
                        targetNodeId = UniversalRecordIdentity.nodeIdFor(ZaikoEntityType.SUPPLIER, sp.supplierId),
                        sourceTable = "supplier_part",
                        recordId = sp.id,
                        validFromMs = sp.updatedAtMs
                    )
                    edges++
                    sources++
                }
            }

            for (asset in assets) {
                val assetNodeId = upsertVerifiedNode(
                    entityType = ZaikoEntityType.ASSET,
                    localEntityId = asset.assetId,
                    displayLabel = asset.fileName,
                    metadataJson = CoreJson.encodeObject(mapOf("mimeType" to asset.mimeType, "sha256" to asset.sha256Hash)),
                    isActive = asset.processingStatus != "MISSING_FILE",
                    nowMs = now
                )
                nodes++
                val ownerType = asset.ownerEntityType?.let { ZaikoEntityType.fromGraphNodeType(it) }
                val ownerId = asset.ownerEntityId
                if (ownerType != null && !ownerId.isNullOrBlank()) {
                    val ownerNodeId = UniversalRecordIdentity.nodeIdFor(ownerType, ownerId)
                    if (graphDao.getGraphNode(ownerNodeId) != null) {
                        upsertVerifiedEdge(
                            sourceNodeId = ownerNodeId,
                            relationType = AppGraphEdgeEntity.REL_HAS_ASSET,
                            targetNodeId = assetNodeId,
                            sourceTable = "app_asset",
                            recordId = asset.assetId,
                            validFromMs = asset.createdAtMs
                        )
                        edges++
                        sources++
                    }
                }
            }
        }

        AppGraphReconciliationReport(
            nodesUpserted = nodes,
            edgesUpserted = edges,
            sourcesUpserted = sources,
            reconciledAtMs = now
        )
    }

    suspend fun inspectGraphHealth(): AppGraphHealthReport = withContext(Dispatchers.IO) {
        val activeNodes = graphDao.countActiveGraphNodes()
        val activeEdges = graphDao.countActiveGraphEdges()
        val historicalEdges = graphDao.countHistoricalGraphEdges()
        val sources = graphDao.countEdgeSources()
        val orphaned = graphDao.countOrphanedGraphEdges()
        AppGraphHealthReport(
            activeNodeCount = activeNodes,
            activeEdgeCount = activeEdges,
            historicalEdgeCount = historicalEdges,
            edgeSourceCount = sources,
            orphanedEdgeCount = orphaned,
            containsZeroAiConfidenceScores = true,
            healthy = orphaned == 0
        )
    }

    suspend fun listActiveNodes(): List<AppGraphNodeEntity> = graphDao.listActiveGraphNodes()
    suspend fun listActiveEdges(): List<AppGraphEdgeEntity> = graphDao.listActiveGraphEdges()
}
