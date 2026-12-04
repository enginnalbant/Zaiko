import http from 'node:http';
import { URL } from 'node:url';
import { ZaikoCentralDualStore } from './dual-db-store.mjs';

export function createZaikoServer({ store = new ZaikoCentralDualStore(), corsOrigin = '*' } = {}) {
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
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Correlation-Id, X-Device-Id, X-Client-Platform',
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
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Correlation-Id, X-Device-Id, X-Client-Platform'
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
            liveSseSubscribers: sseClients.size,
            cursor: snap.cursor,
            dualDatabase: snap.dualDbHealth
          },
          correlationId
        );
      }

      if (req.method === 'GET' && (pathname === '/v1/bootstrap' || pathname === '/v1/inventory/overview')) {
        const deviceId = parsedUrl.searchParams.get('deviceId') || req.headers['x-device-id'];
        const platform = parsedUrl.searchParams.get('platform') || req.headers['x-client-platform'] || 'WEB';
        if (deviceId) {
          store.registerOrTouchDevice({ deviceId, platform });
        }
        return sendJson(res, 200, store.getOperationalSnapshot(), correlationId);
      }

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
        return sendJson(
          res,
          200,
          {
            cursor: store.getLatestCursor(),
            results,
            snapshot: store.getOperationalSnapshot()
          },
          correlationId
        );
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

      return sendJson(
        res,
        404,
        { error: { code: 'ROUTE_NOT_FOUND', message: `Bilinmeyen uç nokta: ${pathname}`, correlationId } },
        correlationId
      );
    } catch (err) {
      return sendJson(
        res,
        500,
        {
          error: {
            code: 'INTERNAL_SERVER_ERROR',
            message: 'İşlem sırasında beklenmeyen sunucu hatası oluştu.',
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

  return { server, store };
}

// Direct CLI entrypoint when executed as `node backend/src/server.mjs`
if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.ZAIKO_PORT || 8787);
  const { server } = createZaikoServer();
  server.listen(port, '0.0.0.0', () => {
    console.log(`[Zaiko Central Sync & Data Hub] Listening on http://localhost:${port} (/v1/* + SSE /v1/sync/stream)`);
  });
}
