/**
 * ZAIKO SYSTEMS 11–21 — CORE SHARED ENGINE FOUNDATION
 * Implements Guide Sections 1.1–1.5, 2.2–2.4, 12.3, 22.1, 23:
 * - Engine Lifecycle & Diagnostics Registry
 * - Versioned Common Event Envelope & 27-Event Shared Catalog
 * - Offline Command State Machine (Draft -> Queued -> Sending -> Accepted|Rejected|NeedsReview -> Reconciled)
 * - Capability-Based Permission, Role & Risk (R0..R4) Authorization Engine
 * - DST-Safe IANA Wall-Clock Time-Zone & Constrained RFC 5545 RRULE Recurrence Engine
 */

import { deterministicPayloadHash } from '../sync-protocol.js';

export const ENGINE_LIFECYCLE_STATES = Object.freeze([
  'Registered',
  'DependenciesValidated',
  'Initialized',
  'Ready',
  'Running',
  'Paused',
  'Recovering',
  'Stopped',
  'Failed'
]);

export const OFFLINE_COMMAND_STATES = Object.freeze([
  'Draft',
  'Queued',
  'Sending',
  'Accepted',
  'Rejected',
  'NeedsReview',
  'Reconciled'
]);

const ALLOWED_COMMAND_TRANSITIONS = Object.freeze({
  Draft: ['Queued'],
  Queued: ['Sending', 'Rejected'],
  Sending: ['Accepted', 'Rejected', 'NeedsReview', 'Queued'],
  Accepted: ['Reconciled'],
  Rejected: ['Draft', 'Queued'],
  NeedsReview: ['Accepted', 'Rejected', 'Queued'],
  Reconciled: []
});

export function transitionOfflineCommand(command, nextState, metadata = {}) {
  const current = command.state || 'Draft';
  const allowed = ALLOWED_COMMAND_TRANSITIONS[current] || [];
  if (!allowed.includes(nextState)) {
    throw new RangeError(`Geçersiz çevrimdışı komut geçişi: ${current} -> ${nextState}`);
  }
  return {
    ...command,
    state: nextState,
    updatedAt: metadata.nowIso || new Date().toISOString(),
    rejectionReason: nextState === 'Rejected' ? (metadata.reason || 'Doğrulama veya yetki hatası') : command.rejectionReason ?? null,
    conflictDetail: nextState === 'NeedsReview' ? (metadata.conflictDetail || null) : command.conflictDetail ?? null,
    serverVersion: metadata.serverVersion ?? command.serverVersion ?? null
  };
}

/** Section 1.1–1.2: Managed Engine Descriptor & Registry */
export class ZaikoEngineRegistry {
  constructor() {
    this.engines = new Map();
  }

  register({
    engineId,
    engineVersion = '1.0.0',
    platformAdapterId = 'shared-core',
    capabilitySet = [],
    configurationVersion = 'v1',
    supportedContractVersions = [1]
  }) {
    const descriptor = {
      engineId,
      engineVersion,
      platformAdapterId,
      capabilitySet: [...capabilitySet],
      healthState: 'Registered',
      lastSuccessfulRunAt: null,
      lastErrorCode: null,
      configurationVersion,
      supportedContractVersions: [...supportedContractVersions]
    };
    this.engines.set(engineId, descriptor);
    return descriptor;
  }

  setState(engineId, healthState, { lastSuccessfulRunAt, lastErrorCode } = {}) {
    const existing = this.engines.get(engineId);
    if (!existing) throw new RangeError(`Kayıtsız motor: ${engineId}`);
    if (!ENGINE_LIFECYCLE_STATES.includes(healthState)) {
      throw new RangeError(`Geçersiz motor durumu: ${healthState}`);
    }
    existing.healthState = healthState;
    if (lastSuccessfulRunAt) existing.lastSuccessfulRunAt = lastSuccessfulRunAt;
    if (lastErrorCode !== undefined) existing.lastErrorCode = lastErrorCode;
    return { ...existing };
  }

  getDiagnostics() {
    return Array.from(this.engines.values()).map((e) => ({ ...e }));
  }
}

/** Section 22.1: Shared Event Catalog (27 Events) */
export const SHARED_EVENT_CATALOG = Object.freeze([
  'calendar.event.created.v1',
  'calendar.event.updated.v1',
  'calendar.event.cancelled.v1',
  'reminder.triggered.v1',
  'task.created.v1',
  'task.assigned.v1',
  'task.due_soon.v1',
  'task.overdue.v1',
  'task.completed.v1',
  'widget.definition.updated.v1',
  'widget.cache.invalidated.v1',
  'finance.payment.due.v1',
  'finance.payment.posted.v1',
  'finance.receivable.overdue.v1',
  'accounting.journal.posted.v1',
  'accounting.period.closed.v1',
  'partner.balance.changed.v1',
  'procurement.rfq.sent.v1',
  'procurement.quote.received.v1',
  'procurement.quote.expiring.v1',
  'procurement.order.released.v1',
  'procurement.delivery.expected.v1',
  'procurement.receipt.accepted.v1',
  'inventory.stock.received.v1',
  'inventory.stock.issued.v1',
  'inventory.stock.reorder_required.v1',
  'barcode.identifier.resolved.v1'
]);

/** Section 1.5: Common Versioned Event Envelope */
export function createEventEnvelope({
  eventId,
  eventType,
  schemaVersion = 1,
  tenantId = 'tenant_default',
  aggregateType,
  aggregateId,
  aggregateVersion = 1,
  occurredAt,
  recordedAt,
  actorId = 'usr_system',
  deviceId = 'srv_central',
  correlationId,
  causationId = null,
  idempotencyKey,
  origin = 'backend',
  payload = {}
}) {
  if (!eventType || !aggregateType || !aggregateId) {
    throw new RangeError('Event envelope eventType, aggregateType ve aggregateId zorunludur.');
  }
  const nowIso = new Date().toISOString();
  const payloadHash = deterministicPayloadHash(payload);
  return {
    eventId: eventId || `evt_${payloadHash}_${Date.now()}`,
    eventType,
    schemaVersion,
    tenantId,
    aggregateType,
    aggregateId,
    aggregateVersion,
    occurredAt: occurredAt || nowIso,
    recordedAt: recordedAt || nowIso,
    actorId,
    deviceId,
    correlationId: correlationId || `cor_${payloadHash}`,
    causationId,
    idempotencyKey: idempotencyKey || `idem_${eventType}_${aggregateId}_${aggregateVersion}`,
    origin,
    payload
  };
}

/** Section 23: Capability-Based Permission & Risk Matrix (R0..R4) */
export const ZAIKO_ROLES = Object.freeze({
  OWNER: 'Owner',
  ADMIN: 'Admin',
  MANAGER: 'Manager',
  OPERATOR: 'Operator',
  FINANCE: 'Finance',
  ACCOUNTANT: 'Accountant',
  VIEWER: 'Viewer'
});

export const CAPABILITY_REGISTRY = Object.freeze({
  'notifications.list': { risk: 'R0', write: false, roles: ['Owner', 'Admin', 'Manager', 'Operator', 'Finance', 'Accountant', 'Viewer'], offlineEligible: true, audit: false, aiAllowed: true },
  'notifications.mark_read': { risk: 'R3', write: true, roles: ['Owner', 'Admin', 'Manager', 'Operator', 'Finance', 'Accountant', 'Viewer'], offlineEligible: true, audit: false, aiAllowed: false },
  'calendar.events.list': { risk: 'R0', write: false, roles: ['Owner', 'Admin', 'Manager', 'Operator', 'Finance', 'Accountant', 'Viewer'], offlineEligible: true, audit: false, aiAllowed: true },
  'calendar.events.create': { risk: 'R2', write: true, roles: ['Owner', 'Admin', 'Manager', 'Operator', 'Finance', 'Accountant'], offlineEligible: true, audit: true, aiAllowed: true },
  'reminders.create': { risk: 'R2', write: true, roles: ['Owner', 'Admin', 'Manager', 'Operator', 'Finance', 'Accountant'], offlineEligible: true, audit: true, aiAllowed: true },
  'tasks.create': { risk: 'R2', write: true, roles: ['Owner', 'Admin', 'Manager', 'Operator', 'Finance', 'Accountant'], offlineEligible: true, audit: true, aiAllowed: true },
  'tasks.transition': { risk: 'R3', write: true, roles: ['Owner', 'Admin', 'Manager', 'Operator', 'Finance', 'Accountant'], offlineEligible: true, audit: true, aiAllowed: false },
  'widgets.dashboard.read': { risk: 'R0', write: false, roles: ['Owner', 'Admin', 'Manager', 'Operator', 'Finance', 'Accountant', 'Viewer'], offlineEligible: true, audit: false, aiAllowed: true },
  'calculations.evaluate': { risk: 'R1', write: false, roles: ['Owner', 'Admin', 'Manager', 'Operator', 'Finance', 'Accountant', 'Viewer'], offlineEligible: true, audit: false, aiAllowed: true },
  'inventory.stock.read': { risk: 'R0', write: false, roles: ['Owner', 'Admin', 'Manager', 'Operator', 'Finance', 'Accountant', 'Viewer'], offlineEligible: true, audit: false, aiAllowed: true },
  'inventory.stock.receive': { risk: 'R4', write: true, roles: ['Owner', 'Admin', 'Manager', 'Operator'], offlineEligible: false, audit: true, aiAllowed: false, requiresApproval: false },
  'inventory.stock.issue': { risk: 'R4', write: true, roles: ['Owner', 'Admin', 'Manager', 'Operator'], offlineEligible: false, audit: true, aiAllowed: false, requiresApproval: false },
  'inventory.stock.transfer': { risk: 'R4', write: true, roles: ['Owner', 'Admin', 'Manager', 'Operator'], offlineEligible: false, audit: true, aiAllowed: false },
  'inventory.stock.reserve': { risk: 'R3', write: true, roles: ['Owner', 'Admin', 'Manager', 'Operator'], offlineEligible: false, audit: true, aiAllowed: false },
  'inventory.stocktake.approve': { risk: 'R4', write: true, roles: ['Owner', 'Admin', 'Manager'], offlineEligible: false, audit: true, aiAllowed: false, requiresApproval: true },
  'inventory.barcode.resolve': { risk: 'R0', write: false, roles: ['Owner', 'Admin', 'Manager', 'Operator', 'Viewer'], offlineEligible: true, audit: false, aiAllowed: true },
  'procurement.request.create': { risk: 'R2', write: true, roles: ['Owner', 'Admin', 'Manager', 'Operator'], offlineEligible: true, audit: true, aiAllowed: true },
  'procurement.quotes.compare': { risk: 'R1', write: false, roles: ['Owner', 'Admin', 'Manager', 'Finance'], offlineEligible: true, audit: false, aiAllowed: true },
  'procurement.order.release': { risk: 'R4', write: true, roles: ['Owner', 'Admin', 'Manager'], offlineEligible: false, audit: true, aiAllowed: false, requiresApproval: true },
  'procurement.receipt.accept': { risk: 'R4', write: true, roles: ['Owner', 'Admin', 'Manager', 'Operator'], offlineEligible: false, audit: true, aiAllowed: false },
  'finance.read': { risk: 'R0', write: false, roles: ['Owner', 'Admin', 'Manager', 'Finance', 'Accountant'], offlineEligible: true, audit: false, aiAllowed: true },
  'finance.payment.draft': { risk: 'R2', write: true, roles: ['Owner', 'Admin', 'Finance'], offlineEligible: true, audit: true, aiAllowed: true },
  'finance.payment.approve': { risk: 'R4', write: true, roles: ['Owner', 'Admin', 'Manager', 'Finance'], offlineEligible: false, audit: true, aiAllowed: false, requiresApproval: true },
  'finance.payment.post': { risk: 'R4', write: true, roles: ['Owner', 'Admin', 'Finance'], offlineEligible: false, audit: true, aiAllowed: false, requiresApproval: true },
  'accounting.read': { risk: 'R0', write: false, roles: ['Owner', 'Admin', 'Finance', 'Accountant'], offlineEligible: true, audit: false, aiAllowed: true },
  'accounting.journal.post': { risk: 'R4', write: true, roles: ['Owner', 'Admin', 'Accountant'], offlineEligible: false, audit: true, aiAllowed: false, requiresApproval: true },
  'accounting.period.close': { risk: 'R4', write: true, roles: ['Owner', 'Accountant'], offlineEligible: false, audit: true, aiAllowed: false, requiresApproval: true }
});

export function authorizeCapability({ capabilityId, role = 'Operator', isAiActor = false, tenantMatch = true }) {
  if (!tenantMatch) {
    return { allowed: false, reason: 'TENANT_ISOLATION_VIOLATION', risk: 'R4' };
  }
  const spec = CAPABILITY_REGISTRY[capabilityId];
  if (!spec) {
    return { allowed: false, reason: `UNKNOWN_CAPABILITY:${capabilityId}`, risk: 'R4' };
  }
  if (isAiActor && (!spec.aiAllowed || spec.risk === 'R4')) {
    return {
      allowed: false,
      reason: 'AI_CANNOT_SELF_APPROVE_OR_EXECUTE_R4',
      risk: spec.risk,
      requiresHumanApproval: true
    };
  }
  if (!spec.roles.includes(role)) {
    return {
      allowed: false,
      reason: `ROLE_FORBIDDEN:${role}_CANNOT_${capabilityId}`,
      risk: spec.risk
    };
  }
  return {
    allowed: true,
    risk: spec.risk,
    auditRequired: spec.audit,
    offlineEligible: spec.offlineEligible,
    requiresApproval: Boolean(spec.requiresApproval)
  };
}

/**
 * Section 2.3 & 12.3: DST-Safe Wall-Clock TimeZone & Constrained RFC 5545 RRULE Engine
 * Never adds raw 86400s / 604800s blindly across DST boundaries.
 */
function getTimeZoneOffsetMinutes(utcDate, timeZone) {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });
  const parts = Object.fromEntries(dtf.formatToParts(utcDate).map((p) => [p.type, p.value]));
  const hour = parts.hour === '24' ? '00' : parts.hour;
  const asUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(hour),
    Number(parts.minute),
    Number(parts.second)
  );
  return (asUtc - utcDate.getTime()) / 60_000;
}

export function localWallClockToUtcIso({ year, month, day, hour = 9, minute = 0, second = 0 }, timeZone = 'Europe/Istanbul') {
  const guessUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  const offset1 = getTimeZoneOffsetMinutes(new Date(guessUtc), timeZone);
  const adjusted1 = guessUtc - offset1 * 60_000;
  const offset2 = getTimeZoneOffsetMinutes(new Date(adjusted1), timeZone);
  const finalUtc = guessUtc - offset2 * 60_000;
  return new Date(finalUtc).toISOString();
}

export function parseConstrainedRrule(rruleString = '') {
  const trimmed = String(rruleString || '').trim().toUpperCase();
  if (!trimmed) return null;
  if (trimmed === 'DAILY' || trimmed === 'WEEKLY' || trimmed === 'MONTHLY') {
    return { freq: trimmed, interval: 1, count: null, until: null };
  }
  const parts = Object.fromEntries(
    trimmed.replace(/^RRULE:/, '').split(';').filter(Boolean).map((kv) => kv.split('='))
  );
  const freq = parts.FREQ;
  if (!['DAILY', 'WEEKLY', 'MONTHLY'].includes(freq)) {
    throw new RangeError(`Desteklenmeyen RRULE FREQ: "${rruleString}"`);
  }
  return {
    freq,
    interval: Math.max(1, Number(parts.INTERVAL || 1)),
    count: parts.COUNT ? Number(parts.COUNT) : null,
    until: parts.UNTIL || null
  };
}

export function expandDstSafeRecurrences({
  startLocalDate, // 'YYYY-MM-DD'
  localTime = '09:00', // 'HH:mm' (ignored when allDay=true)
  durationMinutes = 60,
  timeZone = 'Europe/Istanbul',
  allDay = false,
  rrule = 'WEEKLY',
  count = 4,
  exceptionDates = [] // ['YYYY-MM-DD']
}) {
  const parsed = parseConstrainedRrule(rrule);
  const [y0, m0, d0] = startLocalDate.split('-').map(Number);
  const [hh, mm] = localTime.split(':').map(Number);
  const maxOccurrences = Math.min(count, parsed?.count ?? count);
  const exSet = new Set(exceptionDates);
  const results = [];
  let cursor = new Date(Date.UTC(y0, m0 - 1, d0));
  let stepIndex = 0;

  while (results.length < maxOccurrences && stepIndex < maxOccurrences + 32) {
    const year = cursor.getUTCFullYear();
    const month = cursor.getUTCMonth() + 1;
    const day = cursor.getUTCDate();
    const dateKey = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

    if (!exSet.has(dateKey)) {
      if (allDay) {
        results.push({
          occurrenceIndex: results.length,
          allDay: true,
          localDate: dateKey,
          timeZone,
          startIso: dateKey,
          endIso: dateKey
        });
      } else {
        const startIso = localWallClockToUtcIso({ year, month, day, hour: hh, minute: mm }, timeZone);
        const endIso = new Date(Date.parse(startIso) + durationMinutes * 60_000).toISOString();
        results.push({
          occurrenceIndex: results.length,
          allDay: false,
          localDate: dateKey,
          localTime,
          timeZone,
          startIso,
          endIso
        });
      }
    }

    if (!parsed) break;
    if (parsed.freq === 'DAILY') {
      cursor.setUTCDate(cursor.getUTCDate() + parsed.interval);
    } else if (parsed.freq === 'WEEKLY') {
      cursor.setUTCDate(cursor.getUTCDate() + 7 * parsed.interval);
    } else if (parsed.freq === 'MONTHLY') {
      cursor.setUTCMonth(cursor.getUTCMonth() + parsed.interval);
    }
    stepIndex++;
  }
  return results;
}
