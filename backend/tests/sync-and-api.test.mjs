import test from 'node:test';
import assert from 'node:assert/strict';
import { createZaikoServer } from '../src/server.mjs';
import { ZaikoCentralDualStore } from '../src/dual-db-store.mjs';
import { buildSyncCommandEnvelope } from '../../shared/domain-core/src/index.js';

test('Multi-client sync: idempotency, payload-mismatch guard, non-LWW stock conflict, device revocation & live SSE', async () => {
  const store = new ZaikoCentralDualStore({ inMemory: true });
  const { server } = createZaikoServer({ store });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Bootstrap read parity across Web & Windows
    const bootRes = await fetch(`${baseUrl}/v1/bootstrap?deviceId=dev_web_1&platform=WEB`);
    assert.equal(bootRes.status, 200);
    const boot = await bootRes.json();
    assert.equal(boot.products.length, 8);
    assert.equal(boot.dualDbHealth.appGraphHasZeroAiConfidence, true);

    // 2. Open SSE listener simulating Windows client watching for Web client's stock movement
    const sseReceived = [];
    const sseAbort = new AbortController();
    const ssePromise = (async () => {
      const resp = await fetch(`${baseUrl}/v1/sync/stream?deviceId=dev_win_1&platform=WINDOWS`, {
        signal: sseAbort.signal
      });
      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        const text = decoder.decode(value);
        if (text.includes('event: sync_delta')) {
          sseReceived.push(text);
          break;
        }
      }
    })().catch(() => {});

    // Give SSE connection 50ms to attach
    await new Promise((r) => setTimeout(r, 60));

    // 3. Web client submits a Stock Receipt command; retry with same idempotencyKey must NOT duplicate!
    const cmdReceipt = buildSyncCommandEnvelope({
      idempotencyKey: 'idem_test_receipt_001',
      deviceId: 'dev_web_1',
      clientPlatform: 'WEB',
      aggregateType: 'product',
      aggregateId: 'part_sns_010',
      commandType: 'STOCK_RECEIPT',
      payload: { partId: 'part_sns_010', locationId: 'loc_main_wh', quantityMilli: 5000, reason: 'Test mal kabul' }
    });

    const push1 = await (await fetch(`${baseUrl}/v1/sync/push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cmdReceipt)
    })).json();
    assert.equal(push1.outcome, 'ACCEPTED');

    // Duplicate retry of exact same command -> returns exact same movementId & deduplicatedReplay=true!
    const pushRetry = await (await fetch(`${baseUrl}/v1/sync/push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cmdReceipt)
    })).json();
    assert.equal(pushRetry.outcome, 'ACCEPTED');
    assert.equal(pushRetry.deduplicatedReplay, true);
    assert.equal(pushRetry.movementId, push1.movementId);

    // Altered payload with same idempotencyKey -> 409 IDEMPOTENCY_PAYLOAD_MISMATCH
    const tampered = { ...cmdReceipt, payloadHash: undefined, payload: { ...cmdReceipt.payload, quantityMilli: 99000 } };
    const pushTampered = await fetch(`${baseUrl}/v1/sync/push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(tampered)
    });
    assert.equal(pushTampered.status, 409);

    // Wait briefly for SSE delta delivery to Windows client
    await Promise.race([ssePromise, new Promise((r) => setTimeout(r, 300))]);
    sseAbort.abort();
    assert.equal(sseReceived.length, 1, 'Windows SSE subscriber must receive instantaneous sync_delta');

    // 4. Over-issuing stock must return 409 STOCK_INSUFFICIENT (No Last-Write-Wins!)
    const overIssue = buildSyncCommandEnvelope({
      idempotencyKey: 'idem_over_issue_001',
      deviceId: 'dev_win_1',
      clientPlatform: 'WINDOWS',
      aggregateType: 'product',
      aggregateId: 'part_sns_010',
      commandType: 'STOCK_ISSUE',
      payload: { partId: 'part_sns_010', locationId: 'loc_main_wh', quantityMilli: 999000, reason: 'Aşırı çıkış testi' }
    });
    const overRes = await fetch(`${baseUrl}/v1/sync/push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(overIssue)
    });
    assert.equal(overRes.status, 409);
    const overBody = await overRes.json();
    assert.equal(overBody.errorCode, 'STOCK_INSUFFICIENT');

    // 5. Revoking a device blocks its queued offline commands
    await fetch(`${baseUrl}/v1/devices/dev_revoked_test/register`, { method: 'POST' });
    await fetch(`${baseUrl}/v1/devices/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId: 'dev_revoked_test', platform: 'ANDROID', deviceName: 'Kayıp El Terminali' })
    });
    await fetch(`${baseUrl}/v1/devices/dev_revoked_test/revoke`, { method: 'POST' });

    const revokedCmd = buildSyncCommandEnvelope({
      idempotencyKey: 'idem_revoked_001',
      deviceId: 'dev_revoked_test',
      clientPlatform: 'ANDROID',
      aggregateType: 'product',
      aggregateId: 'part_hid_040',
      commandType: 'STOCK_RECEIPT',
      payload: { partId: 'part_hid_040', locationId: 'loc_main_wh', quantityMilli: 1000 }
    });
    const revRes = await fetch(`${baseUrl}/v1/sync/push`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(revokedCmd)
    });
    assert.equal(revRes.status, 403);

    // 6. Verify Stock Ledger Integrity & Recursive CTE Graph Traversal & R4 AI Draft Governance
    const ledger = await (await fetch(`${baseUrl}/v1/ledger/verify`, { method: 'POST' })).json();
    assert.equal(ledger.isConsistent, true);

    const graph = await (await fetch(`${baseUrl}/v1/graph/traverse?nodeId=PRODUCT:part_hid_040`)).json();
    assert.ok(graph.appGraph.recursiveNeighborhood.length >= 2);

    const aiDraft = await (await fetch(`${baseUrl}/v1/ai/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'SNS-010 için 5 adet stok giriş yap', clientPlatform: 'WEB' })
    })).json();
    assert.equal(aiDraft.governance.riskLevel, 'R4');
    assert.equal(aiDraft.draftProposal.requiresExplicitUserApproval, true);
  } finally {
    server.closeAll();
  }
});
