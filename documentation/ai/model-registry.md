# On-Device Model Lifecycle, Unified Gateway, Prompts, Workflows & AI Backup

## 1. Advanced AI Model Manager (`AiModelManager`, Section 38)
- **12 Explicit Lifecycle States**: `NOT_INSTALLED`, `DOWNLOADING`, `VERIFYING`, `INSTALLED`, `INITIALIZING`, `LOADED`, `READY`, `INFERENCE_ACTIVE`, `IDLE`, `UNLOADING`, `FAILED`, `DISABLED`.
- **Versioned Model Packages (`ai_model_package` in `zaiko_ai.db` Schema v2 via `AI_MIGRATION_1_2`)**: Tracks `modelId`, `version`, `licenseId`, `sha256Checksum`, `runtimeCompatibility`, `quantization`, `tokenizerVersion`, `chatTemplateVersion`, `toolCallingCompatible`, `storageSizeBytes`, `isActive`, and `isPreviousKnownGood`.
- **9-Step Atomic Replacement Workflow**:
  1. Download / storage validation -> 2. SHA-256 verification -> 3. Metadata check -> 4. Runtime compatibility check -> 5. Initialization test -> 6. Tool-calling compatibility check -> 7. Mark eligible -> 8. Atomic activation -> 9. Preserve previous known-good version for rollback.
- **Resource & Recovery Adaptation**: Enforces RAM, CPU, GPU, battery saver, thermal throttling, and low-storage policies; rolls back automatically to the previous known-good package after repeated runtime failures or falls back seamlessly to deterministic mode.
- **Safe Model Removal**: Removing an optional model package NEVER deletes inventory data, stock movement history, operational memories, or the append-only SHA-256 audit ledger.

## 2. Unified AI Gateway & Common `AIModelAdapter` (Section 39 & 47.4)
- `AIModelAdapter` (`OperationalAiModelAdapter` for Qwen3.5-2B, `ArchitectureAiModelAdapter` for Qwen3.5-0.8B) exposes `initialize()`, `generate(AIInferenceRequest)`, `cancel(requestId)`, `unload()`, and `getRuntimeStatus()`.
- `UnifiedAiGateway` enforces priority scheduling (`CRITICAL` > `HIGH` > `NORMAL` > `LOW` > `VERY_LOW`), request cancellation, Kill Switch blocking, and live `AiPerformanceMetrics` (inference duration, tool duration, retrieval duration, context tokens, fallback counts, cancellation counts).

## 3. Versioned Prompt & Dynamic Context Assembly (Sections 40–41)
- `PromptManagementEngine` persists versioned prompt layers (`ai_prompt_version`) and strictly rejects activation of untested or unapproved prompts (`UNTESTED_OR_UNAPPROVED_PROMPT_BLOCKED`). Selects only task-relevant module instructions per request.
- `DynamicContextAssemblyEngine` assembles 8 context layers (`SYSTEM`, `IDENTITY`, `SCREEN`, `TASK`, `KNOWLEDGE`, `EXECUTION`, `MEMORY`, `CONVERSATION`) with authority ranking (`AUTHORITATIVE_SQL` > `KNOWLEDGE_GRAPH` > `FTS_INDEX` > `CONVERSATION_SUMMARY`), deduplication, `<untrusted_data>` wrapping, and token budgets that NEVER truncate `SYSTEM` or `IDENTITY` security rules.

## 4. Durable Workflows, Outbox Reconciliation & AI Backup (Sections 42, 44, 46)
- `DurableWorkflowOrchestrator` persists 11-state multi-step tasks (`ai_workflow_task`) and per-step checkpoints (`ai_workflow_step`) with `idempotencyKey` deduplication.
- `AiKnowledgeReconciler` drains `EventOutbox` records, reconciles source entity versions against derived tables, and performs `safeRebuildDerivedKnowledge()` preserving protected audit logs, learning patterns, and preferences.
- `AiBackupCoordinator` exports SHA-256 verified sandbox archives (`AiBackupManifest`) of protected AI records while explicitly excluding large optional model binaries and rebuildable search/graph caches.
