# Zaiko Dual-AI & Enterprise On-Device Intelligence Architecture

## 1. Three-Intelligence Separation
Zaiko separates three distinct forms of intelligence to prevent hallucinations, unverified stock arithmetic, and unauthorized mutations:

1. **Application Intelligence (`Architecture Supervisor` — Technical AI)**:
   - Optional local model target: `Qwen3.5-0.8B` (`qwen3.5-0.8b-int4-int8`, LiteRT-LM).
   - Supervises core engines, database health, performance, security, backups, and AI infrastructure (`SupervisionArea.AI_INFRASTRUCTURE` — `zaiko_ai.db` integrity, indexing freshness, graph scale, SHA-256 audit chain integrity).
   - **Strict boundary**: Cannot modify `Zaiko Intelligence` permissions, disable governance locks, or execute business mutations.

2. **Operational Intelligence (`Zaiko Intelligence` — Business AI)**:
   - Optional local model target: `Qwen3.5-2B` (`qwen3.5-2b-int8`, LiteRT-LM) behind `OnDeviceModelAdapter` with 100% functional `DeterministicTurkishResponseAdapter` offline fallback.
   - Operates across all registered business modules via `AIModuleProvider`, `AICapabilityRegistry`, `ApplicationDataGateway`, `ApplicationCommandGateway`, and live `ScreenContextRegistry`.
   - **Strict boundary**: `automaticToolCalling = false` (enforced by `ManualToolExecutor`), zero raw SQL execution, zero direct Room DAO bypass, and all mutations strictly routed through approval-gated existing domain Use Cases.

3. **Deterministic Business Intelligence**:
   - Exact fixed-point integer stock quantities (`FixedQuantity.SCALE = 1_000L`), integer minor-unit currency (`MinorMoneyFormatter`), `StockStatusEngine`, and authoritative SQLite transactions in `zaiko_foundation.db` remain the sole source of truth for all calculations and operational state.

## 2. Dedicated AI Knowledge Database (`zaiko_ai.db`)
All AI-derived indices, graphs, conversations, memory layers, learning calibration, action drafts, and tamper-evident audit logs live in a dedicated Room + SQLite database (`ZaikoAiKnowledgeDatabase` — `zaiko_ai.db`), completely separate from the authoritative operational database (`ZaikoFoundationDatabase` — `zaiko_foundation.db`):

| Group | Tables | Rebuildable? |
|---|---|---|
| Registries | `ai_model_registry`, `ai_capability_registry`, `ai_tool_registry` | Yes (synced from providers & runtime) |
| Knowledge Index & FTS | `knowledge_document`, `knowledge_document_fts` (SQLite FTS4 `unicode61`), `knowledge_index_state` | Yes (rebuilt from `AIModuleProvider`) |
| Temporal Knowledge Graph | `graph_node`, `graph_edge` (`EXTRACTED`/`COMPUTED`/`INFERRED`/`CONFIRMED` + `validFromMs`/`validUntilMs`), `graph_evidence` | Yes (rebuilt from authoritative tables) |
| Multi-Layer Memory | `ai_conversation`, `ai_conversation_message`, `ai_user_preference`, `ai_memory_record` (7 layers) | User-clearable safely |
| Learning & Calibration | `ai_recommendation_record`, `ai_user_feedback`, `ai_learning_pattern`, `ai_forecast_evaluation` | Operational calibration (no LLM fine-tuning) |
| Approval Drafts | `ai_action_draft` | Operational workflow state |
| Immutable Audit Ledger | `ai_audit_event` (`H_n = SHA256(H_{n-1} \|\| Event_n)`) | **Strictly append-only (never cleared/mutated)** |

## 3. Four-Layer Hybrid Retrieval & Conflict Resolution
Implemented in `HybridRetrievalEngine`:
1. **Layer 1 — Authoritative SQL** (`ApplicationDataGateway` -> `InventoryQueryContract` -> `zaiko_foundation.db`): Always authoritative for live stock balances, statuses, and prices.
2. **Layer 2 — SQLite FTS4 Full-Text Search** (`knowledge_document_fts`): Diacritic-tolerant Turkish indexing (`TurkishTextNormalizer`).
3. **Layer 3 — Operational Temporal Knowledge Graph** (`traverseRelatedEntities`): Multi-hop BFS over active valid edges (`validUntilMs IS NULL OR validUntilMs > nowMs`) with provenance & evidence.
4. **Layer 4 — Optional Semantic Retriever** (`OptionalSemanticRetriever`): Decoupled extension interface defaulting to `NoOpSemanticRetriever` (avoids premature vector DB overhead).

**Conflict Resolution Rule**: Whenever Layer 2/3 cached metadata disagrees with Layer 1 live operational records, Layer 1 wins immediately and the corresponding index slice is flagged `STALE`.

## 4. Automatic Future Module Integration (`AIModuleProvider`)
Every future Zaiko feature module (Procurement, Suppliers, Analytics, Reporting) joins `Zaiko Intelligence` simply by implementing `AIModuleProvider` and registering with `AICapabilityRegistry`, automatically advancing through the readiness pipeline:
`REGISTERED -> CAPABILITIES_DECLARED -> INDEX_INITIALIZED -> GRAPH_LINKED -> TOOLS_VALIDATED -> AI_READY`.

## 5. Dual-Database, Dual-Graph & Four Logical Agent Roles (`zaiko_foundation.db` v4 + `zaiko_ai.db` v3)
1. **Two Physically Separate Graph Layers**:
   - **Verified Application Graph (`zaiko_foundation.db`)**: Maintained transactionally by `ApplicationGraphEngine` with `app_graph_nodes`, `app_graph_edges`, and `app_graph_edge_sources`. Uses bounded SQLite `WITH RECURSIVE` CTEs (depth clamp + cycle protection) and stores **zero AI confidence scores**.
   - **AI Knowledge Graph & Candidates (`zaiko_ai.db`)**: Stores temporal semantic relationships (`graph_node`, `graph_edge`, `graph_evidence`) plus unverified extracted edges in `ai_graph_candidates` (`CANDIDATE` -> `VALIDATED` -> user-confirmed `PROMOTED` or `REJECTED`).
2. **Controlled Asset & Document Indexing Pipeline**:
   - `AssetStorageEngine` stores files strictly under app-private `zaiko_assets/` with staged writes, SHA-256 verification, deduplication, and `HAS_ASSET` graph edges — zero binary BLOBs in SQLite.
   - `DocumentIndexingEngine` extracts and chunks text/metadata into `ai_document_chunks`, FTS4 `knowledge_document`, and `ai_indexed_resources` (`PARTIAL_METADATA_ONLY` fallback when binary content extractors are unavailable).
3. **Four Cooperating Logical AI Agent Roles (`AiAgentRolesCoordinator`)**:
   - **Zaiko Assistant (`Zaiko Asistan`)**: Turkish dialogue, screen/workflow guidance (`ApplicationScreenWorkflowRegistry`), dual-graph retrieval, and approval-gated action drafts.
   - **Data Curator (`Veri Küratörü`)**: Idempotent outbox draining via `ai_processed_source_events` (`UNIQUE(sourceInstallationId, eventId)`), resource registration, and document chunking.
   - **Knowledge Analyst (`Bilgi Analisti`)**: Deterministic validation of `ai_graph_candidates` endpoints and operational pattern inspection.
   - **Database Guardian (`Veritabanı Koruyucusu`)**: Dual-DB health checks (`DatabaseConnectionManager`), asset SHA-256 integrity checks, and `AiSelfCorrectionEngine` (repairs only derived AI structures and never alters authoritative business tables).

