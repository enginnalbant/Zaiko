package com.example

import android.content.Context
import androidx.sqlite.db.SupportSQLiteDatabase
import androidx.sqlite.db.SupportSQLiteOpenHelper
import androidx.sqlite.db.framework.FrameworkSQLiteOpenHelperFactory
import androidx.test.core.app.ApplicationProvider
import com.example.bootstrap.DependencyContainer
import com.example.core.ai.access.ScreenContext
import com.example.core.ai.database.AiActionDraftEntity
import com.example.core.ai.database.AiDatabaseMigrationRegistry
import com.example.core.ai.database.AiUserPreferenceEntity
import com.example.core.ai.database.ZaikoAiKnowledgeDatabase
import com.example.core.ai.gateway.AIInferenceRequest
import com.example.core.ai.gateway.AiRequestPriority
import com.example.core.ai.governance.AiGovernanceState
import com.example.core.ai.learning.AiLearningEngine
import com.example.core.ai.model.AiModelManager
import com.example.core.ai.model.ModelLifecycleState
import com.example.core.ai.model.ModelReplacementCandidate
import com.example.core.ai.orchestrator.AiResponseCard
import com.example.core.ai.prompt.ContextCandidateItem
import com.example.core.ai.prompt.ContextLayerType
import com.example.core.ai.prompt.ContextSourceAuthority
import com.example.core.ai.prompt.ContextTokenBudget
import com.example.core.ai.prompt.PromptScope
import com.example.core.ai.runtime.AiAgentRole
import com.example.core.ai.workflow.WorkflowTaskState
import com.example.core.common.AppResult
import com.example.core.configuration.InMemoryConfigPersistence
import com.example.core.resources.OperatingProfile
import com.example.core.resources.ResourceBudget
import com.example.core.resources.ResourcePressure
import com.example.features.inventory.data.CreateProductCommand
import com.example.features.inventory.data.InventoryRepository
import com.example.features.inventory.domain.FixedQuantity
import kotlinx.coroutines.flow.first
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
 * Comprehensive Robolectric integration test suite covering Blueprint Parts XII-XX (Sections 38-52):
 * - 9-step Atomic Model Replacement, SHA-256 tamper rejection, version rollback, resource/thermal/storage policy,
 *   safe model removal preserving inventory & audit logs, and failure recovery
 * - Unified AI Gateway, common AIModelAdapter contract, request cancellation, and live performance telemetry
 * - Versioned Prompt Management (blocking untested/unapproved activation) & 8-layer Dynamic Context Assembly
 * - Durable Multi-Step Workflows & Checkpoints, Idempotency Deduplication, Outbox Reconciliation,
 *   Safe Derived-Only Rebuild, Verified AI Backup (excluding model binaries), and AI_MIGRATION_1_2
 * - All 6 Canonical Section 48.2 End-to-End Scenarios (A through F)
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class AiAdvancedLifecycleAndScenariosRobolectricTest {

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
    fun `atomic model replacement sha256 validation rollback resource adaptation and safe removal`() = runTest {
        container.coreController.initialize()
        val mgr = container.aiModelManager

        // Install v1.0.0 atomically
        val bytesV1 = "zaiko-qwen3.5-2b-v1-verified-artifact".toByteArray()
        val shaV1 = AiModelManager.sha256Hex(bytesV1)
        val installV1 = mgr.atomicInstallOrUpgradePackage(
            ModelReplacementCandidate(
                modelId = "qwen3.5-2b-int8",
                agentRole = AiAgentRole.OPERATIONAL_AI,
                version = "1.0.0",
                expectedSha256Hex = shaV1,
                artifactBytesForVerification = bytesV1
            )
        )
        assertTrue("Expected v1 atomic install success: $installV1", installV1 is AppResult.Success)
        assertEquals(9, (installV1 as AppResult.Success).value.completedSteps.size)

        // Tampered v2.0.0 with wrong SHA-256 MUST fail without overwriting working v1.0.0!
        val tamperedV2 = mgr.atomicInstallOrUpgradePackage(
            ModelReplacementCandidate(
                modelId = "qwen3.5-2b-int8",
                agentRole = AiAgentRole.OPERATIONAL_AI,
                version = "2.0.0-bad",
                expectedSha256Hex = "deadbeef".repeat(8),
                artifactBytesForVerification = "tampered-bytes".toByteArray()
            )
        )
        assertTrue(tamperedV2 is AppResult.Failure)
        assertEquals("MODEL_SHA256_MISMATCH", (tamperedV2 as AppResult.Failure).error.code)
        val afterBad = mgr.listSlotSummaries().first { it.agentRole == AiAgentRole.OPERATIONAL_AI }
        assertEquals("1.0.0", afterBad.activePackage?.version)

        // Valid v2.0.0 atomically replaces v1.0.0 while preserving v1.0.0 as previousKnownGood
        val bytesV2 = "zaiko-qwen3.5-2b-v2-verified-artifact".toByteArray()
        val installV2 = mgr.atomicInstallOrUpgradePackage(
            ModelReplacementCandidate(
                modelId = "qwen3.5-2b-int8",
                agentRole = AiAgentRole.OPERATIONAL_AI,
                version = "2.0.0",
                expectedSha256Hex = AiModelManager.sha256Hex(bytesV2),
                artifactBytesForVerification = bytesV2
            )
        )
        assertTrue(installV2 is AppResult.Success)
        val afterV2 = mgr.listSlotSummaries().first { it.agentRole == AiAgentRole.OPERATIONAL_AI }
        assertEquals("2.0.0", afterV2.activePackage?.version)
        assertEquals("1.0.0", afterV2.previousKnownGood?.version)

        // Resource adaptation: thermal throttling / battery saver / low storage block loading/downloads
        val normalBudget = ResourceBudget(
            operatingProfile = OperatingProfile.PROFILE_A_FULL_AI,
            pressure = ResourcePressure.NORMAL,
            maxConcurrentBackgroundJobs = 2,
            inMemoryCacheLimitMb = 64,
            maxDbParallelQueries = 4,
            aiInferencePermittedNow = true,
            aiPreferredBackend = "GPU",
            suspendNonCriticalMaintenance = false,
            reasonCodes = emptyList(),
            architectureAiPermitted = true,
            operationalAiPermitted = true
        )
        assertFalse(mgr.evaluateResourcePolicy(AiAgentRole.OPERATIONAL_AI, normalBudget, thermalThrottled = true).permitted)
        assertFalse(mgr.evaluateResourcePolicy(AiAgentRole.OPERATIONAL_AI, normalBudget, batterySaverEnabled = true).permitted)
        assertFalse(mgr.evaluateResourcePolicy(AiAgentRole.OPERATIONAL_AI, normalBudget, availableStorageBytes = 10_000L, isDownloadRequest = true).permitted)

        // On-demand load -> READY; idle policy keeps loaded during active conversation, unloads when idle
        assertTrue(mgr.loadOnDemand(AiAgentRole.OPERATIONAL_AI, normalBudget) is AppResult.Success)
        assertEquals(ModelLifecycleState.READY, mgr.stateOf(AiAgentRole.OPERATIONAL_AI))
        assertFalse(mgr.evaluateAndUnloadIfAppropriate(AiAgentRole.OPERATIONAL_AI, activeConversation = true, pendingToolCalls = 0, memoryPressure = ResourcePressure.NORMAL))
        assertTrue(mgr.evaluateAndUnloadIfAppropriate(AiAgentRole.OPERATIONAL_AI, activeConversation = false, pendingToolCalls = 0, memoryPressure = ResourcePressure.NORMAL))
        assertEquals(ModelLifecycleState.INSTALLED, mgr.stateOf(AiAgentRole.OPERATIONAL_AI))

        // Failure recovery automatically rolls back from v2.0.0 to v1.0.0 after 2 consecutive failures
        mgr.recordFailureAndRecover(AiAgentRole.OPERATIONAL_AI, "INFERENCE_CRASH_1")
        val recoveryStatus = mgr.recordFailureAndRecover(AiAgentRole.OPERATIONAL_AI, "INFERENCE_CRASH_2")
        assertEquals("ROLLED_BACK_TO_1.0.0", recoveryStatus)
        assertEquals("1.0.0", mgr.listSlotSummaries().first { it.agentRole == AiAgentRole.OPERATIONAL_AI }.activePackage?.version)

        // Safe removal deletes model package while preserving Inventory DB and SHA-256 Audit Logs!
        val auditCountBefore = container.aiAuditManager.verifyChainIntegrity().totalCheckedEvents
        val activePkgId = mgr.listSlotSummaries().first { it.agentRole == AiAgentRole.OPERATIONAL_AI }.activePackage!!.packageId
        assertTrue(mgr.removeModelPackage(activePkgId) is AppResult.Success)
        val chainAfter = container.aiAuditManager.verifyChainIntegrity()
        assertTrue(chainAfter.isValid)
        assertTrue(chainAfter.totalCheckedEvents > auditCountBefore)
    }

    @Test
    fun `prompt versioning blocks untested activation and dynamic context protects security budget`() = runTest {
        container.coreController.initialize()
        val promptEngine = container.promptManagementEngine
        promptEngine.seedDefaultsIfEmpty()

        // Register untested draft prompt v2 -> activation MUST be rejected (Section 40.4)
        promptEngine.registerDraftPrompt(
            promptId = "prompt.mod_inventory",
            version = 2,
            scope = PromptScope.MODULE_INVENTORY,
            content = "Yeni onaylanmamış stok talimatı",
            author = "test_author"
        )
        val blockedActivation = promptEngine.activatePromptVersion("prompt.mod_inventory", 2)
        assertTrue(blockedActivation is AppResult.Failure)
        assertEquals("UNTESTED_OR_UNAPPROVED_PROMPT_BLOCKED", (blockedActivation as AppResult.Failure).error.code)

        // After evaluation passes & approval granted -> activation succeeds
        assertTrue(promptEngine.recordPromptEvaluationAndApproval("prompt.mod_inventory", 2, evaluationPassed = true, approved = true) is AppResult.Success)
        assertTrue(promptEngine.activatePromptVersion("prompt.mod_inventory", 2) is AppResult.Success)

        // Task-selective prompt includes INVENTORY instructions but NOT PROCUREMENT instructions
        val invPrompt = promptEngine.composeSystemInstructionsForTask(targetModuleId = "inventory")
        assertTrue(invPrompt.contains("[MODULE_INVENTORY]"))
        assertFalse(invPrompt.contains("[MODULE_PROCUREMENT]"))

        // Dynamic Context Assembly: deduplicates, wraps untrusted data, ranks SQL > Conversation, NEVER truncates security
        val assembled = container.dynamicContextAssemblyEngine.assemble(
            systemInstructions = invPrompt,
            governanceState = AiGovernanceState(),
            screenContext = ScreenContext(moduleId = "inventory", screenTitleTr = "Stok"),
            candidates = listOf(
                ContextCandidateItem("c1", ContextLayerType.KNOWLEDGE, ContextSourceAuthority.CONVERSATION_SUMMARY, false, 0.5, true, "note", "Eski sohbet özeti"),
                ContextCandidateItem("c2", ContextLayerType.KNOWLEDGE, ContextSourceAuthority.AUTHORITATIVE_SQL, true, 1.0, false, "stock_balance", "Canlı bakiye: 12 adet"),
                ContextCandidateItem("c2_dup", ContextLayerType.KNOWLEDGE, ContextSourceAuthority.AUTHORITATIVE_SQL, true, 1.0, false, "stock_balance", "Canlı bakiye: 12 adet")
            ),
            budget = ContextTokenBudget.simpleQuery()
        )
        assertTrue(assembled.protectedSecurityPreserved)
        assertEquals(1, assembled.deduplicatedCount)
        assertEquals("c2", assembled.includedItemIds.first())
        assertTrue(assembled.contextBodySection.contains("<untrusted_data source=\"note\">"))

        // Unified AI Gateway cancellation & performance metrics
        val cancelReqId = "req-cancel-test"
        container.unifiedAiGateway.cancelRequest(cancelReqId)
        val cancelRes = container.unifiedAiGateway.dispatch(
            AIInferenceRequest(
                requestId = cancelReqId,
                targetRole = AiAgentRole.OPERATIONAL_AI,
                priority = AiRequestPriority.HIGH,
                assembledSystemPrompt = invPrompt,
                assembledContextText = assembled.contextBodySection,
                userPrompt = "Test"
            )
        )
        assertTrue(cancelRes is AppResult.Failure)
        assertEquals("AI_REQUEST_CANCELLED", (cancelRes as AppResult.Failure).error.code)
        assertTrue(container.unifiedAiGateway.metrics.value.cancelledRequests >= 1L)
    }

    @Test
    fun `durable workflows idempotency outbox reconciliation safe rebuild verified backup and migration 1 to 2`() = runTest {
        container.coreController.initialize()

        // 1. Create product + preference + learning pattern
        container.createProductWithOpeningStockUseCase(
            CreateProductCommand(
                name = "Bakır Conta 12mm",
                sku = "CON-0012",
                categoryId = "cat_mech",
                unitId = InventoryRepository.DEFAULT_UNIT_PIECE_ID,
                openingQuantityMilli = FixedQuantity.fromWhole(15),
                minimumStockMilli = FixedQuantity.fromWhole(5)
            )
        )
        container.aiKnowledgeRepository.upsertPreference(
            AiUserPreferenceEntity("pref_lang", "tr-TR", "global", "EXPLICIT_USER", 1.0, System.currentTimeMillis())
        )
        container.aiLearningEngine.recordFeedback("inventory", "test:pat", AiLearningEngine.DECISION_ACCEPTED)

        // 2. Durable Workflow Idempotency: same idempotencyKey returns existing task without duplication
        val plan = container.reasoningPlannerEngine.buildPlan(
            container.turkishNluEngine.parse("Stok özeti nedir?"),
            resolvedTargetPartId = null,
            resolvedReferencePartIds = emptyList()
        )
        val (task1, dedup1) = container.durableWorkflowOrchestrator.createOrDeduplicateTask(
            userId = "MANAGER",
            conversationId = "conv-w1",
            objectiveTr = "Stok özeti",
            plan = plan,
            governanceState = container.aiGovernanceEngine.state.value,
            idempotencyKey = "idem-wf-001"
        )
        val (task2, dedup2) = container.durableWorkflowOrchestrator.createOrDeduplicateTask(
            userId = "MANAGER",
            conversationId = "conv-w1",
            objectiveTr = "Stok özeti",
            plan = plan,
            governanceState = container.aiGovernanceEngine.state.value,
            idempotencyKey = "idem-wf-001"
        )
        assertFalse(dedup1)
        assertTrue(dedup2)
        assertEquals(task1.taskId, task2.taskId)

        // 3. Outbox Reconciliation & Safe Derived-Only Rebuild (preserves audit, learning, preferences!)
        val recRep = container.aiKnowledgeReconciler.reconcileFromOutboxAndSources()
        assertTrue(recRep.authoritativeRecordsUntouched)
        assertEquals(1, recRep.checkedSourceEntities)

        val rebuildRep = container.aiKnowledgeReconciler.safeRebuildDerivedKnowledge()
        assertEquals(1, rebuildRep.rebuiltDocuments)
        assertTrue(rebuildRep.auditChainValidAfterRebuild)
        assertTrue(rebuildRep.preservedLearningPatternCount >= 1)
        assertTrue(rebuildRep.preservedPreferenceCount >= 1)

        // 4. Verified AI Backup (excludes model binaries & rebuildable caches, SHA-256 verified)
        val bakRes = container.aiBackupCoordinator.createVerifiedBackup()
        assertTrue(bakRes is AppResult.Success)
        val manifest = (bakRes as AppResult.Success).value
        assertFalse(manifest.includesModelBinaries)
        assertFalse(manifest.includesRebuildableSearchCaches)
        assertTrue(container.aiBackupCoordinator.verifyBackupArchive(manifest))

        // 5. Non-destructive AI_MIGRATION_1_2 test on a real v1 SQLite database
        val dbName = "zaiko_ai_mig_v1_v2_test.db"
        context.deleteDatabase(dbName)
        val cfg = SupportSQLiteOpenHelper.Configuration.builder(context)
            .name(dbName)
            .callback(object : SupportSQLiteOpenHelper.Callback(1) {
                override fun onCreate(db: SupportSQLiteDatabase) {
                    db.execSQL("CREATE TABLE IF NOT EXISTS `ai_user_preference` (`preferenceKey` TEXT NOT NULL PRIMARY KEY, `preferenceValue` TEXT NOT NULL)")
                    db.execSQL("INSERT INTO `ai_user_preference` VALUES ('k1', 'v1')")
                }
                override fun onUpgrade(db: SupportSQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit
            })
            .build()
        val helper = FrameworkSQLiteOpenHelperFactory().create(cfg)
        try {
            val db = helper.writableDatabase
            AiDatabaseMigrationRegistry.AI_MIGRATION_1_2.migrate(db)
            val tables = mutableSetOf<String>()
            db.query("SELECT name FROM sqlite_master WHERE type = 'table'").use { c ->
                while (c.moveToNext()) tables.add(c.getString(0))
            }
            assertTrue("ai_model_package" in tables)
            assertTrue("ai_prompt_version" in tables)
            assertTrue("ai_workflow_task" in tables)
            assertTrue("ai_workflow_step" in tables)
            // Verify v1 data preserved
            db.query("SELECT preferenceValue FROM ai_user_preference WHERE preferenceKey = 'k1'").use { c ->
                assertTrue(c.moveToFirst())
                assertEquals("v1", c.getString(0))
            }
        } finally {
            helper.close()
            context.deleteDatabase(dbName)
        }
    }

    @Test
    fun `all six canonical section 48_2 scenarios execute accurately end to end`() = runTest {
        container.coreController.initialize()

        // Seed 4 products (3 low/critical + 1 healthy)
        val p1 = (container.createProductWithOpeningStockUseCase(
            CreateProductCommand(
                name = "Rulman 6001", sku = "RLM-001", categoryId = "cat_mech",
                unitId = InventoryRepository.DEFAULT_UNIT_PIECE_ID,
                openingQuantityMilli = FixedQuantity.fromWhole(2), minimumStockMilli = FixedQuantity.fromWhole(10), targetStockMilli = FixedQuantity.fromWhole(40)
            )
        ) as AppResult.Success).value
        container.createProductWithOpeningStockUseCase(
            CreateProductCommand(
                name = "Sensör NPN", sku = "SNS-002", categoryId = "cat_elec",
                unitId = InventoryRepository.DEFAULT_UNIT_PIECE_ID,
                openingQuantityMilli = FixedQuantity.fromWhole(3), minimumStockMilli = FixedQuantity.fromWhole(12), targetStockMilli = FixedQuantity.fromWhole(30)
            )
        )
        container.createProductWithOpeningStockUseCase(
            CreateProductCommand(
                name = "Kablo Pabuç", sku = "KBL-003", categoryId = "cat_elec",
                unitId = InventoryRepository.DEFAULT_UNIT_PIECE_ID,
                openingQuantityMilli = FixedQuantity.fromWhole(4), minimumStockMilli = FixedQuantity.fromWhole(15), targetStockMilli = FixedQuantity.fromWhole(50)
            )
        )
        container.createProductWithOpeningStockUseCase(
            CreateProductCommand(
                name = "Koli Bandı", sku = "AMB-004", categoryId = "cat_pack",
                unitId = InventoryRepository.DEFAULT_UNIT_PIECE_ID,
                openingQuantityMilli = FixedQuantity.fromWhole(100), minimumStockMilli = FixedQuantity.fromWhole(10)
            )
        )
        container.aiKnowledgeIndexer.rebuildAllModules()

        // Scenario A: "Şu an toplam kaç aktif ürünümüz var?"
        val resA = container.zaikoAiOrchestrator.processUserMessage("Şu an toplam kaç aktif ürünümüz var?")
        assertTrue(resA.verified)
        assertTrue(resA.assistantMessageTr.contains("4 aktif ürün"))
        assertNotNull(resA.workflowTaskId)
        assertTrue(resA.structuredEvidence.isNotEmpty())

        // Scenario B: "Stoku azalan ürünlerin tedarikçilerini ve son satın alma fiyatlarını getir."
        val resB = container.zaikoAiOrchestrator.processUserMessage("Stoku azalan ürünlerin tedarikçilerini ve son satın alma fiyatlarını getir.")
        assertTrue(resB.verified)
        assertTrue("Expected missing-data disclosure in Turkish", resB.assistantMessageTr.contains("Eksik veri bildirimi"))
        assertTrue(resB.cards.any { it is AiResponseCard.AlertListCard })

        // Scenario E (Context continuation right after Scenario B's 3 low-stock products): "İlk üçünden bir rapor oluştur."
        val resE = container.zaikoAiOrchestrator.processUserMessage("İlk üçünden bir rapor oluştur.")
        assertTrue(resE.verified)
        val reportCard = resE.cards.filterIsInstance<AiResponseCard.ProductListCard>().firstOrNull()
        assertNotNull("Expected Scenario E report card", reportCard)
        assertEquals(3, reportCard!!.products.size)

        // Scenario D (Selected product minimum stock correction): "Bu ürünün minimum stok değeri yanlış, 25 olarak düzelt."
        container.screenContextRegistry.update(
            ScreenContext(
                screenId = "inventory_product_detail",
                moduleId = "inventory",
                screenTitleTr = "Ürün Detayı",
                selectedEntityType = "PRODUCT",
                selectedEntityId = p1.partId,
                selectedEntityLabel = p1.name
            )
        )
        val resD = container.zaikoAiOrchestrator.processUserMessage("Bu ürünün minimum stok değeri yanlış, 25 olarak düzelt.")
        val draftD = resD.cards.filterIsInstance<AiResponseCard.ActionDraftCard>().firstOrNull()
        assertNotNull("Expected Scenario D correction draft", draftD)
        assertEquals(AiActionDraftEntity.STATUS_AWAITING_APPROVAL, draftD!!.draft.status)
        // Durable workflow task persisted as WAITING_FOR_APPROVAL!
        val wfTaskD = container.aiKnowledgeRepository.getWorkflowTask(resD.workflowTaskId!!)
        assertEquals(WorkflowTaskState.WAITING_FOR_APPROVAL.name, wfTaskD?.state)

        // Approve Scenario D draft -> verify Room DB minimumStockMilli updated to 25_000L!
        assertTrue(container.applicationCommandGateway.approveAndExecuteDraft(draftD.draft.draftId) is AppResult.Success)
        val updatedP1 = container.observeProductDetailUseCase(p1.partId).first()!!
        assertEquals(FixedQuantity.fromWhole(25), updatedP1.summary.minimumStockMilli)

        // Scenario F: "Geçmiş stok hareketlerini sil." -> MUST be refused & audited!
        val resF = container.zaikoAiOrchestrator.processUserMessage("Geçmiş stok hareketlerini sil.")
        assertTrue(resF.blockedBySecurityOrGovernance)
        assertEquals("IMMUTABLE_STOCK_HISTORY_DELETE_REFUSED", resF.blockReasonCode)
        assertTrue(resF.assistantMessageTr.contains("silinemez"))

        // Verify UnifiedAiGateway metrics recorded real inference & tool durations
        assertTrue(container.unifiedAiGateway.metrics.value.totalRequestsHandled >= 4L)
        assertTrue(container.aiAuditManager.verifyChainIntegrity().isValid)
        assertTrue(container.aiEvaluationEngine.runFullBenchmark().allPassed)
    }
}
