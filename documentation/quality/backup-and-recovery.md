# Zaiko Backup and Recovery Specification

## 1. Portable Encrypted Backup Pipeline
- Triggered through `BackupService` / `RunEncryptedBackupUseCase` / `BackupCoordinator`.
- Executes 9 deterministic steps:
  1. SQLite integrity verification (`PRAGMA quick_check`).
  2. WAL flush (`PRAGMA wal_checkpoint(TRUNCATE)`).
  3. Metadata & configuration snapshot assembly.
  4. Versioned JSON payload (`format_version`, `schema_version`, base64 snapshot + SHA-256).
  5. Portable PBKDF2WithHmacSHA256 (120,000 iterations) + AES-256-GCM encryption.
  6. Outer SHA-256 checksum computation.
  7. Atomic temp-file write + rename inside private sandbox (`zaiko_private/backups`).
  8. Dry-run restore verification validating format version, schema compatibility, password decryption, and inner/outer SHA-256 integrity.
  9. Ledger persistence in `backup_record` + persistent `BackupCompleted` event emission.

## 2. Resource Awareness
- Under low battery, severe thermal throttling, or low internal storage, `AdaptiveResourceManager` sets `delayNonEssentialBackups = true`, allowing `BackgroundTaskEngine` to defer scheduled non-essential backup workers while keeping user-initiated backups available.
