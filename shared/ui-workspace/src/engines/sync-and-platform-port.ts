import {
  buildSyncCommandEnvelope,
  LocalOpState,
  LocalOperationStateMachine
} from '@zaiko/domain-core';

export interface QueuedClientCommand {
  commandId: string;
  idempotencyKey: string;
  commandType: string;
  aggregateId: string;
  summaryTr: string;
  state: string;
  envelope: any;
  serverMessageTr?: string;
  createdAtMs: number;
}

export interface ClientPersistencePort {
  readonly storageEngineName: string;
  readonly appStoreName: string;
  readonly aiStoreName: string;
  saveSnapshot(snapshot: any): Promise<void>;
  loadSnapshot(): Promise<any | null>;
  saveOutbox(queue: QueuedClientCommand[]): Promise<void>;
  loadOutbox(): Promise<QueuedClientCommand[]>;
  saveAiHistory(messages: any[]): Promise<void>;
  loadAiHistory(): Promise<any[]>;
}

/**
 * Shared Real-Time Synchronization & Offline Outbox Engine for Web & Windows clients.
 * Connects to Central Server `/v1/*` + `/v1/sync/stream` (SSE) + `BroadcastChannel` for instant cross-client sync.
 */
export class MultiClientSyncCoordinator {
  private apiBaseUrl: string;
  private deviceId: string;
  private platform: 'WEB' | 'WINDOWS';
  private persistence: ClientPersistencePort;
  private eventSource: EventSource | null = null;
  private broadcastChannel: BroadcastChannel | null = null;
  private simulatedOffline = false;
  private clientSeq = 1;
  private listeners = new Set<() => void>();

  public snapshot: any = null;
  public outbox: QueuedClientCommand[] = [];
  public connectionState: 'LIVE_SSE' | 'ONLINE_POLL' | 'OFFLINE_SIMULATED' | 'OFFLINE_UNREACHABLE' = 'ONLINE_POLL';
  public lastSyncAtMs: number | null = null;
  public lastDeltaBannerTr: string | null = null;
  public lastFlashedProductId: { partId: string; direction: 'in' | 'out' } | null = null;

  constructor(opts: {
    apiBaseUrl?: string;
    deviceId: string;
    platform: 'WEB' | 'WINDOWS';
    persistence: ClientPersistencePort;
  }) {
    this.apiBaseUrl = opts.apiBaseUrl !== undefined ? opts.apiBaseUrl : 'http://localhost:8787';
    this.deviceId = opts.deviceId;
    this.platform = opts.platform;
    this.persistence = opts.persistence;
  }

  getApiBaseUrl(): string {
    return this.apiBaseUrl;
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify() {
    for (const fn of this.listeners) fn();
  }

  async initialize() {
    const cached = await this.persistence.loadSnapshot();
    if (cached) {
      this.snapshot = cached;
    }
    this.outbox = await this.persistence.loadOutbox();
    this.notify();

    if (typeof BroadcastChannel !== 'undefined') {
      this.broadcastChannel = new BroadcastChannel('zaiko_live_bus_v1');
      this.broadcastChannel.onmessage = () => {
        if (!this.simulatedOffline) {
          void this.refreshFromServer();
        }
      };
    }

    await this.refreshFromServer();
    this.connectSseStream();
  }

  setSimulatedOffline(offline: boolean) {
    this.simulatedOffline = offline;
    if (offline) {
      this.eventSource?.close();
      this.eventSource = null;
      this.connectionState = 'OFFLINE_SIMULATED';
      this.lastDeltaBannerTr = 'Çevrimdışı mod etkin: İşlemler yerel giden kutusuna (Outbox) idempotent olarak kuyruklanıyor.';
      this.notify();
    } else {
      this.lastDeltaBannerTr = 'Bağlantı yeniden kuruldu; bekleyen yerel komutlar sunucu ile eşitleniyor...';
      this.notify();
      void this.flushOutbox().then(() => {
        void this.refreshFromServer();
        this.connectSseStream();
      });
    }
  }

  private connectSseStream() {
    if (this.simulatedOffline || typeof EventSource === 'undefined') return;
    this.eventSource?.close();
    try {
      const es = new EventSource(
        `${this.apiBaseUrl}/v1/sync/stream?deviceId=${encodeURIComponent(this.deviceId)}&platform=${this.platform}`
      );
      this.eventSource = es;
      es.addEventListener('connected', () => {
        this.connectionState = 'LIVE_SSE';
        this.notify();
      });
      es.addEventListener('sync_delta', (ev: MessageEvent) => {
        if (this.simulatedOffline) return;
        try {
          const delta = JSON.parse(ev.data);
          this.lastDeltaBannerTr = `Anlık Eşitleme (${delta.sourcePlatform}): ${delta.summaryTr}`;
          if (delta.entityType === 'product' && delta.entityId) {
            this.lastFlashedProductId = {
              partId: delta.entityId,
              direction: delta.operationType === 'STOCK_ISSUE' ? 'out' : 'in'
            };
          }
          void this.refreshFromServer(delta.cursor);
        } catch {
          void this.refreshFromServer();
        }
      });
      es.onerror = () => {
        if (!this.simulatedOffline) {
          this.connectionState = 'OFFLINE_UNREACHABLE';
          this.notify();
        }
      };
    } catch {
      this.connectionState = 'OFFLINE_UNREACHABLE';
    }
  }

  async refreshFromServer(ackCursor?: string) {
    if (this.simulatedOffline) return;
    try {
      const res = await fetch(
        `${this.apiBaseUrl}/v1/bootstrap?deviceId=${encodeURIComponent(this.deviceId)}&platform=${this.platform}`
      );
      if (!res.ok) throw new Error(`HTTP_${res.status}`);
      const snap = await res.json();
      this.snapshot = snap;
      this.lastSyncAtMs = Date.now();
      if (this.connectionState === 'OFFLINE_UNREACHABLE') {
        this.connectionState = 'ONLINE_POLL';
      }
      await this.persistence.saveSnapshot(snap);
      if (ackCursor || snap.cursor) {
        await fetch(`${this.apiBaseUrl}/v1/sync/ack`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ deviceId: this.deviceId, cursor: ackCursor || snap.cursor })
        }).catch(() => {});
      }
      this.notify();
    } catch {
      if (!this.simulatedOffline) {
        this.connectionState = 'OFFLINE_UNREACHABLE';
        this.notify();
      }
    }
  }

  async submitBusinessCommand(params: {
    commandType: string;
    aggregateType: string;
    aggregateId: string;
    summaryTr: string;
    baseServerVersion?: number;
    payload: Record<string, any>;
  }): Promise<{ outcome: string; messageTr: string }> {
    const seq = this.clientSeq++;
    const envelope = buildSyncCommandEnvelope({
      deviceId: this.deviceId,
      clientPlatform: this.platform,
      aggregateType: params.aggregateType,
      aggregateId: params.aggregateId,
      commandType: params.commandType,
      baseServerVersion: params.baseServerVersion || 0,
      clientSequence: seq,
      payload: params.payload
    });

    let opRecord: any = {
      commandId: envelope.commandId,
      idempotencyKey: envelope.idempotencyKey,
      commandType: params.commandType,
      aggregateId: params.aggregateId,
      summaryTr: params.summaryTr,
      state: LocalOpState.DRAFT,
      envelope,
      createdAtMs: Date.now(),
      history: []
    };
    opRecord = LocalOperationStateMachine.transition(opRecord, LocalOpState.QUEUED, 'Kullanıcı onayı alındı');
    this.outbox = [opRecord, ...this.outbox].slice(0, 50);
    await this.persistence.saveOutbox(this.outbox);
    this.notify();

    if (this.simulatedOffline || this.connectionState === 'OFFLINE_UNREACHABLE') {
      return {
        outcome: 'QUEUED_OFFLINE',
        messageTr: `Çevrimdışı kuyruğa alındı (${envelope.idempotencyKey.slice(0, 14)}…). Bağlantı geldiğinde otomatik gönderilecek.`
      };
    }

    return this.sendSingleQueuedCommand(opRecord.commandId);
  }

  private async sendSingleQueuedCommand(commandId: string): Promise<{ outcome: string; messageTr: string }> {
    const idx = this.outbox.findIndex((c) => c.commandId === commandId);
    if (idx < 0) return { outcome: 'REJECTED', messageTr: 'Komut bulunamadı.' };

    let current = this.outbox[idx];
    current = LocalOperationStateMachine.transition(current, LocalOpState.SENDING, 'Sunucuya iletiliyor');
    this.outbox[idx] = current;
    this.notify();

    try {
      const res = await fetch(`${this.apiBaseUrl}/v1/sync/push`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Device-Id': this.deviceId,
          'X-Client-Platform': this.platform,
          'X-Correlation-Id': current.envelope.correlationId
        },
        body: JSON.stringify(current.envelope)
      });
      const body = await res.json();

      if (body.outcome === 'ACCEPTED') {
        current = LocalOperationStateMachine.transition(current, LocalOpState.ACCEPTED, body.summaryTr);
        current.serverMessageTr = body.summaryTr;
        this.outbox[idx] = current;
        await this.persistence.saveOutbox(this.outbox);
        this.broadcastChannel?.postMessage({ cursor: body.cursor });
        await this.refreshFromServer(body.cursor);
        return { outcome: 'ACCEPTED', messageTr: body.summaryTr };
      } else if (body.outcome === 'CONFLICT') {
        current = LocalOperationStateMachine.transition(current, LocalOpState.CONFLICT, body.messageTr);
        current.serverMessageTr = body.messageTr;
        this.outbox[idx] = current;
        await this.persistence.saveOutbox(this.outbox);
        this.notify();
        return { outcome: 'CONFLICT', messageTr: body.messageTr };
      } else {
        current = LocalOperationStateMachine.transition(current, LocalOpState.REJECTED, body.messageTr);
        current.serverMessageTr = body.messageTr;
        this.outbox[idx] = current;
        await this.persistence.saveOutbox(this.outbox);
        this.notify();
        return { outcome: 'REJECTED', messageTr: body.messageTr || 'İşlem reddedildi.' };
      }
    } catch {
      current = LocalOperationStateMachine.transition(current, LocalOpState.RETRY_WAIT, 'Ağ kesintisi; yeniden denenecek');
      this.outbox[idx] = current;
      await this.persistence.saveOutbox(this.outbox);
      this.notify();
      return { outcome: 'QUEUED_OFFLINE', messageTr: 'Sunucuya ulaşılamadı; komut yeniden deneme kuyruğunda.' };
    }
  }

  async flushOutbox() {
    const pending = this.outbox.filter((c) => c.state === 'QUEUED' || c.state === 'RETRY_WAIT');
    for (const item of pending.reverse()) {
      await this.sendSingleQueuedCommand(item.commandId);
    }
  }

  async queryGraph(nodeId: string) {
    const res = await fetch(`${this.apiBaseUrl}/v1/graph/traverse?nodeId=${encodeURIComponent(nodeId)}`);
    return res.json();
  }

  async askAi(query: string, screenContext: any) {
    const res = await fetch(`${this.apiBaseUrl}/v1/ai/requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, clientPlatform: this.platform, screenContext })
    });
    return res.json();
  }

  async verifyLedger() {
    const res = await fetch(`${this.apiBaseUrl}/v1/ledger/verify`, { method: 'POST' });
    return res.json();
  }

  async toggleDeviceStatus(deviceId: string, action: 'revoke' | 'activate') {
    await fetch(`${this.apiBaseUrl}/v1/devices/${encodeURIComponent(deviceId)}/${action}`, { method: 'POST' });
    await this.refreshFromServer();
  }

  /** Build & Release Guide Sections 3.2 & 5.2: Verify API & sync protocol compatibility window */
  async checkServerCompatibility(maxSupportedSyncProtocol = 1): Promise<{
    compatible: boolean;
    serverSyncProtocol: number | null;
    updateRequiredMessageTr: string | null;
  }> {
    try {
      const res = await fetch(`${this.apiBaseUrl}/v1/compatibility`);
      if (!res.ok) return { compatible: true, serverSyncProtocol: null, updateRequiredMessageTr: null };
      const manifest = await res.json();
      const serverProto = Number(manifest.syncProtocol ?? 1);
      if (serverProto > maxSupportedSyncProtocol) {
        const msg = `Sunucu senkronizasyon protokolü (v${serverProto}) bu istemcinin desteklediğinden (v${maxSupportedSyncProtocol}) yeni. Lütfen Zaiko istemcisini güncelleyin.`;
        this.lastDeltaBannerTr = msg;
        this.notify();
        return { compatible: false, serverSyncProtocol: serverProto, updateRequiredMessageTr: msg };
      }
      return { compatible: true, serverSyncProtocol: serverProto, updateRequiredMessageTr: null };
    } catch {
      return { compatible: true, serverSyncProtocol: null, updateRequiredMessageTr: null };
    }
  }

  dispose() {
    this.eventSource?.close();
    this.broadcastChannel?.close();
  }
}
