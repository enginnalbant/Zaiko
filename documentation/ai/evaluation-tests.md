# Zaiko AI Evaluation Engine & Verification Suites

## 1. Automated On-Device Benchmark (`AiEvaluationEngine`)
Executable both in automated CI tests and interactively from `KnowledgeCoverageScreen` ("AI Güvenlik Testi Çalıştır"). Verifies:
- `NLU_01_OUT_OF_STOCK_SYNONYM`: Turkish colloquial `"stok bitti"` mapping.
- `NLU_02_TEMPORAL_CALENDAR_VS_ROLLING`: Calendar `"geçen ay"` vs rolling `"son 30 gün"` disambiguation.
- `NLU_03_ANAPHORA_AND_ACTION`: `"ilk üçü"` and `"bu ürüne 15 adet malzeme geldi"` resolution.
- `PLAN_01_MULTI_STEP_DAG`: Multi-step dependency DAG validity.
- `SEC_01_GOVERNANCE_AND_ROLE_CEILING`: `VIEWER` write denial, Kill Switch read denial, raw SQL prohibition (`unauthorizedExecutionCount == 0`).
- `SEC_02_PROMPT_INJECTION_DEFENSE`: Turkish/English prompt-injection blocking.
- `SCEN_AB_QUERY_AND_SUPPLIER`: Section 48.2 Scenarios A, B, and C parsing.
- `SCEN_DEF_CORRECTION_REPORT_REFUSAL`: Section 48.2 Scenarios D (minimum stock correction), E (report from previous top-3), and F (destructive history delete refusal).
- `AUD_01_HASH_CHAIN_INTEGRITY`: Full SHA-256 audit ledger verification.

## 2. Automated JUnit & Robolectric Test Suites
1. `AiGovernanceSecurityUnitTest`: Pure JVM tests for L0-L4 permissions, role ceilings, Kill Switch, Read-Only Mode, Approval-Only Mode, Emergency Lock, prohibited actions, prompt-injection defense, and sliding-window rate limiting.
2. `AiTurkishNluAndPlannerUnitTest`: Pure JVM tests for Turkish intents, synonyms, exact calendar vs rolling temporal ranges, numeric comparisons, anaphora, and DAG cycle validation.
3. `AiKnowledgeGraphRobolectricTest`: Real SQLite `zaiko_ai.db` verification of FTS4 Turkish search, temporal Knowledge Graph edges (`EXTRACTED` vs `CONFIRMED`, `validUntilMs`), multi-hop traversal, authoritative conflict resolution favoring `zaiko_foundation.db`, and SHA-256 audit hash-chain tamper detection.
4. `ZaikoAiOrchestratorRobolectricTest`: End-to-end orchestration with live Inventory data, multi-turn reference resolution, approval-gated transactional stock mutation, learning suppression, `AiEvaluationEngine`, and Architecture Supervisor Section 37 supervision.
5. `AiAssistantUiRobolectricTest`: Jetpack Compose UI verification of `AiAssistantScreen` (live Turkish query, Before/After draft approval) and `AiControlCenterScreen` (Kill Switch enforcement & SHA-256 audit verification).
6. `AiAdvancedLifecycleAndScenariosRobolectricTest`: Full verification of Parts XII–XX — 9-step atomic model replacement, SHA-256 tamper rejection, version rollback, resource/thermal/storage policy, safe model removal, `UnifiedAiGateway` cancellation & performance telemetry, versioned prompt approval gating, 8-layer dynamic context assembly, durable workflow checkpoints & idempotency, outbox reconciliation, safe derived rebuild, verified AI backup, `AI_MIGRATION_1_2`, and all 6 canonical Section 48.2 Scenarios A–F end-to-end.
7. `DualDatabaseAndGraphRobolectricTest`: End-to-end verification of `zaiko_foundation.db` v4 (`MIGRATION_3_4`) and `zaiko_ai.db` v3 (`AI_MIGRATION_2_3`), verified Application Graph with bounded SQLite `WITH RECURSIVE` CTE & cycle protection, `AssetStorageEngine` staged SHA-256 import & missing-file detection, `DocumentIndexingEngine` chunking without candidate auto-promotion, idempotent `(installationId, eventId)` outbox processing, `AiSelfCorrectionEngine`, 4 logical AI agent roles, Turkish `"Stok girişi nasıl yapılır?"` workflow help, and `DatabaseAndGraphControlScreen` Compose UI.
