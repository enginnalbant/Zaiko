# On-Device Model Registry & LiteRT-LM Runtime Isolation

## 1. Isolated Model Slots (`AiRuntimeContracts.kt`)
Zaiko registers two independent optional local model slots persisted in `ai_model_registry` (`zaiko_ai.db`):

| Agent Role | Model ID | Runtime | Min Version | Published Size | Peak RAM Budget | License |
|---|---|---|---|---|---|---|
| `architecture_ai` | `qwen3.5-0.8b-int4-int8` | LiteRT-LM | `0.20.0` | 487 MiB | 1,800 MiB | Apache-2.0 |
| `operational_ai` | `qwen3.5-2b-int8` | LiteRT-LM | `0.20.0` | 2,017 MiB | 3,400 MiB | Apache-2.0 |

## 2. Offline-First & Zero-Bundled-Weights Guarantee
- No model weights are bundled in the APK (`allowsExecutableCodeDownload = false`, `requiresSha256Verification = true`).
- Both models default to `DISABLED` / `NOT_INSTALLED` so cold startup is never blocked and entry-level Android devices remain fast and responsive.
- `ZaikoAiOrchestrator` talks exclusively to the swappable `OnDeviceModelAdapter` interface (`DeterministicTurkishResponseAdapter` by default), ensuring 100% functional Turkish operational intelligence, hybrid retrieval, graph traversal, and approval-gated workflows with zero LLM dependency.
- Memory pressure signals (`onMemoryPressure(trimLevel)`) immediately transition runtime slots to `SUSPENDED_RESOURCE_PRESSURE`.
