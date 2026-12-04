# Zaiko Authorization & AI Permissions (Phase 2)

## 1. Centralized Authorization Model (`CorePermissionService`)
All internal operations are authorized against explicit actor roles (`ZaikoActorRole`) and permissions (`ZaikoPermission`):

| Actor Role | Allowed Permissions | Prohibited Actions |
|---|---|---|
| `SYSTEM_CORE` | All core lifecycle, DB, backup, diagnostics, config, and outbox operations | N/A (bounded by engine interaction rules) |
| `USER_OPERATOR` | Read/write approved configuration, run backups, run health checks, approve AI recommendations, operational workflows | Direct raw SQL bypass, bypassing audit trail |
| `ARCHITECTURE_AI` | Read architecture manifest, read diagnostics, evaluate component health, propose policy-bounded optimizations | Alter DB schema, modify source code, modify stock records, modify encryption keys, delete application data, execute raw SQL |
| `OPERATIONAL_AI` | Read approved operational summaries, request analysis/reports, prepare drafts/suggestions (Phase 5+) | Direct stock mutations without approval, delete historical movements, alter DB schema, modify encryption keys, execute raw SQL |

## 2. Enforcement Path
`Caller -> AiGatewayService / UseCase -> PermissionService -> PolicyEngine -> Repository/Engine`
