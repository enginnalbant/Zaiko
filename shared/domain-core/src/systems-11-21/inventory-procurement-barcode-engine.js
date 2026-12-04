/**
 * ZAIKO SYSTEMS 19, 20 & 21 — COMPLETE SHARED DOMAIN ENGINES
 * - System 19: Smart Inventory (Availability = onHand - reserved, Balanced Transfer, Policy A/B/C Offline Stock Guard, ABC Classification, Stocktake Reconciliation)
 * - System 20: Smart Procurement (Quote Normalization across pack/currency/shipping/tax, Approval Separation-of-Duties, Partial Receipt Tolerance, 3-Way Match, Supplier Scorecard)
 * - System 21: Barcode & QR System (Opaque JSON Internal QR {"schema":"zaiko.stock-item","version":1,...}, Zaiko URI, GS1-128, EAN-13/EAN-8/UPC-A, Full Resolution Pipeline exact_match|multiple_matches|no_match|invalid_format|not_authorized, Stability Consensus & RapidScanDeduplicator)
 */

// ==================== SYSTEM 19: SMART INVENTORY ====================

export const OFFLINE_STOCK_POLICIES = Object.freeze({
  POLICY_A_ONLINE_CONFIRMATION: 'POLICY_A_ONLINE_CONFIRMATION',
  POLICY_B_DEVICE_QUOTA: 'POLICY_B_DEVICE_QUOTA',
  POLICY_C_PROVISIONAL_NEGATIVE: 'POLICY_C_PROVISIONAL_NEGATIVE'
});

/** Section 19.6: Offline stock policy guard (defaults to safest Policy A) */
export function evaluateOfflineStockOperation({
  policy = OFFLINE_STOCK_POLICIES.POLICY_A_ONLINE_CONFIRMATION,
  operationType = 'ISSUE',
  quantity = 0,
  isOnline = false,
  deviceAllocatedQuota = 0
}) {
  if (isOnline) {
    return { canCommitLocally: false, nextCommandState: 'Sending', requiresServerValidation: true, labelTr: 'Merkezi doğrulamaya gönderiliyor' };
  }
  if (policy === OFFLINE_STOCK_POLICIES.POLICY_A_ONLINE_CONFIRMATION) {
    return {
      canCommitLocally: false,
      nextCommandState: 'Queued',
      requiresServerValidation: true,
      labelTr: 'Beklemede (Politika A: Çevrimiçi merkezi onay bekleniyor)'
    };
  }
  if (policy === OFFLINE_STOCK_POLICIES.POLICY_B_DEVICE_QUOTA && operationType === 'ISSUE') {
    if (quantity <= deviceAllocatedQuota) {
      return {
        canCommitLocally: true,
        nextCommandState: 'Queued',
        remainingQuota: deviceAllocatedQuota - quantity,
        requiresServerValidation: false,
        labelTr: 'Cihaz kotası dahilinde ayrıldı (senkronize edilecek)'
      };
    }
    return {
      canCommitLocally: false,
      nextCommandState: 'Rejected',
      requiresServerValidation: true,
      labelTr: `Cihaz çevrimdışı kotası yetersiz (Kota: ${deviceAllocatedQuota}, İstenen: ${quantity})`
    };
  }
  return {
    canCommitLocally: false,
    nextCommandState: 'NeedsReview',
    requiresServerValidation: true,
    labelTr: 'Geçici kayıt — inceleme gerektirir'
  };
}

/** Section 19.2 & 19.7: Available-to-Promise projection (separates onHand, reserved, incoming, available) */
export function computeStockAvailability({ onHandMillis = 0, reservedMillis = 0, incomingMillis = 0 }) {
  const availableMillis = Math.max(0, Number(onHandMillis) - Number(reservedMillis));
  return {
    onHandMillis: Number(onHandMillis),
    reservedMillis: Number(reservedMillis),
    incomingMillis: Number(incomingMillis),
    availableMillis,
    projectedWithIncomingMillis: availableMillis + Number(incomingMillis)
  };
}

/** Section 19.3: Balanced Linked Transfer Out/In Pair */
export function buildBalancedTransferMovements({
  transferId,
  partId,
  fromLocationId,
  toLocationId,
  quantityMillis,
  actorId,
  deviceId,
  idempotencyKey
}) {
  if (!fromLocationId || !toLocationId || fromLocationId === toLocationId) {
    throw new RangeError('Transfer için farklı kaynak ve hedef lokasyon zorunludur.');
  }
  if (quantityMillis <= 0) {
    throw new RangeError('Transfer miktarı pozitif olmalıdır.');
  }
  return {
    transferId,
    outbound: {
      movementType: 'TRANSFER_OUT',
      partId,
      locationId: fromLocationId,
      counterpartLocationId: toLocationId,
      deltaMillis: -Number(quantityMillis),
      transferId,
      actorId,
      deviceId,
      idempotencyKey: `${idempotencyKey}:out`
    },
    inbound: {
      movementType: 'TRANSFER_IN',
      partId,
      locationId: toLocationId,
      counterpartLocationId: fromLocationId,
      deltaMillis: Number(quantityMillis),
      transferId,
      actorId,
      deviceId,
      idempotencyKey: `${idempotencyKey}:in`
    }
  };
}

export function classifyAbcInventory(items = []) {
  const scored = items.map((item) => ({
    ...item,
    annualValueMinor: Math.round(Number(item.quantity ?? 0) * Number(item.unitCostMinor ?? 0))
  })).sort((a, b) => b.annualValueMinor - a.annualValueMinor);

  const totalValue = scored.reduce((s, i) => s + i.annualValueMinor, 0) || 1;
  let cumulative = 0;
  return scored.map((item, idx) => {
    const prevRatio = cumulative / totalValue;
    cumulative += item.annualValueMinor;
    const ratio = cumulative / totalValue;
    const abcClass = idx === 0 || prevRatio < 0.80 ? 'A' : prevRatio < 0.95 ? 'B' : 'C';
    return { ...item, cumulativePct: Number((ratio * 100).toFixed(1)), abcClass };
  });
}

export function reconcileStockCount(expectedQty, countedQty, unitCostMinor = 0) {
  const varianceQty = Number((countedQty - expectedQty).toFixed(3));
  const varianceValueMinor = Math.round(varianceQty * unitCostMinor);
  const status = varianceQty === 0 ? 'EXACT_MATCH' : varianceQty > 0 ? 'SURPLUS' : 'SHORTAGE';
  return { expectedQty, countedQty, varianceQty, varianceValueMinor, status, requiresApproval: varianceQty !== 0 };
}

// ==================== SYSTEM 20: SMART PROCUREMENT ====================

/** Section 20.6: Full Normalized Supplier Quote Comparison (never compares only raw unit price) */
export function normalizeAndCompareSupplierQuotes(quotes = [], { requestedBaseQty = 10, fxRatesToTry = { TRY: 1, EUR: 38.5, USD: 35.2 } } = {}) {
  const normalized = quotes.map((q) => {
    const currency = q.currencyCode || 'TRY';
    const fxRate = fxRatesToTry[currency] ?? 1;
    const packSize = Math.max(1, Number(q.packSize || 1));
    const effectiveOrderQty = Math.max(Number(q.moq || 1), Math.ceil(requestedBaseQty / packSize) * packSize);
    const grossGoodsTryMinor = Math.round(effectiveOrderQty * Number(q.unitPriceMinor || 0) * fxRate);
    const discountTryMinor = Math.round(grossGoodsTryMinor * (Number(q.discountPct || 0) / 100));
    const netGoodsTryMinor = grossGoodsTryMinor - discountTryMinor;
    const shippingTryMinor = Math.round(Number(q.shippingMinor || 0) * fxRate);
    const vatRate = Number(q.vatPct ?? 20) / 100;
    const taxTryMinor = q.taxInclusive ? 0 : Math.round((netGoodsTryMinor + shippingTryMinor) * vatRate);
    const totalLandedTryMinor = netGoodsTryMinor + shippingTryMinor + taxTryMinor;
    const landedUnitTryMinor = Math.round(totalLandedTryMinor / effectiveOrderQty);
    return {
      quoteId: q.id,
      supplierId: q.supplierId,
      supplierName: q.supplierName,
      original: {
        unitPriceMinor: q.unitPriceMinor,
        currencyCode: currency,
        packSize,
        moq: q.moq || 1,
        shippingMinor: q.shippingMinor || 0,
        leadTimeDays: q.leadTimeDays || 7
      },
      normalized: {
        fxRateUsed: fxRate,
        effectiveOrderQty,
        netGoodsTryMinor,
        shippingTryMinor,
        taxTryMinor,
        totalLandedTryMinor,
        landedUnitTryMinor,
        leadTimeDays: q.leadTimeDays || 7,
        reliabilityScore: q.reliabilityScore ?? 85
      }
    };
  }).sort((a, b) => a.normalized.totalLandedTryMinor - b.normalized.totalLandedTryMinor);

  return {
    policyVersion: 'zaiko.procurement.compare.v2',
    requestedBaseQty,
    recommendedQuoteId: normalized[0]?.quoteId || null,
    quotes: normalized
  };
}

/** Section 20.7: Separation of Duties Check */
export function validateProcurementApproval({ requesterId, approverId, approverRole, amountMinor, approvalLimitMinor = 5_000_000 }) {
  if (requesterId && approverId && requesterId === approverId && approverRole !== 'Owner') {
    return {
      approved: false,
      code: 'SEPARATION_OF_DUTIES_VIOLATION',
      reason: 'Talebi oluşturan kullanıcı kendi satın alma siparişini onaylayamaz (Görevler Ayrılığı).'
    };
  }
  if (!['Owner', 'Admin', 'Manager'].includes(approverRole)) {
    return { approved: false, code: 'ROLE_NOT_AUTHORIZED_TO_APPROVE', reason: `${approverRole} rolü satın alma onaylayamaz.` };
  }
  if (amountMinor > approvalLimitMinor && approverRole === 'Manager') {
    return { approved: false, code: 'APPROVAL_LIMIT_EXCEEDED', reason: 'Tutar yönetici onay limitini aşıyor; Admin/Owner onayı gerekir.' };
  }
  return { approved: true, code: 'APPROVED' };
}

export function evaluateThreeWayMatch({ poQty, poUnitMinor, grnQty, invoiceQty, invoiceUnitMinor, priceTolerancePct = 2.0, qtyOverReceiptTolerancePct = 0 }) {
  const maxAllowedGrn = poQty * (1 + qtyOverReceiptTolerancePct / 100);
  const qtyMatchesGrn = grnQty === invoiceQty && grnQty <= maxAllowedGrn;
  const priceDiffPct = poUnitMinor > 0
    ? Math.abs(((invoiceUnitMinor - poUnitMinor) / poUnitMinor) * 100)
    : 0;
  const priceWithinTolerance = priceDiffPct <= priceTolerancePct;
  const matched = qtyMatchesGrn && priceWithinTolerance;
  const discrepancies = [];
  if (grnQty !== invoiceQty) discrepancies.push(`Miktar uyumsuzluğu: İrsaliye (${grnQty}) != Fatura (${invoiceQty})`);
  if (grnQty > maxAllowedGrn) discrepancies.push(`Fazla teslimat: İrsaliye (${grnQty}) > PO (${poQty})`);
  if (!priceWithinTolerance) discrepancies.push(`Fiyat sapması %${priceDiffPct.toFixed(2)} (tolerans %${priceTolerancePct})`);
  return {
    matched,
    status: matched ? 'MATCHED_READY_TO_PAY' : 'HOLD_DISCREPANCY',
    priceDiffPct: Number(priceDiffPct.toFixed(2)),
    discrepancies
  };
}

export function computeSupplierScorecard({ onTimeRatePct, qualityPassPct, priceCompetitivenessPct, responsivenessPct }) {
  const score = Math.round(
    onTimeRatePct * 0.35 +
    qualityPassPct * 0.35 +
    priceCompetitivenessPct * 0.20 +
    responsivenessPct * 0.10
  );
  const tier = score >= 90 ? 'STRATEGIC_A' : score >= 75 ? 'PREFERRED_B' : score >= 60 ? 'WATCH_C' : 'RISK_D';
  return { score, tier };
}

// ==================== SYSTEM 21: BARCODE AND QR SCANNING SYSTEM ====================

/** Section 21.10: Internal Opaque JSON QR Payload + Zaiko URI + GS1-128 + EAN-13/EAN-8/UPC-A + Code-128 */
export function parseBarcodePayload(rawInput) {
  const raw = String(rawInput ?? '').trim();
  if (!raw) return { format: 'UNKNOWN', valid: false, raw, identifierType: 'unknown', unsafeExternalUrl: false };

  // Safety rule (Section 21.5 & 21.15): External http(s) URLs are NEVER opened automatically
  if (/^https?:\/\//i.test(raw)) {
    return {
      format: 'EXTERNAL_URL_BLOCKED',
      valid: false,
      raw,
      identifierType: 'blocked_url',
      unsafeExternalUrl: true,
      warningTr: 'Güvenlik politikası gereği harici bağlantılar otomatik açılmaz.'
    };
  }

  // Section 21.10: Internal opaque JSON QR payload {"schema":"zaiko.stock-item","version":1,"entityId":"...","tenantHint":"..."}
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed.schema === 'zaiko.stock-item' && parsed.version === 1 && typeof parsed.entityId === 'string' && parsed.entityId.length > 0) {
        return {
          format: 'ZAIKO_INTERNAL_QR',
          valid: true,
          raw,
          identifierType: 'internal_qr',
          entityId: parsed.entityId,
          tenantHint: parsed.tenantHint || null,
          unsafeExternalUrl: false
        };
      }
      return { format: 'JSON_UNKNOWN', valid: false, raw, identifierType: 'unknown', unsafeExternalUrl: false };
    } catch {
      return { format: 'JSON_INVALID', valid: false, raw, identifierType: 'unknown', unsafeExternalUrl: false };
    }
  }

  // Zaiko deep URI: zaiko://product/ZKO-1001?loc=loc_a1&lot=L2026
  if (raw.startsWith('zaiko://')) {
    try {
      const u = new URL(raw);
      const entityType = u.hostname.toUpperCase();
      const entityKey = u.pathname.replace(/^\/+/, '');
      return {
        format: 'ZAIKO_QR_URI',
        valid: Boolean(entityKey),
        raw,
        identifierType: 'internal_qr',
        entityType,
        sku: entityType === 'PRODUCT' ? entityKey : undefined,
        locationId: u.searchParams.get('loc') || (entityType === 'LOCATION' ? entityKey : undefined),
        lotNumber: u.searchParams.get('lot') || undefined,
        unsafeExternalUrl: false
      };
    } catch {
      return { format: 'ZAIKO_QR_URI', valid: false, raw, identifierType: 'unknown', unsafeExternalUrl: false };
    }
  }

  // GS1-128 with Application Identifiers: (01)GTIN(10)LOT(17)YYMMDD
  if (raw.includes('(01)')) {
    const gtin = raw.match(/\(01\)(\d{14})/)?.[1];
    const lotNumber = raw.match(/\(10\)([^(]+)/)?.[1];
    const expiryYymmdd = raw.match(/\(17\)(\d{6})/)?.[1];
    return {
      format: 'GS1_128',
      valid: Boolean(gtin),
      raw,
      identifierType: 'gtin',
      gtin,
      lotNumber,
      expiryYymmdd,
      unsafeExternalUrl: false
    };
  }

  // EAN-13 with Mod-10 checksum verification
  if (/^\d{13}$/.test(raw)) {
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      sum += Number(raw[i]) * (i % 2 === 0 ? 1 : 3);
    }
    const checkDigit = (10 - (sum % 10)) % 10;
    return {
      format: 'EAN_13',
      valid: checkDigit === Number(raw[12]),
      raw,
      identifierType: 'gtin',
      gtin: raw,
      unsafeExternalUrl: false
    };
  }

  // EAN-8 with Mod-10 checksum
  if (/^\d{8}$/.test(raw)) {
    let sum = 0;
    for (let i = 0; i < 7; i++) {
      sum += Number(raw[i]) * (i % 2 === 0 ? 3 : 1);
    }
    const checkDigit = (10 - (sum % 10)) % 10;
    return {
      format: 'EAN_8',
      valid: checkDigit === Number(raw[7]),
      raw,
      identifierType: 'gtin',
      gtin: raw,
      unsafeExternalUrl: false
    };
  }

  return { format: 'CODE_128', valid: raw.length >= 3, raw, identifierType: 'stock_code', sku: raw, unsafeExternalUrl: false };
}

/**
 * Section 21.9 & 29.6: Deterministic Identifier Resolution Pipeline
 * Distinguishes: exact_match | multiple_matches | no_match | invalid_format | not_authorized
 * Never uses fuzzy search as primary transaction match; never auto-selects on ambiguity.
 */
export function resolveBarcodeIdentifier({
  rawValue,
  products = [],
  barcodes = [],
  supplierContextId = null,
  authorized = true
}) {
  if (!authorized) {
    return { status: 'not_authorized', candidates: [], parsed: null, messageTr: 'Barkod çözümleme yetkiniz yok.' };
  }
  const parsed = parseBarcodePayload(rawValue);
  if (!parsed.valid) {
    return {
      status: 'invalid_format',
      candidates: [],
      parsed,
      messageTr: parsed.warningTr || 'Geçersiz barkod/QR biçimi.'
    };
  }

  const normalized = String(parsed.entityId || parsed.sku || parsed.gtin || parsed.raw).trim().toUpperCase();
  const matchedIds = new Set();
  const candidates = [];

  const pushUnique = (prod, matchSource) => {
    if (!prod || matchedIds.has(prod.id)) return;
    matchedIds.add(prod.id);
    candidates.push({
      stockItemId: prod.id,
      sku: prod.sku,
      name: prod.name,
      unit: prod.unit || 'adet',
      matchSource
    });
  };

  // 1. Internal opaque entityId match
  if (parsed.entityId) {
    const byId = products.find((p) => p.id === parsed.entityId);
    if (byId) pushUnique(byId, 'internal_qr');
  }

  // 2. Explicit StockBarcode registry (exact normalized + optional supplier namespace)
  for (const bc of barcodes) {
    if (bc.status && bc.status !== 'ACTIVE') continue;
    const bcNorm = String(bc.normalizedValue || bc.rawValue || '').trim().toUpperCase();
    if (bcNorm === normalized) {
      if (bc.identifierType === 'supplier_code' && supplierContextId && bc.supplierId && bc.supplierId !== supplierContextId) {
        continue;
      }
      const prod = products.find((p) => p.id === bc.stockItemId);
      if (prod) pushUnique(prod, bc.identifierType || 'barcode_registry');
    }
  }

  // 3. Direct SKU / barcode fields on Product catalog
  for (const p of products) {
    if (String(p.sku || '').trim().toUpperCase() === normalized) {
      pushUnique(p, 'stock_code');
    } else if (String(p.barcode || '').trim().toUpperCase() === normalized) {
      pushUnique(p, 'gtin');
    }
  }

  if (candidates.length === 1) {
    return { status: 'exact_match', candidates, matchedItem: candidates[0], parsed, messageTr: `Eşleşti: ${candidates[0].sku}` };
  }
  if (candidates.length > 1) {
    return { status: 'multiple_matches', candidates, matchedItem: null, parsed, messageTr: `${candidates.length} aday ürün bulundu; lütfen seçin.` };
  }
  return { status: 'no_match', candidates: [], matchedItem: null, parsed, messageTr: 'Kayıtlı ürün bulunamadı (elle arayın veya barkod atayın).' };
}

/** Section 21.12: Consecutive-Frame Stability Consensus Checker */
export class BarcodeStabilityFilter {
  constructor(requiredConsecutiveFrames = 2) {
    this.requiredConsecutiveFrames = Math.max(1, requiredConsecutiveFrames);
    this.lastValue = null;
    this.count = 0;
  }

  pushFrame(value) {
    const v = String(value || '').trim();
    if (!v) return null;
    if (v === this.lastValue) {
      this.count++;
    } else {
      this.lastValue = v;
      this.count = 1;
    }
    return this.count >= this.requiredConsecutiveFrames ? v : null;
  }

  reset() {
    this.lastValue = null;
    this.count = 0;
  }
}

export class RapidScanDeduplicator {
  constructor(windowMs = 1200) {
    this.windowMs = windowMs;
    this.lastScans = new Map();
  }

  shouldAccept(code, nowMs = Date.now()) {
    const prev = this.lastScans.get(code);
    if (prev !== undefined && nowMs - prev < this.windowMs) {
      return false;
    }
    this.lastScans.set(code, nowMs);
    return true;
  }
}
