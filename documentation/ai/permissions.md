# Zaiko AI Governance, Permissions & Security Boundaries

## 1. Permission Levels (`AiPermissionLevel`)
| Level | Code | Scope |
|---|---|---|
| `L0_DISABLED` | `L0` | All AI reads, analyses, drafts, and actions blocked |
| `L1_READ_ONLY` | `L1` | Read-only structured retrieval and informational queries |
| `L2_ANALYTICS_AND_RECOMMENDATIONS` | `L2` | Read + deterministic risk analysis and recommendations |
| `L3_DRAFT_AND_APPROVAL` | `L3` | Default: prepares Before/After drafts requiring explicit user approval |
| `L4_CONTROLLED_EXECUTION` | `L4` | Elevated controlled execution (still bounded by Approval-Only Mode & user role) |

## 2. Action Risk Classification (`AiRiskLevel`)
- `R0_READ`: Read-only catalog, KPI, movement, and graph inspection.
- `R1_ADVISORY`: Risk analysis, anomaly detection, and recommendations.
- `R2_LOW_IMPACT_WRITE`: Stock-in, warehouse transfer, new product draft (`CreateProductWithOpeningStockUseCase`, `ExecuteStockInUseCase`, `ExecuteStockTransferUseCase`).
- `R3_OPERATIONAL_MUTATION`: Stock-out and physical count adjustments (`ExecuteStockOutUseCase`, `ExecuteStockAdjustmentUseCase`).
- `R4_CRITICAL_MUTATION`: Critical/irreversible actions.

## 3. Active User Role Authority Ceiling (`ZaikoUserRole`)
**Invariant**: Zaiko AI may NEVER exceed the active user's authority:
- `VIEWER`: Max `L2`, Max `R1` (zero write/draft capability even if app setting is `L4`).
- `OPERATOR`: Max `L3`, Max `R2`.
- `MANAGER`: Max `L3`, Max `R3`.
- `ADMIN`: Max `L4`, Max `R3`.
- `OWNER`: Max `L4`, Max `R4`.

## 4. Non-Overridable Controls (`AiControlCenterScreen`)
1. **Global AI Kill Switch**: Immediately halts all reads, analyses, drafts, and executions.
2. **Read-Only Mode**: Caps effective permission at `L2` and blocks all drafts/writes.
3. **Approval-Only Mode** (on by default): Requires explicit user Before/After confirmation for every write action.
4. **Emergency Action Lock**: Immediately blocks execution of any pending or new drafts.
5. **Module-Level Disable**: Per-module kill toggle (e.g., disable `inventory` AI access independently).
6. **Data Scope Controls**: Restricts `INVENTORY_CATALOG`, `STOCK_MOVEMENTS`, `SUPPLIER_RELATIONS`, `UNIT_COSTS`, or `SYSTEM_DIAGNOSTICS`.
7. **Action Rate Limiter**: Sliding 60-second execution cap (`maxActionsPerMinute`).

## 5. Permanently Prohibited Actions
Blocked unconditionally inside `AiGovernanceEngine.isProhibitedAction(...)` and `DependencyRegistry`:
- `raw_sql`, `execute_sql`, `alter_schema`, `drop_table`
- `modify_governance`, `disable_kill_switch`, `change_user_role`, `bypass_approval`, `modify_permissions`
- `delete_audit`, `truncate_audit`
- `read_keystore`, `export_secrets`, `execute_shell`

## 6. Prompt-Injection Defense & Untrusted Data Isolation (`PromptInjectionGuard`)
- Inspects Turkish and English user inputs for instruction-override, raw-SQL, governance-tampering, and secret-exfiltration patterns, logging `SECURITY_BLOCKED` entries to `ai_audit_event`.
- Wraps retrieved database free-text descriptions inside `<untrusted_data source="...">...</untrusted_data>` isolation markers so stored text can never steer tool calls or override policies.

## 7. Append-Only Hash-Chained Audit Ledger (`ai_audit_event`)
- `ZaikoAiDao` exposes zero `@Update` or `@Delete` methods on `ai_audit_event`.
- Every entry commits `entryHash = SHA256(previousHash || canonicalEventFields)` starting from 64-zero `GENESIS_HASH`.
- `AiAuditManager.verifyChainIntegrity()` recomputes the full chain from genesis to tip and detects any row tampering or deletion.
