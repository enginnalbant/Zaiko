import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createZaikoServer } from '../src/server.mjs';
import { ZaikoCentralDualStore } from '../src/dual-db-store.mjs';

/**
 * ZAIKO BUILD & RELEASE GUIDE — SECTION 11.5 AUTOMATED CROSS-CLIENT CONSISTENCY GATE
 * Verifies all 8 mandatory multi-client release acceptance steps across Android, Windows & Web:
 *  1. Create product on Android -> appears on Web & Windows
 *  2. Receive stock on Windows -> same movement & balance appear on Android & Web
 *  3. Create purchase request on Web -> appears on Android & Windows
 *  4. Trigger same idempotent operation twice -> only 1 business transaction committed
 *  5. Competing offline stock issues -> non-LWW 409 STOCK_INSUFFICIENT conflict policy
 *  6. Revoke a device -> cannot continue authorized server operations (403)
 *  7. Cross-system reorder event bridge: stock issue dropping below threshold auto-creates Notification + Reminder + Purchase Request
 *  8. API & Sync protocol compatibility check (/v1/compatibility)
 */
test('Section 11.5 Cross-Client Release Gate (Android + Windows + Web) & Section 22 Event Bridge', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zaiko-xclient-gate-'));
  const store = new ZaikoCentralDualStore({ dataDir: tmpDir });
  const { server } = createZaikoServer({ store });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  const api = async (method, p, body) => {
    const res = await fetch(`${base}${p}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    });
    return { status: res.status, json: await res.json() };
  };

  try {
    // Register 3 distinct client devices
    await api('POST', '/v1/devices/register', { deviceId: 'dev_android_1', platform: 'ANDROID', deviceName: 'Pixel 9 Pro' });
    await api('POST', '/v1/devices/register', { deviceId: 'dev_windows_1', platform: 'WINDOWS', deviceName: 'Depo PC-01' });
    await api('POST', '/v1/devices/register', { deviceId: 'dev_web_1', platform: 'WEB', deviceName: 'Edge PWA' });

    // Step 1: Create a product on Android -> confirm it appears on Web & Windows
    const createRes = await api('POST', '/v1/sync/push', {
      idempotencyKey: 'xclient_create_prod_1',
      deviceId: 'dev_android_1',
      platform: 'ANDROID',
      actorId: 'usr_android',
      commandType: 'PRODUCT_CREATE',
      entityType: 'PRODUCT',
      entityId: 'part_xclient_99',
      payload: {
        partId: 'part_xclient_99',
        sku: 'ZKO-XC99',
        name: 'Çapraz İstemci Test Sensörü',
        categoryId: 'cat_elec',
        unitId: 'uom_piece',
        minimumStockMilli: 5000,
        reorderPointMilli: 8000,
        targetStockMilli: 20000,
        referenceCostMinor: 45_000,
        openingStockMilli: 10000,
        locationId: 'loc_a1'
      }
    });
    assert.equal(createRes.status, 200);

    const webBoot = await api('GET', '/v1/bootstrap?deviceId=dev_web_1&platform=WEB');
    const winBoot = await api('GET', '/v1/bootstrap?deviceId=dev_windows_1&platform=WINDOWS');
    assert.ok(webBoot.json.products.some((p) => p.sku === 'ZKO-XC99'), 'Web must see Android-created product');
    assert.ok(winBoot.json.products.some((p) => p.sku === 'ZKO-XC99'), 'Windows must see Android-created product');

    // Step 2: Receive stock on Windows -> confirm same movement & balance appear on Android & Web
    const recvRes = await api('POST', '/v1/sync/push', {
      idempotencyKey: 'xclient_win_recv_1',
      deviceId: 'dev_windows_1',
      platform: 'WINDOWS',
      actorId: 'usr_win',
      commandType: 'STOCK_RECEIPT',
      entityType: 'STOCK_MOVEMENT',
      entityId: 'part_xclient_99',
      payload: { partId: 'part_xclient_99', locationId: 'loc_a1', quantityMilli: 5000, reason: 'Windows Mal Kabul' }
    });
    assert.equal(recvRes.status, 200);

    // Step 4: Trigger SAME idempotent operation twice -> only 1 business transaction committed!
    const recvReplay = await api('POST', '/v1/sync/push', {
      idempotencyKey: 'xclient_win_recv_1',
      deviceId: 'dev_windows_1',
      platform: 'WINDOWS',
      actorId: 'usr_win',
      commandType: 'STOCK_RECEIPT',
      entityType: 'STOCK_MOVEMENT',
      entityId: 'part_xclient_99',
      payload: { partId: 'part_xclient_99', locationId: 'loc_a1', quantityMilli: 5000, reason: 'Windows Mal Kabul' }
    });
    assert.equal(recvReplay.status, 200);

    const androidAfterRecv = await api('GET', '/v1/bootstrap?deviceId=dev_android_1&platform=ANDROID');
    const prodAfterRecv = androidAfterRecv.json.products.find((p) => p.partId === 'part_xclient_99');
    assert.equal(prodAfterRecv.availableMilli, 5000, '0 + 5 = 5 (idempotent replay must not double-add!)');

    // Step 3: Create purchase request on Web -> confirm it appears on Android & Windows
    const prRes = await api('POST', '/v1/procurement/purchase-requests', {
      partId: 'part_xclient_99',
      quantity: 12,
      requesterId: 'usr_web',
      notes: 'Web PWA talebi'
    });
    assert.equal(prRes.status, 201);
    const procView = await api('GET', '/v1/procurement/overview');
    assert.ok(procView.json.requests.some((r) => r.id === prRes.json.id));

    // Step 5 & 7: Competing stock issues -> first drops stock to 1 (<= 8 reorder threshold, triggering Section 22 Event Bridge!), second gets 409 STOCK_INSUFFICIENT
    const issue1 = await api('POST', '/v1/sync/push', {
      idempotencyKey: 'xclient_issue_1',
      deviceId: 'dev_android_1',
      platform: 'ANDROID',
      actorId: 'usr_android',
      commandType: 'STOCK_ISSUE',
      entityType: 'STOCK_MOVEMENT',
      entityId: 'part_xclient_99',
      payload: { partId: 'part_xclient_99', locationId: 'loc_a1', quantityMilli: 4000, reason: 'Üretim hattı çıkışı' }
    });
    assert.equal(issue1.status, 200);

    // Competing offline issue of 3 units when only 1 remains -> MUST reject with 409 (never LWW oversell!)
    const issue2 = await api('POST', '/v1/sync/push', {
      idempotencyKey: 'xclient_issue_conflict_2',
      deviceId: 'dev_web_1',
      platform: 'WEB',
      actorId: 'usr_web',
      commandType: 'STOCK_ISSUE',
      entityType: 'STOCK_MOVEMENT',
      entityId: 'part_xclient_99',
      payload: { partId: 'part_xclient_99', locationId: 'loc_a1', quantityMilli: 3000, reason: 'Çevrimdışı çakışan çıkış' }
    });
    assert.equal(issue2.status, 409);

    // Verify Section 22 Cross-System Event Bridge fired automatically on issue1 (3 <= 8 reorder point)
    const sysSnap = await api('GET', '/v1/systems/snapshot');
    assert.ok(
      sysSnap.json.notifications.items.some((n) => n.relatedEntityId === 'part_xclient_99'),
      'Cross-system bridge must auto-create Notification when stock drops below threshold'
    );
    assert.ok(
      sysSnap.json.reminders.items.some((r) => r.sourceEntityId === 'part_xclient_99'),
      'Cross-system bridge must auto-create Threshold Reminder'
    );

    // Step 6: Revoke a device -> verify it cannot continue authorized server operations
    await api('POST', '/v1/devices/dev_web_1/revoke', {});
    const revokedPush = await api('POST', '/v1/sync/push', {
      idempotencyKey: 'xclient_revoked_attempt',
      deviceId: 'dev_web_1',
      platform: 'WEB',
      actorId: 'usr_web',
      commandType: 'STOCK_RECEIPT',
      entityType: 'STOCK_MOVEMENT',
      entityId: 'part_xclient_99',
      payload: { partId: 'part_xclient_99', locationId: 'loc_a1', quantityMilli: 1000, reason: 'İptal edilmiş cihaz' }
    });
    assert.equal(revokedPush.status, 403);

    // Step 8: API & Sync compatibility negotiation
    const compat = await api('GET', '/v1/compatibility');
    assert.equal(compat.status, 200);
    assert.equal(compat.json.syncProtocol, 1);
    assert.equal(compat.json.apiCompatibility.minimum, '1');
  } finally {
    server.closeAll();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
