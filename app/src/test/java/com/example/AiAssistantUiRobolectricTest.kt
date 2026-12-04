package com.example

import android.content.Context
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import androidx.test.core.app.ApplicationProvider
import com.example.bootstrap.DependencyContainer
import com.example.core.common.AppResult
import com.example.core.configuration.InMemoryConfigPersistence
import com.example.design.theme.ZaikoPrecisionTheme
import com.example.features.ai.presentation.AiAssistantScreen
import com.example.features.ai.presentation.AiControlCenterScreen
import com.example.features.ai.presentation.AiViewModel
import com.example.features.inventory.data.CreateProductCommand
import com.example.features.inventory.data.InventoryRepository
import com.example.features.inventory.domain.FixedQuantity
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowLooper

/**
 * Compose UI Robolectric tests for Zaiko Intelligence Turkish Assistant
 * (multi-step query + Before/After draft approval updating Room DB) and
 * AI Control Center (Global Kill Switch + SHA-256 Audit Chain Verification).
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class AiAssistantUiRobolectricTest {

    @get:Rule
    val composeRule = createComposeRule()

    private lateinit var container: DependencyContainer

    @Before
    fun setUp() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        container = DependencyContainer(
            appContext = context,
            configStoreOverride = InMemoryConfigPersistence(),
            inMemoryDatabaseForTests = true
        )
        runBlocking { container.coreController.initialize() }
    }

    @After
    fun tearDown() {
        container.closeForTests()
    }

    @Test
    fun `turkish ai assistant prepares multi step draft and applies stock in upon user approval`() {
        val created = runBlocking {
            val res = container.createProductWithOpeningStockUseCase(
                CreateProductCommand(
                    name = "Endüstriyel Rulman 6205",
                    sku = "MEK-6205",
                    categoryId = "cat_mech",
                    unitId = InventoryRepository.DEFAULT_UNIT_PIECE_ID,
                    openingQuantityMilli = FixedQuantity.fromWhole(2),
                    openingLocationId = InventoryRepository.DEFAULT_LOCATION_MAIN_ID,
                    minimumStockMilli = FixedQuantity.fromWhole(10)
                )
            )
            container.aiKnowledgeIndexer.rebuildAllModules()
            (res as AppResult.Success).value
        }

        val aiViewModel = AiViewModel(container)
        composeRule.setContent {
            ZaikoPrecisionTheme {
                AiAssistantScreen(
                    viewModel = aiViewModel,
                    onBack = {},
                    onOpenControlCenter = {},
                    onOpenKnowledgeCoverage = {}
                )
            }
        }

        composeRule.onNodeWithText("Zaiko Intelligence").assertIsDisplayed()
        composeRule.onNodeWithTag("ai_prompt_input")
            .performTextInput("Kritik stokları listele ve ilk ürüne 15 adet giriş taslağı hazırla")
        composeRule.onNodeWithTag("ai_send_button").performClick()

        composeRule.waitUntil(timeoutMillis = 5_000) {
            ShadowLooper.idleMainLooper()
            aiViewModel.uiState.value.responses.isNotEmpty() && !aiViewModel.uiState.value.isProcessing
        }

        // Scroll to the Before/After approval button and explicitly approve the draft
        composeRule.onNodeWithTag("ai_conversation_lazy_column")
            .performScrollToNode(hasTestTag("ai_approve_draft_button"))
        composeRule.onNodeWithTag("ai_approve_draft_button").performClick()

        composeRule.waitUntil(timeoutMillis = 5_000) {
            ShadowLooper.idleMainLooper()
            aiViewModel.uiState.value.draftStatusesById.values.any { it.status == "EXECUTED" }
        }

        val updatedDetail = runBlocking { container.observeProductDetailUseCase(created.partId).first()!! }
        assertEquals(FixedQuantity.fromWhole(17), updatedDetail.summary.availableMilli)
    }

    @Test
    fun `ai control center kill switch blocks requests and verifies sha256 audit chain`() {
        val aiViewModel = AiViewModel(container)
        composeRule.setContent {
            ZaikoPrecisionTheme {
                AiControlCenterScreen(
                    viewModel = aiViewModel,
                    onBack = {}
                )
            }
        }

        composeRule.onNodeWithText("AI Kontrol Merkezi").assertIsDisplayed()

        // Activate Kill Switch directly via ViewModel (verified in UI state) and verify orchestrator blocks
        aiViewModel.setGlobalKillSwitch(true)
        composeRule.waitUntil(timeoutMillis = 5_000) {
            ShadowLooper.idleMainLooper()
            aiViewModel.uiState.value.governanceState.globalKillSwitch
        }
        composeRule.onNodeWithText("KAPALI").assertIsDisplayed()

        val blockedResp = runBlocking {
            container.zaikoAiOrchestrator.processUserMessage("Stok özeti nedir?")
        }
        assertTrue(blockedResp.blockedBySecurityOrGovernance)
        assertEquals("AI_KILL_SWITCH_OR_L0", blockedResp.blockReasonCode)

        // Scroll to SHA-256 chain verify button and run live audit verification
        composeRule.onNodeWithTag("ai_control_center_lazy_column")
            .performScrollToNode(hasTestTag("ai_verify_audit_button"))
        composeRule.onNodeWithTag("ai_verify_audit_button").performClick()

        composeRule.waitUntil(timeoutMillis = 5_000) {
            ShadowLooper.idleMainLooper()
            aiViewModel.uiState.value.auditVerification?.isValid == true
        }
        assertTrue(aiViewModel.uiState.value.auditVerification!!.totalCheckedEvents >= 1)
    }
}
