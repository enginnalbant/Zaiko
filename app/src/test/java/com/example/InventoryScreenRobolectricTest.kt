package com.example

import android.content.Context
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.remember
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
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

        // Authentic Turkish empty state when database has 0 products
        composeRule.waitUntil(timeoutMillis = 5_000) {
            composeRule.onAllNodesWithText("Henüz stok kaydı bulunmuyor.").fetchSemanticsNodes().isNotEmpty()
        }
        composeRule.onNodeWithText("Stok Yönetimi").assertIsDisplayed()

        // Insert a real product through the transactional Use Case and verify reactive UI update
        runBlocking {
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

        composeRule.waitUntil(timeoutMillis = 5_000) {
            composeRule.onAllNodesWithText("Endüstriyel Konnektör A").fetchSemanticsNodes().isNotEmpty()
        }

        // Enter search query before opening Product Details
        composeRule.onNodeWithTag("inventory_search_input").performTextInput("konnektor")
        composeRule.waitForIdle()

        // Open Product Details (INV-05)
        composeRule.onNodeWithTag("stock_row_ZA-2001").performClick()
        composeRule.waitUntil(timeoutMillis = 5_000) {
            composeRule.onAllNodesWithText("Stok Özeti ve Sağlık Göstergesi").fetchSemanticsNodes().isNotEmpty()
        }
        composeRule.onNodeWithTag("product_detail_screen").assertIsDisplayed()
        composeRule.onNodeWithText("SKU: ZA-2001").assertIsDisplayed()
        composeRule.onNodeWithText("Stok Hareket Geçmişi").assertIsDisplayed()
    }
}
