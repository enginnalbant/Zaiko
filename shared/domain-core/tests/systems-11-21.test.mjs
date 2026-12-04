import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ZaikoEngineRegistry,
  SHARED_EVENT_CATALOG,
  createEventEnvelope,
  transitionOfflineCommand,
  authorizeCapability,
  expandDstSafeRecurrences,
  createNotificationWithDeliveries,
  buildNotificationDigest,
  evaluateNotificationDispatch,
  detectCalendarConflicts,
  expandRecurringEvent,
  exportCalendarToIcs,
  evaluateReminderCondition,
  computeReminderSnooze,
  hasTaskDependencyCycle,
  transitionTaskState,
  evaluateTaskReadiness,
  SMART_WIDGET_CATALOG,
  projectSmartWidgets,
  ROUNDING_MODES,
  divideRoundedBigInt,
  createCalculationEnvelope,
  computeKdvBreakdown,
  allocateLandedCosts,
  computeMarginAndMarkup,
  computeWeightedAverageCost,
  computeInventoryMath,
  convertUnit,
  evaluateSafeExpression,
  transitionFinancialTransaction,
  allocatePaymentToDocument,
  buildCashflowForecast,
  validateJournalEntry,
  createReversalJournalEntry,
  buildJournalFromBusinessDocument,
  computeCariBalance,
  computeCariAgingBuckets,
  computeCashflowSummary,
  OFFLINE_STOCK_POLICIES,
  evaluateOfflineStockOperation,
  computeStockAvailability,
  buildBalancedTransferMovements,
  classifyAbcInventory,
  reconcileStockCount,
  normalizeAndCompareSupplierQuotes,
  validateProcurementApproval,
  evaluateThreeWayMatch,
  computeSupplierScorecard,
  parseBarcodePayload,
  resolveBarcodeIdentifier,
  BarcodeStabilityFilter,
  RapidScanDeduplicator
} from '../src/index.js';

test('Core Foundation: Engine Lifecycle, Event Envelope (27 types), Offline Command Machine, RBAC/R4 AI Gate & DST-Safe RRULE', () => {
  assert.equal(SHARED_EVENT_CATALOG.length, 27);
  const reg = new ZaikoEngineRegistry();
  reg.register({ engineId: 'inventory.movement', capabilitySet: ['inventory.stock.receive'] });
  const ready = reg.setState('inventory.movement', 'Ready', { lastSuccessfulRunAt: '2026-12-04T10:00:00Z' });
  assert.equal(ready.healthState, 'Ready');

  const env = createEventEnvelope({
    eventType: 'inventory.stock.received.v1',
    aggregateType: 'StockItem',
    aggregateId: 'part_1',
    aggregateVersion: 4,
    payload: { qty: 10 }
  });
  assert.equal(env.schemaVersion, 1);
  assert.ok(env.idempotencyKey.includes('part_1'));

  let cmd = { id: 'cmd_1', state: 'Draft' };
  cmd = transitionOfflineCommand(cmd, 'Queued');
  cmd = transitionOfflineCommand(cmd, 'Sending');
  cmd = transitionOfflineCommand(cmd, 'NeedsReview', { conflictDetail: 'STOCK_INSUFFICIENT' });
  assert.equal(cmd.state, 'NeedsReview');
  assert.throws(() => transitionOfflineCommand({ id: 'c2', state: 'Reconciled' }, 'Queued'));

  // RBAC & AI R4 gate
  const aiR4 = authorizeCapability({ capabilityId: 'accounting.journal.post', role: 'Owner', isAiActor: true });
  assert.equal(aiR4.allowed, false);
  assert.equal(aiR4.requiresHumanApproval, true);
  assert.equal(authorizeCapability({ capabilityId: 'finance.read', role: 'Viewer' }).allowed, false);
  assert.equal(authorizeCapability({ capabilityId: 'finance.read', role: 'Finance' }).allowed, true);

  // DST-safe recurrence across US spring-forward (2026-03-08): 09:00 local stays 09:00 America/New_York!
  const dstEvents = expandDstSafeRecurrences({
    startLocalDate: '2026-03-02',
    localTime: '09:00',
    timeZone: 'America/New_York',
    rrule: 'FREQ=WEEKLY;INTERVAL=1',
    count: 3,
    exceptionDates: ['2026-03-09']
  });
  assert.equal(dstEvents.length, 3);
  assert.equal(dstEvents[0].startIso, '2026-03-02T14:00:00.000Z'); // EST (UTC-5)
  assert.equal(dstEvents[1].localDate, '2026-03-16'); // Skipped EXDATE 2026-03-09
  assert.equal(dstEvents[1].startIso, '2026-03-16T13:00:00.000Z'); // EDT (UTC-4) -> local wall-clock stayed 09:00!

  // All-day date does not shift with UTC
  const allDay = expandDstSafeRecurrences({ startLocalDate: '2026-12-04', allDay: true, rrule: 'DAILY', count: 2 });
  assert.equal(allDay[0].startIso, '2026-12-04');
  assert.equal(allDay[1].startIso, '2026-12-05');
});

test('Systems 11-15: Notifications+Deliveries, Calendar+ICS, Reminder DSL, Task Cycle/Conflict Guard & Permission-Scoped Widgets', () => {
  // System 11
  assert.equal(evaluateNotificationDispatch({ priority: 'P2', hourOfDay: 23 }).deferred, true);
  assert.equal(evaluateNotificationDispatch({ priority: 'P0', hourOfDay: 23 }).deliver, true);
  const { notification, deliveries } = createNotificationWithDeliveries({
    type: 'stock.reorder.critical',
    titleParams: { sku: 'ZKO-1001', name: 'Rulman 6204', qty: 3, minStock: 10 },
    eligibleDevices: [{ deviceId: 'dev_and_1', platform: 'android', pushEnabled: true }]
  });
  assert.equal(notification.readAt, null);
  assert.equal(deliveries.length, 2);
  assert.equal(deliveries[1].deliveryStatus, 'pending'); // never falsely marked read!
  const digest = buildNotificationDigest([{ priority: 'LOW', category: 'inventory', readAt: null }]);
  assert.equal(digest.totalLowPriorityUnread, 1);

  // System 12
  const conflicts = detectCalendarConflicts([
    { id: 'e1', startMs: 1000, endMs: 3000 },
    { id: 'e2', startMs: 2500, endMs: 4000 }
  ]);
  assert.equal(conflicts.length, 1);
  const recEvents = expandRecurringEvent({ id: 'r1', startMs: 0, endMs: 3600_000, rrule: 'WEEKLY' }, 3);
  assert.equal(recEvents.length, 3);
  const ics = exportCalendarToIcs([{ id: 'ev_1', title: 'Depo Sayımı', allDay: true, startLocalDate: '2026-12-10' }]);
  assert.ok(ics.includes('BEGIN:VCALENDAR') && ics.includes('DTSTART;VALUE=DATE:20261210'));

  // System 13
  assert.equal(evaluateReminderCondition({ schemaVersion: 1, field: 'stockQty', operator: 'LTE', threshold: 5 }, { stockQty: 4 }).matched, true);
  assert.throws(() => evaluateReminderCondition({ schemaVersion: 1, field: 'x', operator: 'EVAL', threshold: 1 }, { x: 1 }));
  const snoozed = computeReminderSnooze({ id: 'rem1', snoozeCount: 0, recurrenceRule: 'FREQ=WEEKLY' }, 30, 1000);
  assert.equal(snoozed.status, 'SNOOZED');
  assert.equal(snoozed.recurrenceRule, 'FREQ=WEEKLY'); // Parent RRULE preserved!

  // System 14: DFS cycle rejection, mandatory checklist & non-LWW version conflict
  const taskList = [
    { id: 't1', status: 'IN_PROGRESS', dependsOnIds: [] },
    { id: 't2', status: 'READY', dependsOnIds: ['t1'] }
  ];
  assert.equal(hasTaskDependencyCycle(taskList, 't1', 't2'), true);
  assert.equal(hasTaskDependencyCycle(taskList, 't3', 't2'), false);

  const checklistFail = transitionTaskState(
    { id: 't5', status: 'IN_PROGRESS', version: 2, checklist: [{ id: 'c1', done: false, mandatory: true }] },
    'COMPLETED'
  );
  assert.equal(checklistFail.ok, false);
  assert.equal(checklistFail.code, 'MANDATORY_CHECKLIST_INCOMPLETE');

  const conflictFail = transitionTaskState(
    { id: 't5', status: 'COMPLETED', version: 3 },
    'CANCELLED',
    { expectedVersion: 2 }
  );
  assert.equal(conflictFail.ok, false);
  assert.equal(conflictFail.conflict, true);

  const tasksMap = new Map([['t1', { id: 't1', status: 'IN_PROGRESS' }]]);
  const readiness = evaluateTaskReadiness({ id: 't2', dependsOnIds: ['t1'], checklist: [{ done: true }, { done: false }] }, tasksMap);
  assert.equal(readiness.canStart, false);
  assert.equal(readiness.checklistPct, 50);

  // System 15: 11 declarative widget catalog + permission projection strips Finance widget for Viewer!
  assert.equal(SMART_WIDGET_CATALOG.length, 11);
  const ownerWidgets = projectSmartWidgets({
    role: 'Owner',
    products: [{ stockQty: 2, minStock: 5 }],
    notifications: [{ readAt: null }],
    tasks: [{ status: 'READY' }],
    cashflow: { netCashflowMinor: 125_000 }
  });
  const viewerWidgets = projectSmartWidgets({
    role: 'Viewer',
    products: [{ stockQty: 2, minStock: 5 }],
    notifications: [{ readAt: null }],
    tasks: [{ status: 'READY' }],
    cashflow: { netCashflowMinor: 125_000 }
  });
  assert.equal(ownerWidgets.length, 4);
  assert.equal(viewerWidgets.length, 3); // Finance widget stripped for Viewer!
});

test('System 16: Smart Calculation, Rounding Policies, Trace Envelope, Landed Cost Allocation & Unit Rules', () => {
  assert.equal(divideRoundedBigInt(5n, 2n, ROUNDING_MODES.HALF_UP), 3n);
  assert.equal(divideRoundedBigInt(5n, 2n, ROUNDING_MODES.HALF_EVEN), 2n);
  assert.equal(divideRoundedBigInt(7n, 2n, ROUNDING_MODES.HALF_EVEN), 4n);
  assert.equal(divideRoundedBigInt(5n, 2n, ROUNDING_MODES.TOWARD_ZERO), 2n);

  const kdv = computeKdvBreakdown({ netMinor: 100_000, vatRateBps: 2000, discountBps: 1000 });
  assert.equal(kdv.discountMinor, 10_000);
  assert.equal(kdv.discountedNetMinor, 90_000);
  assert.equal(kdv.vatMinor, 18_000);
  assert.equal(kdv.grossMinor, 108_000);
  assert.ok(kdv.trace.length === 4);

  const env = createCalculationEnvelope({ calculationType: 'KDV', normalizedInputs: { netMinor: 100_000 }, result: kdv });
  assert.ok(env.calculationId.startsWith('calc_'));
  assert.equal(env.policyVersion, 'zaiko.calc.policy.v2');

  const landed = allocateLandedCosts({
    lines: [
      { sku: 'A', quantity: 10, lineNetMinor: 100_000 },
      { sku: 'B', quantity: 5, lineNetMinor: 300_000 }
    ],
    freightMinor: 40_000
  });
  assert.equal(landed.allocatedLines[0].allocatedExtraMinor, 10_000);
  assert.equal(landed.allocatedLines[1].allocatedExtraMinor, 30_000);

  const margin = computeMarginAndMarkup(80_000, 100_000);
  assert.equal(margin.marginPct, 20);
  assert.equal(margin.markupPct, 25);
  assert.equal(computeWeightedAverageCost(10, 10_000, 10, 20_000), 15_000);

  const math = computeInventoryMath({
    annualDemand: 1200,
    orderCostMinor: 50_000,
    holdingCostMinorPerUnitYear: 2_000,
    avgDailyDemand: 4,
    demandStdDev: 1.5,
    leadTimeDays: 9,
    currentAvailableQty: 40
  });
  assert.ok(math.eoq > 0 && math.safetyStock > 0 && math.reorderPoint > 36 && math.daysOfCover === 10);

  assert.equal(convertUnit(2.5, 'kg', 'g'), 2500);
  assert.equal(convertUnit(2, 'koli', 'adet', { supplierPackSize: 24 }), 48);
  assert.throws(() => convertUnit(2, 'koli', 'adet')); // Explicit supplierPackSize required!
  assert.throws(() => convertUnit(1, 'kg', 'lt')); // Incompatible dimensions rejected!
  assert.equal(evaluateSafeExpression('(120 + 30) * 1.2 / 3'), 60);
});

test('Systems 17 & 18: Finance Lifecycle, Double-Payment Guard, Double-Entry Accounting, Period Close & Immutable Reversal', () => {
  // Draft cannot be allocated to invoice
  const draftAlloc = allocatePaymentToDocument({
    paymentTransaction: { status: 'draft' },
    targetDocumentTotalMinor: 50_000,
    requestedAllocationMinor: 20_000
  });
  assert.equal(draftAlloc.ok, false);
  assert.equal(draftAlloc.code, 'PAYMENT_NOT_POSTED');

  // Lifecycle transition & immutability once posted
  let tx = { id: 'pay_1', status: 'draft', version: 1 };
  tx = transitionFinancialTransaction(tx, 'approved', { actorId: 'usr_mgr' }).transaction;
  tx = transitionFinancialTransaction(tx, 'posted', { actorId: 'usr_fin' }).transaction;
  assert.equal(tx.status, 'posted');
  const illegalCancel = transitionFinancialTransaction(tx, 'cancelled');
  assert.equal(illegalCancel.ok, false);
  assert.equal(illegalCancel.code, 'POSTED_TRANSACTION_IMMUTABLE');

  // Partial allocation + over-allocation guard
  const alloc1 = allocatePaymentToDocument({ paymentTransaction: tx, targetDocumentTotalMinor: 50_000, alreadyAllocatedMinor: 0, requestedAllocationMinor: 30_000 });
  assert.equal(alloc1.ok, true);
  assert.equal(alloc1.remainingOpenMinor, 20_000);
  const allocOver = allocatePaymentToDocument({ paymentTransaction: tx, targetDocumentTotalMinor: 50_000, alreadyAllocatedMinor: 30_000, requestedAllocationMinor: 25_000 });
  assert.equal(allocOver.ok, false);
  assert.equal(allocOver.code, 'OVER_ALLOCATION_REJECTED');

  const forecast = buildCashflowForecast({ currentBalanceMinor: 100_000, scheduledInflows: [{ amountMinor: 50_000 }], scheduledOutflows: [{ amountMinor: 180_000 }] });
  assert.equal(forecast.isForecastOnly, true);
  assert.equal(forecast.cashShortageWarning, true);

  // Double-entry + closed period + reversal
  const posting = buildJournalFromBusinessDocument({ documentType: 'SUPPLIER_INVOICE', documentId: 'INV-100', netMinor: 100_000, vatMinor: 20_000, partnerId: 'bp_1' });
  assert.equal(validateJournalEntry(posting).valid, true);
  assert.equal(validateJournalEntry(posting, { periodStatus: 'CLOSED' }).valid, false);

  const reversed = createReversalJournalEntry({ ...posting, id: 'jrn_1', journalNumber: 'YEV-001', status: 'POSTED' });
  assert.equal(validateJournalEntry(reversed).valid, true);
  assert.equal(reversed.reversalOfId, 'jrn_1');

  const cari = computeCariBalance([{ debitMinor: 120_000, creditMinor: 0 }, { debitMinor: 0, creditMinor: 45_000 }]);
  assert.equal(cari.netBalanceMinor, 75_000);
  assert.equal(cari.direction, 'ALACAKLI_BIZ');

  const now = Date.UTC(2026, 11, 4);
  const DAY = 86_400_000;
  const aging = computeCariAgingBuckets([
    { totalMinor: 10_000, paidMinor: 0, dueAt: now + 5 * DAY },
    { totalMinor: 20_000, paidMinor: 5_000, dueAt: now - 15 * DAY },
    { totalMinor: 30_000, paidMinor: 0, dueAt: now - 100 * DAY }
  ], now);
  assert.equal(aging.totalOpenMinor, 55_000);

  const cf = computeCashflowSummary([{ type: 'INFLOW', amountMinor: 200_000, category: 'Satış' }, { type: 'OUTFLOW', amountMinor: 85_000, category: 'Tedarik' }]);
  assert.equal(cf.netCashflowMinor, 115_000);
});

test('Systems 19, 20 & 21: Offline Stock Policy, Availability, Balanced Transfer, Quote Normalization, SoD, Internal Opaque QR & Barcode Pipeline', () => {
  // System 19
  const polA = evaluateOfflineStockOperation({ policy: OFFLINE_STOCK_POLICIES.POLICY_A_ONLINE_CONFIRMATION, isOnline: false, quantity: 5 });
  assert.equal(polA.canCommitLocally, false);
  assert.equal(polA.nextCommandState, 'Queued');

  const avail = computeStockAvailability({ onHandMillis: 25_000, reservedMillis: 7_000, incomingMillis: 10_000 });
  assert.equal(avail.availableMillis, 18_000);

  const xfer = buildBalancedTransferMovements({ transferId: 'tr_1', partId: 'p1', fromLocationId: 'loc_a1', toLocationId: 'loc_b1', quantityMillis: 5000, actorId: 'u1', deviceId: 'd1', idempotencyKey: 'k1' });
  assert.equal(xfer.outbound.deltaMillis + xfer.inbound.deltaMillis, 0);

  const abc = classifyAbcInventory([
    { sku: 'A1', quantity: 10, unitCostMinor: 100_000 },
    { sku: 'B1', quantity: 5, unitCostMinor: 20_000 },
    { sku: 'C1', quantity: 2, unitCostMinor: 5_000 }
  ]);
  assert.equal(abc[0].abcClass, 'A');
  assert.equal(reconcileStockCount(50, 47, 10_000).requiresApproval, true);

  // System 20
  const cmp = normalizeAndCompareSupplierQuotes([
    { id: 'q1', supplierId: 's1', supplierName: 'A', unitPriceMinor: 10_000, currencyCode: 'TRY', packSize: 1, shippingMinor: 50_000, vatPct: 20 },
    { id: 'q2', supplierId: 's2', supplierName: 'B', unitPriceMinor: 11_000, currencyCode: 'TRY', packSize: 1, shippingMinor: 0, vatPct: 20 }
  ], { requestedBaseQty: 10 });
  assert.equal(cmp.recommendedQuoteId, 'q2'); // Lower landed cost despite higher raw unit price!

  const sod = validateProcurementApproval({ requesterId: 'usr_1', approverId: 'usr_1', approverRole: 'Manager', amountMinor: 100_000 });
  assert.equal(sod.approved, false);
  assert.equal(sod.code, 'SEPARATION_OF_DUTIES_VIOLATION');

  assert.equal(evaluateThreeWayMatch({ poQty: 10, poUnitMinor: 1000, grnQty: 10, invoiceQty: 10, invoiceUnitMinor: 1015 }).matched, true);
  assert.equal(computeSupplierScorecard({ onTimeRatePct: 96, qualityPassPct: 98, priceCompetitivenessPct: 88, responsivenessPct: 92 }).tier, 'STRATEGIC_A');

  // System 21: Internal Opaque JSON QR + Blocked External URL + Ambiguity + Frame Stability
  const internalQr = parseBarcodePayload(JSON.stringify({ schema: 'zaiko.stock-item', version: 1, entityId: 'part_brg_001', tenantHint: 'tenant_default' }));
  assert.equal(internalQr.format, 'ZAIKO_INTERNAL_QR');
  assert.equal(internalQr.valid, true);
  assert.equal(internalQr.entityId, 'part_brg_001');

  const blockedUrl = parseBarcodePayload('https://evil.example/phish');
  assert.equal(blockedUrl.valid, false);
  assert.equal(blockedUrl.unsafeExternalUrl, true);

  const products = [
    { id: 'part_brg_001', sku: 'ZKO-1001', name: 'Rulman 6204', barcode: '8690000123452' },
    { id: 'part_brg_002', sku: 'ZKO-1002', name: 'Rulman 6205', barcode: '8690000123452' }
  ];
  const exactRes = resolveBarcodeIdentifier({ rawValue: 'ZKO-1001', products });
  assert.equal(exactRes.status, 'exact_match');
  const multiRes = resolveBarcodeIdentifier({ rawValue: '8690000123452', products });
  assert.equal(multiRes.status, 'multiple_matches');
  assert.equal(multiRes.matchedItem, null); // Never auto-selects arbitrarily!
  const unauthRes = resolveBarcodeIdentifier({ rawValue: 'ZKO-1001', products, authorized: false });
  assert.equal(unauthRes.status, 'not_authorized');

  const stability = new BarcodeStabilityFilter(2);
  assert.equal(stability.pushFrame('ZKO-1001'), null);
  assert.equal(stability.pushFrame('ZKO-1001'), 'ZKO-1001');

  const dedup = new RapidScanDeduplicator(1000);
  assert.equal(dedup.shouldAccept('ZKO-1001', 1000), true);
  assert.equal(dedup.shouldAccept('ZKO-1001', 1500), false);
  assert.equal(dedup.shouldAccept('ZKO-1001', 2100), true);
});
