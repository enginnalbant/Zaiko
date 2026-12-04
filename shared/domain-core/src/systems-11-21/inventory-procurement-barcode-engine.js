/**
 * ZAIKO SYSTEMS 19, 20 & 21:
 * - System 19: Smart Inventory Management (ABC classification, stock count reconciliation, FIFO/WAC valuation)
 * - System 20: Smart Procurement Management (3-Way Match PO/GRN/Invoice, Supplier Scorecard)
 * - System 21: Barcode and QR Scanning System (GS1-128, EAN-13, Zaiko URI parser, rapid scan deduplicator)
 */

/** System 19: ABC Inventory Classification (Pareto 80/15/5 value split) */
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

/** System 19: Physical Stock Count Reconciliation */
export function reconcileStockCount(expectedQty, countedQty, unitCostMinor = 0) {
  const varianceQty = Number((countedQty - expectedQty).toFixed(3));
  const varianceValueMinor = Math.round(varianceQty * unitCostMinor);
  const status = varianceQty === 0 ? 'EXACT_MATCH' : varianceQty > 0 ? 'SURPLUS' : 'SHORTAGE';
  return { expectedQty, countedQty, varianceQty, varianceValueMinor, status };
}

/** System 20: 3-Way Match (PO vs Goods Receipt Note vs Supplier Invoice) */
export function evaluateThreeWayMatch({ poQty, poUnitMinor, grnQty, invoiceQty, invoiceUnitMinor, priceTolerancePct = 2.0 }) {
  const qtyMatchesGrn = grnQty === invoiceQty && grnQty <= poQty;
  const priceDiffPct = poUnitMinor > 0
    ? Math.abs(((invoiceUnitMinor - poUnitMinor) / poUnitMinor) * 100)
    : 0;
  const priceWithinTolerance = priceDiffPct <= priceTolerancePct;
  const matched = qtyMatchesGrn && priceWithinTolerance;
  const discrepancies = [];
  if (grnQty !== invoiceQty) discrepancies.push(`Miktar uyumsuzluğu: İrsaliye (${grnQty}) != Fatura (${invoiceQty})`);
  if (grnQty > poQty) discrepancies.push(`Fazla teslimat: İrsaliye (${grnQty}) > PO (${poQty})`);
  if (!priceWithinTolerance) discrepancies.push(`Fiyat sapması %${priceDiffPct.toFixed(2)} (tolerans %${priceTolerancePct})`);
  return {
    matched,
    status: matched ? 'MATCHED_READY_TO_PAY' : 'HOLD_DISCREPANCY',
    priceDiffPct: Number(priceDiffPct.toFixed(2)),
    discrepancies
  };
}

/** System 20: Supplier Performance Scorecard (0-100) */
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

/** System 21: Barcode & QR Parser (Zaiko URI, GS1-128, EAN-13, Code-128) */
export function parseBarcodePayload(rawInput) {
  const raw = String(rawInput ?? '').trim();
  if (!raw) return { format: 'UNKNOWN', valid: false, raw };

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
        entityType,
        sku: entityType === 'PRODUCT' ? entityKey : undefined,
        locationId: u.searchParams.get('loc') || (entityType === 'LOCATION' ? entityKey : undefined),
        lotNumber: u.searchParams.get('lot') || undefined
      };
    } catch {
      return { format: 'ZAIKO_QR_URI', valid: false, raw };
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
      gtin,
      lotNumber,
      expiryYymmdd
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
      gtin: raw
    };
  }

  return { format: 'CODE_128', valid: raw.length >= 3, raw, sku: raw };
}

/** System 21: Rapid Scan Session Deduplicator */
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
