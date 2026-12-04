# Zaiko Security Requirements (Phase 2)

## 1. Storage & Cryptography
- All application files, databases, backups, and downloaded AI models reside in Android private sandbox storage (`context.filesDir`).
- `CoreFileService` enforces canonical path containment checks to prevent path traversal outside the app sandbox.
- Device-local secrets use Android Keystore AES-256-GCM (`SecurityEngine`).
- Cross-device portable backups use PBKDF2WithHmacSHA256 (120,000 iterations) + AES-256-GCM + SHA-256 outer & inner integrity verification (`PortableBackupCrypto` / `BackupCoordinator`).

## 2. Diagnostic & Log Redaction
- `SecurityEngine.redactSensitiveLog`, `ErrorManager`, `CoreLoggingService`, and `DiagnosticsManager` redact `password`, `parola`, `sifre`, `token`, `secret`, and `key` values before persisting or exposing any diagnostic record.

## 3. Authorization & Least Privilege
- Android OS permissions follow least privilege (no broad external storage permissions; audited by `SecurityEngine`).
- Internal authorization is enforced centrally by `CorePermissionService` across actor roles (`SYSTEM_CORE`, `USER_OPERATOR`, `ARCHITECTURE_AI`, `OPERATIONAL_AI`).
- AI agents have strictly isolated permission sets and cannot execute raw SQL, alter database schema, modify encryption keys, or delete historical records.
