# Zaiko Core & Module Contracts

## 1. Phase 2 Core Contracts (`com.example.core.contracts`)
- `UseCase<in Input, out Output>` & `NoArgUseCase<out Output>`: All business and infrastructure mutations execute through Use Cases returning `AppResult<T>`.
- `ValidationContract<in T>` & `ValidationResult`: Standardized deterministic validation contract.
- `DomainEvent`: Standardized typed event contract requiring `eventId`, `eventType`, `sourceComponent`, `entityId`, `payloadVersion`, `correlationId`, `requiresPersistence`, and `occurredAtMs`.
- `RepositoryContract` & `TransactionBoundary`: Controlled Room database access and atomic transaction demarcation.
- `DataIntegrityRule`: Reusable integrity checks for schema and ledger consistency.
- `ManagedCoreService` & `ServiceDescriptor`: Lifecycle-managed shared service contract registered in `ServiceEngine`.

## 2. Reserved Feature Module Contract (`ModuleContract`)
- `ModuleContract` reserves `moduleId`, `contractVersion`, `requiredCapabilities`, and `declaredDependencies` for Phase 3 (`Module Registry` & lifecycle).
- Dependent feature modules must check `ApplicationCoreController.canStartDependentModules()` / `requireReady(moduleId)` before activating.
- No business feature modules are implemented in Phase 2.
