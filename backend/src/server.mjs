import http from 'node:http';
import { URL } from 'node:url';
import { ZaikoCentralDualStore } from './dual-db-store.mjs';
import { Systems11To21Service } from './systems-11-21-service.mjs';

export function createZaikoServer({ store = new ZaikoCentralDualStore(), corsOrigin = '*' } = {}) {
  const systems = new Systems11To21Service(store);
  const sseClients = new Set();

  const unsubscribe = store.onCommit((delta) => {
    const payload = `event: sync_delta\ndata: ${JSON.stringify(delta)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(payload);
      } catch {
        sseClients.delete(res);
      }
    }
  });

  const heartbeatInterval = setInterval(() => {
    const ping = `event: heartbeat\ndata: ${JSON.stringify({ cursor: store.getLatestCursor(), ts: Date.now() })}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(ping);
      } catch {
        sseClients.delete(res);
      }
    }
  }, 15000);
  heartbeatInterval.unref?.();

  function sendJson(res, statusCode, body, correlationId) {
    res.writeHead(statusCode, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': corsOrigin,
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Correlation-Id, X-Device-Id, X-Client-Platform, X-Actor-Role',
      'X-Correlation-Id': correlationId
    });
    res.end(JSON.stringify(body));
  }

  async function readJsonBody(req) {
    const chunks = [];
    let total = 0;
    for await (const chunk of req) {
      total += chunk.length;
      if (total > 2 * 1024 * 1024) throw new Error('PAYLOAD_TOO_LARGE');
      chunks.push(chunk);
    }
    if (!chunks.length) return {};
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }

  const server = http.createServer(async (req, res) => {
    const correlationId = req.headers['x-correlation-id'] || `corr_${Date.now().toString(36)}`;
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': corsOrigin,
        'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Correlation-Id, X-Device-Id, X-Client-Platform, X-Actor-Role'
      });
      res.end();
      return;
    }

    const parsedUrl = new URL(req.url || '/', 'http://localhost');
    const pathname = parsedUrl.pathname;

    try {
      // Real-time Server-Sent Events stream for sub-10ms cross-client updates
      if (req.method === 'GET' && pathname === '/v1/sync/stream') {
        const deviceId = parsedUrl.searchParams.get('deviceId');
        const platform = parsedUrl.searchParams.get('platform') || 'WEB';
        if (deviceId) {
          store.registerOrTouchDevice({ deviceId, platform });
        }
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'Access-Control-Allow-Origin': corsOrigin
        });
        res.write(`event: connected\ndata: ${JSON.stringify({ cursor: store.getLatestCursor(), connectedClients: sseClients.size + 1 })}\n\n`);
        sseClients.add(res);
        req.on('close', () => sseClients.delete(res));
        return;
      }

      if (req.method === 'GET' && pathname === '/v1/health') {
        const snap = store.getOperationalSnapshot();
        return sendJson(
          res,
          200,
          {
            status: 'HEALTHY',
            apiVersion: 'v1',
            syncProtocolVersion: 1,
            systemsEnabled: '1-21',
            liveSseSubscribers: sseClients.size,
            cursor: snap.cursor,
            dualDatabase: snap.dualDbHealth
          },
          correlationId
        );
      }

      // Build & Release Guide Section 5.2: API & Protocol Compatibility Manifest
      if (req.method === 'GET' && pathname === '/v1/compatibility') {
        return sendJson(
          res,
          200,
          {
            product: 'Zaiko',
            release: '1.0.0',
            apiCompatibility: { minimum: '1', maximum: '1' },
            syncProtocol: 1,
            applicationSchema: 2,
            aiSchema: 2,
            systems: [11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]
          },
          correlationId
        );
      }

      if (req.method === 'GET' && (pathname === '/v1/bootstrap' || pathname === '/v1/inventory/overview')) {
        const deviceId = parsedUrl.searchParams.get('deviceId') || req.headers['x-device-id'];
        const platform = parsedUrl.searchParams.get('platform') || req.headers['x-client-platform'] || 'WEB';
        const role = parsedUrl.searchParams.get('role') || req.headers['x-actor-role'] || 'Owner';
        if (deviceId) {
          store.registerOrTouchDevice({ deviceId, platform });
        }
        return sendJson(
          res,
          200,
          {
            ...store.getOperationalSnapshot(),
            systems11To21: systems.getFullSystemsSnapshot(role)
          },
          correlationId
        );
      }

      if (req.method === 'GET' && pathname === '/v1/systems/snapshot') {
        const role = parsedUrl.searchParams.get('role') || req.headers['x-actor-role'] || 'Owner';
        return sendJson(res, 200, systems.getFullSystemsSnapshot(role), correlationId);
      }

      // ==================== CORE SYNC, DEVICES, GRAPH & AI ====================
      if (req.method === 'POST' && pathname === '/v1/devices/register') {
        const body = await readJsonBody(req);
        const dev = store.registerOrTouchDevice(body);
        return sendJson(res, 200, { device: dev, cursor: store.getLatestCursor() }, correlationId);
      }

      const devMatch = /^\/v1\/devices\/([^/]+)\/(revoke|activate)$/.exec(pathname);
      if (req.method === 'POST' && devMatch) {
        const dev = store.setDeviceStatus(decodeURIComponent(devMatch[1]), devMatch[2] === 'revoke' ? 'REVOKED' : 'ACTIVE');
        return sendJson(res, 200, { device: dev }, correlationId);
      }

      if (req.method === 'POST' && pathname === '/v1/sync/push') {
        const body = await readJsonBody(req);
        const commands = Array.isArray(body.commands) ? body.commands : [body];
        const results = commands.map((cmd) => store.executeSyncCommand(cmd));
        const hasSingle = !Array.isArray(body.commands);
        if (hasSingle) {
          return sendJson(res, results[0].httpStatus || 200, results[0], correlationId);
        }
        return sendJson(res, 200, { cursor: store.getLatestCursor(), results, snapshot: store.getOperationalSnapshot() }, correlationId);
      }

      if (req.method === 'GET' && pathname === '/v1/sync/pull') {
        const afterCursor = parsedUrl.searchParams.get('afterCursor') || 'cur_0';
        const limit = Number(parsedUrl.searchParams.get('limit') || 100);
        return sendJson(res, 200, store.pullChanges({ afterCursor, limit }), correlationId);
      }

      if (req.method === 'POST' && pathname === '/v1/sync/ack') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, store.acknowledgeCursor(body), correlationId);
      }

      if (req.method === 'GET' && pathname === '/v1/graph/traverse') {
        const nodeId = parsedUrl.searchParams.get('nodeId') || 'PRODUCT:part_hid_040';
        return sendJson(res, 200, store.getFullGraphExplorerData(nodeId), correlationId);
      }

      if (req.method === 'POST' && pathname === '/v1/ai/requests') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, store.handleAiGatewayRequest(body), correlationId);
      }

      if (req.method === 'POST' && pathname === '/v1/ai/reconcile') {
        const graphRep = store.reconcileApplicationGraph();
        const aiRep = store.rebuildAiKnowledgeSafe();
        return sendJson(res, 200, { appGraph: graphRep, aiKnowledge: aiRep }, correlationId);
      }

      if (req.method === 'POST' && pathname === '/v1/ledger/verify') {
        return sendJson(res, 200, store.verifyLedgerIntegrity(), correlationId);
      }

      // ==================== SYSTEM 11: NOTIFICATIONS ====================
      if (req.method === 'GET' && pathname === '/v1/notifications') {
        const status = parsedUrl.searchParams.get('status') || undefined;
        const limit = Number(parsedUrl.searchParams.get('limit') || 50);
        return sendJson(res, 200, systems.listNotifications({ status, limit }), correlationId);
      }
      if (req.method === 'POST' && pathname === '/v1/notifications') {
        const body = await readJsonBody(req);
        return sendJson(res, 201, systems.createNotification(body), correlationId);
      }
      if (req.method === 'GET' && pathname === '/v1/notifications/preferences') {
        return sendJson(res, 200, systems.getNotificationPreferences(), correlationId);
      }
      if ((req.method === 'PUT' || req.method === 'POST') && pathname === '/v1/notifications/preferences') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, systems.updateNotificationPreferences(body), correlationId);
      }
      const ntfAction = /^\/v1\/notifications\/([^/]+)\/(read|archive|acknowledge|snooze)$/.exec(pathname);
      if (req.method === 'POST' && ntfAction) {
        const body = await readJsonBody(req);
        return sendJson(res, 200, { notification: systems.mutateNotification(decodeURIComponent(ntfAction[1]), ntfAction[2], body) }, correlationId);
      }
      const ntfEpCreate = /^\/v1\/devices\/([^/]+)\/notification-endpoints$/.exec(pathname);
      if (req.method === 'POST' && ntfEpCreate) {
        const body = await readJsonBody(req);
        return sendJson(res, 201, systems.registerNotificationEndpoint(decodeURIComponent(ntfEpCreate[1]), body), correlationId);
      }
      const ntfEpDel = /^\/v1\/devices\/([^/]+)\/notification-endpoints\/([^/]+)$/.exec(pathname);
      if (req.method === 'DELETE' && ntfEpDel) {
        return sendJson(res, 200, systems.revokeNotificationEndpoint(decodeURIComponent(ntfEpDel[1]), decodeURIComponent(ntfEpDel[2])), correlationId);
      }

      // ==================== SYSTEM 12: CALENDAR ====================
      if (req.method === 'GET' && pathname === '/v1/calendar/events') {
        return sendJson(res, 200, systems.listCalendarEvents(), correlationId);
      }
      if (req.method === 'POST' && pathname === '/v1/calendar/events') {
        const body = await readJsonBody(req);
        return sendJson(res, 201, systems.createCalendarEvent(body), correlationId);
      }
      const calCancel = /^\/v1\/calendar\/events\/([^/]+)\/cancel$/.exec(pathname);
      if (req.method === 'POST' && calCancel) {
        return sendJson(res, 200, systems.cancelCalendarEvent(decodeURIComponent(calCancel[1])), correlationId);
      }
      if (req.method === 'GET' && pathname === '/v1/calendar/export.ics') {
        const ics = systems.exportCalendarIcs();
        res.writeHead(200, {
          'Content-Type': 'text/calendar; charset=utf-8',
          'Content-Disposition': 'attachment; filename="zaiko-takvim.ics"',
          'Access-Control-Allow-Origin': corsOrigin
        });
        res.end(ics);
        return;
      }

      // ==================== SYSTEM 13: REMINDERS ====================
      if (req.method === 'GET' && pathname === '/v1/reminders') {
        return sendJson(res, 200, systems.listReminders(), correlationId);
      }
      if (req.method === 'POST' && pathname === '/v1/reminders') {
        const body = await readJsonBody(req);
        return sendJson(res, 201, systems.createReminder(body), correlationId);
      }
      const remSnooze = /^\/v1\/reminders\/([^/]+)\/snooze$/.exec(pathname);
      if (req.method === 'POST' && remSnooze) {
        const body = await readJsonBody(req);
        return sendJson(res, 200, systems.snoozeReminder(decodeURIComponent(remSnooze[1]), Number(body.minutes || 30)), correlationId);
      }
      const remTrig = /^\/v1\/reminders\/([^/]+)\/trigger$/.exec(pathname);
      if (req.method === 'POST' && remTrig) {
        return sendJson(res, 200, systems.triggerReminder(decodeURIComponent(remTrig[1])), correlationId);
      }

      // ==================== SYSTEM 14: TASKS ====================
      if (req.method === 'GET' && pathname === '/v1/tasks') {
        return sendJson(res, 200, systems.listTasks(), correlationId);
      }
      if (req.method === 'POST' && pathname === '/v1/tasks') {
        const body = await readJsonBody(req);
        const out = systems.createTask(body);
        return sendJson(res, out.httpStatus || 201, out, correlationId);
      }
      const tskTrans = /^\/v1\/tasks\/([^/]+)\/transition$/.exec(pathname);
      if (req.method === 'POST' && tskTrans) {
        const body = await readJsonBody(req);
        const out = systems.transitionTask(decodeURIComponent(tskTrans[1]), body);
        return sendJson(res, out.httpStatus || 200, out, correlationId);
      }
      const tskDep = /^\/v1\/tasks\/([^/]+)\/dependencies$/.exec(pathname);
      if (req.method === 'POST' && tskDep) {
        const body = await readJsonBody(req);
        const out = systems.addTaskDependency(decodeURIComponent(tskDep[1]), body.dependsOnId);
        return sendJson(res, out.httpStatus || 200, out, correlationId);
      }
      const tskCheck = /^\/v1\/tasks\/([^/]+)\/checklist\/([^/]+)\/toggle$/.exec(pathname);
      if (req.method === 'POST' && tskCheck) {
        const out = systems.toggleTaskChecklistItem(decodeURIComponent(tskCheck[1]), decodeURIComponent(tskCheck[2]));
        return sendJson(res, out.httpStatus || 200, out, correlationId);
      }

      // ==================== SYSTEM 15: SMART WIDGETS ====================
      if (req.method === 'GET' && (pathname === '/v1/widgets/dashboard' || pathname === '/v1/widgets/catalog')) {
        const role = parsedUrl.searchParams.get('role') || req.headers['x-actor-role'] || 'Owner';
        return sendJson(res, 200, systems.getSmartWidgetDashboard({ role }), correlationId);
      }
      if ((req.method === 'PUT' || req.method === 'POST') && pathname === '/v1/widgets/layout') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, systems.saveWidgetLayout('usr_admin', body), correlationId);
      }

      // ==================== SYSTEM 16: CALCULATIONS ====================
      if (req.method === 'POST' && pathname === '/v1/calculations/evaluate') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, systems.evaluateCalculation(body), correlationId);
      }

      // ==================== SYSTEM 17: FINANCE ====================
      if (req.method === 'GET' && pathname === '/v1/finance/overview') {
        return sendJson(res, 200, systems.getFinanceOverview(), correlationId);
      }
      if (req.method === 'POST' && pathname === '/v1/finance/payments/drafts') {
        const body = await readJsonBody(req);
        const out = systems.createPaymentDraft(body);
        return sendJson(res, out.httpStatus || 201, out, correlationId);
      }
      const payAct = /^\/v1\/finance\/payments\/([^/]+)\/(approve|post|cancel|reconcile)$/.exec(pathname);
      if (req.method === 'POST' && payAct) {
        const body = await readJsonBody(req);
        const statusMap = { approve: 'approved', post: 'posted', cancel: 'cancelled', reconcile: 'reconciled' };
        const out = systems.transitionPayment(decodeURIComponent(payAct[1]), statusMap[payAct[2]], body);
        return sendJson(res, out.httpStatus || 200, out, correlationId);
      }

      // ==================== SYSTEM 18: ACCOUNTING & CARİ ====================
      if (req.method === 'GET' && pathname === '/v1/accounting/overview') {
        return sendJson(res, 200, systems.getAccountingOverview(), correlationId);
      }
      if (req.method === 'POST' && pathname === '/v1/accounting/journals') {
        const body = await readJsonBody(req);
        const out = systems.createAndPostJournal(body, { autoPost: Boolean(body.autoPost), actorId: body.actorId });
        return sendJson(res, out.httpStatus || 201, out, correlationId);
      }
      const jrnPost = /^\/v1\/accounting\/journals\/([^/]+)\/post$/.exec(pathname);
      if (req.method === 'POST' && jrnPost) {
        const out = systems.postJournal(decodeURIComponent(jrnPost[1]));
        return sendJson(res, out.httpStatus || 200, out, correlationId);
      }
      const jrnRev = /^\/v1\/accounting\/journals\/([^/]+)\/reverse$/.exec(pathname);
      if (req.method === 'POST' && jrnRev) {
        const body = await readJsonBody(req);
        const out = systems.reverseJournal(decodeURIComponent(jrnRev[1]), body);
        return sendJson(res, out.httpStatus || 201, out, correlationId);
      }
      const perClose = /^\/v1\/accounting\/periods\/([^/]+)\/close$/.exec(pathname);
      if (req.method === 'POST' && perClose) {
        return sendJson(res, 200, systems.closeAccountingPeriod(decodeURIComponent(perClose[1])), correlationId);
      }

      // ==================== SYSTEMS 19, 20 & 21: INVENTORY, PROCUREMENT & BARCODE ====================
      if (req.method === 'GET' && pathname === '/v1/inventory/analytics') {
        return sendJson(res, 200, systems.getInventoryAnalytics(), correlationId);
      }
      if (req.method === 'POST' && pathname === '/v1/inventory/stock/reserve') {
        const body = await readJsonBody(req);
        return sendJson(res, 201, systems.reserveStock(body), correlationId);
      }
      if (req.method === 'POST' && pathname === '/v1/inventory/stocktake') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, systems.reconcileStocktake(body), correlationId);
      }
      if (req.method === 'POST' && pathname === '/v1/inventory/barcodes/resolve') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, systems.resolveBarcode(body), correlationId);
      }
      if (req.method === 'POST' && pathname === '/v1/inventory/barcodes/assign') {
        const body = await readJsonBody(req);
        return sendJson(res, 201, systems.assignBarcode(body), correlationId);
      }
      if (req.method === 'GET' && pathname === '/v1/procurement/overview') {
        return sendJson(res, 200, systems.getProcurementOverview(), correlationId);
      }
      if (req.method === 'POST' && pathname === '/v1/procurement/purchase-requests') {
        const body = await readJsonBody(req);
        return sendJson(res, 201, systems.createPurchaseRequest(body), correlationId);
      }
      if (req.method === 'POST' && pathname === '/v1/procurement/quotes/compare') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, systems.compareQuotes(body), correlationId);
      }
      if (req.method === 'POST' && pathname === '/v1/procurement/approvals/evaluate') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, systems.evaluateProcurementApproval(body), correlationId);
      }
      if (req.method === 'POST' && pathname === '/v1/procurement/receipts') {
        const body = await readJsonBody(req);
        const out = systems.acceptGoodsReceipt(body);
        return sendJson(res, out.httpStatus || 201, out, correlationId);
      }
      if (req.method === 'POST' && pathname === '/v1/procurement/invoice-match') {
        const body = await readJsonBody(req);
        return sendJson(res, 200, systems.evaluateInvoiceMatch(body), correlationId);
      }

      return sendJson(
        res,
        404,
        { error: { code: 'ROUTE_NOT_FOUND', message: `Bilinmeyen uç nokta: ${pathname}`, correlationId } },
        correlationId
      );
    } catch (err) {
      return sendJson(
        res,
        err instanceof RangeError || err instanceof SyntaxError ? 400 : 500,
        {
          error: {
            code: err instanceof RangeError || err instanceof SyntaxError ? 'VALIDATION_ERROR' : 'INTERNAL_SERVER_ERROR',
            message: err instanceof RangeError || err instanceof SyntaxError ? err.message : 'İşlem sırasında beklenmeyen sunucu hatası oluştu.',
            correlationId
          }
        },
        correlationId
      );
    }
  });

  server.closeAll = () => {
    clearInterval(heartbeatInterval);
    unsubscribe();
    for (const res of sseClients) {
      try { res.end(); } catch {}
    }
    sseClients.clear();
    server.close();
    store.close();
  };

  return { server, store, systems };
}

// Direct CLI entrypoint when executed as `node backend/src/server.mjs`
if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.ZAIKO_PORT || 8787);
  const { server } = createZaikoServer();
  server.listen(port, '0.0.0.0', () => {
    console.log(`[Zaiko Central Sync & Data Hub] Listening on http://localhost:${port} (/v1/* Systems 1-21 + SSE /v1/sync/stream)`);
  });
}
