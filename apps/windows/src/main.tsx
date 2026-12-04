import React from 'react';
import { createRoot } from 'react-dom/client';
import {
  MultiClientSyncCoordinator,
  ZaikoMultiPlatformWorkspace
} from '@zaiko/ui-workspace';
import { WindowsTauriDualAdapter } from './engines/tauri-native-bridge';

const windowsAdapter = new WindowsTauriDualAdapter();
const coordinator = new MultiClientSyncCoordinator({
  apiBaseUrl: '',
  deviceId: 'dev_windows_tauri',
  platform: 'WINDOWS',
  persistence: windowsAdapter
});

const rootEl = document.getElementById('root')!;
createRoot(rootEl).render(
  <React.StrictMode>
    <ZaikoMultiPlatformWorkspace
      coordinator={coordinator}
      platformKind="WINDOWS"
      windowsBridge={windowsAdapter.createDesktopCapabilities()}
    />
  </React.StrictMode>
);
