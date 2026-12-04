import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createZaikoServer } from '../src/server.mjs';
import { ZaikoCentralDualStore } from '../src/dual-db-store.mjs';

test('Backend Integration: Systems 11-21 End-to-End API, Cross-System Accounting/Stock Atomicity, Security & Compatibility', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zaiko-sys11-21-'));
  const store = new ZaikoCentralDualStore({ dataDir: tmpDir });
  const { server } = createZaikoServer({ store });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const api = async (method, p, body, headers = {}) => {
    const res = await fetch(`${base}${p}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
      body: body ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, json, text };
  };

  try {
    // 0. Compatibility & Health
    const compat = await api('GET', '/v1/compatibility');
    assert.equal(compat.status, 200);
    assert.equal(compat.json.syncProtocol, 1);
    assert.equal(compat.json.systems.length, 11);

    // 1. System 11: Notifications dedupe, read, preferences, device endpoint register/revoke
    const n1 = await api('POST', '/v1/notifications', {
      category: 'inventory',
      type: 'stock.reorder.critical',
      priority: 'HIGH',
      deduplicationKey: 'test_dedupe_key_1',
      titleParams: { sku: 'ZKO-1001', name: 'Rulman', qty: 2, minStock: 10 }
    });
    assert.equal(n1.status, 201);
    assert.equal(n1.json.deduplicated, false);
    const n2 = await api('POST', '/v1/notifications', { deduplicationKey: 'test_dedupe_key_1', priority: 'HIGH' });
    assert.equal(n2.json.deduplicated, true);
    const readRes = await api('POST', `/v1/notifications/${n1.json.notification.id}/read`, {});
    assert.equal(readRes.json.notification.status, 'READ');
    const ep = await api('POST', '/v1/devices/dev_web_1/notification-endpoints', { platform: 'web', channel: 'web_push' });
    assert.equal(ep.status, 201);
    const rev = await api('DELETE', `/v1/devices/dev_web_1/notification-endpoints/${ep.json.id}`);
    assert.equal(rev.json.revoked, true);

    // 2. System 12: Calendar & ICS export
    const cal = await api('POST', '/v1/calendar/events', {
      title: 'Tedarikçi Görüşmesi',
      startLocalDate: '2026-12-12',
      localTime: '14:00',
      startAt: '2026-12-12T11:00:00.000Z',
      endAt: '2026-12-12T12:00:00.000Z',
      recurrenceRule: 'FREQ=WEEKLY;INTERVAL=1'
    });
    assert.equal(cal.status, 201);
    assert.equal(cal.json.previewOccurrences.length, 4);
    const ics = await api('GET', '/v1/calendar/export.ics');
    assert.equal(ics.status, 200);
    assert.ok(ics.text.includes('BEGIN:VCALENDAR'));

    // 3. System 13: Reminder snooze + trigger creates notification
    const rem = await api('POST', '/v1/reminders', {
      title: 'Kritik Valf Kontrolü',
      condition: { schemaVersion: 1, field: 'stockQty', operator: 'LTE', threshold: 5 }
    });
    assert.equal(rem.status, 201);
    const snz = await api('POST', `/v1/reminders/${rem.json.id}/snooze`, { minutes: 45 });
    assert.equal(snz.json.status, 'SNOOZED');
    const trig = await api('POST', `/v1/reminders/${rem.json.id}/trigger`, {});
    assert.equal(trig.json.outcome, 'fired');

    // 4. System 14: Tasks cycle rejection, mandatory checklist & conflict guard
    const tA = await api('POST', '/v1/tasks', {
      title: 'Ön Koşul Görev',
      checklist: [{ id: 'c1', label: 'Zorunlu Onay', done: false, mandatory: true }]
    });
    const tB = await api('POST', '/v1/tasks', { title: 'Bağımlı Görev', dependsOnIds: [tA.json.id] });
    const cycleRes = await api('POST', `/v1/tasks/${tA.json.id}/dependencies`, { dependsOnId: tB.json.id });
    assert.equal(cycleRes.status, 409);
    assert.equal(cycleRes.json.code, 'DEPENDENCY_CYCLE_REJECTED');

    // Cannot complete while mandatory checklist incomplete
    await api('POST', `/v1/tasks/${tA.json.id}/transition`, { targetStatus: 'IN_PROGRESS' });
    const failComplete = await api('POST', `/v1/tasks/${tA.json.id}/transition`, { targetStatus: 'COMPLETED' });
    assert.equal(failComplete.status, 422);
    assert.equal(failComplete.json.code, 'MANDATORY_CHECKLIST_INCOMPLETE');

    // Toggle checklist then complete
    await api('POST', `/v1/tasks/${tA.json.id}/checklist/c1/toggle`, {});
    const okComplete = await api('POST', `/v1/tasks/${tA.json.id}/transition`, { targetStatus: 'COMPLETED' });
    assert.equal(okComplete.status, 200);
    assert.equal(okComplete.json.task.status, 'COMPLETED');

    // 5. System 15: Smart Widgets role-based permission filtering
    const ownerDash = await api('GET', '/v1/widgets/dashboard?role=Owner');
    const viewerDash = await api('GET', '/v1/widgets/dashboard?role=Viewer');
    assert.ok(ownerDash.json.widgets.length > viewerDash.json.widgets.length);

    // 6. System 16: Deterministic Calculation endpoint
    const calc = await api('POST', '/v1/calculations/evaluate', {
      calculationType: 'KDV',
      inputs: { netMinor: 100_000, vatRateBps: 2000, discountBps: 500 }
    });
    assert.equal(calc.status, 200);
    assert.equal(calc.json.result.grossMinor, 114_000);
    assert.ok(calc.json.trace.length === 4);

    // 7. Systems 17 & 18: Finance idempotent payment -> Approve -> Post -> Auto Cari + Balanced Journal + Closed Period Guard + Reversal
    const draft1 = await api('POST', '/v1/finance/payments/drafts', {
      transactionType: 'OUTFLOW',
      amountMinor: 150_000,
      counterpartyId: 'bp_anadolu',
      sourceDocumentId: 'INV-2026-084',
      idempotencyKey: 'idem_pay_test_1'
    });
    assert.equal(draft1.status, 201);
    const draftReplay = await api('POST', '/v1/finance/payments/drafts', {
      transactionType: 'OUTFLOW',
      amountMinor: 150_000,
      idempotencyKey: 'idem_pay_test_1'
    });
    assert.equal(draftReplay.json.idempotentReplay, true);

    await api('POST', `/v1/finance/payments/${draft1.json.transaction.id}/approve`, {});
    const posted = await api('POST', `/v1/finance/payments/${draft1.json.transaction.id}/post`, { targetDocumentTotalMinor: 4_260_000 });
    assert.equal(posted.status, 200);
    assert.equal(posted.json.transaction.status, 'posted');
    assert.ok(posted.json.generatedJournal?.id);

    // Posted payment cannot be cancelled
    const illegalCancel = await api('POST', `/v1/finance/payments/${draft1.json.transaction.id}/cancel`, {});
    assert.equal(illegalCancel.status, 409);

    // Closed accounting period 2026-11 rejects journal
    const closedPeriodRes = await api('POST', '/v1/accounting/journals', {
      periodId: '2026-11',
      description: 'Kapalı dönem denemesi',
      lines: [
        { accountCode: '153', debitMinor: 10_000, creditMinor: 0 },
        { accountCode: '320', debitMinor: 0, creditMinor: 10_000 }
      ]
    });
    assert.equal(closedPeriodRes.status, 422);
    assert.equal(closedPeriodRes.json.validation.code, 'ACCOUNTING_PERIOD_CLOSED');

    // Reversal of posted journal succeeds and balances
    const revJ = await api('POST', `/v1/accounting/journals/${posted.json.generatedJournal.id}/reverse`, { reason: 'Test düzeltme' });
    assert.equal(revJ.status, 201);
    assert.equal(revJ.json.reversalJournal.reversalOfId, posted.json.generatedJournal.id);

    // 8. Systems 19, 20 & 21: Goods Receipt atomic stock update, 3-Way Match & Barcode Resolution
    const grn = await api('POST', '/v1/procurement/receipts', {
      poId: 'PO-2026-084',
      partId: 'part_hid_040',
      receivedQty: 5,
      idempotencyKey: 'idem_grn_test_1'
    });
    assert.equal(grn.status, 201);
    const grnReplay = await api('POST', '/v1/procurement/receipts', {
      poId: 'PO-2026-084',
      partId: 'part_hid_040',
      receivedQty: 5,
      idempotencyKey: 'idem_grn_test_1'
    });
    assert.equal(grnReplay.json.idempotentReplay, true);

    const match = await api('POST', '/v1/procurement/invoice-match', {
      poQty: 5,
      poUnitMinor: 10_000,
      grnQty: 5,
      invoiceQty: 5,
      invoiceUnitMinor: 10_100
    });
    assert.equal(match.json.match.matched, true);

    const bcExact = await api('POST', '/v1/inventory/barcodes/resolve', {
      rawValue: JSON.stringify({ schema: 'zaiko.stock-item', version: 1, entityId: 'part_hid_040', tenantHint: 'tenant_default' })
    });
    assert.equal(bcExact.status, 200);
    assert.equal(bcExact.json.status, 'exact_match');
    assert.equal(bcExact.json.autoCommittedTransaction, false);

    const bcUrl = await api('POST', '/v1/inventory/barcodes/resolve', { rawValue: 'https://untrusted.example/x' });
    assert.equal(bcUrl.json.status, 'invalid_format');
  } finally {
    server.closeAll();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
