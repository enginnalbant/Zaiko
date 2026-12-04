# Zaiko Architecture Decision Records (ADRs)

## ADR-001: Modular Monolith with Clean Architecture Boundaries
- **Status**: Accepted
- **Decision**: Use a single Android application with strict package/contract boundaries and automated architecture validation rather than premature Gradle micro-modules or distributed plugins.
- **Rationale**: Keeps build speed high and offline-first transactional consistency simple while preserving clean module isolation.

## ADR-002: Non-Destructive Room Migrations with Core Event Outbox (Schema v1 → v2)
- **Status**: Accepted (Phase 2)
- **Decision**: Add `event_outbox` as a Core infrastructure table via explicit `Migration(1, 2)` and strictly disallow `fallbackToDestructiveMigration()`.
- **Rationale**: Important operational and core events must survive process termination (Section 2.2.F) while maintaining zero data loss across upgrades.

## ADR-003: Dual Independent Optional AI Agents Behind AiGatewayService
- **Status**: Accepted (Phase 2)
- **Decision**: Represent `ARCHITECTURE_AI` (Qwen3.5-0.8B) and `OPERATIONAL_AI` (Qwen3.5-2B) as independent optional runtime slots behind `AiGatewayService`, both unloaded and disabled by default until explicitly installed and permitted by device resources and user policy.
- **Rationale**: Guarantees 100% deterministic offline operation on low-resource Android devices and prevents LLM failures from blocking operational workflows.

## ADR-004: Injectable Backends for Core Infrastructure Testing
- **Status**: Accepted (Phase 2)
- **Decision**: Abstract WorkManager (`TaskSchedulerBackend`), DataStore (`ConfigPersistenceStore`), Event Outbox (`EventOutboxStore`), and Device Telemetry (`DeviceIntelligenceEngine`) behind interfaces with lightweight in-memory test doubles.
- **Rationale**: Enables fast, deterministic JVM unit tests for every core engine without requiring Android emulators or feature-specific code.
