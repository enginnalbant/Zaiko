# Zaiko Dependency & Engine Interaction Rules

## 1. Engine Interaction Rules (Blueprint Section 2.3)
1. **No Feature Dependencies in Core**: Core engines must never import or depend on feature-specific business logic (Dashboard, Inventory, Procurement, etc.).
2. **Single Shared Infrastructure**: Feature modules must consume services through `ServiceEngine` interfaces and must never initialize competing databases, configuration stores, notification engines, or background schedulers.
3. **Contract-Based Communication**: Services communicate through documented Kotlin interfaces and typed events (`EventDispatcher`).
4. **Resilience Without Workers**: Critical operations execute synchronously/transactionally in their Use Cases and never depend on WorkManager availability.
5. **Cancellable Optional Work**: Non-critical background tasks and optional AI inference must support immediate cancellation when resource pressure rises.
6. **Bounded Shared Resources**: Ring buffers (errors, logs, structured diagnostics, event replay) and in-memory caches enforce strict upper bounds.
7. **Failure Isolation**: A failure in an optional service or engine degrades only dependent capabilities and never crashes critical offline operations.
8. **Restricted AI Access**: Neither Architecture AI nor Operational AI may bypass `AiGatewayService`, `PolicyEngine`, or `PermissionService`, nor execute arbitrary SQL or access raw engine internals.

## 2. Enforced Layer Edges (`DependencyRegistry`)
- `UI -> VIEWMODEL`: Allowed
- `UI -> DATABASE`: Prohibited
- `VIEWMODEL -> USECASE`: Allowed
- `USECASE -> REPOSITORY`: Allowed
- `REPOSITORY -> DATABASE`: Allowed
- `CORE_ENGINE -> FEATURE_MODULE`: Prohibited
- `MODULE -> SERVICE_ENGINE`: Allowed
- `MODULE -> CONFIG_MANAGER`: Allowed
- `MODULE -> OTHER_MODULE_DIRECT`: Prohibited (must use contracts or domain events)
- `AI_SUPERVISOR -> DIAGNOSTICS_READ_ONLY`: Allowed
- `AI_SUPERVISOR -> CRITICAL_DATA_WRITE`: Prohibited
- `AI_OPERATIONAL -> AI_GATEWAY`: Allowed
- `AI_OPERATIONAL -> RAW_SQL_EXECUTION`: Prohibited
