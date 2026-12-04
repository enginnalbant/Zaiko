# Zaiko Database Schema (v3 — Core + Inventory Foundation)

## 1. Current Schema Version: `v3`
Database name: `zaiko_foundation.db` (single shared transactional Room + SQLite database, offline-first, strictly non-destructive migrations).

## 2. Core Infrastructure Tables (v1–v2)
- `schema_metadata`: Schema version, architecture version, last SQLite integrity check.
- `diagnostic_event`: Bounded sanitized diagnostics log.
- `backup_record`: Portable encrypted backup archive ledger.
- `optimization_audit`: Policy-governed optimization and rollback audit trail.
- `event_outbox` (v2): Durable outbox for important operational and core events.

## 3. Inventory & Supplier Foundation Tables (v3 via `MIGRATION_2_3`)
- `part_category`: Hierarchical product categories (`parentCategoryId`, unique `code`).
- `unit_of_measure`: Units of measurement (`ADET`, `KUTU`, `PAKET`, `KG`, `M`, `allowsDecimal`).
- `stock_location`: Hierarchical warehouse locations (`parentLocationId`, unique `locationCode`).
- `supplier`: Supplier directory (`supplierCode`, currency, default lead time).
- `part`: Product catalog definitions (`sku` UNIQUE, `primaryBarcode`, `normalizedSearchText`, fixed-point milli-unit thresholds, integer minor-unit reference cost + ISO currency).
- `stock_item`: Physical stock records separated from product definitions (`partId`, `locationId`, `quantityOnHandMilli`, `quantityReservedMilli`, `status`).
- `stock_balance`: Transactional summary projection (`(partId, locationId)` UNIQUE) reconstructible from `stock_movement`.
- `stock_movement`: **Immutable append-only movement ledger** (`OPENING_BALANCE`, `STOCK_RECEIVED`, `STOCK_ISSUED`, `STOCK_ADJUSTMENT_IN/OUT`, `STOCK_TRANSFER_OUT/IN`, `STOCK_RESERVED/RELEASED/RETURNED`) with UNIQUE `idempotencyKey`.
- `supplier_part`: Many-to-many product-supplier pricing, MOQ, pack size, and lead times.
- `part_attribute`: Flexible typed product specifications without bloating `part`.
