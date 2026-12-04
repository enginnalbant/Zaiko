package com.example

import android.content.Context
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.remember
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToIndex
import androidx.compose.ui.test.performScrollToKey
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import androidx.test.core.app.ApplicationProvider
import com.example.bootstrap.DependencyContainer
import com.example.core.configuration.InMemoryConfigPersistence
import com.example.design.theme.ZaikoListDensity
import com.example.design.theme.ZaikoPrecisionTheme
import com.example.features.inventory.data.CreateProductCommand
import com.example.features.inventory.data.InventoryRepository
import com.example.features.inventory.domain.FixedQuantity
import com.example.features.inventory.presentation.InventoryViewModel
import com.example.features.inventory.presentation.InventoryWorkspaceScreen
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * Compose UI test verifying Inventory Stage 1 user journeys:
 * Empty state -> Live product list -> Search & filter preservation -> Product Details -> Back navigation.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class InventoryScreenRobolectricTest {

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
    fun `inventory workspace renders empty state then live database product and preserves search across details`() {
        val viewModel = InventoryViewModel(container)

        composeRule.setContent {
            ZaikoPrecisionTheme {
                val snackbar = remember { SnackbarHostState() }
                InventoryWorkspaceScreen(
                    viewModel = viewModel,
                    snackbarHostState = snackbar,
                    listDensity = ZaikoListDensity.COMFORTABLE,
                    onToggleDensity = {}
                )
            }
        }

        composeRule.waitUntil(timeoutMillis = 5_000) {
            !viewModel.uiState.value.isLoading
        }
        composeRule.onNodeWithText("Stok Yönetimi").assertIsDisplayed()

        // Scroll to authentic Turkish empty state inside LazyColumn
        composeRule.onNodeWithTag("inventory_lazy_column")
            .performScrollToNode(hasText("Henüz stok kaydı bulunmuyor."))
        composeRule.onNodeWithText("Henüz stok kaydı bulunmuyor.").assertIsDisplayed()

        // Insert a real product through the transactional Use Case and verify reactive UI update
        val createResult = runBlocking {
            container.createProductWithOpeningStockUseCase(
                CreateProductCommand(
                    name = "Endüstriyel Konnektör A",
                    sku = "ZA-2001",
                    categoryId = "cat_elec",
                    unitId = InventoryRepository.DEFAULT_UNIT_PIECE_ID,
                    openingQuantityMilli = FixedQuantity.fromWhole(18),
                    minimumStockMilli = FixedQuantity.fromWhole(5),
                    reorderPointMilli = FixedQuantity.fromWhole(10),
                    targetStockMilli = FixedQuantity.fromWhole(40),
                    referenceUnitCostMinor = 12_500L
                )
            )
        }
        org.junit.Assert.assertTrue("Expected product creation success: $createResult", createResult is com.example.core.common.AppResult.Success)

        composeRule.waitUntil(timeoutMillis = 5_000) {
            org.robolectric.shadows.ShadowLooper.idleMainLooper()
            viewModel.uiState.value.products.any { it.sku == "ZA-2001" }
        }

        // Scroll back to search bar and enter Turkish-normalized query
        composeRule.onNodeWithTag("inventory_lazy_column").performScrollToIndex(0)
        composeRule.onNodeWithTag("inventory_search_input").performTextInput("konnektor")
        composeRule.waitForIdle()

        // Scroll to product row and open Product Details (INV-05)
        composeRule.onNodeWithTag("inventory_lazy_column")
            .performScrollToNode(hasTestTag("stock_row_ZA-2001"))
        composeRule.onNodeWithTag("stock_row_ZA-2001").performClick()

        composeRule.waitUntil(timeoutMillis = 5_000) {
            org.robolectric.shadows.ShadowLooper.idleMainLooper()
            viewModel.uiState.value.selectedProductDetail != null
        }
        composeRule.onNodeWithTag("product_detail_screen").assertIsDisplayed()
        composeRule.onNodeWithText("SKU: ZA-2001").assertIsDisplayed()

        // Verify immutable movement timeline exists in details
        composeRule.onNodeWithTag("product_detail_lazy_column")
            .performScrollToKey("movements_header")
        composeRule.onNodeWithText("Stok Hareket Geçmişi").assertIsDisplayed()

        // Return to Stock List and confirm search query was preserved
        composeRule.onNodeWithContentDescription("Geri dön").performClick()
        composeRule.waitForIdle()
        assertEquals("konnektor", viewModel.uiState.value.filter.searchQuery)
        composeRule.onNodeWithTag("inventory_overview_screen").assertIsDisplayed()
    }
}
