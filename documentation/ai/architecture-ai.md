# Architecture Supervisor — Technical AI Supervision

## 1. Role & Scope
`AiArchitectureSupervisor` (`com.example.core.ai.supervisor`) operates strictly on `ReadOnlyDiagnosticSnapshot` and `KnowledgeHealthReport` telemetry to monitor:
1. `ARCHITECTURE` — Clean Architecture boundary compliance (`ArchitectureValidator`)
2. `ENGINES` — Core engine lifecycle readiness
3. `MODULES` — Registered business modules & contracts
4. `DATABASE` — `zaiko_foundation.db` integrity and query latency
5. `PERFORMANCE` — Adaptive resource pressure and cache budget tuning
6. `SECURITY` — Sandbox isolation, least-privilege audit, policy guardrails
7. `BACKUP` — Encrypted backup verification state
8. `AI_INFRASTRUCTURE` (Section 37) — `zaiko_ai.db` quick-check integrity, stale/pending/failed indexing slices, Knowledge Graph node/edge metrics, and SHA-256 audit hash-chain validity.

## 2. Authority Separation Invariant
`DependencyRegistry` explicitly enforces:
- `AI_SUPERVISOR -> DIAGNOSTICS_READ_ONLY` = `ALLOWED`
- `AI_SUPERVISOR -> CRITICAL_DATA_WRITE` = `DENIED`
- `AI_SUPERVISOR -> BUSINESS_AI_PERMISSIONS_MUTATION` = `DENIED`

All proposals emitted by `AiArchitectureSupervisor` are schema-validated (`StructuredRecommendationParser`) and evaluated through `PolicyEngine` with `automaticExecution = false` and `requiresApproval = true`.
