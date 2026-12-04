# Zaiko Phase 1 Core Architecture Audit

## 1. Audit Scope & Purpose

This audit documents the existing Phase 1 foundation in `com.example.*` prior to Phase 2 (Core Optimization), maps every existing component to the Phase 2 blueprint requirements, and defines the exact non-breaking modifications needed to standardize Zaiko's shared core infrastructure.

## 2. Existing Phase 1 Inventory

| Area | Existing Component(s) | Current Responsibility | Phase 2 Readiness |
|---|---|---|---|
| Bootstrap & DI | `ZaikoApplication`, `DependencyContainer`, `StartupCoordinator` | Manual constructor DI, 7-step async startup sequence, `onTrimMemory` forwarding | **Partial** — lacks `ApplicationCoreController`, readiness gating, shutdown/recovery, failure isolation, and concurrency mutex |
| Lifecycle | `LifecycleManager`, `ComponentState`, `CoreComponent` | Flat map tracking component states (`UNINITIALIZED`..`FAILED`) | **Partial** — missing application-level lifecycle state machine and engine dependency ordering |
| Device & Resources | `DeviceIntelligenceEngine`, `AdaptiveResourceManager`, `CapabilityRegistry` | Live hardware snapshot (RAM, CPU cores, storage, battery, thermal, GLES, network) and Profile A/B/C budget calculation | **Partial** — missing memory-trim reaction, temp-file limits, backup delay flag, workload tracking, and dual-AI eligibility signals |
| Services | `ServiceRegistry` | Untyped string-keyed `ConcurrentHashMap<String, Any>` with 17 raw objects | **Incomplete** — missing typed `ServiceEngine`, service lifecycle/dependency contracts, and 6 of 10 required shared services (Notification, Logging, Validation, File, Search, Permission, plus unified AI Gateway) |
| Configuration | `ConfigurationManager`, `DataStoreConfigPersistence`, `InMemoryConfigPersistence` | 9 config domains, min/max & type validation, versioning, rollback stack | **Partial** — missing 10th domain (`NOTIFICATION`, `ANALYTICS`, `RESOURCE`), `UpdatePolicy`, compatibility metadata, and the 5 configuration profiles (`BALANCED`, `PERFORMANCE`, `BATTERY_SAVER`, `LOW_MEMORY`, `AI_RESTRICTED`) |
| Events | `EventDispatcher`, `CoreEvent`, `DomainEvent` | In-memory `MutableSharedFlow<CoreEvent>` with 6 core event types | **Incomplete** — missing `eventId`, `entityId`, `payloadVersion`, `correlationId`, and persistent event outbox storage |
| Background Tasks | `BackgroundTaskRegistry`, `WorkerCategory` | In-memory state table for 6 worker categories | **Incomplete** — no WorkManager integration, no scheduling/delay/retry/cancellation API, missing `REPORT_GENERATION` and split `AI_STOCK_ANALYSIS` / `ARCHITECTURE_ANALYSIS` categories |
| Diagnostics | `DiagnosticsManager`, `QueryMonitor`, `ErrorManager` | Startup duration, query latency averages, read-only snapshot, error ring buffer | **Partial** — missing structured JSON diagnostic event records, slow-query threshold alerting, cache utilization, storage/DB size tracking, AI inference metrics, background task metrics, and error frequency aggregation |
| Database | `ZaikoFoundationDatabase`, `DatabaseInfrastructureRepository`, `MigrationRegistry` | Room DB v1 with 4 infra tables (`schema_metadata`, `diagnostic_event`, `backup_record`, `optimization_audit`), non-destructive migration registry, WAL checkpoint | **Strong** — ready for non-destructive v1→v2 migration adding Core `event_outbox` table |
| Security & Backup | `SecurityEngine`, `BackupCoordinator`, `PortableBackupCrypto` | Keystore AES-256-GCM, PBKDF2 portable encrypted backups, SHA-256 verification, permission audit, log redaction | **Strong** — ready to wrap behind `BackupService` and `PermissionService` |
| AI Isolation | `AiRuntimeContracts`, `AiArchitectureSupervisor`, `PolicyEngine`, `OptimizationExecutor`, `StructuredRecommendationSchema` | Single-model contract (`qwen3-0.6b-int4`), rules-only supervisor, policy guardrail, audited rollbackable config executor | **Partial** — must generalize to dual independent AI slots (`ARCHITECTURE_AI` Qwen3.5-0.8B & `OPERATIONAL_AI` Qwen3.5-2B) behind `AiGatewayService`, both disabled/unloaded by default |
| Architecture Validation | `ArchitectureRegistry`, `ArchitectureValidator`, `DependencyRegistry` | Runtime manifest + 7 architecture checks + layer edge rules | **Partial** — update phase metadata to Phase 2, verify v1→v2 migration continuity, verify ServiceEngine & engine interaction rules |
| UI & Localization | `FoundationHostScreen`, `FoundationSections`, `FoundationViewModel`, `ZaikoTheme`, `TurkishLocalization` | Single Turkish (`tr-TR`) Material 3 console screen, no Liquid Glass, no business features | **Strong** — update badge/telemetry to surface Phase 2 core status without introducing premature feature modules |

## 3. Critical Gaps Identified in Phase 1

1. **Silent Bootstrap Failures**: `StartupCoordinator.runStep` swallows exceptions via `runCatching { ... }.isSuccess` without updating `LifecycleManager` to `FAILED`, without reporting to `ErrorManager`, and without gating dependent startup.
2. **Missing Shared Service Layer**: Future modules would be forced to invent their own logging, notifications, validation, file access, search normalization, authorization, or AI gateway calls.
3. **Ephemeral-Only Event Bus**: `EventDispatcher` drops events on process death; important operational and core events require durable outbox persistence.
4. **No Real Background Scheduler**: `BackgroundTaskRegistry` has no WorkManager integration, retry policy, delay scheduling, or centralized cancellation.
5. **Incomplete Configuration Profiles & Domains**: Hardware-driven configuration profiles (`Balanced`, `Performance`, `Battery Saver`, `Low Memory`, `AI Restricted`) and update policies are absent.
6. **Memory Trim Not Wired to Resource Engine**: `ZaikoApplication.onTrimMemory` notifies `EventDispatcher` and `AiRuntimeManager`, but does not update `AdaptiveResourceManager` cache/concurrency budgets or cancel optional background tasks.
7. **Unstructured Diagnostics**: Slow queries, task failures, AI latency, cache utilization, and storage growth are not captured as structured sanitized diagnostic records.
8. **Single-Model AI Contract**: `AiRuntimeContracts` assumes a single `qwen3-0.6b-int4` model instead of isolated dual AI slots (`Qwen3.5-0.8B` Architecture AI + `Qwen3.5-2B` Operational AI), both independently controllable and safely disabled.

## 4. Phase 2 Optimization Plan

1. Introduce **`ApplicationCoreController`** with deterministic lifecycle state machine, mutex-protected startup, critical vs. non-critical failure isolation, readiness gates, shutdown, and recovery.
2. Standardize **`ServiceEngine`** and implement all 10 documented shared service interfaces (`DatabaseService`, `ConfigurationService`, `NotificationService`, `LoggingService`, `ValidationService`, `FileService`, `BackupService`, `SearchService`, `PermissionService`, `AiGatewayService`).
3. Upgrade **`AdaptiveResourceManager`** (`ResourceEngine`) with memory-trim handling, temp-file limiting, backup deferral, workload tracking, and dual-AI eligibility budgets.
4. Upgrade **`DiagnosticsManager`** (`PerformanceDiagnosticsEngine`) with structured redacted JSON diagnostic events, slow-query detection, error frequency counters, cache/storage/DB/task/AI metrics.
5. Upgrade **`ConfigurationManager`** (`ConfigurationEngine`) to all 10 domains, `UpdatePolicy`, compatibility metadata, and 5 hardware-adaptive `ConfigProfile` presets with rollback support.
6. Upgrade **`EventDispatcher`** (`EventEngine`) with full event metadata (`eventId`, `entityId`, `payloadVersion`, `correlationId`) and persistent `EventOutboxEntity` via non-destructive Room `Migration(1, 2)`.
7. Introduce **`BackgroundTaskEngine`** backed by Android `WorkManager` (behind a testable `TaskSchedulerBackend`), supporting all 7 task categories, retries, delayed execution, constraint evaluation, and centralized cancellation.
8. Generalize **`AiRuntimeManager`** and **`AiGatewayService`** for dual independent AI agents (both disabled/unloaded by default) so the entire core operates with zero LLM dependency.
9. Expand unit & Robolectric integration test suites to verify every Phase 2 acceptance criterion independently without any feature-specific code.
