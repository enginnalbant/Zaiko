package com.example

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.example.bootstrap.DependencyContainer
import com.example.core.ai.database.AiConversationEntity
import com.example.core.ai.database.AiUserPreferenceEntity
import com.example.core.ai.database.GraphEdgeEntity
import com.example.core.ai.database.GraphEvidenceEntity
import com.example.core.ai.database.GraphNodeEntity
import com.example.core.ai.database.KnowledgeIndexStateEntity
import com.example.core.ai.database.ZaikoAiKnowledgeDatabase
import com.example.core.ai.governance.AiRiskLevel
import com.example.core.ai.governance.ZaikoUserRole
import com.example.core.common.AppResult
import com.example.core.configuration.InMemoryConfigPersistence
import com.example.features.inventory.data.CreateProductCommand
import com.example.features.inventory.data.InventoryRepository
import com.example.features.inventory.domain.FixedQuantity
import kotlinx.coroutines.test.runTest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * Robolectric + real SQLite integration tests for `zaiko_ai.db`:
 * - SQLite FTS4 diacritic-tolerant Turkish search
 * - Temporal Operational Knowledge Graph (`EXTRACTED` provenance, `validUntilMs` superseding, multi-hop BFS)
 * - Authoritative conflict resolution favoring `zaiko_foundation.db` over stale AI cache
 * - Append-only SHA-256 hash-chained audit ledger integrity & tamper detection
 * - Safe user memory clearing preserving immutable audit trail
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class AiKnowledgeGraphRobolectricTest {

    private lateinit var container: DependencyContainer

    @Before
    fun setUp() {
        val context = ApplicationProvider.getApplicationContext<Context>()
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
    fun `fts4 turkish search and temporal knowledge graph traversal preserve provenance and history`() = runTest {
        container.coreController.initialize()

        val created = (container.createProductWithOpeningStockUseCase(
            CreateProductCommand(
                name = "M8 Çelik Cıvata",
                sku = "BAG-0008",
                categoryId = "cat_mech",
                unitId = InventoryRepository.DEFAULT_UNIT_PIECE_ID,
                openingQuantityMilli = FixedQuantity.fromWhole(45),
                openingLocationId = InventoryRepository.DEFAULT_LOCATION_MAIN_ID,
                minimumStockMilli = FixedQuantity.fromWhole(10)
            )
        ) as AppResult.Success).value

        val indexResult = container.aiKnowledgeIndexer.indexModule("inventory")
        assertTrue(indexResult.succeeded)
        assertEquals(1, indexResult.indexedDocuments)
        assertTrue(indexResult.indexedNodes >= 3)

        // Diacritic-tolerant FTS4 Turkish search ("civata" matches "M8 Çelik Cıvata")
        val ftsHits = container.aiKnowledgeRepository.searchKnowledge("civata")
        assertEquals(1, ftsHits.size)
        assertEquals(created.partId, ftsHits.first().entityId)

        // Multi-hop graph traversal from PRODUCT node finds CATEGORY, LOCATION, MODULE with EXTRACTED provenance
        val productNodeId = "${GraphNodeEntity.TYPE_PRODUCT}:${created.partId}"
        val neighbors = container.aiKnowledgeRepository.traverseRelatedEntities(productNodeId, maxHops = 2)
        assertTrue("Expected category relation", neighbors.any { it.edge.relationType == GraphEdgeEntity.REL_BELONGS_TO })
        assertTrue("Expected location relation", neighbors.any { it.edge.relationType == GraphEdgeEntity.REL_STORED_AT })
        assertTrue("Expected EXTRACTED provenance", neighbors.all { it.edge.provenance == GraphEdgeEntity.PROVENANCE_EXTRACTED })

        // Supersede category relationship temporally: old edge gets validUntilMs instead of destructive delete
        val newCatNodeId = "${GraphNodeEntity.TYPE_CATEGORY}:cat_elec"
        container.aiKnowledgeRepository.upsertGraphNode(
            GraphNodeEntity(newCatNodeId, "inventory", GraphNodeEntity.TYPE_CATEGORY, "cat_elec", "Elektrik", "{}", 1.0, System.currentTimeMillis())
        )
        val newEdgeId = "$productNodeId|${GraphEdgeEntity.REL_BELONGS_TO}|$newCatNodeId"
        container.aiKnowledgeRepository.upsertTemporalEdge(
            edge = GraphEdgeEntity(
                edgeId = newEdgeId,
                sourceNodeId = productNodeId,
                targetNodeId = newCatNodeId,
                relationType = GraphEdgeEntity.REL_BELONGS_TO,
                provenance = GraphEdgeEntity.PROVENANCE_CONFIRMED,
                confidence = 1.0,
                validFromMs = System.currentTimeMillis(),
                validUntilMs = null,
                updatedAtMs = System.currentTimeMillis()
            ),
            evidence = GraphEvidenceEntity("ev:$newEdgeId", newEdgeId, "inventory", "part", created.partId, "Kategori güncellendi", System.currentTimeMillis()),
            invalidateOtherTargetsForSameRelation = true
        )

        val updatedNeighbors = container.aiKnowledgeRepository.traverseRelatedEntities(productNodeId, maxHops = 1)
        val activeCategoryEdges = updatedNeighbors.filter { it.edge.relationType == GraphEdgeEntity.REL_BELONGS_TO }
        assertEquals(1, activeCategoryEdges.size)
        assertEquals("cat_elec", activeCategoryEdges.first().node.entityId)

        val metrics = container.aiKnowledgeRepository.collectMetricsSnapshot()
        assertTrue("Expected superseded historical edge preserved", metrics.totalGraphEdgeCount > metrics.activeGraphEdgeCount)
        assertEquals(27, ZaikoAiKnowledgeDatabase.REGISTERED_AI_TABLES.size)
    }

    @Test
    fun `hybrid retrieval resolves cache conflicts in favor of authoritative main database`() = runTest {
        container.coreController.initialize()

        val prod = (container.createProductWithOpeningStockUseCase(
            CreateProductCommand(
                name = "Şarj Adaptörü 24V",
                sku = "ELK-2400",
                categoryId = "cat_elec",
                unitId = InventoryRepository.DEFAULT_UNIT_PIECE_ID,
                openingQuantityMilli = FixedQuantity.fromWhole(30),
                openingLocationId = InventoryRepository.DEFAULT_LOCATION_MAIN_ID
            )
        ) as AppResult.Success).value

        container.aiKnowledgeIndexer.indexModule("inventory")

        // Let asynchronous event-driven re-indexing settle before poisoning the cache
        Thread.sleep(2500)
        container.aiKnowledgeIndexer.indexModule("inventory")
        Thread.sleep(500)

        // Deliberately poison cached metadata in zaiko_ai.db with a stale balance (999_000 instead of 30_000)
        val docId = "inventory:PRODUCT:${prod.partId}"
        val cached = container.aiKnowledgeRepository.getKnowledgeDocument(docId)!!
        container.aiKnowledgeRepository.upsertKnowledgeDocument(
            cached.copy(metadataJson = "{\"availableMilli\":\"999000\",\"sku\":\"ELK-2400\"}")
        )

        val bundle = container.hybridRetrievalEngine.retrieve(
            query = "sarj",
            focusEntityType = GraphNodeEntity.TYPE_PRODUCT,
            focusEntityId = prod.partId
        )
        assertTrue("Expected conflict with stale cache to be detected", bundle.authoritativeConflictDetected)
        assertNotNull(bundle.conflictResolutionNoteTr)
        assertTrue(bundle.usedLayers.contains("LAYER1_AUTHORITATIVE_SQL"))
        assertTrue(bundle.usedLayers.contains("LAYER2_FTS4"))

        // Module slice must now be flagged STALE for re-indexing
        val state = container.aiKnowledgeRepository.listIndexStates().first { it.moduleId == "inventory" }
        assertEquals(KnowledgeIndexStateEntity.FRESHNESS_STALE, state.freshnessState)
    }

    @Test
    fun `sha256 audit hash chain detects tampering and survives safe user memory clearing`() = runTest {
        container.coreController.initialize()

        repeat(4) { idx ->
            container.aiAuditManager.logEvent(
                eventType = "AI_TEST_EVENT",
                actorRole = ZaikoUserRole.MANAGER,
                moduleId = "inventory",
                toolOrActionName = "inventory.get_summary",
                decision = "ALLOWED",
                riskLevel = AiRiskLevel.R0_READ,
                detail = "event_index=$idx"
            )
        }

        // Seed conversation and preference, then clear user memory safely
        container.aiKnowledgeRepository.upsertConversation(
            AiConversationEntity("conv-1", "Test", "inventory", null, 1000L, 1000L)
        )
        container.aiKnowledgeRepository.upsertPreference(
            AiUserPreferenceEntity("pref_unit", "adet", "global", "EXPLICIT_USER", 1.0, 1000L)
        )
        container.aiKnowledgeRepository.clearUserMemorySafely()
        assertTrue(container.aiKnowledgeRepository.listPreferences().isEmpty())

        // Audit chain must still be 100% intact and valid after clearing user memory
        val validCheck = container.aiAuditManager.verifyChainIntegrity()
        assertTrue("Expected unbroken SHA-256 audit chain", validCheck.isValid)
        assertTrue(validCheck.totalCheckedEvents >= 4)

        // Simulate external SQLite tampering on row #2 and confirm verification catches it immediately
        container.aiKnowledgeDatabase.openHelper.writableDatabase.execSQL(
            "UPDATE ai_audit_event SET sanitizedDetail = 'TAMPERED_DETAIL' WHERE sequenceNo = 2"
        )
        val tamperedCheck = container.aiAuditManager.verifyChainIntegrity()
        assertFalse("Tampered audit row MUST fail SHA-256 verification", tamperedCheck.isValid)
        assertEquals(2L, tamperedCheck.firstBrokenSequenceNo)
        assertEquals("ENTRY_HASH_TAMPERED", tamperedCheck.failureReasonCode)
    }
}
