#!/usr/bin/env node
/**
 * Zaiko Cloud Preview Server (Port 8080) + Central Sync & Systems 11-21 Backend (Port 8787)
 * Serves apps/web/dist/ on http://0.0.0.0:8080 and transparently proxies /v1/* (including live SSE)
 * to the Central Backend so both UI and real-time multi-client API work seamlessly on port 8080.
 */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createZaikoServer } from '../backend/src/server.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST_DIR = path.join(ROOT, 'apps/web/dist');
const BACKEND_PORT = Number(process.env.ZAIKO_BACKEND_PORT || 8787);
const PREVIEW_PORT = Number(process.env.ZAIKO_PREVIEW_PORT || 8080);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ics': 'text/calendar; charset=utf-8'
};

// 1. Start Central Backend on 8787
const { server: backendServer } = createZaikoServer();
await new Promise((resolve) => backendServer.listen(BACKEND_PORT, '0.0.0.0', resolve));
console.log(`[Zaiko Backend] Listening on http://0.0.0.0:${BACKEND_PORT}`);

// 2. Start Unified Web + API Proxy Server on 8080
const previewServer = http.createServer((req, res) => {
  const urlStr = req.url || '/';

  // Proxy /v1/* directly to Central Backend (supports REST + streaming SSE)
  if (urlStr.startsWith('/v1/')) {
    const proxyReq = http.request(
      {
        hostname: '127.0.0.1',
        port: BACKEND_PORT,
        path: urlStr,
        method: req.method,
        headers: { ...req.headers, host: `127.0.0.1:${BACKEND_PORT}` }
      },
      (proxyRes) => {
        res.writeHead(proxyRes.statusCode || 200, proxyRes.headers);
        proxyRes.pipe(res);
      }
    );
    proxyReq.on('error', () => {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'BACKEND_UNAVAILABLE' }));
    });
    req.pipe(proxyReq);
    return;
  }

  // Static Web PWA assets + SPA fallback
  const cleanPath = urlStr.split('?')[0];
  let filePath = path.join(DIST_DIR, cleanPath === '/' ? 'index.html' : cleanPath.replace(/^\/+/, ''));
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' || ext === '.js' && cleanPath === '/sw.js' ? 'no-cache' : 'public, max-age=3600'
  });
  fs.createReadStream(filePath).pipe(res);
});

previewServer.listen(PREVIEW_PORT, '0.0.0.0', () => {
  console.log(`[Zaiko Web + API Preview] Listening on http://0.0.0.0:${PREVIEW_PORT} (serving apps/web/dist + /v1/* proxy)`);
});
