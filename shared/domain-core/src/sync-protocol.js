// Universal Record Identity & Command-Based Synchronization Protocol Engine
// Implements Zaiko Multi-Platform Guide Sections 5, 8 & 9 (NO Last-Write-Wins on stock/financials!)

export const ZaikoEntityType = Object.freeze({
  PRODUCT: 'product',
  CATEGORY: 'category',
  LOCATION: 'location',
  SUPPLIER: 'supplier',
  STOCK_MOVEMENT: 'stock_movement',
  PURCHASE_ORDER: 'purchase_order',
  QUOTATION: 'quotation',
  ASSET: 'asset',
  WORKFLOW: 'workflow'
});

export const UniversalRecordIdentity = {
  buildUri(entityType, localId) {
    const cleanType = String(entityType || '').trim().toLowerCase();
    const cleanId = String(localId || '').trim();
    return `zaiko://${cleanType}/${cleanId}`;
  },

  nodeIdFor(entityType, localId) {
    return `${String(entityType).toUpperCase()}:${String(localId).trim()}`;
  },

  parseUri(uri) {
    const match = /^zaiko:\/\/([a-z0-9_]+)\/(.+)$/i.exec(String(uri || '').trim());
    if (!match) return null;
    return { entityType: match[1].toLowerCase(), localId: match[2] };
  }
};

export const LocalOpState = Object.freeze({
  DRAFT: 'DRAFT',
  QUEUED: 'QUEUED',
  SENDING: 'SENDING',
  ACCEPTED: 'ACCEPTED',
  CONFLICT: 'CONFLICT',
  REJECTED: 'REJECTED',
  RETRY_WAIT: 'RETRY_WAIT',
  RESOLUTION_REQUIRED: 'RESOLUTION_REQUIRED',
  REBASED_AND_QUEUED: 'REBASED_AND_QUEUED',
  CANCELLED_WITH_AUDIT: 'CANCELLED_WITH_AUDIT'
});

const ALLOWED_LOCAL_OP_TRANSITIONS = {
  DRAFT: new Set(['QUEUED', 'CANCELLED_WITH_AUDIT']),
  QUEUED: new Set(['SENDING', 'CANCELLED_WITH_AUDIT']),
  SENDING: new Set(['ACCEPTED', 'CONFLICT', 'REJECTED', 'RETRY_WAIT']),
  RETRY_WAIT: new Set(['SENDING', 'CANCELLED_WITH_AUDIT']),
  CONFLICT: new Set(['RESOLUTION_REQUIRED', 'REBASED_AND_QUEUED', 'CANCELLED_WITH_AUDIT']),
  RESOLUTION_REQUIRED: new Set(['REBASED_AND_QUEUED', 'CANCELLED_WITH_AUDIT']),
  REBASED_AND_QUEUED: new Set(['SENDING', 'CANCELLED_WITH_AUDIT']),
  REJECTED: new Set(['CANCELLED_WITH_AUDIT']),
  ACCEPTED: new Set([]),
  CANCELLED_WITH_AUDIT: new Set([])
};

export const LocalOperationStateMachine = {
  canTransition(fromState, toState) {
    return ALLOWED_LOCAL_OP_TRANSITIONS[fromState]?.has(toState) ?? false;
  },

  transition(record, nextState, reasonTr = null, nowIso = new Date().toISOString()) {
    if (!this.canTransition(record.state, nextState)) {
      throw new Error(`Geçersiz yerel işlem durum geçişi: ${record.state} -> ${nextState}`);
    }
    return {
      ...record,
      state: nextState,
      lastTransitionAt: nowIso,
      history: [
        ...(record.history || []),
        { from: record.state, to: nextState, reasonTr, at: nowIso }
      ]
    };
  }
};

export function deterministicPayloadHash(payload) {
  const canonical = JSON.stringify(payload, Object.keys(payload || {}).sort());
  // FNV-1a 64-bit hex digest (deterministic across browser, Node, Kotlin & Rust without async WebCrypto latency)
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (let i = 0; i < canonical.length; i++) {
    hash ^= BigInt(canonical.charCodeAt(i));
    hash = (hash * prime) & 0xffffffffffffffffn;
  }
  return hash.toString(16).padStart(16, '0');
}

export const ConflictPolicyEngine = {
  policyForCommand(commandType) {
    switch (commandType) {
      case 'STOCK_RECEIPT':
      case 'STOCK_ISSUE':
      case 'STOCK_TRANSFER':
      case 'STOCK_ADJUSTMENT':
        return {
          policy: 'IMMUTABLE_LEDGER_STRICT_INVARIANT',
          allowLastWriteWins: false,
          requiresOnlineOrExplicitProvisional: true,
          descriptionTr: 'Stok hareketleri değiştirilemez; bakiye yeterliliği ve sürüm bütünlüğü sunucuda doğrulanır (Asla LWW kullanılmaz).'
        };
      case 'PURCHASE_ORDER_SUBMIT':
      case 'PURCHASE_ORDER_APPROVE':
        return {
          policy: 'STATE_MACHINE_VERSION_GUARD',
          allowLastWriteWins: false,
          requiresOnlineOrExplicitProvisional: false,
          descriptionTr: 'Satın alma siparişleri durum makinesi ve iyimser sürüm kontrolü ile korunur.'
        };
      case 'PRODUCT_CREATE':
      case 'PRODUCT_UPDATE_METADATA':
        return {
          policy: 'UNIQUE_IDENTIFIER_AND_FIELD_MERGE',
          allowLastWriteWins: false,
          requiresOnlineOrExplicitProvisional: false,
          descriptionTr: 'SKU/barkod tekilliği korunur; bağımsız alan güncellemeleri birleştirilir, çakışan alanlar açık onay ister.'
        };
      case 'USER_PREFERENCE_UPDATE':
        return {
          policy: 'SCOPED_LAST_WRITE_WINS',
          allowLastWriteWins: true,
          requiresOnlineOrExplicitProvisional: false,
          descriptionTr: 'Yalnızca düşük riskli kişisel görünüm tercihlerinde son yazma kazanır.'
        };
      default:
        return {
          policy: 'EXPLICIT_VERSION_CHECK',
          allowLastWriteWins: false,
          requiresOnlineOrExplicitProvisional: true,
          descriptionTr: 'Sürüm uyuşmazlığında açık çakışma bildirimi üretilir.'
        };
    }
  }
};

export function buildSyncCommandEnvelope({
  commandId,
  idempotencyKey,
  tenantId = 'tenant_zaiko_tr',
  deviceId,
  actorId = 'usr_ops_lead',
  clientPlatform,
  aggregateType,
  aggregateId,
  commandType,
  baseServerVersion = 0,
  clientSequence = 1,
  correlationId,
  payload
}) {
  const cid = commandId || `cmd_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const ikey = idempotencyKey || `idem_${cid}`;
  return {
    commandId: cid,
    idempotencyKey: ikey,
    tenantId,
    deviceId,
    actorId,
    clientPlatform: clientPlatform || 'WEB',
    aggregateType,
    aggregateId,
    commandType,
    schemaVersion: 1,
    baseServerVersion,
    clientSequence,
    clientCreatedAt: new Date().toISOString(),
    correlationId: correlationId || `corr_${cid}`,
    payloadHash: deterministicPayloadHash(payload),
    payload
  };
}
