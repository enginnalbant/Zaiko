/**
 * ZAIKO SYSTEM 16 — SMART CALCULATION AND MATHEMATICS ENGINE (FULL PIPELINE)
 * Deterministic exact fixed-point arithmetic (zero IEEE-754 money drift):
 * - Explicit RoundingPolicy (HALF_UP, HALF_EVEN, TOWARD_ZERO)
 * - Versioned CalculationResponse with calculationId, policyVersion, inputHash, trace
 * - Turkish KDV / Jurisdiction TaxRule, ordered Discounts, Landed Cost Allocation
 * - Inventory Math: WAC, EOQ, Safety Stock, ROP, Days of Cover
 * - Dimension-safe Unit Conversions (weight/volume/length/area/time/count + explicit supplier pack)
 * - Safe recursive-descent expression evaluator (zero eval/Function)
 */

import { deterministicPayloadHash } from '../sync-protocol.js';

export const CALC_SCALE = 10_000n; // 4 decimal places
export const CALCULATION_POLICY_VERSION = 'zaiko.calc.policy.v2';

export const ROUNDING_MODES = Object.freeze({
  HALF_UP: 'HALF_UP',
  HALF_EVEN: 'HALF_EVEN',
  TOWARD_ZERO: 'TOWARD_ZERO'
});

/** Deterministic BigInt division with explicit rounding mode */
export function divideRoundedBigInt(numerator, denominator, mode = ROUNDING_MODES.HALF_UP) {
  if (denominator === 0n) throw new RangeError('Sıfıra bölme hatası');
  const negative = (numerator < 0n) !== (denominator < 0n);
  const a = numerator < 0n ? -numerator : numerator;
  const b = denominator < 0n ? -denominator : denominator;
  const q = a / b;
  const r = a % b;
  const twiceR = r * 2n;

  let rounded = q;
  if (mode === ROUNDING_MODES.HALF_UP) {
    if (twiceR >= b) rounded = q + 1n;
  } else if (mode === ROUNDING_MODES.HALF_EVEN) {
    if (twiceR > b || (twiceR === b && q % 2n === 1n)) rounded = q + 1n;
  }
  return negative ? -rounded : rounded;
}

export function toScaledBigInt(value) {
  if (typeof value === 'bigint') return value;
  const str = String(value ?? '0').trim().replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(str)) {
    throw new RangeError(`Geçersiz sayısal değer: "${value}"`);
  }
  const negative = str.startsWith('-');
  const unsigned = negative ? str.slice(1) : str;
  const [intPart, fracPart = ''] = unsigned.split('.');
  const padded = (fracPart + '0000').slice(0, 4);
  const raw = BigInt(intPart) * CALC_SCALE + BigInt(padded);
  return negative ? -raw : raw;
}

export function fromScaledBigInt(scaled, decimals = 2) {
  const negative = scaled < 0n;
  const abs = negative ? -scaled : scaled;
  const intPart = abs / CALC_SCALE;
  const fracPart = String(abs % CALC_SCALE).padStart(4, '0');
  const trimmed = decimals === 0 ? '' : `.${fracPart.slice(0, Math.min(4, decimals))}`;
  return `${negative ? '-' : ''}${intPart}${trimmed}`;
}

/** Section 16.4: Standardized Calculation Envelope with Trace & Policy Version */
export function createCalculationEnvelope({
  calculationType,
  normalizedInputs,
  result,
  roundingPolicy = { mode: ROUNDING_MODES.HALF_UP, scale: 2, scope: 'LINE' },
  warnings = [],
  trace = [],
  policyVersion = CALCULATION_POLICY_VERSION
}) {
  const inputHash = deterministicPayloadHash({ calculationType, normalizedInputs, policyVersion });
  return {
    calculationId: `calc_${inputHash}`,
    calculationType,
    calculationVersion: 2,
    policyVersion,
    inputHash,
    normalizedInputs,
    result,
    roundingPolicy,
    warnings,
    trace,
    calculatedAt: new Date().toISOString()
  };
}

/**
 * Compute Tax / Turkish KDV breakdown from minor units (kuruş) with explicit rounding mode.
 * Supports tax-exclusive and tax-inclusive pricing.
 */
export function computeKdvBreakdown({
  netMinor,
  vatRateBps = 2000,
  discountBps = 0,
  taxInclusive = false,
  roundingMode = ROUNDING_MODES.HALF_UP
}) {
  const raw = BigInt(netMinor);
  const discount = divideRoundedBigInt(raw * BigInt(discountBps), 10_000n, roundingMode);
  const afterDiscount = raw - discount;

  let discountedNet;
  let vat;
  let gross;

  if (taxInclusive) {
    gross = afterDiscount;
    discountedNet = divideRoundedBigInt(gross * 10_000n, 10_000n + BigInt(vatRateBps), roundingMode);
    vat = gross - discountedNet;
  } else {
    discountedNet = afterDiscount;
    vat = divideRoundedBigInt(discountedNet * BigInt(vatRateBps), 10_000n, roundingMode);
    gross = discountedNet + vat;
  }

  return {
    netMinor: Number(raw),
    discountMinor: Number(discount),
    discountedNetMinor: Number(discountedNet),
    vatRateBps,
    vatMinor: Number(vat),
    grossMinor: Number(gross),
    taxInclusive,
    roundingMode,
    policyVersion: CALCULATION_POLICY_VERSION,
    trace: [
      `Taban tutar: ${Number(raw)} kuruş`,
      `İskonto (${discountBps / 100}%): -${Number(discount)} kuruş`,
      `KDV (${vatRateBps / 100}%, ${taxInclusive ? 'Dahil' : 'Hariç'}, ${roundingMode}): +${Number(vat)} kuruş`,
      `Genel Toplam: ${Number(gross)} kuruş`
    ]
  };
}

/** Section 16.5: Landed Cost Allocation Engine (Freight, Handling, Insurance by Value or Quantity) */
export function allocateLandedCosts({ lines = [], freightMinor = 0, handlingMinor = 0, insuranceMinor = 0, basis = 'VALUE' }) {
  const totalExtra = BigInt(freightMinor) + BigInt(handlingMinor) + BigInt(insuranceMinor);
  const weights = lines.map((l) => BigInt(Math.max(1, Math.round(basis === 'QUANTITY' ? Number(l.quantity || 1) * 1000 : Number(l.lineNetMinor || 1)))));
  const totalWeight = weights.reduce((a, b) => a + b, 0n) || 1n;

  let allocatedSoFar = 0n;
  const allocatedLines = lines.map((line, idx) => {
    const share = idx === lines.length - 1
      ? totalExtra - allocatedSoFar
      : divideRoundedBigInt(totalExtra * weights[idx], totalWeight, ROUNDING_MODES.HALF_UP);
    allocatedSoFar += share;
    const lineLandedTotalMinor = Number(BigInt(line.lineNetMinor || 0) + share);
    const qty = Math.max(0.001, Number(line.quantity || 1));
    return {
      ...line,
      allocatedExtraMinor: Number(share),
      lineLandedTotalMinor,
      landedUnitCostMinor: Math.round(lineLandedTotalMinor / qty)
    };
  });

  return {
    totalExtraMinor: Number(totalExtra),
    basis,
    allocatedLines,
    policyVersion: CALCULATION_POLICY_VERSION
  };
}

export function computeMarginAndMarkup(costMinor, sellMinor) {
  const cost = Number(costMinor);
  const sell = Number(sellMinor);
  const profitMinor = sell - cost;
  const marginPct = sell > 0 ? Number(((profitMinor / sell) * 100).toFixed(2)) : 0;
  const markupPct = cost > 0 ? Number(((profitMinor / cost) * 100).toFixed(2)) : 0;
  return { costMinor: cost, sellMinor: sell, profitMinor, marginPct, markupPct };
}

export function computeWeightedAverageCost(existingQty, existingUnitCostMinor, incomingQty, incomingUnitCostMinor) {
  const totalQty = existingQty + incomingQty;
  if (totalQty <= 0) return 0;
  const totalValue = BigInt(Math.round(existingQty * 1000)) * BigInt(existingUnitCostMinor)
    + BigInt(Math.round(incomingQty * 1000)) * BigInt(incomingUnitCostMinor);
  return Number(divideRoundedBigInt(totalValue, BigInt(Math.round(totalQty * 1000)), ROUNDING_MODES.HALF_UP));
}

export function computeInventoryMath({
  annualDemand,
  orderCostMinor,
  holdingCostMinorPerUnitYear,
  avgDailyDemand,
  demandStdDev = 0,
  leadTimeDays = 7,
  serviceLevelZ = 1.65,
  currentAvailableQty = 0
}) {
  const eoq = holdingCostMinorPerUnitYear > 0
    ? Math.ceil(Math.sqrt((2 * annualDemand * orderCostMinor) / holdingCostMinorPerUnitYear))
    : 0;
  const safetyStock = Math.ceil(serviceLevelZ * demandStdDev * Math.sqrt(Math.max(1, leadTimeDays)));
  const reorderPoint = Math.ceil(avgDailyDemand * leadTimeDays + safetyStock);
  const daysOfCover = avgDailyDemand > 0 ? Number((currentAvailableQty / avgDailyDemand).toFixed(1)) : 999;
  return { eoq, safetyStock, reorderPoint, daysOfCover };
}

const UNIT_FACTORS_TO_BASE = {
  mg: { group: 'mass', factor: 0.001 },
  g: { group: 'mass', factor: 1 },
  kg: { group: 'mass', factor: 1000 },
  ton: { group: 'mass', factor: 1_000_000 },
  mm: { group: 'length', factor: 1 },
  cm: { group: 'length', factor: 10 },
  m: { group: 'length', factor: 1000 },
  m2: { group: 'area', factor: 1 },
  cm2: { group: 'area', factor: 0.0001 },
  ml: { group: 'volume', factor: 1 },
  lt: { group: 'volume', factor: 1000 },
  sn: { group: 'time', factor: 1 },
  dk: { group: 'time', factor: 60 },
  saat: { group: 'time', factor: 3600 },
  adet: { group: 'count', factor: 1 },
  duzine: { group: 'count', factor: 12 }
};

/**
 * Section 16.6: Dimension-safe unit conversion.
 * Supplier packaging (e.g. case -> adet) MUST pass explicit supplierPackSize rather than assuming a global constant.
 */
export function convertUnit(value, fromUnit, toUnit, { supplierPackSize = null } = {}) {
  const fromKey = String(fromUnit).toLowerCase();
  const toKey = String(toUnit).toLowerCase();
  if ((fromKey === 'koli' || fromKey === 'paket') && toKey === 'adet') {
    if (!supplierPackSize || supplierPackSize <= 0) {
      throw new RangeError('Tedarikçi koli/paket dönüşümü için açık supplierPackSize zorunludur.');
    }
    return Number((value * supplierPackSize).toFixed(4));
  }
  const from = UNIT_FACTORS_TO_BASE[fromKey];
  const to = UNIT_FACTORS_TO_BASE[toKey];
  if (!from || !to) throw new RangeError(`Bilinmeyen birim dönüşümü: ${fromUnit} -> ${toUnit}`);
  if (from.group !== to.group) throw new RangeError(`Uyumsuz birim grupları (yoğunluk olmadan dönüştürülemez): ${from.group} != ${to.group}`);
  return Number(((value * from.factor) / to.factor).toFixed(4));
}

export function evaluateSafeExpression(expr) {
  const cleaned = String(expr).replace(/\s+/g, '');
  const tokens = cleaned.match(/\d+(\.\d+)?|[+\-*/()]/g);
  if (!tokens || tokens.join('') !== cleaned) {
    throw new SyntaxError(`Güvenli olmayan veya geçersiz ifade: "${expr}"`);
  }
  let pos = 0;
  function parseExpr() {
    let left = parseTerm();
    while (tokens[pos] === '+' || tokens[pos] === '-') {
      const op = tokens[pos++];
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }
  function parseTerm() {
    let left = parseFactor();
    while (tokens[pos] === '*' || tokens[pos] === '/') {
      const op = tokens[pos++];
      const right = parseFactor();
      if (op === '/' && right === 0) throw new RangeError('Sıfıra bölme hatası');
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }
  function parseFactor() {
    if (tokens[pos] === '(') {
      pos++;
      const val = parseExpr();
      if (tokens[pos++] !== ')') throw new SyntaxError('Eksik kapanış parantezi');
      return val;
    }
    if (tokens[pos] === '-') {
      pos++;
      return -parseFactor();
    }
    const num = Number(tokens[pos++]);
    if (Number.isNaN(num)) throw new SyntaxError('Geçersiz sayı');
    return num;
  }
  const result = parseExpr();
  if (pos !== tokens.length) throw new SyntaxError('Beklenmeyen token');
  return Number(result.toFixed(6));
}
