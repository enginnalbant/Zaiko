package com.example.features.inventory.domain

import com.example.core.common.AppResult
import com.example.core.contracts.NoArgUseCase
import com.example.core.contracts.UseCase
import com.example.features.inventory.api.InventoryFilter
import com.example.features.inventory.api.InventoryOverviewSnapshot
import com.example.features.inventory.api.LedgerIntegrityReport
import com.example.features.inventory.api.ProductDetailSnapshot
import com.example.features.inventory.api.ProductStockSummary
import com.example.features.inventory.data.CreateProductCommand
import com.example.features.inventory.data.InventoryRepository
import com.example.features.inventory.data.StockAdjustmentCommand
import com.example.features.inventory.data.StockInCommand
import com.example.features.inventory.data.StockOperationReceipt
import com.example.features.inventory.data.StockOutCommand
import com.example.features.inventory.data.StockTransferCommand
import com.example.features.inventory.data.UpdateMinimumStockCommand
import com.example.features.inventory.data.UpdateMinimumStockReceipt
import kotlinx.coroutines.flow.Flow

/**
 * Layer 3 Inventory Use Cases enforcing UI -> ViewModel -> UseCase -> Repository -> Room Database.
 */
class ObserveInventoryOverviewUseCase(
    private val repository: InventoryRepository
) {
    operator fun invoke(filter: InventoryFilter): Flow<InventoryOverviewSnapshot> =
        repository.observeOverview(filter)
}

class ObserveProductDetailUseCase(
    private val repository: InventoryRepository
) {
    operator fun invoke(partId: String): Flow<ProductDetailSnapshot?> =
        repository.observeProductDetail(partId)
}

class CreateProductWithOpeningStockUseCase(
    private val repository: InventoryRepository
) : UseCase<CreateProductCommand, ProductStockSummary> {
    override suspend operator fun invoke(input: CreateProductCommand): AppResult<ProductStockSummary> =
        repository.createProductWithOpeningStock(input)
}

class ExecuteStockInUseCase(
    private val repository: InventoryRepository
) : UseCase<StockInCommand, StockOperationReceipt> {
    override suspend operator fun invoke(input: StockInCommand): AppResult<StockOperationReceipt> =
        repository.executeStockIn(input)
}

class ExecuteStockOutUseCase(
    private val repository: InventoryRepository
) : UseCase<StockOutCommand, StockOperationReceipt> {
    override suspend operator fun invoke(input: StockOutCommand): AppResult<StockOperationReceipt> =
        repository.executeStockOut(input)
}

class ExecuteStockAdjustmentUseCase(
    private val repository: InventoryRepository
) : UseCase<StockAdjustmentCommand, StockOperationReceipt> {
    override suspend operator fun invoke(input: StockAdjustmentCommand): AppResult<StockOperationReceipt> =
        repository.executeStockAdjustment(input)
}

class ExecuteStockTransferUseCase(
    private val repository: InventoryRepository
) : UseCase<StockTransferCommand, StockOperationReceipt> {
    override suspend operator fun invoke(input: StockTransferCommand): AppResult<StockOperationReceipt> =
        repository.executeStockTransfer(input)
}

class VerifyStockLedgerIntegrityUseCase(
    private val repository: InventoryRepository
) : NoArgUseCase<LedgerIntegrityReport> {
    override suspend operator fun invoke(): AppResult<LedgerIntegrityReport> =
        repository.verifyLedgerIntegrity()
}

class UpdateMinimumStockUseCase(
    private val repository: InventoryRepository
) : UseCase<UpdateMinimumStockCommand, UpdateMinimumStockReceipt> {
    override suspend operator fun invoke(input: UpdateMinimumStockCommand): AppResult<UpdateMinimumStockReceipt> =
        repository.updateMinimumStock(input)
}
