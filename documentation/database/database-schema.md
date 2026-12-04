# Zaiko Database Schema (Phase 2 Core Infrastructure)

## 1. Current Schema Version: `v2`
Database name: `zaiko_foundation.db` (Room + SQLite, offline-first, non-destructive migrations only).

> **Phase Scope Note**: Business feature tables (Inventory, Procurement, Suppliers, Analytics projections) are intentionally excluded in Phase 2 and will be introduced in Phase 4 via versioned migrations.

## 2. Core Infrastructure Tables

### `schema_metadata` (v1+)
Tracks current schema version, architecture version, and last SQLite `PRAGMA quick_check` status/timestamp.

### `diagnostic_event` (v1+)
Bounded operational diagnostic log (`category`, `severity`, `eventCode`, `component`, `metricValue`, `durationMs`, `sanitizedSummary`, `occurredAtMs`). Pruned to retain the latest 200 entries.

### `backup_record` (v1+)
Ledger of portable encrypted backups (`archiveId`, `formatVersion`, `schemaVersion`, `filePath`, `sizeBytes`, `sha256Hex`, `encrypted`, `verificationStatus`, `createdAtMs`).

### `optimization_audit` (v1+)
Audit trail of AI/Supervisor configuration optimization proposals, PolicyEngine verdicts, applied changes, and rollbacks.

### `event_outbox` (v2 — added via `MigrationRegistry.MIGRATION_1_2`)
Durable persistent outbox for important core and operational events (`eventId`, `eventType`, `sourceComponent`, `entityId`, `payloadVersion`, `correlationId`, `payloadJson`, `status`, `occurredAtMs`, `processedAtMs`). Indexed on `(status, occurredAtMs)` and `(eventType)`.
