// Exact Fixed-Point Quantity (milli-units: 1000 = 1.000) & Minor-Unit Money Primitives
// Matches Android StockStatusEngine.kt (FixedQuantity & MinorMoneyFormatter) bit-for-bit.

export const QUANTITY_SCALE = 1000;

function formatIntegerGroupingTr(wholeAbs) {
  const str = String(Math.trunc(Math.abs(wholeAbs)));
  return str.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function formatFixedDecimalsTr(valueNumber, decimals) {
  const fixed = Math.abs(valueNumber).toFixed(decimals);
  const [intPart, decPart] = fixed.split('.');
  const groupedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return decimals > 0 ? `${groupedInt},${decPart}` : groupedInt;
}

export const FixedQuantity = {
  SCALE: QUANTITY_SCALE,

  fromWhole(whole) {
    return Math.trunc(Number(whole)) * QUANTITY_SCALE;
  },

  fromDecimalString(raw) {
    if (typeof raw !== 'string') return null;
    const cleaned = raw.trim().replace(/,/g, '.');
    if (!cleaned) return null;
    const negative = cleaned.startsWith('-');
    const unsigned = cleaned.replace(/^[-+]/, '');
    if (!unsigned) return null;
    const parts = unsigned.split('.');
    if (parts.length > 2) return null;
    if (parts[0] !== '' && !/^\d+$/.test(parts[0])) return null;
    if (parts.length === 2 && !/^\d*$/.test(parts[1])) return null;

    const wholePart = parts[0] === '' ? 0 : Number.parseInt(parts[0], 10);
    if (!Number.isFinite(wholePart)) return null;
    const fracStr = parts.length === 2 ? parts[1].slice(0, 3).padEnd(3, '0') : '000';
    const fracPart = Number.parseInt(fracStr, 10);
    if (!Number.isFinite(fracPart)) return null;

    const combined = wholePart * QUANTITY_SCALE + fracPart;
    return negative ? -combined : combined;
  },

  formatTurkish(milliUnits) {
    const safe = Math.trunc(Number(milliUnits) || 0);
    const absVal = Math.abs(safe);
    const whole = Math.trunc(absVal / QUANTITY_SCALE);
    const frac = absVal % QUANTITY_SCALE;
    const sign = safe < 0 ? '−' : '';
    if (frac === 0) {
      return `${sign}${formatIntegerGroupingTr(whole)}`;
    }
    const decimals = frac % 100 === 0 ? 1 : frac % 10 === 0 ? 2 : 3;
    return `${sign}${formatFixedDecimalsTr(absVal / QUANTITY_SCALE, decimals)}`;
  },

  formatWithUnit(milliUnits, unitSymbol) {
    return `${this.formatTurkish(milliUnits)} ${unitSymbol || ''}`.trim();
  }
};

export const MinorMoney = {
  parseTurkishMajorToMinor(raw) {
    if (typeof raw !== 'string') return null;
    const cleaned = raw.trim().replace(/\s+/g, '');
    if (!cleaned || cleaned.startsWith('-')) return null;
    const normalized = cleaned.includes(',')
      ? cleaned.replace(/\./g, '').replace(',', '.')
      : cleaned;
    const parts = normalized.split('.');
    if (parts.length > 2) return null;
    if (parts[0] !== '' && !/^\d+$/.test(parts[0])) return null;
    if (parts.length === 2 && !/^\d*$/.test(parts[1])) return null;
    const major = parts[0] === '' ? 0 : Number.parseInt(parts[0], 10);
    if (!Number.isFinite(major) || major < 0) return null;
    const minorStr = parts.length === 2 ? parts[1].slice(0, 2).padEnd(2, '0') : '00';
    const minor = Number.parseInt(minorStr, 10);
    if (!Number.isFinite(minor)) return null;
    return major * 100 + minor;
  },

  format(minorUnits, currencyCode = 'TRY') {
    const safe = Math.trunc(Number(minorUnits) || 0);
    const sign = safe < 0 ? '−' : '';
    const code = String(currencyCode || 'TRY').toUpperCase();
    const symbol = code === 'TRY' ? '₺' : code === 'USD' ? '$' : code === 'EUR' ? '€' : code;
    return `${sign}${formatFixedDecimalsTr(Math.abs(safe) / 100, 2)} ${symbol}`;
  },

  computeLineValueMinor(quantityMilli, unitCostMinor) {
    const q = BigInt(Math.trunc(Number(quantityMilli) || 0));
    const c = BigInt(Math.trunc(Number(unitCostMinor) || 0));
    if (q <= 0n || c <= 0n) return 0;
    return Number((q * c + 500n) / 1000n);
  }
};
