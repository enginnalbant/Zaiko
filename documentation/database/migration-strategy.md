# Zaiko Database Migration Strategy

## 1. Core Principles
- Destructive fallback migrations (`fallbackToDestructiveMigration()`) are strictly prohibited across all build variants and phases.
- Every schema version increment must register an explicit `androidx.room.migration.Migration` inside `MigrationRegistry`.
- `MigrationRegistry.validateContinuity(targetVersion)` is enforced by `ArchitectureValidator` and unit tests so version gaps or cycles fail validation immediately.

## 2. Version History
| Version | Phase | Tables Added / Modified | Migration |
|---|---|---|---|
| v1 | Phase 1 | `schema_metadata`, `diagnostic_event`, `backup_record`, `optimization_audit` | Initial schema |
| v2 | Phase 2 | `event_outbox` (Core persistent event outbox with status/timestamp & eventType indices) | `MigrationRegistry.MIGRATION_1_2` |
| v3 | Phase 4 / Inventory Stage 1 | `part_category`, `unit_of_measure`, `stock_location`, `supplier`, `part`, `stock_item`, `stock_balance`, `stock_movement`, `supplier_part`, `part_attribute` | `MigrationRegistry.MIGRATION_2_3` |
| v4 | Dual-DB & Dual-Graph Infrastructure | `app_graph_nodes`, `app_graph_edges`, `app_graph_edge_sources`, `app_asset`, `app_asset_version`, `app_screen_registry`, `app_workflow_definition` | `MigrationRegistry.MIGRATION_3_4` |

### AI Knowledge Database (`zaiko_ai.db`) Migration History
| Version | Phase | Tables Added / Modified | Migration |
|---|---|---|---|
| v1 | Phase 5 Parts I–XI | Registries, FTS4 `knowledge_document`, temporal graph, 7-layer memory, learning, `ai_action_draft`, hash-chained `ai_audit_event` | Initial AI schema |
| v2 | Phase 5 Parts XII–XX | `ai_model_package`, `ai_prompt_version`, `ai_workflow_task`, `ai_workflow_step` | `AiDatabaseMigrationRegistry.AI_MIGRATION_1_2` |
| v3 | Dual-DB & Dual-Graph Infrastructure | `ai_indexed_resources`, `ai_processed_source_events`, `ai_graph_candidates`, `ai_document_chunks` | `AiDatabaseMigrationRegistry.AI_MIGRATION_2_3` |

## 3. Pre-Migration Safety
- Operational data backups use `BackupCoordinator` (WAL checkpoint + portable PBKDF2/AES-256-GCM + SHA-256) prior to schema upgrades when user data is present.
- Restore compatibility checks reject archives created by newer unsupported schema versions.
