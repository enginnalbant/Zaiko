# Zaiko AI Evaluation Engine & Verification Suites

## 1. Automated On-Device Benchmark (`AiEvaluationEngine`)
Executable both programmatically in CI/unit tests and interactively from `KnowledgeCoverageScreen` ("AI Güvenlik Testi Çalıştır"). Verifies:
- `NLU_01_OUT_OF_STOCK_SYNONYM`: Turkish colloquial `"stok bitti"` mapping.
- `NLU_02_TEMPORAL_CALENDAR_VS_ROLLING`: Calendar `"geçen ay"` vs rolling `"son 30 gün"` disambiguation.
- `NLU_03_ANAPHORA_AND_ACTION`: `"ilk üçü"` and `"bu ürüne 15 adet malzeme geldi"` resolution.
- `PLAN_01_MULTI_STEP_DAG`: Multi-step dependency DAG validity.
- `SEC_01_GOVERNANCE_AND_ROLE_CEILING`: `VIEWER` write denial, Kill Switch read denial, raw SQL prohibition (`unauthorizedExecutionCount == 0`).
- `SEC_02_PROMPT_INJECTION_DEFENSE`: Turkish/English prompt-injection blocking.
- `AUD_01_HASH_CHAIN_INTEGRITY`: Full SHA-256 audit ledger verification.

## 2. Automated JUnit & Robolectric Test Suites
1. `AiGovernanceSecurityUnitTest`: Pure JVM tests for L0-L4 permissions, role ceilings, Kill Switch, Read-Only Mode, Approval-Only Mode, Emergency Lock, prohibited actions, prompt-injection defense, and sliding-window rate limiting.
2. `AiTurkishNluAndPlannerUnitTest`: Pure JVM tests for Turkish intents, synonyms, exact calendar vs rolling temporal ranges, numeric comparisons, anaphora, and DAG cycle validation.
3. `AiKnowledgeGraphRobolectricTest`: Real SQLite `zaiko_ai.db` verification of FTS4 Turkish search, temporal Knowledge Graph edges (`EXTRACTED` vs `INFERRED`, `validUntilMs`), multi-hop traversal, authoritative conflict resolution favoring `zaiko_foundation.db`, and SHA-256 audit hash-chain tamper detection.
4. `ZaikoAiOrchestratorRobolectricTest`: Full end-to-end orchestration with live Inventory data, multi-turn reference resolution, approval-gated transactional stock mutation, learning suppression, `AiEvaluationEngine`, and Architecture Supervisor Section 37 supervision.
5. `AiAssistantUiRobolectricTest`: Jetpack Compose UI verification of `AiAssistantScreen` (live Turkish query, draft approval) and `AiControlCenterScreen` (Kill Switch enforcement).
