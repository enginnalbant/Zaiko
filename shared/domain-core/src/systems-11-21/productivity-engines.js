/**
 * ZAIKO SYSTEMS 11–15:
 * - System 11: Smart Notification Engine (P0-P3 priority, quiet hours, dedup key, cross-device read/dismiss)
 * - System 12: Smart Calendar Engine (UTC+IANA, RRULE daily/weekly expansion, overlap conflict detection)
 * - System 13: Smart Reminder Engine (distinct from calendar/tasks, snooze, occurrence tracking)
 * - System 14: Smart Todo / Task Management Engine (dependencies, checklists, SLA status)
 * - System 15: Smart Widget Projection Engine (KPI, stock alerts, cashflow, tasks, quick-scan snapshots)
 */

/** System 11: Smart Notification Decision (Quiet Hours + Deduplication) */
export function evaluateNotificationDispatch({
  priority = 'P2',
  dedupKey,
  seenKeys = new Set(),
  hourOfDay = 12,
  quietStartHour = 22,
  quietEndHour = 7
}) {
  if (dedupKey && seenKeys.has(dedupKey)) {
    return { deliver: false, reason: 'DEDUPLICATED' };
  }
  const inQuietHours = quietStartHour > quietEndHour
    ? (hourOfDay >= quietStartHour || hourOfDay < quietEndHour)
    : (hourOfDay >= quietStartHour && hourOfDay < quietEndHour);

  // P0 (CRITICAL) always bypasses quiet hours
  if (inQuietHours && priority !== 'P0') {
    return { deliver: false, deferred: true, reason: 'QUIET_HOURS_DEFERRED' };
  }
  return { deliver: true, deferred: false, reason: 'DISPATCH_NOW' };
}

/** System 12: Smart Calendar Conflict Detector & Simple Recurrence Expander */
export function detectCalendarConflicts(events = []) {
  const sorted = [...events].sort((a, b) => a.startMs - b.startMs);
  const conflicts = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const curr = sorted[i];
    const next = sorted[i + 1];
    if (next.startMs < curr.endMs) {
      conflicts.push({ firstId: curr.id, secondId: next.id, overlapMs: curr.endMs - next.startMs });
    }
  }
  return conflicts;
}

export function expandRecurringEvent(event, count = 4) {
  const DAY_MS = 86_400_000;
  const stepMs = event.rrule === 'WEEKLY' ? 7 * DAY_MS : event.rrule === 'DAILY' ? DAY_MS : 0;
  if (stepMs === 0) return [event];
  const duration = event.endMs - event.startMs;
  const out = [];
  for (let i = 0; i < count; i++) {
    const startMs = event.startMs + i * stepMs;
    out.push({ ...event, occurrenceIndex: i, startMs, endMs: startMs + duration });
  }
  return out;
}

/** System 13: Smart Reminder Snooze Calculator */
export function computeReminderSnooze(reminder, snoozeMinutes = 15, nowMs = Date.now()) {
  return {
    ...reminder,
    status: 'SNOOZED',
    snoozeCount: (reminder.snoozeCount ?? 0) + 1,
    nextTriggerAtMs: nowMs + snoozeMinutes * 60_000
  };
}

/** System 14: Smart Todo / Task Dependency & Readiness Evaluator */
export function evaluateTaskReadiness(task, allTasksById = new Map(), nowMs = Date.now()) {
  const blockers = (task.dependsOnIds ?? []).filter((depId) => {
    const dep = allTasksById.get(depId);
    return !dep || dep.status !== 'DONE';
  });
  const checklist = task.checklist ?? [];
  const completedChecks = checklist.filter((c) => c.done).length;
  const checklistPct = checklist.length > 0 ? Math.round((completedChecks / checklist.length) * 100) : 100;
  const isOverdue = Boolean(task.dueAtMs && task.status !== 'DONE' && nowMs > task.dueAtMs);
  return {
    id: task.id,
    canStart: blockers.length === 0,
    blockerIds: blockers,
    checklistPct,
    isOverdue
  };
}

/** System 15: Smart Widget Snapshot Projection */
export function projectSmartWidgets({ products = [], notifications = [], tasks = [], cashflow = { netCashflowMinor: 0 } }) {
  const criticalCount = products.filter((p) => Number(p.stockQty ?? 0) <= Number(p.minStock ?? 0)).length;
  const unreadNotifs = notifications.filter((n) => !n.readAt).length;
  const openTasks = tasks.filter((t) => t.status !== 'DONE').length;
  return [
    { widgetId: 'w_stock_health', titleTr: 'Stok Sağlığı', primaryValue: `${products.length} SKU`, badgeTr: `${criticalCount} kritik`, severity: criticalCount > 0 ? 'WARN' : 'OK' },
    { widgetId: 'w_notifications', titleTr: 'Akıllı Bildirimler', primaryValue: `${unreadNotifs} okunmamış`, badgeTr: 'Canlı', severity: unreadNotifs > 0 ? 'INFO' : 'OK' },
    { widgetId: 'w_tasks', titleTr: 'Görev & Hatırlatıcı', primaryValue: `${openTasks} açık`, badgeTr: 'SLA Aktif', severity: 'INFO' },
    { widgetId: 'w_cashflow', titleTr: 'Net Nakit Akışı', primaryValue: `${(cashflow.netCashflowMinor / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺`, badgeTr: 'Cari + Finans', severity: cashflow.netCashflowMinor >= 0 ? 'OK' : 'CRIT' }
  ];
}
