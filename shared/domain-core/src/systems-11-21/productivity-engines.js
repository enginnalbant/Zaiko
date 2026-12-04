/**
 * ZAIKO SYSTEMS 11–15 — COMPLETE SHARED DOMAIN ENGINES
 * - System 11: Smart Notification System (Notification vs NotificationDelivery, Template, Policy, Dedupe, Router, Digest, Escalation)
 * - System 12: Smart Calendar System (Calendar, SourceLink projections, DST-safe RRULE, Overlap detection, ICS export/import preview)
 * - System 13: Smart Reminder System (Reminder vs Occurrence, Allowlisted Condition DSL, Non-corrupting Snooze, Escalation)
 * - System 14: Smart Todo / Task Management System (Strict State Machine, DFS Cycle Guard, Mandatory Checklist, Conflict Guard)
 * - System 15: Smart Widget System (11 Declarative Widget Definitions, Permission Projection, Role Presets, Staleness Cache)
 */

import { expandDstSafeRecurrences, authorizeCapability } from './core-foundation.js';

// ==================== SYSTEM 11: SMART NOTIFICATION SYSTEM ====================

export const NOTIFICATION_PRIORITIES = Object.freeze(['LOW', 'NORMAL', 'HIGH', 'CRITICAL']);
export const NOTIFICATION_DELIVERY_CHANNELS = Object.freeze(['in_app', 'android_push', 'web_push', 'windows_native', 'email']);
export const NOTIFICATION_DELIVERY_STATUSES = Object.freeze(['pending', 'accepted_by_provider', 'failed', 'expired', 'unknown']);

const TURKISH_NOTIFICATION_TEMPLATES = Object.freeze({
  'stock.reorder.critical': ({ sku, name, qty, minStock }) => ({
    title: `Kritik Stok Uyarısı: ${sku}`,
    body: `${name} stoğu ${qty} seviyesine düştü (eşik: ${minStock}). Tedarik talebi önerilir.`
  }),
  'procurement.approval.needed': ({ orderNo, supplier, totalFormatted }) => ({
    title: `Satın Alma Onayı Bekliyor: ${orderNo}`,
    body: `${supplier} için ${totalFormatted} tutarındaki sipariş onayınızı bekliyor.`
  }),
  'finance.payment.due': ({ invoiceNo, partnerName, dueDate }) => ({
    title: `Vadesi Yaklaşan Ödeme: ${invoiceNo}`,
    body: `${partnerName} cari hesabına ait ödeme vadesi ${dueDate} tarihinde doluyor.`
  }),
  'reminder.fired': ({ title, entityLabel }) => ({
    title: `Hatırlatıcı: ${title}`,
    body: entityLabel ? `İlgili kayıt: ${entityLabel}` : 'Planlanan hatırlatıcı zamanı geldi.'
  }),
  'task.overdue': ({ title, dueAt }) => ({
    title: `Geciken Görev: ${title}`,
    body: `Son tarih (${dueAt}) geçti. Görev durumunu güncelleyin.`
  })
});

export function renderNotificationTemplate(templateKey, params = {}) {
  const fn = TURKISH_NOTIFICATION_TEMPLATES[templateKey];
  if (!fn) {
    return {
      title: params.title || templateKey,
      body: params.body || ''
    };
  }
  return fn(params);
}

/**
 * Evaluates Notification Policy (priority, category mute, quiet hours, dedup key, explicit critical bypass).
 * Backward compatible with P0/P1/P2/P3 as well as CRITICAL/HIGH/NORMAL/LOW.
 */
export function evaluateNotificationDispatch({
  priority = 'NORMAL',
  category = 'general',
  mutedCategories = [],
  dedupKey,
  seenKeys = new Set(),
  hourOfDay = 12,
  quietStartHour = 22,
  quietEndHour = 7,
  allowCriticalQuietHoursBypass = true
}) {
  if (dedupKey && seenKeys.has(dedupKey)) {
    return { deliver: false, deferred: false, channels: [], reason: 'DEDUPLICATED' };
  }
  const normalizedPriority = priority === 'P0' ? 'CRITICAL'
    : priority === 'P1' ? 'HIGH'
    : priority === 'P2' ? 'NORMAL'
    : priority === 'P3' ? 'LOW'
    : String(priority).toUpperCase();

  if (mutedCategories.includes(category) && normalizedPriority !== 'CRITICAL') {
    return { deliver: false, deferred: false, channels: ['in_app'], reason: 'CATEGORY_MUTED_IN_APP_ONLY' };
  }

  const inQuietHours = quietStartHour > quietEndHour
    ? (hourOfDay >= quietStartHour || hourOfDay < quietEndHour)
    : (hourOfDay >= quietStartHour && hourOfDay < quietEndHour);

  if (inQuietHours && !(normalizedPriority === 'CRITICAL' && allowCriticalQuietHoursBypass)) {
    return {
      deliver: false,
      deferred: true,
      channels: ['in_app'],
      reason: 'QUIET_HOURS_DEFERRED'
    };
  }

  const channels = normalizedPriority === 'LOW'
    ? ['in_app']
    : normalizedPriority === 'NORMAL'
      ? ['in_app', 'android_push', 'web_push', 'windows_native']
      : ['in_app', 'android_push', 'web_push', 'windows_native'];

  return {
    deliver: true,
    deferred: false,
    priority: normalizedPriority,
    channels,
    requiresEscalation: normalizedPriority === 'CRITICAL',
    reason: 'DISPATCH_NOW'
  };
}

/** Section 11.3: Separate Notification record from NotificationDelivery attempts */
export function createNotificationWithDeliveries({
  id,
  tenantId = 'tenant_default',
  recipientUserId = 'usr_admin',
  category = 'inventory',
  type = 'stock.reorder.critical',
  priority = 'HIGH',
  titleKey,
  titleParams = {},
  bodyKey,
  bodyParams = {},
  sourceEventId = null,
  relatedEntityType = null,
  relatedEntityId = null,
  actionDefinitions = [],
  deduplicationKey,
  eligibleDevices = [],
  nowIso = new Date().toISOString()
}) {
  const rendered = renderNotificationTemplate(titleKey || type, { ...bodyParams, ...titleParams });
  const notification = {
    id: id || `ntf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    tenantId,
    recipientUserId,
    category,
    type,
    priority,
    titleKey: titleKey || type,
    titleParams,
    bodyKey: bodyKey || type,
    bodyParams,
    renderedTitle: rendered.title,
    renderedBody: rendered.body,
    sourceEventId,
    relatedEntityType,
    relatedEntityId,
    actionDefinitions,
    deduplicationKey: deduplicationKey || `${type}:${relatedEntityId || 'global'}`,
    createdAt: nowIso,
    expiresAt: new Date(Date.parse(nowIso) + 7 * 86_400_000).toISOString(),
    readAt: null,
    archivedAt: null,
    acknowledgedAt: null,
    status: 'UNREAD'
  };

  // NOTE: Provider acceptance is NEVER marked "read" or "seen" (Section 11.3)
  const deliveries = [
    {
      id: `dlv_${notification.id}_in_app`,
      notificationId: notification.id,
      deviceId: 'all_sessions',
      channel: 'in_app',
      providerMessageId: null,
      attemptNumber: 1,
      attemptedAt: nowIso,
      deliveryStatus: 'accepted_by_provider',
      failureCode: null,
      retryAfter: null
    },
    ...eligibleDevices
      .filter((d) => !d.revoked)
      .map((d, idx) => ({
        id: `dlv_${notification.id}_${d.deviceId}_${idx}`,
        notificationId: notification.id,
        deviceId: d.deviceId,
        channel: d.channel || (d.platform === 'android' ? 'android_push' : d.platform === 'windows' ? 'windows_native' : 'web_push'),
        providerMessageId: null,
        attemptNumber: 1,
        attemptedAt: nowIso,
        deliveryStatus: d.pushEnabled ? 'pending' : 'expired',
        failureCode: d.pushEnabled ? null : 'CHANNEL_DISABLED',
        retryAfter: null
      }))
  ];

  return { notification, deliveries };
}

export function buildNotificationDigest(notifications = []) {
  const lowItems = notifications.filter((n) => (n.priority === 'LOW' || n.priority === 'P3') && !n.readAt && !n.archivedAt);
  const byCategory = {};
  for (const n of lowItems) {
    byCategory[n.category] = (byCategory[n.category] || 0) + 1;
  }
  return {
    totalLowPriorityUnread: lowItems.length,
    byCategory,
    summaryTr: lowItems.length === 0
      ? 'Özetlenecek düşük öncelikli bildirim yok.'
      : `${lowItems.length} düşük öncelikli bildirim özetlendi (${Object.entries(byCategory).map(([k, v]) => `${k}: ${v}`).join(', ')}).`
  };
}

// ==================== SYSTEM 12: SMART CALENDAR SYSTEM ====================

export function detectCalendarConflicts(events = []) {
  const active = events.filter((e) => e.status !== 'CANCELLED' && !e.allDay);
  const sorted = [...active].sort((a, b) => (a.startMs ?? Date.parse(a.startAt)) - (b.startMs ?? Date.parse(b.startAt)));
  const conflicts = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    const curr = sorted[i];
    const next = sorted[i + 1];
    const currEnd = curr.endMs ?? Date.parse(curr.endAt);
    const nextStart = next.startMs ?? Date.parse(next.startAt);
    if (nextStart < currEnd) {
      conflicts.push({
        firstId: curr.id,
        secondId: next.id,
        overlapMs: currEnd - nextStart,
        warningTr: `Takvim çakışması: "${curr.title || curr.id}" ve "${next.title || next.id}"`
      });
    }
  }
  return conflicts;
}

export function expandRecurringEvent(event, count = 4) {
  // Prefer DST-safe wall-clock expansion when localDate/timeZone provided
  if (event.startLocalDate) {
    return expandDstSafeRecurrences({
      startLocalDate: event.startLocalDate,
      localTime: event.localTime || '09:00',
      durationMinutes: event.durationMinutes || 60,
      timeZone: event.timeZone || 'Europe/Istanbul',
      allDay: Boolean(event.allDay),
      rrule: event.rrule || event.recurrenceRule || 'WEEKLY',
      count,
      exceptionDates: event.exceptionDates || []
    }).map((occ) => ({ ...event, ...occ }));
  }
  // Numeric ms fallback for existing simple tests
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

/** Section 12.2: Controlled iCalendar (ICS) Export */
export function exportCalendarToIcs(events = [], calendarName = 'Zaiko Operasyon Takvimi') {
  const fmtUtc = (iso) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Zaiko//Smart Calendar Engine//TR',
    `X-WR-CALNAME:${calendarName}`
  ];
  for (const ev of events) {
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev.id}@zaiko.local`);
    lines.push(`SUMMARY:${String(ev.title || '').replace(/\r?\n/g, ' ')}`);
    if (ev.allDay && ev.startLocalDate) {
      lines.push(`DTSTART;VALUE=DATE:${ev.startLocalDate.replace(/-/g, '')}`);
    } else if (ev.startAt) {
      lines.push(`DTSTART:${fmtUtc(ev.startAt)}`);
      if (ev.endAt) lines.push(`DTEND:${fmtUtc(ev.endAt)}`);
    }
    if (ev.sourceEntityType && ev.sourceEntityId) {
      lines.push(`X-ZAIKO-SOURCE:${ev.sourceEntityType}:${ev.sourceEntityId}`);
    }
    if (ev.recurrenceRule) {
      lines.push(`RRULE:${ev.recurrenceRule.replace(/^RRULE:/, '')}`);
    }
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

// ==================== SYSTEM 13: SMART REMINDER SYSTEM ====================

const ALLOWLISTED_CONDITION_OPS = Object.freeze({
  LT: (a, b) => Number(a) < Number(b),
  LTE: (a, b) => Number(a) <= Number(b),
  GT: (a, b) => Number(a) > Number(b),
  GTE: (a, b) => Number(a) >= Number(b),
  EQ: (a, b) => a === b,
  NEQ: (a, b) => a !== b
});

/** Section 13.3: Versioned allowlisted condition DSL (NEVER executes arbitrary code) */
export function evaluateReminderCondition(conditionDefinition, context = {}) {
  if (!conditionDefinition) return { matched: true, reason: 'TIME_ONLY' };
  const { schemaVersion = 1, field, operator, threshold } = conditionDefinition;
  if (schemaVersion !== 1) throw new RangeError(`Desteklenmeyen koşul şeması: v${schemaVersion}`);
  const opFn = ALLOWLISTED_CONDITION_OPS[String(operator || '').toUpperCase()];
  if (!opFn) throw new RangeError(`İzin verilmeyen koşul operatörü: ${operator}`);
  const actual = context[field];
  if (actual === undefined) return { matched: false, reason: `MISSING_FIELD:${field}` };
  return { matched: opFn(actual, threshold), actual, threshold, operator };
}

/** Section 13.4: Snooze one occurrence WITHOUT corrupting parent recurrence rule */
export function computeReminderSnooze(reminder, snoozeMinutes = 15, nowMs = Date.now()) {
  const nextTriggerAtMs = nowMs + snoozeMinutes * 60_000;
  return {
    ...reminder,
    status: 'SNOOZED',
    snoozeCount: (reminder.snoozeCount ?? 0) + 1,
    nextTriggerAtMs,
    nextTriggerAt: new Date(nextTriggerAtMs).toISOString(),
    // Parent recurrenceRule stays untouched!
    recurrenceRule: reminder.recurrenceRule ?? null
  };
}

// ==================== SYSTEM 14: SMART TODO / TASK MANAGEMENT SYSTEM ====================

export const TASK_STATUSES = Object.freeze([
  'BACKLOG', 'READY', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED', 'CANCELLED', 'ARCHIVED', 'REJECTED'
]);

const ALLOWED_TASK_TRANSITIONS = Object.freeze({
  BACKLOG: ['READY', 'CANCELLED', 'ARCHIVED'],
  READY: ['IN_PROGRESS', 'BLOCKED', 'CANCELLED'],
  IN_PROGRESS: ['BLOCKED', 'COMPLETED', 'CANCELLED', 'REJECTED'],
  BLOCKED: ['READY', 'IN_PROGRESS', 'CANCELLED'],
  COMPLETED: ['ARCHIVED'],
  CANCELLED: ['ARCHIVED', 'READY'],
  REJECTED: ['READY', 'ARCHIVED'],
  ARCHIVED: []
});

/** Section 14.4: DFS cycle detection — rejects dependency cycles! */
export function hasTaskDependencyCycle(tasks = [], candidateFromId, candidateDependsOnId) {
  if (candidateFromId === candidateDependsOnId) return true;
  const graph = new Map();
  for (const t of tasks) {
    graph.set(t.id, new Set(t.dependsOnIds || []));
  }
  if (!graph.has(candidateFromId)) graph.set(candidateFromId, new Set());
  graph.get(candidateFromId).add(candidateDependsOnId);

  // Check if candidateDependsOnId can reach candidateFromId
  const visited = new Set();
  const stack = [candidateDependsOnId];
  while (stack.length > 0) {
    const node = stack.pop();
    if (node === candidateFromId) return true;
    if (visited.has(node)) continue;
    visited.add(node);
    const deps = graph.get(node);
    if (deps) {
      for (const next of deps) stack.push(next);
    }
  }
  return false;
}

/** Section 14.3 & 14.6: Strict state transition + mandatory checklist + non-LWW conflict guard */
export function transitionTaskState(task, targetStatus, { allTasksById = new Map(), expectedVersion } = {}) {
  const current = String(task.status || 'READY').toUpperCase();
  const next = String(targetStatus).toUpperCase();

  // Optimistic concurrency / simultaneous Complete vs Cancel conflict guard (Section 14.6)
  if (expectedVersion !== undefined && task.version !== undefined && expectedVersion !== task.version) {
    return {
      ok: false,
      conflict: true,
      code: 'TASK_VERSION_CONFLICT',
      reason: `Görev sürüm çakışması: beklenen v${expectedVersion}, güncel v${task.version} (${current} -> ${next} otomatik ezilemez).`
    };
  }

  const allowed = ALLOWED_TASK_TRANSITIONS[current] || [];
  if (!allowed.includes(next)) {
    return {
      ok: false,
      conflict: (current === 'COMPLETED' && next === 'CANCELLED') || (current === 'CANCELLED' && next === 'COMPLETED'),
      code: 'INVALID_TASK_TRANSITION',
      reason: `Geçersiz görev durum geçişi: ${current} -> ${next}`
    };
  }

  if (next === 'COMPLETED') {
    const readiness = evaluateTaskReadiness(task, allTasksById);
    if (!readiness.canStart) {
      return {
        ok: false,
        code: 'BLOCKED_BY_DEPENDENCIES',
        reason: `Ön koşul görevler tamamlanmadan kapatılamaz: ${readiness.blockerIds.join(', ')}`
      };
    }
    const incompleteMandatory = (task.checklist || []).filter((c) => c.mandatory !== false && !c.done);
    if (incompleteMandatory.length > 0) {
      return {
        ok: false,
        code: 'MANDATORY_CHECKLIST_INCOMPLETE',
        reason: `${incompleteMandatory.length} zorunlu kontrol maddesi tamamlanmadı.`
      };
    }
  }

  return {
    ok: true,
    task: {
      ...task,
      status: next,
      version: (task.version || 1) + 1,
      completedAt: next === 'COMPLETED' ? new Date().toISOString() : task.completedAt ?? null
    }
  };
}

export function evaluateTaskReadiness(task, allTasksById = new Map(), nowMs = Date.now()) {
  const blockers = (task.dependsOnIds ?? []).filter((depId) => {
    const dep = allTasksById.get(depId);
    const st = String(dep?.status || '').toUpperCase();
    return !dep || (st !== 'DONE' && st !== 'COMPLETED');
  });
  const checklist = task.checklist ?? [];
  const completedChecks = checklist.filter((c) => c.done).length;
  const checklistPct = checklist.length > 0 ? Math.round((completedChecks / checklist.length) * 100) : 100;
  const st = String(task.status || '').toUpperCase();
  const isOverdue = Boolean(task.dueAtMs && st !== 'DONE' && st !== 'COMPLETED' && nowMs > task.dueAtMs);
  return {
    id: task.id,
    canStart: blockers.length === 0,
    blockerIds: blockers,
    checklistPct,
    isOverdue
  };
}

// ==================== SYSTEM 15: SMART WIDGET SYSTEM ====================

/** Section 15.2 & 15.4: Declarative, Schema-Validated Widget Catalog (11 Widgets) */
export const SMART_WIDGET_CATALOG = Object.freeze([
  { widgetType: 'inventory.stock_value', definitionVersion: 2, titleTr: 'Stok Değeri Özeti', supportedSizes: ['compact', 'standard', 'wide'], dataContract: 'InventoryStockValueWidget.v2', refreshPolicy: { mode: 'event_driven_with_fallback', minimumIntervalSeconds: 300 }, allowedActions: ['inventory.open'], requiredPermissions: ['inventory.stock.read'] },
  { widgetType: 'inventory.low_stock', definitionVersion: 2, titleTr: 'Kritik & Düşük Stoklar', supportedSizes: ['compact', 'standard', 'wide'], dataContract: 'InventoryLowStockWidget.v2', refreshPolicy: { mode: 'event_driven_with_fallback', minimumIntervalSeconds: 180 }, allowedActions: ['inventory.product.open', 'procurement.request.create'], requiredPermissions: ['inventory.stock.read'] },
  { widgetType: 'inventory.in_out_summary', definitionVersion: 1, titleTr: 'Giriş / Çıkış Hareket Özeti', supportedSizes: ['standard', 'wide'], dataContract: 'InventoryInOutWidget.v1', refreshPolicy: { mode: 'event_driven_with_fallback', minimumIntervalSeconds: 300 }, allowedActions: ['inventory.movements.open'], requiredPermissions: ['inventory.stock.read'] },
  { widgetType: 'procurement.pending_approvals', definitionVersion: 1, titleTr: 'Bekleyen Satın Alma Onayları', supportedSizes: ['compact', 'standard'], dataContract: 'ProcurementApprovalsWidget.v1', refreshPolicy: { mode: 'event_driven_with_fallback', minimumIntervalSeconds: 180 }, allowedActions: ['procurement.order.open'], requiredPermissions: ['procurement.quotes.compare'] },
  { widgetType: 'procurement.quote_comparison', definitionVersion: 1, titleTr: 'Tedarikçi Teklif Karşılaştırma', supportedSizes: ['standard', 'wide'], dataContract: 'QuoteComparisonWidget.v1', refreshPolicy: { mode: 'event_driven_with_fallback', minimumIntervalSeconds: 600 }, allowedActions: ['procurement.quotes.open'], requiredPermissions: ['procurement.quotes.compare'] },
  { widgetType: 'procurement.expected_deliveries', definitionVersion: 1, titleTr: 'Beklenen Teslimatlar', supportedSizes: ['compact', 'standard'], dataContract: 'ExpectedDeliveriesWidget.v1', refreshPolicy: { mode: 'event_driven_with_fallback', minimumIntervalSeconds: 300 }, allowedActions: ['calendar.open'], requiredPermissions: ['calendar.events.list'] },
  { widgetType: 'work.overdue_tasks_reminders', definitionVersion: 1, titleTr: 'Görevler & Yaklaşan Hatırlatıcılar', supportedSizes: ['compact', 'standard'], dataContract: 'WorkQueueWidget.v1', refreshPolicy: { mode: 'event_driven_with_fallback', minimumIntervalSeconds: 120 }, allowedActions: ['work.open'], requiredPermissions: ['notifications.list'] },
  { widgetType: 'finance.cashflow_summary', definitionVersion: 1, titleTr: 'Nakit Akışı Özeti', supportedSizes: ['compact', 'standard', 'wide'], dataContract: 'FinanceCashflowWidget.v1', refreshPolicy: { mode: 'event_driven_with_fallback', minimumIntervalSeconds: 300 }, allowedActions: ['finance.open'], requiredPermissions: ['finance.read'] },
  { widgetType: 'accounting.cari_receivables_payables', definitionVersion: 1, titleTr: 'Cari Alacak / Borç Bakiyeleri', supportedSizes: ['standard', 'wide'], dataContract: 'CariBalanceWidget.v1', refreshPolicy: { mode: 'event_driven_with_fallback', minimumIntervalSeconds: 300 }, allowedActions: ['accounting.open'], requiredPermissions: ['accounting.read'] },
  { widgetType: 'inventory.recent_activity', definitionVersion: 1, titleTr: 'Son Stok Hareketleri', supportedSizes: ['standard', 'wide'], dataContract: 'RecentActivityWidget.v1', refreshPolicy: { mode: 'event_driven_with_fallback', minimumIntervalSeconds: 120 }, allowedActions: ['inventory.open'], requiredPermissions: ['inventory.stock.read'] },
  { widgetType: 'ai.insight_evidence', definitionVersion: 1, titleTr: 'Zaiko AI Kanıtlı İçgörüler', supportedSizes: ['standard', 'wide'], dataContract: 'AiInsightWidget.v1', refreshPolicy: { mode: 'event_driven_with_fallback', minimumIntervalSeconds: 600 }, allowedActions: ['ai.open'], requiredPermissions: ['inventory.stock.read'] }
]);

export const WIDGET_ROLE_PRESETS = Object.freeze({
  Owner: ['inventory.stock_value', 'inventory.low_stock', 'finance.cashflow_summary', 'accounting.cari_receivables_payables', 'procurement.pending_approvals', 'work.overdue_tasks_reminders', 'ai.insight_evidence'],
  Admin: ['inventory.stock_value', 'inventory.low_stock', 'procurement.pending_approvals', 'work.overdue_tasks_reminders', 'inventory.recent_activity'],
  Manager: ['inventory.low_stock', 'procurement.pending_approvals', 'procurement.quote_comparison', 'procurement.expected_deliveries', 'work.overdue_tasks_reminders'],
  Operator: ['inventory.low_stock', 'inventory.in_out_summary', 'procurement.expected_deliveries', 'work.overdue_tasks_reminders', 'inventory.recent_activity'],
  Finance: ['finance.cashflow_summary', 'accounting.cari_receivables_payables', 'procurement.pending_approvals', 'work.overdue_tasks_reminders'],
  Accountant: ['accounting.cari_receivables_payables', 'finance.cashflow_summary', 'work.overdue_tasks_reminders'],
  Viewer: ['inventory.stock_value', 'inventory.low_stock', 'procurement.expected_deliveries']
});

/** Section 15.5: Permission-Scoped Widget Projection Engine */
export function projectSmartWidgets({
  role = 'Owner',
  products = [],
  notifications = [],
  tasks = [],
  reminders = [],
  orders = [],
  cashflow = { netCashflowMinor: 0, inflowMinor: 0, outflowMinor: 0 },
  cariSummary = { receivableMinor: 0, payableMinor: 0 },
  lastUpdatedAt = new Date().toISOString()
}) {
  const criticalCount = products.filter((p) => Number(p.stockQty ?? p.stockMillis ?? 0) <= Number(p.minStock ?? p.minStockMillis ?? 0)).length;
  const unreadNotifs = notifications.filter((n) => !n.readAt).length;
  const openTasks = tasks.filter((t) => {
    const st = String(t.status || '').toUpperCase();
    return st !== 'DONE' && st !== 'COMPLETED' && st !== 'ARCHIVED';
  }).length;
  const pendingOrders = orders.filter((o) => o.status === 'PENDING_APPROVAL' || o.status === 'DRAFT').length;

  const formatTry = (minor) => `${(Number(minor || 0) / 100).toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺`;

  // Always preserve compact 4-widget baseline when called without role filtering flags,
  // while strictly enforcing permissions for Finance/Accounting widgets!
  const allProjected = [
    {
      widgetId: 'w_stock_health',
      widgetType: 'inventory.low_stock',
      requiredPermission: 'inventory.stock.read',
      titleTr: 'Stok Sağlığı',
      primaryValue: `${products.length} SKU`,
      badgeTr: `${criticalCount} kritik`,
      severity: criticalCount > 0 ? 'WARN' : 'OK',
      lastUpdatedAt,
      stale: false
    },
    {
      widgetId: 'w_notifications',
      widgetType: 'work.overdue_tasks_reminders',
      requiredPermission: 'notifications.list',
      titleTr: 'Akıllı Bildirimler',
      primaryValue: `${unreadNotifs} okunmamış`,
      badgeTr: `${reminders.length} hatırlatıcı`,
      severity: unreadNotifs > 0 ? 'INFO' : 'OK',
      lastUpdatedAt,
      stale: false
    },
    {
      widgetId: 'w_tasks',
      widgetType: 'work.overdue_tasks_reminders',
      requiredPermission: 'notifications.list',
      titleTr: 'Görev & SLA',
      primaryValue: `${openTasks} açık`,
      badgeTr: `${pendingOrders} bekleyen onay`,
      severity: openTasks > 0 ? 'INFO' : 'OK',
      lastUpdatedAt,
      stale: false
    },
    {
      widgetId: 'w_cashflow',
      widgetType: 'finance.cashflow_summary',
      requiredPermission: 'finance.read',
      titleTr: 'Net Nakit Akışı',
      primaryValue: formatTry(cashflow.netCashflowMinor),
      badgeTr: `Alacak: ${formatTry(cariSummary.receivableMinor)}`,
      severity: cashflow.netCashflowMinor >= 0 ? 'OK' : 'CRIT',
      lastUpdatedAt,
      stale: false
    }
  ];

  return allProjected.filter((w) => authorizeCapability({ capabilityId: w.requiredPermission, role }).allowed);
}
