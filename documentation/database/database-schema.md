# Zaiko Dual-Database & Dual-Graph Schema Architecture (`zaiko_foundation.db` v4 + `zaiko_ai.db` v3)

## 1. Physical Two-Database Isolation Strategy
Zaiko enforces strict physical separation between operational business facts and derived AI intelligence:

- **Application Database (`zaiko_foundation.db`, Schema `v4`)**: Authoritative business source of truth. Contains core operational state, immutable stock movement ledger, verified **Application Graph**, **Asset Storage Registry**, and searchable **Screen/Workflow Registries**. Must never store AI confidence scores or speculative inferences.
- **AI Database (`zaiko_ai.db`, Schema `v3`)**: Physically isolated intelligence database storing FTS4 indices, **AI Knowledge Graph**, unverified **Candidate Graph Relationships**, idempotent source event ledgers, document chunks, 7-layer memory, learning calibration, durable workflow checkpoints, versioned models/prompts, and hash-chained AI audit logs.

Both databases run SQLite WAL (`JournalMode.WRITE_AHEAD_LOGGING`) in production under the control of `DatabaseConnectionManager`, which exposes health metrics without ever passing raw `ZaikoFoundationDatabase` handles into AI packages.

---

## 2. Universal Record Identity (`zaiko://`)
`UniversalRecordIdentity` assigns canonical cross-database URIs of the form:
`zaiko://<entityType>/<localId>`
Supported entity segments include `product`, `stock-item`, `supplier`, `location`, `category`, `stock-movement`, `asset`, `document`, `report`, `screen`, `workflow`, and `module`.

---

## 3. Application Database (`zaiko_foundation.db` — Schema `v4`, 22 Tables)

### Core Infrastructure (`v1`–`v2`)
- `schema_metadata`: Schema version, architecture version, last SQLite integrity check.
- `diagnostic_event`: Bounded sanitized diagnostics log.
- `backup_record`: Portable encrypted backup archive ledger.
- `optimization_audit`: Policy-governed optimization and rollback audit trail.
- `event_outbox` (`v2`, `MIGRATION_1_2`): Durable transactional outbox for operational and infrastructure events.

### Inventory & Supplier Foundation (`v3`, `MIGRATION_2_3`)
- `part_category`: Hierarchical product categories (`parentCategoryId`, unique `code`).
- `unit_of_measure`: Units of measurement (`ADET`, `KUTU`, `PAKET`, `KG`, `M`, `allowsDecimal`).
- `stock_location`: Hierarchical warehouse locations (`parentLocationId`, unique `locationCode`).
- `supplier`: Supplier directory (`supplierCode`, currency, default lead time).
- `part`: Product catalog (`sku` UNIQUE, `primaryBarcode`, `normalizedSearchText`, milli-unit thresholds, minor-unit reference cost + ISO currency).
- `stock_item`: Physical stock lots separated from catalog (`partId`, `locationId`, `quantityOnHandMilli`, `quantityReservedMilli`, `status`).
- `stock_balance`: Transactional summary projection (`(partId, locationId)` UNIQUE) reconstructible from `stock_movement`.
- `stock_movement`: **Immutable append-only movement ledger** with UNIQUE `idempotencyKey`.
- `supplier_part`: Many-to-many product-supplier pricing, MOQ, pack size, and lead times.
- `part_attribute`: Typed product attributes.

### Verified Application Graph, Assets & Screen/Workflow Registries (`v4`, `MIGRATION_3_4`)
- `app_graph_nodes`: Verified business nodes keyed by `nodeId`, unique `entityGlobalId` (`zaiko://...`), `entityType`, `localEntityId`, `displayLabel`, `isActive`.
- `app_graph_edges`: Verified deterministic business edges (`BELONGS_TO_CATEGORY`, `STORED_AT_LOCATION`, `SUPPLIED_BY`, `MOVED_FROM`, `MOVED_TO`, `HAS_ASSET`, `PARENT_CATEGORY`, `PARENT_LOCATION`) with **zero AI confidence scores**.
- `app_graph_edge_sources`: Provenance records linking each verified edge back to authoritative `(sourceTable, recordId)`.
- `app_asset` & `app_asset_version`: Controlled Asset Storage Registry tracking file paths under app-private `zaiko_assets/`, MIME types, SHA-256 checksums, dimensions, ownership URIs, and OCR/barcode metadata. Large binary files are NEVER stored as SQLite BLOBs.
- `app_screen_registry`: Searchable UI screen metadata in `tr-TR` (`screenId`, `route`, `availableActionsJson`, `helpContentTr`).
- `app_workflow_definition`: Verified Turkish step-by-step workflow definitions (`wf_stock_in`, `wf_stock_out`, `wf_stock_adjustment`, `wf_stock_transfer`, `wf_create_product`, etc.).

**Bounded Recursive CTE Traversal**: `ApplicationGraphEngine.traverseMultiHopRecursive(...)` executes `WITH RECURSIVE graph_walk` SQL queries constrained by strict `maxDepth` (clamped `1..5`) and `instr(visited_path, ...) = 0` cycle detection.

---

## 4. AI Database (`zaiko_ai.db` — Schema `v3`, 27 Tables)
Includes `v1`–`v2` (registries, `knowledge_document` + `knowledge_document_fts`, `knowledge_index_state`, `graph_node`/`graph_edge`/`graph_evidence`, conversations, 7-layer memory, learning calibration, action drafts, append-only SHA-256 `ai_audit_event`, `ai_model_package`, `ai_prompt_version`, `ai_workflow_task`, `ai_workflow_step`) plus `v3` (`AI_MIGRATION_2_3`):
- `ai_indexed_resources`: Central URI resource registry (`sourceUri` UNIQUE, `resourceVersion`, `contentHash`, `indexProfile`, `indexStatus`).
- `ai_processed_source_events`: Idempotent outbox consumption ledger with UNIQUE index on `(sourceInstallationId, eventId)`.
- `ai_graph_candidates`: Isolated speculative/extracted relationships (`CANDIDATE`, `VALIDATED`, `PROMOTED`, `REJECTED`), keeping unverified AI guesses out of both verified `app_graph_edges` and confirmed `graph_edge`.
- `ai_document_chunks`: Extracted overlapping text chunks linked to `app_asset` URIs with extractor version & SHA-256 hashes.

---

## 5. Room 3 & SQLCipher Upgrade Readiness
- Current baseline targets Room `2.7.0` (`androidx.room.*`), AGP `9.1.1`, Kotlin `2.4.21`, KSP `2.3.14` because offline Robolectric SDK 36 and cached Maven repositories validate cleanly on `androidx.room:2.7.0`.
- Schema design (normalized tables, explicit non-destructive `Migration` chains, `DatabaseConnectionManager` abstraction, raw SQLite `openHelper` boundary) is directly compatible with a future Room 3 (`androidx.room3` + `BundledSQLiteDriver`) or SQLCipher (`SupportOpenHelperFactory`) migration without altering business repositories or AI gateways.
