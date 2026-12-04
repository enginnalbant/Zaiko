# Zaiko Intelligence — Operational AI System

## 1. End-to-End Pipeline (`ZaikoAiOrchestrator`)
1. **Conversation & Screen Context Intake**: Captures live structured `ScreenContext` from `ScreenContextRegistry` (never pixel scraping) and multi-turn `ConversationWorkingContext`.
2. **Security & Governance Gate**: Runs `PromptInjectionGuard.inspectInput(...)` and checks Global Kill Switch / `L0`.
3. **Turkish NLU (`TurkishNluEngine`)**:
   - Turkish-aware lowercasing (`tr-TR`, handling `İ -> i`, `I -> ı`) and diacritic folding (`ç/ğ/ı/ö/ş/ü`).
   - Colloquial Turkish inventory synonyms (`stok bitti`, `malzeme geldi`, `ürün çıktı`, `elindeki miktar`, `tutarsızlık`).
   - Exact temporal disambiguation: `"geçen ay"` resolves to the previous **calendar month** (`1st 00:00 .. last day 23:59:59.999`), distinctly separate from `"son 30 gün"` (**rolling 30-day window**).
   - Multi-turn reference resolution (`"bu ürün"`, `"bunlar"`, `"ilk üçü"`, `"ilk 5"`).
4. **Structured Multi-Step Planning (`ReasoningPlannerEngine`)**:
   - Generates explicit step DAGs (`AiExecutionPlan`) validated via Kahn's topological sort for zero cycles and valid dependencies.
   - Supports multi-step Turkish commands (e.g., list critical products -> prepare stock-in draft for the first product).
5. **Manual Tool Execution (`ManualToolExecutor`)**:
   - Enforces `automaticToolCalling = false`.
   - Routes read tools through `ApplicationDataGateway` and write/correction drafts through `ApplicationCommandGateway`.
6. **Self-Verification (`ResponseVerificationEngine`)**:
   - Verifies response grounding against cited authoritative database sources and marks verification status transparently in the UI.

## 2. Operational Learning & Calibration (`AiLearningEngine`)
- Tracks `ACCEPTED`, `MODIFIED`, `REJECTED`, `DEFERRED`, `HELPFUL`, and `NOT_HELPFUL` feedback signals.
- Automatically suppresses noisy alert patterns after repeated rejections (`rejected >= 3` and acceptance ratio `< 25%`).
- Persists user preferences, 7-layer memory records, and forecast error evaluations.
- **Strictly NO on-device LLM weight fine-tuning**.

## 3. Native Precision Commerce UI Surfaces
- **`AiAssistantScreen`**: Global & contextual Turkish assistant with live context strip, starter chips, structured product/alert/graph/movement/health cards, Before/After approval draft cards (`Onayla ve Uygula` / `Reddet`), and feedback buttons.
- **`AiControlCenterScreen`**: Non-overridable safety switches, role & L0-L4 controls, module toggles, safe memory clearing (preserving stock history and audit ledger), and SHA-256 chain verifier.
- **`KnowledgeCoverageScreen`**: Module AI-readiness pipeline, FTS4 & Knowledge Graph counts, index rebuild trigger, Architecture Supervisor AI diagnostics, and evaluation runner.
