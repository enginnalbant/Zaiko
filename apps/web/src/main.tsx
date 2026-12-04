import React from 'react';
import { createRoot } from 'react-dom/client';
import {
  MultiClientSyncCoordinator,
  ZaikoMultiPlatformWorkspace
} from '@zaiko/ui-workspace';
import { WebIndexedDbDualStore } from './engines/indexeddb-dual-store';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

const persistence = new WebIndexedDbDualStore();
const coordinator = new MultiClientSyncCoordinator({
  apiBaseUrl: '', // Uses Vite /v1 proxy in dev or same-origin BFF in prod
  deviceId: 'dev_web_cockpit',
  platform: 'WEB',
  persistence
});

const rootEl = document.getElementById('root')!;
createRoot(rootEl).render(
  <React.StrictMode>
    <ZaikoMultiPlatformWorkspace coordinator={coordinator} platformKind="WEB" />
  </React.StrictMode>
);
