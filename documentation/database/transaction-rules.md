# Zaiko Transaction & Consistency Rules

## 1. Access Boundary
- Room (`ZaikoFoundationDatabase`) wrapped by `DatabaseInfrastructureRepository` / `DatabaseService` is the sole supported entry point for database persistence.
- No UI composable, ViewModel, or AI agent may access DAOs directly or execute arbitrary SQL.

## 2. Transaction Guarantees
- All multi-step state mutations execute inside `TransactionBoundary.runInTransaction { ... }` (`database.withTransaction`).
- On failure, the entire transaction rolls back, `ErrorManager` records a redacted error, `QueryMonitor` increments `failedQueries`, and callers receive `AppResult.Failure`.
- WAL checkpoints (`PRAGMA wal_checkpoint(TRUNCATE)`) flush pending writes before consistent encrypted backups.
- `PRAGMA quick_check` integrity validation runs on demand and before every backup.

## 3. Event Outbox Consistency
- Important core/operational events persist to `event_outbox` with `status = 'PENDING'` and transition to `status = 'PROCESSED'` with `processedAtMs` only after downstream acknowledgement.
