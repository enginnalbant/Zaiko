# Zaiko Testing Strategy (Phase 2)

## 1. Core Independence Principle
Every Phase 2 core engine and shared service must be testable independently on the JVM without requiring feature-specific business logic, UI screens, network access, or loaded AI models.

## 2. Test Layers
1. **Pure JVM Unit Tests** (`FoundationCoreUnitTest`, `Phase2CoreOptimizationUnitTest`):
   - `AdaptiveResourceManager`: hardware profiles A/B/C, thermal/battery/storage throttling, `onTrimMemory`, dual-AI eligibility gates.
   - `ConfigurationManager`: 10 domains, validation bounds, update policies, API compatibility, 5 profiles (`BALANCED`, `PERFORMANCE`, `BATTERY_SAVER`, `LOW_MEMORY`, `AI_RESTRICTED`), rollback.
   - `EventDispatcher`: typed event envelope (`eventId`, `entityId`, `payloadVersion`, `correlationId`), persistent outbox integration (`InMemoryEventOutboxStore`).
   - `ServiceEngine` & 10 Shared Services: topological dependency resolution, missing/cyclic dependency rejection, failure isolation, Turkish search normalization, sandbox path-traversal protection, log redaction, notification duplicate suppression, permission authorization, AI gateway disabled fallback.
   - `BackgroundTaskEngine`: all 7 categories, constraint deferral, retry policy, delayed execution, single & bulk optional task cancellation.
   - `DiagnosticsManager`: structured redacted JSON diagnostic records, slow-query tracking, error frequency aggregation, cache/storage/DB/AI/task metrics.
   - `ApplicationCoreController`: deterministic startup, readiness gating, failure isolation, degraded vs failed state, recovery, graceful shutdown.
2. **Robolectric Android Integration Tests** (`FoundationIntegrationRobolectricTest`, `Phase2CoreIntegrationRobolectricTest`):
   - Room SQLite schema v2 + non-destructive `Migration(1, 2)` verification (`event_outbox` creation preserving v1 data).
   - Full `ApplicationCoreController` + `DependencyContainer` + `ServiceEngine` initialization with both AI models disabled.
   - Encrypted portable backup & tamper verification.
   - End-to-end event persistence into Room `event_outbox`.
   - `ArchitectureValidator` verifying Phase 2 boundary rules, migration continuity, and zero premature business tables.
