import { ClientPersistencePort, QueuedClientCommand, WindowsNativeDesktopCapabilities } from '@zaiko/ui-workspace';

declare global {
  interface Window {
    __TAURI_INTERNALS__?: {
      invoke: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
    };
  }
}

/**
 * Narrowly-Scoped Tauri 2 Native IPC Adapter + Fallback Local Cache for Dev Preview.
 * Never exposes arbitrary SQL or filesystem calls — invokes only typed Rust repository commands.
 */
export class WindowsTauriDualAdapter implements ClientPersistencePort {
  readonly storageEngineName = 'Tauri 2 Rust IPC • Dual SQLite WAL (zaiko_win_app.db + zaiko_win_ai.db)';
  readonly appStoreName = 'zaiko_win_app.db (SQLite WAL)';
  readonly aiStoreName = 'zaiko_win_ai.db (SQLite WAL)';

  private lastScanCode = '';
  private lastScanAtMs = 0;

  private get hasTauriRuntime(): boolean {
    return typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__?.invoke);
  }

  async saveSnapshot(snapshot: any): Promise<void> {
    if (this.hasTauriRuntime) {
      await window.__TAURI_INTERNALS__!.invoke('zaiko_save_local_snapshot', { snapshot }).catch(() => {});
      return;
    }
    try {
      localStorage.setItem('zaiko_win_app_snapshot_v2', JSON.stringify(snapshot));
    } catch {}
  }

  async loadSnapshot(): Promise<any | null> {
    if (this.hasTauriRuntime) {
      const res = await window.__TAURI_INTERNALS__!.invoke('zaiko_load_local_snapshot').catch(() => null);
      if (res) return res;
    }
    try {
      const raw = localStorage.getItem('zaiko_win_app_snapshot_v2');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  async saveOutbox(queue: QueuedClientCommand[]): Promise<void> {
    if (this.hasTauriRuntime) {
      await window.__TAURI_INTERNALS__!.invoke('zaiko_save_outbox_queue', { queue }).catch(() => {});
      return;
    }
    try {
      localStorage.setItem('zaiko_win_app_outbox_v2', JSON.stringify(queue));
    } catch {}
  }

  async loadOutbox(): Promise<QueuedClientCommand[]> {
    if (this.hasTauriRuntime) {
      const res = (await window.__TAURI_INTERNALS__!.invoke('zaiko_load_outbox_queue').catch(() => null)) as QueuedClientCommand[] | null;
      if (res) return res;
    }
    try {
      const raw = localStorage.getItem('zaiko_win_app_outbox_v2');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  async saveAiHistory(messages: any[]): Promise<void> {
    try {
      localStorage.setItem('zaiko_win_ai_history_v2', JSON.stringify(messages));
    } catch {}
  }

  async loadAiHistory(): Promise<any[]> {
    try {
      const raw = localStorage.getItem('zaiko_win_ai_history_v2');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  createDesktopCapabilities(): WindowsNativeDesktopCapabilities {
    return {
      isWindowsDesktop: true,
      onSimulateHidScan: (barcode: string) => {
        const now = Date.now();
        const isDup = this.lastScanCode === barcode && now - this.lastScanAtMs < 1500;
        this.lastScanCode = barcode;
        this.lastScanAtMs = now;
        const symbology = barcode.startsWith('zaiko://') ? 'QR_ZAIKO_URI' : barcode.length === 13 ? 'EAN_13' : 'CODE_128';
        return {
          symbology,
          accepted: !isDup,
          duplicateSuppressed: isDup
        };
      },
      onRenderThermalZpl: (spec) => {
        const asciiName = spec.productName
          .replace(/İ/g, 'I')
          .replace(/ı/g, 'i')
          .replace(/Ş/g, 'S')
          .replace(/ş/g, 's')
          .replace(/Ğ/g, 'G')
          .replace(/ğ/g, 'g')
          .replace(/Ü/g, 'U')
          .replace(/ü/g, 'u')
          .replace(/Ö/g, 'O')
          .replace(/ö/g, 'o')
          .replace(/Ç/g, 'C')
          .replace(/ç/g, 'c');
        return [
          '^XA',
          '^PW800',
          '^LL480',
          '^CI28',
          '^FO36,32^A0N,38,38^FDZAIKO WINDOWS PRECISION SPOOLER^FS',
          `^FO36,84^A0N,32,32^FD${asciiName}^FS`,
          `^FO36,132^A0N,28,28^FDSKU: ${spec.sku}  |  RAF: ${spec.locationCode}  |  MIKTAR: ${spec.quantityLabel}^FS`,
          `^FO36,188^BY3,2,90^BCN,90,Y,N,N^FD${spec.barcode}^FS`,
          `^FO580,160^BQN,2,6^FDQA,zaiko://product/${spec.sku}^FS`,
          '^XZ'
        ].join('\n');
      }
    };
  }
}
