# Zaiko Multi-Platform & Systems 11–21 Architecture Decision Records (ADRs) & Runbook

## 1. Executive Architecture Rules
1. **One Shared Domain Capability + Platform Adapters:** Shared business meaning (data models, validation, state transitions, permissions, exact decimal math, event contracts) lives in `@zaiko/domain-core` with verified Kotlin (`app/src/main/java/com/example/core/systems/`) and Rust (`apps/windows/src-tauri/src/systems_11_21.rs`) parity.
2. **Authoritative Database Isolation:** `zaiko_central_app.db` / PostgreSQL Operational DB is the single accepted source of truth. `zaiko_central_ai.db` / `zaiko_ai.db` is strictly isolated and rebuildable; AI never executes arbitrary SQL or direct operational writes.
3. **Non-LWW Critical Invariants:** Stock issues (`409 STOCK_INSUFFICIENT`), financial payment postings (immutable once `posted`, corrections via reversal only), double-entry accounting journals (`Total Debits === Total Credits`, closed periods rejected), and simultaneous task completion/cancellation (`409 TASK_VERSION_CONFLICT`) never silently apply Last-Write-Wins.
4. **Offline Command State Machine:** `Draft -> Queued -> Sending -> Accepted | Rejected | NeedsReview -> Reconciled`. Offline stock defaults to **Policy A (Online Confirmation Required)**; offline operations stay visibly pending until central acceptance.
5. **Barcode/QR Safety (System 21):** `SmartIdentifierInput` opens the keyboard by default, exposes a separate adjacent Camera button, supports optional foreground-only `KEYCODE_CAMERA` with non-blocking fallback, supports USB/Bluetooth HID Enter suffix without auto-submitting stock movements, blocks external `http(s)://` URLs, disambiguates `multiple_matches`, and never silently commits a stock movement on scan.

## 2. Systems 11–21 Implementation Coverage Matrix
| System | Shared JS Core | Central Backend API + SQLite/PG | Web & Windows Shared UI | Android Native Kotlin + Compose |
|---|---|---|---|---|
| 11. Smart Notifications | Policy, Quiet Hours, Dedupe, Templates, Deliveries, Digest | `/v1/notifications/*`, `/v1/devices/*/notification-endpoints` | Inbox, Read/Snooze, Delivery count, Preferences | `SmartNotificationPolicyEngine`, Hub view |
| 12. Smart Calendar | DST-safe IANA RRULE, Overlap conflicts, ICS export | `/v1/calendar/events`, `/v1/calendar/export.ics` | Source-linked calendar list + ICS download | `SmartCalendarEngine` |
| 13. Smart Reminders | Allowlisted Condition DSL, Non-corrupting Snooze | `/v1/reminders/*` (snooze/trigger -> notification) | Reminder cards, 30dk snooze, manual trigger | `SmartReminderEngine`, Hub controls |
| 14. Smart Todo / Tasks | State Machine, DFS Cycle Guard, Mandatory Checklist, Version Conflict | `/v1/tasks/*` (transition, dependencies, checklist toggle) | Task creator & mandatory checklist toggles | `SmartTaskEngine`, Hub controls |
| 15. Smart Widgets | 11-item Declarative Catalog, Role Presets, Permission Filter | `/v1/widgets/dashboard`, `/v1/widgets/layout` | Live Role Switcher (`Owner`..`Viewer`) widget grid | `SmartWidgetProjectionEngine`, Role filter chips |
| 16. Smart Calculations | Exact `BigInt` KDV, `HALF_UP`/`HALF_EVEN`/`TOWARD_ZERO`, Landed Cost, WAC, EOQ/ROP, Units, Safe AST | `/v1/calculations/evaluate` (envelope + trace) | Interactive KDV, Margin, EOQ/ROP, Pack & AST studio | `SmartCalculationEngine` |
| 17. Smart Finance | Account/Tx lifecycle, Double-pay guard, Labeled Cashflow Forecast | `/v1/finance/overview`, `/v1/finance/payments/*` | Accounts, Forecast, Draft -> Approve -> Post workflow | `SmartAccountingAndFinanceEngine` |
| 18. Accounting & Cari | Multi-role Partners, Derived Cari Balance, Aging, Double-Entry, Period Close, Reversal | `/v1/accounting/overview`, `/v1/accounting/journals/*`, `/periods/*/close` | Cari Aging, Balanced Journal creator, Reversal button | `SmartAccountingAndFinanceEngine` |
| 19. Smart Inventory | Availability (onHand-reserved), Balanced Transfers, Policy A/B/C, ABC, Stocktake | `/v1/inventory/analytics`, `/stock/reserve`, `/stocktake`, `/v1/sync/push` | Full Inventory Workspace + Stock Wizards | Existing Inventory + `Systems11To21Engines` |
| 20. Smart Procurement | Landed-cost Quote Normalization, Separation of Duties, 3-Way Match, Scorecard | `/v1/procurement/*` (requests, compare, receipts -> atomic stock sync, match) | Procurement & 3-Way Match Evaluator | `validateThreeWayMatch` |
| 21. Barcode & QR | Opaque JSON QR (`zaiko.stock-item`), GS1-128, EAN-13/8, Resolution Pipeline, Stability Filter | `/v1/inventory/barcodes/resolve`, `/assign` | `SmartIdentifierInput` (Camera + HID + Disambiguation) | `SmartIdentifierInput.kt` + Foreground `KEYCODE_CAMERA` |

## 3. Rollback & Recovery Runbook (Section 15.6 & 34)
1. **Client Protocol Mismatch:** Clients query `GET /v1/compatibility` (`syncProtocol`, `apiCompatibility`). If server exceeds supported max version, clients block mutating sync and display an update-required banner while preserving local pending outbox commands.
2. **Database Recovery:** Operational SQLite/PostgreSQL uses WAL + append-only movements/journals. Never run `fallbackToDestructiveMigration()`. AI DB (`zaiko_ai.db`) can be rebuilt safely at any time via `POST /v1/ai/reconcile` without affecting business records.
3. **Artifact Rollback:** Every release under `release/<version>/` records `gitCommit`, `checksums.sha256`, and `release-manifest.json`. Rollback redeploys the prior verified static export / backend container while retaining backward-compatible schema migrations (`V001` -> `V002`).
