import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeKdvBreakdown,
  computeMarginAndMarkup,
  computeWeightedAverageCost,
  computeInventoryMath,
  convertUnit,
  evaluateSafeExpression,
  validateJournalEntry,
  computeCariBalance,
  computeCariAgingBuckets,
  computeCashflowSummary,
  classifyAbcInventory,
  reconcileStockCount,
  evaluateThreeWayMatch,
  computeSupplierScorecard,
  parseBarcodePayload,
  RapidScanDeduplicator,
  evaluateNotificationDispatch,
  detectCalendarConflicts,
  expandRecurringEvent,
  computeReminderSnooze,
  evaluateTaskReadiness,
  projectSmartWidgets
} from '../src/index.js';

test('System 16: Smart Calculation & Mathematics Engine', () => {
  const kdv = computeKdvBreakdown({ netMinor: 100_000, vatRateBps: 2000, discountBps: 1000 });
  assert.equal(kdv.discountMinor, 10_000);
  assert.equal(kdv.discountedNetMinor, 90_000);
  assert.equal(kdv.vatMinor, 18_000);
  assert.equal(kdv.grossMinor, 108_000);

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
    leadTimeDays: 9
  });
  assert.ok(math.eoq > 0 && math.safetyStock > 0 && math.reorderPoint > 36);
  assert.equal(convertUnit(2.5, 'kg', 'g'), 2500);
  assert.equal(evaluateSafeExpression('(120 + 30) * 1.2 / 3'), 60);
});

test('Systems 17 & 18: Smart Finance, Double-Entry Accounting & Cari Aging', () => {
  const valid = validateJournalEntry({
    lines: [
      { accountCode: '153', debitMinor: 50_000, creditMinor: 0 },
      { accountCode: '320', debitMinor: 0, creditMinor: 50_000 }
    ]
  });
  assert.equal(valid.valid, true);

  const invalid = validateJournalEntry({
    lines: [
      { accountCode: '153', debitMinor: 50_000, creditMinor: 0 },
      { accountCode: '320', debitMinor: 0, creditMinor: 40_000 }
    ]
  });
  assert.equal(invalid.valid, false);

  const cari = computeCariBalance([
    { debitMinor: 120_000, creditMinor: 0 },
    { debitMinor: 0, creditMinor: 45_000 }
  ]);
  assert.equal(cari.netBalanceMinor, 75_000);
  assert.equal(cari.direction, 'ALACAKLI_BIZ');

  const now = Date.UTC(2026, 11, 4);
  const DAY = 86_400_000;
  const aging = computeCariAgingBuckets([
    { totalMinor: 10_000, paidMinor: 0, dueAt: now + 5 * DAY },
    { totalMinor: 20_000, paidMinor: 5_000, dueAt: now - 15 * DAY },
    { totalMinor: 30_000, paidMinor: 0, dueAt: now - 100 * DAY }
  ], now);
  assert.equal(aging.currentMinor, 10_000);
  assert.equal(aging.days1To30Minor, 15_000);
  assert.equal(aging.days90PlusMinor, 30_000);
  assert.equal(aging.totalOpenMinor, 55_000);

  const cf = computeCashflowSummary([
    { type: 'INFLOW', amountMinor: 200_000, category: 'Satış' },
    { type: 'OUTFLOW', amountMinor: 85_000, category: 'Tedarik' }
  ]);
  assert.equal(cf.netCashflowMinor, 115_000);
});

test('Systems 19, 20 & 21: Inventory ABC, 3-Way Match & Barcode/QR Parsing', () => {
  const abc = classifyAbcInventory([
    { sku: 'A1', quantity: 10, unitCostMinor: 100_000 },
    { sku: 'B1', quantity: 5, unitCostMinor: 20_000 },
    { sku: 'C1', quantity: 2, unitCostMinor: 5_000 }
  ]);
  assert.equal(abc[0].sku, 'A1');
  assert.equal(abc[0].abcClass, 'A');

  const rec = reconcileStockCount(50, 47, 10_000);
  assert.equal(rec.status, 'SHORTAGE');
  assert.equal(rec.varianceQty, -3);

  const matchOk = evaluateThreeWayMatch({ poQty: 10, poUnitMinor: 1000, grnQty: 10, invoiceQty: 10, invoiceUnitMinor: 1015 });
  assert.equal(matchOk.matched, true);
  const matchFail = evaluateThreeWayMatch({ poQty: 10, poUnitMinor: 1000, grnQty: 8, invoiceQty: 10, invoiceUnitMinor: 1000 });
  assert.equal(matchFail.matched, false);

  const scorecard = computeSupplierScorecard({ onTimeRatePct: 96, qualityPassPct: 98, priceCompetitivenessPct: 88, responsivenessPct: 92 });
  assert.equal(scorecard.tier, 'STRATEGIC_A');

  const qr = parseBarcodePayload('zaiko://product/ZKO-1001?loc=loc_a1&lot=L2026');
  assert.equal(qr.format, 'ZAIKO_QR_URI');
  assert.equal(qr.valid, true);
  assert.equal(qr.sku, 'ZKO-1001');
  assert.equal(qr.locationId, 'loc_a1');

  const gs1 = parseBarcodePayload('(01)08690000123457(10)LOT99(17)271231');
  assert.equal(gs1.format, 'GS1_128');
  assert.equal(gs1.lotNumber, 'LOT99');

  const ean = parseBarcodePayload('8690000123452');
  assert.equal(ean.format, 'EAN_13');
  assert.equal(ean.valid, true);

  const dedup = new RapidScanDeduplicator(1000);
  assert.equal(dedup.shouldAccept('ZKO-1001', 1000), true);
  assert.equal(dedup.shouldAccept('ZKO-1001', 1500), false);
  assert.equal(dedup.shouldAccept('ZKO-1001', 2100), true);
});

test('Systems 11-15: Notifications, Calendar, Reminders, Tasks & Smart Widgets', () => {
  assert.equal(evaluateNotificationDispatch({ priority: 'P2', hourOfDay: 23 }).deferred, true);
  assert.equal(evaluateNotificationDispatch({ priority: 'P0', hourOfDay: 23 }).deliver, true);

  const conflicts = detectCalendarConflicts([
    { id: 'e1', startMs: 1000, endMs: 3000 },
    { id: 'e2', startMs: 2500, endMs: 4000 }
  ]);
  assert.equal(conflicts.length, 1);

  const recEvents = expandRecurringEvent({ id: 'r1', startMs: 0, endMs: 3600_000, rrule: 'WEEKLY' }, 3);
  assert.equal(recEvents.length, 3);

  const snoozed = computeReminderSnooze({ id: 'rem1', snoozeCount: 0 }, 30, 1000);
  assert.equal(snoozed.status, 'SNOOZED');
  assert.equal(snoozed.snoozeCount, 1);

  const tasksMap = new Map([['t1', { id: 't1', status: 'IN_PROGRESS' }]]);
  const readiness = evaluateTaskReadiness({ id: 't2', dependsOnIds: ['t1'], checklist: [{ done: true }, { done: false }] }, tasksMap);
  assert.equal(readiness.canStart, false);
  assert.equal(readiness.checklistPct, 50);

  const widgets = projectSmartWidgets({
    products: [{ stockQty: 2, minStock: 5 }],
    notifications: [{ readAt: null }],
    tasks: [{ status: 'OPEN' }],
    cashflow: { netCashflowMinor: 125_000 }
  });
  assert.equal(widgets.length, 4);
});
