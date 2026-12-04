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

## 3. Pre-Migration Safety
- Operational data backups use `BackupCoordinator` (WAL checkpoint + portable PBKDF2/AES-256-GCM + SHA-256) prior to schema upgrades when user data is present.
- Restore compatibility checks reject archives created by newer unsupported schema versions.
