# Zaiko Dual AI Architecture (Phase 2 Core Isolation Foundation)

## 1. Independent AI Agent Roles
Zaiko separates AI responsibilities into two isolated, optional local runtime slots behind `AiGatewayService` and `AiRuntimeManager`:

| Agent Role | Target Model (Phase 5) | Approx. Package | License | Runtime | Responsibility |
|---|---|---|---|---|---|
| `ARCHITECTURE_AI` | Qwen3.5-0.8B (INT4/INT8) | ~487 MB | Apache 2.0 | LiteRT-LM >= 0.20.0 | Technical supervision, diagnostics, architecture/config recommendations |
| `OPERATIONAL_AI` | Qwen3.5-2B (INT8) | ~1.97 GB | Apache 2.0 | LiteRT-LM | Inventory/procurement/supplier explanation and approval-gated action proposals |

## 2. Phase 2 Isolation Guarantees
- **Both models are disabled and unloaded by default** (`ai.models_enabled = false`) and no model weights are bundled in the APK.
- All core engines, services, database transactions, backups, and diagnostics operate 100% deterministically with both AI models disabled.
- Every AI request passes through `AiGatewayService`, which enforces:
  1. `PermissionService` actor-role authorization (`ARCHITECTURE_AI` vs `OPERATIONAL_AI`),
  2. `ConfigurationManager` global AI toggle,
  3. `AdaptiveResourceManager` live resource eligibility (`architectureAiPermitted` / `operationalAiPermitted`),
  4. `DiagnosticsManager` inference latency/outcome telemetry.
- Neither AI agent may execute raw SQL, modify schema, touch encryption keys, or bypass Use Cases.
