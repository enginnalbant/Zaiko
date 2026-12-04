# Zaiko System Architecture

## 1. Architectural Direction

Zaiko is an offline-first, native Android inventory and procurement management platform built with Kotlin, Jetpack Compose (custom Material 3 tokens, no Liquid Glass), Room/SQLite, DataStore, WorkManager, and LiteRT-LM.

### Separation of Three Intelligences
1. **Application Intelligence (Architecture AI — Qwen3.5-0.8B, optional/on-demand)**: Supervises architecture health, engines, resource allocation, configuration, performance, and security diagnostics (read-only + policy-gated config proposals).
2. **Operational Intelligence (Zaiko AI — Qwen3.5-2B, optional/on-demand)**: Explains inventory, demand, procurement, and supplier state using verified data and prepares authorization-gated actions.
3. **Deterministic Business & Core Intelligence**: Authoritative relational data, transactional ledgers, calculations, forecasting, validation, and policy enforcement. Never requires an LLM to operate.

## 2. Target Layered Structure (Phase 2)

```text
Application Entry (ZaikoApplication / MainActivity)
  └── Application Core Controller (Lifecycle • Initialization • Readiness • Recovery • Shutdown)
        ├── Resource Engine (RAM, CPU, Storage, Battery, Thermal, GPU, Network, Trim)
        ├── Service Engine (10 Managed Shared Core Services)
        ├── Configuration Engine (10 Domains • 5 Profiles • Validation • Rollback)
        ├── Event Engine (Typed Events • Correlation • Persistent Outbox)
        ├── Performance & Diagnostics Engine (Structured Redacted Metrics & Health)
        ├── Lifecycle Engine (Component State Machine & Health)
        ├── Security Engine (Android Keystore • Private Sandbox • Redaction • Audit)
        └── Background Task Engine (WorkManager • Constraints • Retry • Cancellation)
  └── Shared Infrastructure Layer (Room SQLite • DataStore • Private Files • Encrypted Backup)
  └── Feature Modules (Reserved for Phase 3+: Dashboard, Inventory, Procurement, ...)
```

## 3. Language & Localization Boundary
- **Internal code, identifiers, database schemas, event codes, and documentation**: English.
- **All user-facing UI, notifications, diagnostics labels, and AI explanations**: Turkish (`tr-TR`).

## 4. Mandatory Development Rules Summary
- Native Kotlin + Jetpack Compose (Material 3 custom tokens, no Liquid Glass).
- Clean Architecture boundaries: `UI -> ViewModel -> UseCase -> Repository -> Room Database`.
- No duplicate shared engines or competing infrastructure in feature modules.
- No destructive Room migrations; all schema changes use versioned `Migration` objects.
- AI models never execute arbitrary SQL and never mutate critical records without policy + authorization.
- All core engines work offline and with both AI models disabled.
