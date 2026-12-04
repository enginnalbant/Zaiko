# Zaiko Inventory Module (Stage 1 Implementation)

## 1. Architecture & Boundaries (`com.example.features.inventory`)
Registered in `ModuleRegistry` under `module_id = "inventory"` (`v1.0.0`, `api_version = "1"`), following the Modular Monolith Clean Architecture structure:
- `api/InventoryContracts.kt`: Public `InventoryQueryContract`, `StockStatus`, typed `InventoryFilter`, `InventorySortOrder`, `InventoryKpiSummary`, `ProductStockSummary`, `ProductDetailSnapshot`, `QuickActionDefinition`.
- `domain/StockStatusEngine.kt`: Deterministic status evaluation strictly on **available quantity** (`onHand - reserved`), exact milli-unit fixed-point arithmetic (`FixedQuantity`), exact minor-unit currency (`MinorMoneyFormatter`), and verified movement-history demand coverage (returns "Yeterli veri yok" with `< 3` outgoing movements).
- `domain/QuickActionRegistry.kt`: Centralized Quick Action Registry (`Stok Girişi`, `Stok Çıkışı`, `Ürün Ekle`, `Barkod Tara`, plus configurable secondary shortcuts) filtered by `PermissionService`.
- `domain/InventoryUseCases.kt`: Transactional Use Cases (`CreateProductWithOpeningStockUseCase`, `ExecuteStockInUseCase`, `ExecuteStockOutUseCase`, `ExecuteStockAdjustmentUseCase`, `ExecuteStockTransferUseCase`, `VerifyStockLedgerIntegrityUseCase`).
- `data/InventoryRepository.kt`: Authoritative Room repository enforcing ACID transactions, immutable append-only `stock_movement` ledger, idempotency keys, Turkish-normalized search registration with `CoreSearchService`, and durable `event_outbox` publication.
- `integration/InventoryModule.kt`: Implements `ZaikoFeatureModule`, seeds structural reference lookup metadata (units, categories, default warehouse locations) without fabricated operational products.
- `presentation/`: `InventoryViewModel`, `InventoryWorkspaceScreen` (INV-01 Stock Overview + INV-02 Advanced Stock List + Quick Actions), `ProductDetailScreen` (INV-05), and `StockOperationSheets` (transactional Add Product, Stock In, Stock Out, Adjustment, Transfer, and Multi-Criteria Filter bottom sheets).

## 2. Staged Roadmap (Stages 2–8)
- Stage 2: Hierarchical category/tag management & saved filter views.
- Stage 3: Universal multi-profile Product Wizard & Excel/CSV Bulk Import Wizard.
- Stage 4: Full Stocktake sessions & batch count variance approval.
- Stage 5: ZXing Barcode & QR Code Registry & Label Designer.
- Stage 6: CameraX + ML Kit Scanner & Multi-Scan Basket routing.
- Stage 7: Operational AI (Zaiko Intelligence) replenishment & continuous calibration.
- Stage 8: Template-driven Inventory Reports & PDF/XLSX/CSV export archive.
