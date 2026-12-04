# Zaiko Core Engines Specification (Phase 2)

## 1. Application Core Controller (`ApplicationCoreController`)
- Orchestrates deterministic startup, readiness verification, graceful shutdown, and failure recovery.
- Maintains explicit `ApplicationLifecycleState`: `UNINITIALIZED`, `INITIALIZING`, `READY`, `DEGRADED`, `RECOVERING`, `SHUTTING_DOWN`, `STOPPED`, `FAILED`.
- Guards startup with a `Mutex` so concurrent bootstrap calls are idempotent.
- Isolates non-critical engine failures (`DEGRADED`) from critical infrastructure failures (`FAILED`), and gates dependent module startup via `canStartDependentModules()` / `requireReady()`.

## 2. Resource Management Engine (`AdaptiveResourceManager`)
- Monitors RAM, CPU cores & active workload pressure, internal storage, battery & charging state, thermal state (API 29+ with safe fallback on API 24-28), GPU (GLES 3.1+), and network connectivity via Android-supported APIs without tight polling loops.
- Reacts to `onTrimMemory(level)` by lowering cache budgets, suspending optional AI inference, and signaling optional background work deferral.
- Exposes adaptive flags: `inMemoryCacheLimitMb`, `maxConcurrentBackgroundJobs`, `maxDbParallelQueries`, `aiInferencePermittedNow`, `architectureAiPermitted`, `operationalAiPermitted`, `suspendNonCriticalMaintenance`, `delayNonEssentialBackups`, `limitTemporaryFiles`.

## 3. Service Management Engine (`ServiceEngine`)
Manages 10 typed shared services, each implementing `ManagedCoreService` with explicit dependencies, lifecycle state, and health check:
1. `DatabaseService` (`core.service.database`) — controlled Room access & transactions.
2. `ConfigurationService` (`core.service.configuration`) — centralized validated settings & profiles.
3. `NotificationService` (`core.service.notification`) — in-app/system notifications with duplicate suppression and review status.
4. `LoggingService` (`core.service.logging`) — centralized redacted structured logs.
5. `ValidationService` (`core.service.validation`) — shared input & domain validation primitives + validator registry.
6. `FileService` (`core.service.file`) — private sandbox file I/O with path-traversal protection and low-storage temp guard.
7. `BackupService` (`core.service.backup`) — portable encrypted backup & restore verification.
8. `SearchService` (`core.service.search`) — Turkish-aware text normalization, tokenization, and pluggable search providers.
9. `PermissionService` (`core.service.permission`) — role/capability authorization gateway + Android OS permission audit.
10. `AiGatewayService` (`core.service.ai_gateway`) — permission- and resource-gated access to dual AI agents (`ARCHITECTURE_AI` and `OPERATIONAL_AI`), safely operable when both models are disabled.

## 4. Performance & Diagnostics Engine (`DiagnosticsManager`)
- Records structured, redacted `StructuredDiagnosticRecord` entries (exportable to JSON matching `event_type`, `component`, `severity`, `duration_ms`, `timestamp`).
- Tracks all 10 mandated health signals: startup duration, DB query latency & slow queries, failed DB transactions, memory usage, background task execution, AI inference performance, error frequencies by component/severity, cache utilization, sandbox storage size, and DB size.
- Redacts passwords, keys, tokens, and secrets before storage or export.

## 5. Configuration Engine (`ConfigurationManager`)
- Covers all 10 configuration domains: `APPLICATION`, `DEVICE`, `RESOURCE`, `DATABASE`, `SECURITY`, `BACKUP`, `NOTIFICATION`, `AI`, `ANALYTICS`, `FEATURE`.
- Every setting defines unique key, type, default value, validation bounds, version, API compatibility, `UpdatePolicy`, and rollback strategy.
- Supports 5 adaptive profiles (`BALANCED`, `PERFORMANCE`, `BATTERY_SAVER`, `LOW_MEMORY`, `AI_RESTRICTED`) with automatic hardware selection and user-permitted switching + rollback.

## 6. Event Engine (`EventDispatcher`)
- Every `DomainEvent` / `CoreEvent` includes `eventId`, `eventType`, `occurredAtMs`, `sourceComponent`, `entityId`, `payloadVersion`, `correlationId`, and `requiresPersistence`.
- Important events are persisted to the `event_outbox` Room table (non-destructive schema v2) or an injectable `EventOutboxStore` for independent unit testing.

## 7. Background Task Engine (`BackgroundTaskEngine` + `BackgroundTaskRegistry`)
- Built on Android `WorkManager` via an injectable `TaskSchedulerBackend` (`WorkManagerTaskSchedulerBackend` in production, `InMemoryTaskSchedulerBackend` in JVM tests).
- Supports all 7 task categories: `ESSENTIAL_DATA_MAINTENANCE`, `BACKUP_AND_VERIFICATION`, `AI_STOCK_ANALYSIS`, `ARCHITECTURE_ANALYSIS`, `CACHE_CLEANUP`, `REPORT_GENERATION`, `OPTIONAL_SYNCHRONIZATION`.
- Enforces resource constraints, delayed execution, exponential retry metadata, and centralized cancellation (including cancelling optional tasks under critical memory/thermal/battery pressure).
