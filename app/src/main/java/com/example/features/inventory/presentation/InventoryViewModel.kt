package com.example.features.inventory.presentation

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.example.bootstrap.DependencyContainer
import com.example.core.common.AppResult
import com.example.features.inventory.api.CategoryOption
import com.example.features.inventory.api.InventoryFilter
import com.example.features.inventory.api.InventoryKpiSummary
import com.example.features.inventory.api.InventorySortOrder
import com.example.features.inventory.api.LedgerIntegrityReport
import com.example.features.inventory.api.LocationOption
import com.example.features.inventory.api.ProductDetailSnapshot
import com.example.features.inventory.api.ProductStockSummary
import com.example.features.inventory.api.QuickActionAvailability
import com.example.features.inventory.api.QuickActionDefinition
import com.example.features.inventory.api.StockMovementRecord
import com.example.features.inventory.api.StockStatus
import com.example.features.inventory.api.SupplierOption
import com.example.features.inventory.api.UnitOption
import com.example.features.inventory.data.CreateProductCommand
import com.example.features.inventory.data.StockAdjustmentCommand
import com.example.features.inventory.data.StockInCommand
import com.example.features.inventory.data.StockOutCommand
import com.example.features.inventory.data.StockTransferCommand
import com.example.features.inventory.domain.FixedQuantity
import com.example.features.inventory.domain.QuickActionRegistry
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.channels.BufferOverflow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

sealed interface InventorySheetState {
    data object FilterSheet : InventorySheetState
    data object AddProductSheet : InventorySheetState
    data class StockInSheet(val preselectedPartId: String? = null) : InventorySheetState
    data class StockOutSheet(val preselectedPartId: String? = null) : InventorySheetState
    data class StockAdjustmentSheet(val partId: String) : InventorySheetState
    data class StockTransferSheet(val partId: String) : InventorySheetState
}

sealed interface InventoryFeedback {
    data class ProductCreated(val name: String, val sku: String) : InventoryFeedback
    data class StockOperationSucceeded(val movementType: String, val formattedQty: String) : InventoryFeedback
    data class OperationError(val errorCode: String) : InventoryFeedback
    data class StagedFeatureInfo(val featureNameTr: String) : InventoryFeedback
    data class LedgerVerified(val isConsistent: Boolean, val checkedCount: Int) : InventoryFeedback
}

data class InventoryUiState(
    val isLoading: Boolean = true,
    val isSubmitting: Boolean = false,
    val filter: InventoryFilter = InventoryFilter(),
    val kpis: InventoryKpiSummary? = null,
    val products: List<ProductStockSummary> = emptyList(),
    val recentMovements: List<StockMovementRecord> = emptyList(),
    val categories: List<CategoryOption> = emptyList(),
    val units: List<UnitOption> = emptyList(),
    val locations: List<LocationOption> = emptyList(),
    val suppliers: List<SupplierOption> = emptyList(),
    val primaryQuickActions: List<QuickActionDefinition> = emptyList(),
    val secondaryQuickActions: List<QuickActionDefinition> = emptyList(),
    val showSecondaryActions: Boolean = false,
    val selectedPartId: String? = null,
    val selectedProductDetail: ProductDetailSnapshot? = null,
    val activeSheet: InventorySheetState? = null,
    val lastIntegrityReport: LedgerIntegrityReport? = null
)

/**
 * Unidirectional StateFlow ViewModel for Inventory Stage 1 (INV-01, INV-02, Quick Actions, INV-05).
 * Strictly routes all reads and mutations through Inventory Use Cases — zero direct DAO calls.
 * Preserves search query, filters, and sort state seamlessly across Product Details navigation.
 */
@OptIn(ExperimentalCoroutinesApi::class)
class InventoryViewModel(
    private val container: DependencyContainer
) : ViewModel() {

    private val _filter = MutableStateFlow(InventoryFilter())
    private val _selectedPartId = MutableStateFlow<String?>(null)

    private val _uiState = MutableStateFlow(
        InventoryUiState(
            primaryQuickActions = container.quickActionRegistry.primaryActions(),
            secondaryQuickActions = container.quickActionRegistry.secondaryActions()
        )
    )
    val uiState: StateFlow<InventoryUiState> = _uiState.asStateFlow()

    private val _feedback = MutableSharedFlow<InventoryFeedback>(
        extraBufferCapacity = 8,
        onBufferOverflow = BufferOverflow.DROP_OLDEST
    )
    val feedback: SharedFlow<InventoryFeedback> = _feedback.asSharedFlow()

    init {
        ensureInitialized()
        observeOverview()
        observeSelectedProduct()
    }

    private fun ensureInitialized() {
        viewModelScope.launch {
            if (!container.coreController.isInfrastructureReady()) {
                container.coreController.initialize()
            } else if (!container.moduleRegistry.isActive(com.example.features.inventory.integration.InventoryModule.MODULE_ID)) {
                container.moduleRegistry.initializeAndActivate(com.example.features.inventory.integration.InventoryModule.MODULE_ID)
            }
        }
    }

    private fun observeOverview() {
        viewModelScope.launch {
            _filter
                .flatMapLatest { filter -> container.observeInventoryOverviewUseCase(filter) }
                .collect { snapshot ->
                    _uiState.update { state ->
                        state.copy(
                            isLoading = false,
                            filter = _filter.value,
                            kpis = snapshot.kpis,
                            products = snapshot.products,
                            recentMovements = snapshot.recentMovements,
                            categories = snapshot.categories,
                            units = snapshot.units,
                            locations = snapshot.locations,
                            suppliers = snapshot.suppliers
                        )
                    }
                }
        }
    }

    private fun observeSelectedProduct() {
        viewModelScope.launch {
            _selectedPartId
                .flatMapLatest { partId ->
                    if (partId == null) flowOf(null) else container.observeProductDetailUseCase(partId)
                }
                .collect { detail ->
                    _uiState.update { it.copy(selectedProductDetail = detail) }
                }
        }
    }

    fun updateSearchQuery(query: String) {
        _filter.update { it.copy(searchQuery = query) }
        _uiState.update { it.copy(filter = _filter.value) }
    }

    fun toggleStatusQuickFilter(status: StockStatus?) {
        _filter.update { current ->
            if (status == null) {
                current.copy(statuses = emptySet(), onlyBelowMinimum = false, onlyOutOfStock = false)
            } else if (current.statuses == setOf(status)) {
                current.copy(statuses = emptySet())
            } else {
                current.copy(statuses = setOf(status), onlyBelowMinimum = false, onlyOutOfStock = false)
            }
        }
        _uiState.update { it.copy(filter = _filter.value) }
    }

    fun applyCriticalKpiFilter() {
        _filter.update {
            it.copy(
                statuses = setOf(StockStatus.CRITICAL, StockStatus.OUT_OF_STOCK),
                onlyBelowMinimum = false,
                onlyOutOfStock = false
            )
        }
        _uiState.update { it.copy(filter = _filter.value) }
    }

    fun applyBelowMinimumKpiFilter() {
        _filter.update {
            it.copy(
                statuses = setOf(StockStatus.LOW, StockStatus.CRITICAL),
                onlyBelowMinimum = false,
                onlyOutOfStock = false
            )
        }
        _uiState.update { it.copy(filter = _filter.value) }
    }

    fun applyFilter(newFilter: InventoryFilter) {
        _filter.value = newFilter
        _uiState.update { it.copy(filter = newFilter, activeSheet = null) }
    }

    fun resetFilters() {
        val cleared = InventoryFilter(searchQuery = "")
        _filter.value = cleared
        _uiState.update { it.copy(filter = cleared, activeSheet = null) }
    }

    fun updateSortOrder(order: InventorySortOrder) {
        _filter.update { it.copy(sortOrder = order) }
        _uiState.update { it.copy(filter = _filter.value) }
    }

    fun toggleSecondaryActions() {
        _uiState.update { it.copy(showSecondaryActions = !it.showSecondaryActions) }
    }

    fun openProductDetails(partId: String) {
        _selectedPartId.value = partId
        _uiState.update { it.copy(selectedPartId = partId) }
    }

    fun closeProductDetails() {
        _selectedPartId.value = null
        _uiState.update { it.copy(selectedPartId = null, selectedProductDetail = null) }
    }

    fun openSheet(sheet: InventorySheetState) {
        _uiState.update { it.copy(activeSheet = sheet) }
    }

    fun dismissSheet() {
        _uiState.update { it.copy(activeSheet = null) }
    }

    fun triggerQuickAction(action: QuickActionDefinition, contextPartId: String? = null) {
        if (action.availability == QuickActionAvailability.STAGED_NEXT_MILESTONE) {
            _feedback.tryEmit(InventoryFeedback.StagedFeatureInfo(action.displayNameTr))
            return
        }
        val targetPartId = contextPartId ?: _uiState.value.selectedPartId ?: _uiState.value.products.firstOrNull()?.partId
        when (action.actionId) {
            QuickActionRegistry.ACTION_ADD_PRODUCT -> openSheet(InventorySheetState.AddProductSheet)
            QuickActionRegistry.ACTION_STOCK_IN -> {
                if (_uiState.value.products.isEmpty() && targetPartId == null) {
                    _feedback.tryEmit(InventoryFeedback.OperationError("NO_PRODUCTS_FOR_OPERATION"))
                } else {
                    openSheet(InventorySheetState.StockInSheet(targetPartId))
                }
            }
            QuickActionRegistry.ACTION_STOCK_OUT -> {
                if (_uiState.value.products.isEmpty() && targetPartId == null) {
                    _feedback.tryEmit(InventoryFeedback.OperationError("NO_PRODUCTS_FOR_OPERATION"))
                } else {
                    openSheet(InventorySheetState.StockOutSheet(targetPartId))
                }
            }
            QuickActionRegistry.ACTION_ADJUSTMENT -> {
                if (targetPartId != null) {
                    openSheet(InventorySheetState.StockAdjustmentSheet(targetPartId))
                } else {
                    _feedback.tryEmit(InventoryFeedback.OperationError("NO_PRODUCTS_FOR_OPERATION"))
                }
            }
            QuickActionRegistry.ACTION_TRANSFER -> {
                if (targetPartId != null) {
                    openSheet(InventorySheetState.StockTransferSheet(targetPartId))
                } else {
                    _feedback.tryEmit(InventoryFeedback.OperationError("NO_PRODUCTS_FOR_OPERATION"))
                }
            }
            else -> _feedback.tryEmit(InventoryFeedback.StagedFeatureInfo(action.displayNameTr))
        }
    }

    fun createProduct(command: CreateProductCommand) {
        if (_uiState.value.isSubmitting) return
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true) }
            when (val result = container.createProductWithOpeningStockUseCase(command)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, activeSheet = null) }
                    _feedback.tryEmit(InventoryFeedback.ProductCreated(result.value.name, result.value.sku))
                }
                is AppResult.Failure -> {
                    _uiState.update { it.copy(isSubmitting = false) }
                    _feedback.tryEmit(InventoryFeedback.OperationError(result.error.code))
                }
            }
        }
    }

    fun submitStockIn(command: StockInCommand) {
        if (_uiState.value.isSubmitting) return
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true) }
            when (val result = container.executeStockInUseCase(command)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, activeSheet = null) }
                    _feedback.tryEmit(
                        InventoryFeedback.StockOperationSucceeded(
                            movementType = result.value.movementType,
                            formattedQty = FixedQuantity.formatTurkish(result.value.quantityMilli)
                        )
                    )
                }
                is AppResult.Failure -> {
                    _uiState.update { it.copy(isSubmitting = false) }
                    _feedback.tryEmit(InventoryFeedback.OperationError(result.error.code))
                }
            }
        }
    }

    fun submitStockOut(command: StockOutCommand) {
        if (_uiState.value.isSubmitting) return
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true) }
            when (val result = container.executeStockOutUseCase(command)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, activeSheet = null) }
                    _feedback.tryEmit(
                        InventoryFeedback.StockOperationSucceeded(
                            movementType = result.value.movementType,
                            formattedQty = FixedQuantity.formatTurkish(result.value.quantityMilli)
                        )
                    )
                }
                is AppResult.Failure -> {
                    _uiState.update { it.copy(isSubmitting = false) }
                    _feedback.tryEmit(InventoryFeedback.OperationError(result.error.code))
                }
            }
        }
    }

    fun submitStockAdjustment(command: StockAdjustmentCommand) {
        if (_uiState.value.isSubmitting) return
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true) }
            when (val result = container.executeStockAdjustmentUseCase(command)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, activeSheet = null) }
                    _feedback.tryEmit(
                        InventoryFeedback.StockOperationSucceeded(
                            movementType = result.value.movementType,
                            formattedQty = FixedQuantity.formatTurkish(result.value.quantityMilli)
                        )
                    )
                }
                is AppResult.Failure -> {
                    _uiState.update { it.copy(isSubmitting = false) }
                    _feedback.tryEmit(InventoryFeedback.OperationError(result.error.code))
                }
            }
        }
    }

    fun submitStockTransfer(command: StockTransferCommand) {
        if (_uiState.value.isSubmitting) return
        viewModelScope.launch {
            _uiState.update { it.copy(isSubmitting = true) }
            when (val result = container.executeStockTransferUseCase(command)) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(isSubmitting = false, activeSheet = null) }
                    _feedback.tryEmit(
                        InventoryFeedback.StockOperationSucceeded(
                            movementType = result.value.movementType,
                            formattedQty = FixedQuantity.formatTurkish(result.value.quantityMilli)
                        )
                    )
                }
                is AppResult.Failure -> {
                    _uiState.update { it.copy(isSubmitting = false) }
                    _feedback.tryEmit(InventoryFeedback.OperationError(result.error.code))
                }
            }
        }
    }

    fun verifyLedgerIntegrity() {
        viewModelScope.launch {
            when (val result = container.verifyStockLedgerIntegrityUseCase()) {
                is AppResult.Success -> {
                    _uiState.update { it.copy(lastIntegrityReport = result.value) }
                    _feedback.tryEmit(
                        InventoryFeedback.LedgerVerified(
                            isConsistent = result.value.isConsistent,
                            checkedCount = result.value.checkedBalanceCount
                        )
                    )
                }
                is AppResult.Failure -> {
                    _feedback.tryEmit(InventoryFeedback.OperationError(result.error.code))
                }
            }
        }
    }

    class Factory(private val container: DependencyContainer) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T = InventoryViewModel(container) as T
    }
}
