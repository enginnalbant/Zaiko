package com.example

import android.content.Context
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.room.Room
import androidx.sqlite.db.SupportSQLiteDatabase
import androidx.sqlite.db.SupportSQLiteOpenHelper
import androidx.sqlite.db.framework.FrameworkSQLiteOpenHelperFactory
import androidx.test.core.app.ApplicationProvider
import com.example.bootstrap.DependencyContainer
import com.example.core.ai.database.AiDatabaseMigrationRegistry
import com.example.core.ai.database.AiGraphCandidateEntity
import com.example.core.ai.learning.AiSelfCorrectionCategory
import com.example.core.ai.orchestrator.AiResponseCard
import com.example.core.assets.AssetStorageEngine
import com.example.core.common.AppResult
import com.example.core.configuration.InMemoryConfigPersistence
import com.example.core.database.AppGraphEdgeEntity
import com.example.core.database.MigrationRegistry
import com.example.core.database.UniversalRecordIdentity
import com.example.core.database.ZaikoEntityType
import com.example.core.database.ZaikoFoundationDatabase
import com.example.design.theme.ZaikoPrecisionTheme
import com.example.features.ai.presentation.AiViewModel
import com.example.features.ai.presentation.DatabaseAndGraphControlScreen
import com.example.features.inventory.data.CreateProductCommand
import com.example.features.inventory.data.InventoryRepository
import com.example.features.inventory.data.StockInCommand
import com.example.features.inventory.data.StockTransferCommand
import com.example.features.inventory.domain.FixedQuantity
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.runTest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowLooper

/**
 * Comprehensive verification suite for the Dual-Database & Dual-Graph Infrastructure Plan (Sections 1-27):
 *  1) Non-destructive MIGRATION_3_4 (zaiko_foundation.db v3 -> v4) with Room schema verification + AI_MIGRATION_2_3 (zaiko_ai.db v2 -> v3)
 *  2) Verified Application Graph (zero AI confidence), transactional business edges, SQLite WITH RECURSIVE CTE + cycle bounds
 *  3) Asset Storage Engine (staged write, SHA-256 checksum & dedup, HAS_ASSET link, missing-file detection) + DocumentIndexingEngine
 *  4) Idempotent outbox replay, Candidate Graph lifecycle, AI Self-Correction without touching business DB, 4 Agent Roles & Turkish Workflow Help
 *  5) Database & Dual-Graph Control Center Compose UI screen
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class DualDatabaseAndGraphRobolectricTest {

    @get:Rule
    val composeRule = createComposeRule()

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
    fun `non destructive MIGRATION_3_4 validates full Room v4 schema and AI_MIGRATION_2_3 preserves v2 rows`() = runTest {
        val appDbName = "test_mig_3_to_4.db"
        val aiDbName = "test_ai_mig_2_to_3.db"
        context.deleteDatabase(appDbName)
        context.deleteDatabase(aiDbName)

        // 1. Create a real SQLite v3 zaiko_foundation.db (all v1..v3 tables + real business rows)
        val appHelperCfg = SupportSQLiteOpenHelper.Configuration.builder(context)
            .name(appDbName)
            .callback(object : SupportSQLiteOpenHelper.Callback(3) {
                override fun onCreate(db: SupportSQLiteDatabase) {
                    db.execSQL("CREATE TABLE IF NOT EXISTS `schema_metadata` (`id` INTEGER NOT NULL, `schemaVersion` INTEGER NOT NULL, `architectureVersion` TEXT NOT NULL, `lastIntegrityStatus` TEXT NOT NULL, `lastIntegrityCheckMs` INTEGER NOT NULL, `updatedAtMs` INTEGER NOT NULL, PRIMARY KEY(`id`))")
                    db.execSQL("CREATE TABLE IF NOT EXISTS `diagnostic_event` (`id` INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, `category` TEXT NOT NULL, `severity` TEXT NOT NULL, `eventCode` TEXT NOT NULL, `component` TEXT NOT NULL, `metricValue` REAL, `durationMs` INTEGER, `sanitizedSummary` TEXT NOT NULL, `occurredAtMs` INTEGER NOT NULL)")
                    db.execSQL("CREATE INDEX IF NOT EXISTS `index_diagnostic_event_occurredAtMs` ON `diagnostic_event` (`occurredAtMs`)")
                    db.execSQL("CREATE INDEX IF NOT EXISTS `index_diagnostic_event_category` ON `diagnostic_event` (`category`)")
                    db.execSQL("CREATE TABLE IF NOT EXISTS `backup_record` (`archiveId` TEXT NOT NULL, `formatVersion` INTEGER NOT NULL, `schemaVersion` INTEGER NOT NULL, `filePath` TEXT NOT NULL, `sizeBytes` INTEGER NOT NULL, `sha256Hex` TEXT NOT NULL, `encrypted` INTEGER NOT NULL, `verificationStatus` TEXT NOT NULL, `createdAtMs` INTEGER NOT NULL, PRIMARY KEY(`archiveId`))")
                    db.execSQL("CREATE INDEX IF NOT EXISTS `index_backup_record_createdAtMs` ON `backup_record` (`createdAtMs`)")
                    db.execSQL("CREATE TABLE IF NOT EXISTS `optimization_audit` (`optimizationId` TEXT NOT NULL, `targetSettingKey` TEXT NOT NULL, `domain` TEXT NOT NULL, `previousValue` TEXT NOT NULL, `proposedValue` TEXT NOT NULL, `policyDecision` TEXT NOT NULL, `executionStatus` TEXT NOT NULL, `reasonCode` TEXT NOT NULL, `createdAtMs` INTEGER NOT NULL, `updatedAtMs` INTEGER NOT NULL, PRIMARY KEY(`optimizationId`))")
                    db.execSQL("CREATE INDEX IF NOT EXISTS `index_optimization_audit_createdAtMs` ON `optimization_audit` (`createdAtMs`)")
                    MigrationRegistry.MIGRATION_1_2.migrate(db)
                    MigrationRegistry.MIGRATION_2_3.migrate(db)

                    db.execSQL("INSERT INTO `schema_metadata` VALUES (1, 3, '2.0.0', 'OK', 1000, 1000)")
                    db.execSQL("INSERT INTO `unit_of_measure` VALUES ('u_pcs', 'ADET', 'Adet', 'ad', 0, 1000)")
                    db.execSQL("INSERT INTO `part` VALUES ('part_v3', 'SKU-V3', 'V3 Korunan Ürün', 'v3 korunan urun', '', NULL, 'u_pcs', NULL, '', '', 1000, 0, 1000, 5000, NULL, 'TRY', 1, 0, 1000, 1000)")
                }

                override fun onUpgrade(db: SupportSQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit
            })
            .build()
        FrameworkSQLiteOpenHelperFactory().create(appHelperCfg).apply {
            writableDatabase.version = 3
            close()
        }

        // Open via real Room v4 builder so Room verifies every v4 table & index schema!
        val migratedAppDb = Room.databaseBuilder(context, ZaikoFoundationDatabase::class.java, appDbName)
            .addMigrations(*MigrationRegistry.withDefaultMigrations().registeredMigrations())
            .allowMainThreadQueries()
            .build()
        try {
            val preserved = migratedAppDb.inventoryDao().getPartById("part_v3")
            assertNotNull(preserved)
            assertEquals("SKU-V3", preserved?.sku)
            assertEquals(0, migratedAppDb.appGraphAndAssetDao().countActiveGraphNodes())
            assertEquals(0, migratedAppDb.appGraphAndAssetDao().countScreens())
        } finally {
            migratedAppDb.close()
            context.deleteDatabase(appDbName)
        }

        // 2. Verify AI_MIGRATION_2_3 preserves v2 records and creates all 4 AI v3 tables
        val aiHelperCfg = SupportSQLiteOpenHelper.Configuration.builder(context)
            .name(aiDbName)
            .callback(object : SupportSQLiteOpenHelper.Callback(2) {
                override fun onCreate(db: SupportSQLiteDatabase) {
                    db.execSQL("CREATE TABLE IF NOT EXISTS `ai_user_preference` (`preferenceKey` TEXT NOT NULL PRIMARY KEY, `preferenceValue` TEXT NOT NULL, `scope` TEXT NOT NULL, `source` TEXT NOT NULL, `confidence` REAL NOT NULL, `updatedAtMs` INTEGER NOT NULL)")
                    db.execSQL("INSERT INTO `ai_user_preference` VALUES ('pref_v2', 'tr-TR', 'global', 'EXPLICIT_USER', 1.0, 2000)")
                }

                override fun onUpgrade(db: SupportSQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit
            })
            .build()
        val aiHelper = FrameworkSQLiteOpenHelperFactory().create(aiHelperCfg)
        try {
            val sqlDb = aiHelper.writableDatabase
            AiDatabaseMigrationRegistry.AI_MIGRATION_2_3.migrate(sqlDb)
            val tables = mutableSetOf<String>()
            sqlDb.query("SELECT name FROM sqlite_master WHERE type = 'table'").use { c ->
                while (c.moveToNext()) tables.add(c.getString(0))
            }
            assertTrue("ai_indexed_resources" in tables)
            assertTrue("ai_processed_source_events" in tables)
            assertTrue("ai_graph_candidates" in tables)
            assertTrue("ai_document_chunks" in tables)

            sqlDb.query("SELECT preferenceValue FROM ai_user_preference WHERE preferenceKey = 'pref_v2'").use { c ->
                assertTrue(c.moveToFirst())
                assertEquals("tr-TR", c.getString(0))
            }
        } finally {
            aiHelper.close()
            context.deleteDatabase(aiDbName)
        }

        // DualDatabaseHealthReport verifies physical separation & v4/v3 schema versions
        val dualReport = container.databaseConnectionManager.inspectDualHealth()
        assertTrue(dualReport.physicallySeparated)
        assertEquals(ZaikoFoundationDatabase.CURRENT_SCHEMA_VERSION, dualReport.appDb.schemaVersion)
        assertEquals(3, dualReport.aiDb.schemaVersion)
        assertEquals(ZaikoFoundationDatabase.ALLOWED_ALL_REGISTERED_TABLES.size, dualReport.appDb.registeredTableCount)
        assertEquals(27, dualReport.aiDb.registeredTableCount)
    }

    @Test
    fun `application graph maintains verified business edges and bounded recursive CTE handles cycles safely`() = runTest {
        container.coreController.initialize()

        // Create product with opening stock in MAIN warehouse
        val created = (container.createProductWithOpeningStockUseCase(
            CreateProductCommand(
                name = "Hidrolik Pompa P40",
                sku = "HID-040",
                categoryId = "cat_mech",
                unitId = InventoryRepository.DEFAULT_UNIT_PIECE_ID,
                openingQuantityMilli = FixedQuantity.fromWhole(15),
                openingLocationId = InventoryRepository.DEFAULT_LOCATION_MAIN_ID,
                minimumStockMilli = FixedQuantity.fromWhole(5)
            )
        ) as AppResult.Success).value

        // Add supplier link + Stock-In + Transfer to SPARE location
        val partNodeId = UniversalRecordIdentity.nodeIdFor(ZaikoEntityType.PRODUCT, created.partId)
        val mainLocNodeId = UniversalRecordIdentity.nodeIdFor(ZaikoEntityType.LOCATION, InventoryRepository.DEFAULT_LOCATION_MAIN_ID)
        val spareLocNodeId = UniversalRecordIdentity.nodeIdFor(ZaikoEntityType.LOCATION, "loc_a1")
        val catNodeId = UniversalRecordIdentity.nodeIdFor(ZaikoEntityType.CATEGORY, "cat_mech")

        assertTrue(
            container.executeStockInUseCase(
                StockInCommand(
                    partId = created.partId,
                    locationId = InventoryRepository.DEFAULT_LOCATION_MAIN_ID,
                    quantityMilli = FixedQuantity.fromWhole(10),
                    reason = "Satın alma mal kabul"
                )
            ) is AppResult.Success
        )
        assertTrue(
            container.executeStockTransferUseCase(
                StockTransferCommand(
                    partId = created.partId,
                    sourceLocationId = InventoryRepository.DEFAULT_LOCATION_MAIN_ID,
                    destinationLocationId = "loc_a1",
                    quantityMilli = FixedQuantity.fromWhole(4),
                    reason = "Yedek rafa aktarım"
                )
            ) is AppResult.Success
        )

        // Verify URI identity & Application Graph edges directly created by transactions
        val partNode = container.database.appGraphAndAssetDao().getGraphNode(partNodeId)
        assertNotNull(partNode)
        assertEquals("zaiko://product/${created.partId}", partNode?.entityGlobalId)

        // SQLite WITH RECURSIVE CTE traversal from Product reaches Category, MAIN Location, SPARE Location & StockMovement nodes
        val hits = container.applicationGraphEngine.traverseMultiHopRecursive(partNodeId, maxDepth = 3)
        val hitNodeIds = hits.map { it.nodeId }.toSet()
        assertTrue("Expected category node via recursive CTE: $hitNodeIds", catNodeId in hitNodeIds)
        assertTrue("Expected main warehouse node via recursive CTE: $hitNodeIds", mainLocNodeId in hitNodeIds)
        assertTrue("Expected spare warehouse node via recursive CTE: $hitNodeIds", spareLocNodeId in hitNodeIds)

        // Introduce an intentional cycle between two locations to verify CTE cycle prevention & depth cap
        container.applicationGraphEngine.upsertVerifiedEdge(
            sourceNodeId = mainLocNodeId,
            relationType = AppGraphEdgeEntity.REL_PARENT_LOCATION,
            targetNodeId = spareLocNodeId,
            sourceTable = "test_cycle",
            recordId = "cyc-1"
        )
        container.applicationGraphEngine.upsertVerifiedEdge(
            sourceNodeId = spareLocNodeId,
            relationType = AppGraphEdgeEntity.REL_PARENT_LOCATION,
            targetNodeId = mainLocNodeId,
            sourceTable = "test_cycle",
            recordId = "cyc-2"
        )
        val cyclicHits = container.applicationGraphEngine.traverseMultiHopRecursive(partNodeId, maxDepth = 4)
        assertTrue(cyclicHits.isNotEmpty())
        assertTrue(cyclicHits.all { it.hopDepth in 1..4 })

        // Verify Application Graph schema literally has ZERO confidence score columns
        val columns = mutableListOf<String>()
        container.database.openHelper.readableDatabase.query("PRAGMA table_info(`app_graph_edges`)").use { c ->
            while (c.moveToNext()) columns.add(c.getString(1).lowercase())
        }
        assertFalse(columns.any { "confidence" in it })

        // Rebuild cleanly from relational tables
        val rec = container.applicationGraphEngine.reconcileFromRelationalTables()
        assertTrue(rec.nodesUpserted >= 3)
        assertTrue(rec.edgesUpserted >= 2)
        val health = container.applicationGraphEngine.inspectGraphHealth()
        assertTrue(health.healthy)
        assertTrue(health.containsZeroAiConfidenceScores)
        assertEquals(0, health.orphanedEdgeCount)
    }

    @Test
    fun `asset storage engine hashes deduplicates and detects missing files while document indexer keeps candidates unpromoted`() = runTest {
        container.coreController.initialize()

        val created = (container.createProductWithOpeningStockUseCase(
            CreateProductCommand(
                name = "Sanayi Vana DN50",
                sku = "VAN-050",
                categoryId = "cat_mech",
                unitId = InventoryRepository.DEFAULT_UNIT_PIECE_ID,
                openingQuantityMilli = FixedQuantity.fromWhole(8),
                openingLocationId = InventoryRepository.DEFAULT_LOCATION_MAIN_ID
            )
        ) as AppResult.Success).value
        container.aiKnowledgeIndexer.rebuildAllModules()

        val docBytes = "Teknik Föy: SKU VAN-050 paslanmaz gövde basınç testi 16 bar.".toByteArray(Charsets.UTF_8)
        val importRes = container.assetStorageEngine.importAssetFromBytes(
            fileName = "vana_teknik_foy.txt",
            mimeType = "text/plain",
            categoryDir = "documents",
            bytes = docBytes,
            ownerEntityType = ZaikoEntityType.PRODUCT,
            ownerEntityId = created.partId
        )
        assertTrue(importRes is AppResult.Success)
        val reg = (importRes as AppResult.Success).value
        assertFalse(reg.deduplicated)
        assertEquals(AssetStorageEngine.sha256Hex(docBytes), reg.asset.sha256Hash)

        // File stored in app-private storage (NOT SQLite BLOB)
        val storedFile = container.assetStorageEngine.resolveAssetFile(reg.asset)
        assertTrue(storedFile.exists())

        // Duplicate import with identical bytes + owner deduplicates cleanly
        val dupRes = container.assetStorageEngine.importAssetFromBytes(
            fileName = "vana_teknik_foy.txt",
            mimeType = "text/plain",
            categoryDir = "documents",
            bytes = docBytes,
            ownerEntityType = ZaikoEntityType.PRODUCT,
            ownerEntityId = created.partId
        )
        assertTrue((dupRes as AppResult.Success).value.deduplicated)

        // Verify HAS_ASSET edge exists in Application Graph
        val partNodeId = UniversalRecordIdentity.nodeIdFor(ZaikoEntityType.PRODUCT, created.partId)
        val assetNodeId = UniversalRecordIdentity.nodeIdFor(ZaikoEntityType.ASSET, reg.asset.assetId)
        val appHits = container.applicationGraphEngine.traverseMultiHopRecursive(partNodeId, maxDepth = 2)
        assertTrue(appHits.any { it.nodeId == assetNodeId && it.relationType == AppGraphEdgeEntity.REL_HAS_ASSET })

        // DocumentIndexingEngine chunks text, indexes FTS4 & resource registry, and proposes UNVERIFIED candidate
        val indexOutcome = container.documentIndexingEngine.indexAsset(reg.asset)
        assertTrue(indexOutcome.chunkCount >= 1)
        assertEquals("INDEXED", indexOutcome.indexStatus)
        assertTrue(container.aiKnowledgeRepository.listDocumentChunksForAsset(reg.asset.assetId).isNotEmpty())
        assertTrue(container.aiKnowledgeRepository.searchKnowledge("paslanmaz").any { it.entityId == reg.asset.assetId })

        val candidates = container.aiKnowledgeRepository.listCandidatesByStatus(AiGraphCandidateEntity.STATUS_CANDIDATE)
        assertTrue(candidates.any { it.sourceNodeId == assetNodeId && it.targetNodeId == partNodeId })
        // Unverified candidate MUST NOT appear as a confirmed edge in either graph!
        assertFalse(container.database.appGraphAndAssetDao().listActiveGraphEdges().any { it.relationType == "MENTIONS_PRODUCT" })
        assertFalse(container.aiKnowledgeRepository.traverseRelatedEntities(assetNodeId, 1).any { it.edge.relationType == "MENTIONS_PRODUCT" })

        // Deleting file on disk is flagged by verifyAllAssets() as MISSING_FILE
        assertTrue(storedFile.delete())
        val integrityAfterDelete = container.assetStorageEngine.verifyAllAssets()
        assertFalse(integrityAfterDelete.allHealthy)
        assertTrue(reg.asset.assetId in integrityAfterDelete.missingFileIds)
    }

    @Test
    fun `idempotent outbox candidate validation self correction four agent roles and workflow help work end to end`() = runTest {
        container.coreController.initialize()
        container.applicationScreenWorkflowRegistry.seedDefaultsIfEmpty()

        val created = (container.createProductWithOpeningStockUseCase(
            CreateProductCommand(
                name = "Basınç Sensörü S10",
                sku = "SNS-010",
                categoryId = "cat_elec",
                unitId = InventoryRepository.DEFAULT_UNIT_PIECE_ID,
                openingQuantityMilli = FixedQuantity.fromWhole(12),
                openingLocationId = InventoryRepository.DEFAULT_LOCATION_MAIN_ID
            )
        ) as AppResult.Success).value
        container.aiKnowledgeIndexer.rebuildAllModules()

        // 1. Idempotent outbox event replay via Data Curator: 1st inserts, 2nd skips duplicate (installationId, eventId)
        val firstConsume = container.aiKnowledgeRepository.tryRecordSourceEventIfNew(
            sourceInstallationId = container.databaseConnectionManager.installationId,
            eventId = "evt-idemp-99",
            eventType = "PRODUCT_CREATED",
            entityUri = "zaiko://product/${created.partId}"
        )
        val secondConsume = container.aiKnowledgeRepository.tryRecordSourceEventIfNew(
            sourceInstallationId = container.databaseConnectionManager.installationId,
            eventId = "evt-idemp-99",
            eventType = "PRODUCT_CREATED",
            entityUri = "zaiko://product/${created.partId}"
        )
        assertTrue(firstConsume)
        assertFalse(secondConsume)

        val curatorSync = container.aiAgentRolesCoordinator.runDataCuratorSync()
        assertTrue(curatorSync.totalIndexedResources >= 1)

        // 2. Candidate Graph Validation (Knowledge Analyst) + User Promotion to AI Graph (leaves App Graph untouched)
        val validCandId = "cand_valid_1"
        val invalidCandId = "cand_invalid_2"
        val prodNodeId = "PRODUCT:${created.partId}"
        val catNodeId = "CATEGORY:cat_elec"
        val now = System.currentTimeMillis()
        container.aiKnowledgeRepository.upsertGraphCandidate(
            AiGraphCandidateEntity(
                candidateId = validCandId,
                sourceNodeId = prodNodeId,
                relationType = "RECOMMENDED_ACCESSORY_OF",
                targetNodeId = catNodeId,
                evidenceSourceUri = "zaiko://document/note-1",
                extractionMethod = "TEST_RULE",
                confidenceScore = 0.85,
                verificationStatus = AiGraphCandidateEntity.STATUS_CANDIDATE,
                rationaleTr = "Doğrulanabilir aday",
                createdAtMs = now,
                updatedAtMs = now
            )
        )
        container.aiKnowledgeRepository.upsertGraphCandidate(
            AiGraphCandidateEntity(
                candidateId = invalidCandId,
                sourceNodeId = prodNodeId,
                relationType = "MENTIONS_PRODUCT",
                targetNodeId = "PRODUCT:non_existent_ghost_id",
                evidenceSourceUri = "zaiko://document/ghost",
                extractionMethod = "TEST_RULE",
                confidenceScore = 0.72,
                verificationStatus = AiGraphCandidateEntity.STATUS_CANDIDATE,
                rationaleTr = "Var olmayan hedef düğüm",
                createdAtMs = now,
                updatedAtMs = now
            )
        )

        val valReport = container.aiAgentRolesCoordinator.validateCandidatesWithKnowledgeAnalyst()
        assertEquals(1, valReport.validatedCount)
        assertEquals(1, valReport.rejectedCount)
        assertEquals(AiGraphCandidateEntity.STATUS_VALIDATED, container.aiKnowledgeRepository.getGraphCandidate(validCandId)?.verificationStatus)
        assertEquals(AiGraphCandidateEntity.STATUS_REJECTED, container.aiKnowledgeRepository.getGraphCandidate(invalidCandId)?.verificationStatus)

        // Promote valid candidate -> enters AI Knowledge Graph (CONFIRMED), NEVER touches App Graph
        val promoted = container.aiAgentRolesCoordinator.promoteCandidateToAiGraph(validCandId)
        assertTrue(promoted is AppResult.Success)
        assertEquals(AiGraphCandidateEntity.STATUS_PROMOTED, container.aiKnowledgeRepository.getGraphCandidate(validCandId)?.verificationStatus)
        assertFalse(container.database.appGraphAndAssetDao().listActiveGraphEdges().any { it.relationType == "RECOMMENDED_ACCESSORY_OF" })

        // 3. AI Self-Correction: corrupt derived cache in zaiko_ai.db -> repairs derived index WITHOUT modifying business DB
        val docKey = "inventory:PRODUCT:${created.partId}"
        val origDoc = container.aiKnowledgeRepository.getKnowledgeDocument(docKey)!!
        container.aiKnowledgeRepository.upsertKnowledgeDocument(
            origDoc.copy(
                metadataJson = origDoc.metadataJson.replace("\"availableMilli\":\"12000\"", "\"availableMilli\":\"999999\""),
                title = "ESKI_BOZUK_BASLIK"
            )
        )
        val selfCorr = container.aiSelfCorrectionEngine.runScanAndSelfCorrect(autoRepairDerivedOnly = true)
        assertFalse(selfCorr.businessDatabaseModified)
        assertTrue(selfCorr.detectedIssues.any { it.category == AiSelfCorrectionCategory.SOURCE_DATA_MISMATCH })
        assertTrue(selfCorr.repairedDerivedCount >= 1)
        assertEquals("Basınç Sensörü S10 (SNS-010)", container.aiKnowledgeRepository.getKnowledgeDocument(docKey)?.title)
        assertEquals(FixedQuantity.fromWhole(12), container.inventoryRepository.searchProducts("SNS-010").first().availableMilli)

        // 4. Turkish Workflow Help Query ("Stok girişi nasıl yapılır?") returns verified WorkflowGuideCard & ZERO mutation drafts!
        val helpResp = container.zaikoAiOrchestrator.processUserMessage("Stok girişi nasıl yapılır?")
        assertTrue(helpResp.verified)
        assertFalse(helpResp.cards.any { it is AiResponseCard.ActionDraftCard })
        val guideCard = helpResp.cards.filterIsInstance<AiResponseCard.WorkflowGuideCard>().firstOrNull()
        assertNotNull(guideCard)
        assertTrue(guideCard!!.workflows.any { it.workflowId == "wf_stock_in" })
        assertTrue(helpResp.assistantMessageTr.contains("Stok Girişi Kaydetme"))

        // 5. Database Guardian full check passes all assertions
        val guardianReport = container.aiAgentRolesCoordinator.runDatabaseGuardianCheck()
        assertTrue(guardianReport.overallHealthy)
        assertTrue(guardianReport.dualDbHealth.physicallySeparated)
        assertEquals(4, container.aiAgentRolesCoordinator.listAgentStatuses().size)
    }

    @Test
    fun `database and graph control center compose screen renders dual db health and maintenance controls`() {
        runBlocking {
            container.coreController.initialize()
            container.applicationScreenWorkflowRegistry.seedDefaultsIfEmpty()
            container.createProductWithOpeningStockUseCase(
                CreateProductCommand(
                    name = "UI Kontrol Ürünü",
                    sku = "UIK-100",
                    categoryId = "cat_mech",
                    unitId = InventoryRepository.DEFAULT_UNIT_PIECE_ID,
                    openingQuantityMilli = FixedQuantity.fromWhole(5),
                    openingLocationId = InventoryRepository.DEFAULT_LOCATION_MAIN_ID
                )
            )
            container.applicationGraphEngine.reconcileFromRelationalTables()
        }

        val vm = AiViewModel(container)
        composeRule.setContent {
            ZaikoPrecisionTheme {
                DatabaseAndGraphControlScreen(
                    viewModel = vm,
                    onBack = {}
                )
            }
        }

        ShadowLooper.runUiThreadTasksIncludingDelayedTasks()
        composeRule.waitForIdle()

        composeRule.onNodeWithTag("database_graph_control_screen").assertIsDisplayed()
        composeRule.onNodeWithText("Veritabanı ve Çift Graf Merkezi").assertIsDisplayed()
        composeRule.onNodeWithText("zaiko_foundation.db").assertIsDisplayed()
        composeRule.onNodeWithText("zaiko_ai.db").assertIsDisplayed()
        composeRule.onNodeWithText("SIFIR AI SKORU").assertIsDisplayed()
        composeRule.onNodeWithText("Uygulama Grafını Uzlaştır").assertExists()
        composeRule.runOnIdle { vm.reconcileApplicationGraph() }

        ShadowLooper.runUiThreadTasksIncludingDelayedTasks()
        composeRule.waitForIdle()
        val deadline = System.currentTimeMillis() + 15_000
        while (vm.uiState.value.statusBannerTr?.contains("uzlaştırıldı") != true && System.currentTimeMillis() < deadline) {
            Thread.sleep(50)
            ShadowLooper.runUiThreadTasksIncludingDelayedTasks()
        }
        assertTrue("banner=${vm.uiState.value.statusBannerTr}", vm.uiState.value.statusBannerTr?.contains("uzlaştırıldı") == true)
    }
}
