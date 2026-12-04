# Zaiko Performance & Resource Requirements (Phase 2)

## 1. Startup & Runtime Budgets
- Cold startup must complete deterministically without waiting for AI model loading.
- Optional AI availability checks execute asynchronously after core infrastructure readiness.
- No continuous short-interval hardware polling loops; telemetry is gathered via Android lifecycle callbacks (`onTrimMemory`) and explicit/event-driven snapshots.

## 2. Adaptive Resource Controls
| Condition | Resource Engine Response |
|---|---|
| Memory pressure / `TRIM_MEMORY_RUNNING_LOW+` | Reduce cache limit, suspend optional AI inference, defer non-critical background jobs |
| CPU / high concurrent workload | Reduce `maxConcurrentBackgroundJobs` and `maxDbParallelQueries` |
| Low storage (`<= 512 MB`) | Enable `limitTemporaryFiles`, defer non-essential backups and maintenance |
| Low / critical battery (not charging) | Downgrade operating profile, suspend non-critical maintenance, delay non-essential backups |
| Thermal `SEVERE` / `CRITICAL` | Force rules-only profile, defer AI inference and non-critical background work |

## 3. Bounded Shared State
- `ErrorManager`: bounded ring buffer (default 50 entries).
- `CoreLoggingService`: bounded ring buffer (default 200 entries).
- `DiagnosticsManager`: bounded structured records buffer (default 200 entries) + Room pruning (200 rows).
- `EventDispatcher`: replay buffer 16, extra buffer 64, overflow drop-oldest + durable Room `event_outbox` for persistent events.
