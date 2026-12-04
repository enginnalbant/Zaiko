/**
 * ZAIKO SYSTEM 16 — SMART CALCULATION AND MATHEMATICS ENGINE
 * Deterministic exact fixed-point arithmetic (zero IEEE-754 money drift),
 * Turkish VAT/KDV, margin/markup, WAC, EOQ, safety stock, reorder point,
 * unit conversions, and safe recursive-descent expression evaluator.
 */

export const CALC_SCALE = 10_000n; // 4 decimal places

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

/**
 * Compute Turkish KDV (VAT) breakdown from minor units (kuruş).
 * vatRateBps: e.g. 2000 for 20% KDV, 1000 for 10% KDV, 100 for 1% KDV.
 */
export function computeKdvBreakdown({ netMinor, vatRateBps = 2000, discountBps = 0 }) {
  const net = BigInt(netMinor);
  const discount = (net * BigInt(discountBps) + 5000n) / 10000n;
  const discountedNet = net - discount;
  const vat = (discountedNet * BigInt(vatRateBps) + 5000n) / 10000n;
  const gross = discountedNet + vat;
  return {
    netMinor: Number(net),
    discountMinor: Number(discount),
    discountedNetMinor: Number(discountedNet),
    vatRateBps,
    vatMinor: Number(vat),
    grossMinor: Number(gross)
  };
}

/**
 * Margin (%) and Markup (%) from cost and sell price in minor units.
 */
export function computeMarginAndMarkup(costMinor, sellMinor) {
  const cost = Number(costMinor);
  const sell = Number(sellMinor);
  const profitMinor = sell - cost;
  const marginPct = sell > 0 ? Number(((profitMinor / sell) * 100).toFixed(2)) : 0;
  const markupPct = cost > 0 ? Number(((profitMinor / cost) * 100).toFixed(2)) : 0;
  return { costMinor: cost, sellMinor: sell, profitMinor, marginPct, markupPct };
}

/**
 * Weighted Average Cost (WAC) in minor units.
 */
export function computeWeightedAverageCost(existingQty, existingUnitCostMinor, incomingQty, incomingUnitCostMinor) {
  const totalQty = existingQty + incomingQty;
  if (totalQty <= 0) return 0;
  const totalValue = BigInt(Math.round(existingQty * 1000)) * BigInt(existingUnitCostMinor)
    + BigInt(Math.round(incomingQty * 1000)) * BigInt(incomingUnitCostMinor);
  return Number(totalValue / BigInt(Math.round(totalQty * 1000)));
}

/**
 * Inventory Planning Mathematics:
 * - EOQ (Economic Order Quantity) = sqrt(2 * D * S / H)
 * - Safety Stock = z * sigma * sqrt(L)
 * - Reorder Point (ROP) = (avgDailyDemand * leadTimeDays) + safetyStock
 */
export function computeInventoryMath({
  annualDemand,
  orderCostMinor,
  holdingCostMinorPerUnitYear,
  avgDailyDemand,
  demandStdDev = 0,
  leadTimeDays = 7,
  serviceLevelZ = 1.65 // 95% service level
}) {
  const eoq = holdingCostMinorPerUnitYear > 0
    ? Math.ceil(Math.sqrt((2 * annualDemand * orderCostMinor) / holdingCostMinorPerUnitYear))
    : 0;
  const safetyStock = Math.ceil(serviceLevelZ * demandStdDev * Math.sqrt(Math.max(1, leadTimeDays)));
  const reorderPoint = Math.ceil(avgDailyDemand * leadTimeDays + safetyStock);
  return { eoq, safetyStock, reorderPoint };
}

const UNIT_FACTORS_TO_BASE = {
  // Mass -> g
  mg: { group: 'mass', factor: 0.001 },
  g: { group: 'mass', factor: 1 },
  kg: { group: 'mass', factor: 1000 },
  ton: { group: 'mass', factor: 1_000_000 },
  // Length -> mm
  mm: { group: 'length', factor: 1 },
  cm: { group: 'length', factor: 10 },
  m: { group: 'length', factor: 1000 },
  // Volume -> ml
  ml: { group: 'volume', factor: 1 },
  lt: { group: 'volume', factor: 1000 },
  // Count -> adet
  adet: { group: 'count', factor: 1 },
  duzine: { group: 'count', factor: 12 },
  koli24: { group: 'count', factor: 24 }
};

export function convertUnit(value, fromUnit, toUnit) {
  const from = UNIT_FACTORS_TO_BASE[fromUnit.toLowerCase()];
  const to = UNIT_FACTORS_TO_BASE[toUnit.toLowerCase()];
  if (!from || !to) throw new RangeError(`Bilinmeyen birim dönüşümü: ${fromUnit} -> ${toUnit}`);
  if (from.group !== to.group) throw new RangeError(`Uyumsuz birim grupları: ${from.group} != ${to.group}`);
  return Number(((value * from.factor) / to.factor).toFixed(4));
}

/**
 * Safe deterministic arithmetic expression evaluator (no eval/Function).
 * Supports +, -, *, /, parentheses, and numeric literals.
 */
export function evaluateSafeExpression(expr) {
  const tokens = String(expr).replace(/\s+/g, '').match(/\d+(\.\d+)?|[+\-*/()]/g);
  if (!tokens || tokens.join('') !== String(expr).replace(/\s+/g, '')) {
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
