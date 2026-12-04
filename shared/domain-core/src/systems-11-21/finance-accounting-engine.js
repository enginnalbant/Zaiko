/**
 * ZAIKO SYSTEM 17 (SMART FINANCE) & SYSTEM 18 (SMART ACCOUNTING & CARİ)
 * - Minor-unit multi-currency financial ledger
 * - Double-entry balanced journal invariant: sum(debitMinor) === sum(creditMinor)
 * - Cari (Customer / Supplier Partner Account) balance & aging buckets (0-30, 31-60, 61-90, 90+)
 * - Cashflow summary & budget variance
 */

export function validateJournalEntry(entry) {
  if (!entry || !Array.isArray(entry.lines) || entry.lines.length < 2) {
    return { valid: false, reason: 'Yevmiye kaydı en az 2 satır (borç ve alacak) içermelidir.' };
  }
  let debitTotal = 0;
  let creditTotal = 0;
  for (const line of entry.lines) {
    if (!line.accountCode) {
      return { valid: false, reason: 'Her yevmiye satırında hesap kodu zorunludur.' };
    }
    const d = Number(line.debitMinor ?? 0);
    const c = Number(line.creditMinor ?? 0);
    if (d < 0 || c < 0 || (d > 0 && c > 0)) {
      return { valid: false, reason: `Geçersiz borç/alacak satırı: ${line.accountCode}` };
    }
    debitTotal += d;
    creditTotal += c;
  }
  if (debitTotal === 0 || debitTotal !== creditTotal) {
    return {
      valid: false,
      debitTotal,
      creditTotal,
      reason: `Yevmiye dengesiz: Borç (${debitTotal}) != Alacak (${creditTotal})`
    };
  }
  return { valid: true, debitTotal, creditTotal };
}

export function computeCariBalance(transactions = []) {
  let debitMinor = 0;
  let creditMinor = 0;
  for (const tx of transactions) {
    debitMinor += Number(tx.debitMinor ?? 0);
    creditMinor += Number(tx.creditMinor ?? 0);
  }
  const netBalanceMinor = debitMinor - creditMinor;
  const direction = netBalanceMinor > 0 ? 'ALACAKLI_BIZ' : netBalanceMinor < 0 ? 'BORCLU_BIZ' : 'KAPALI';
  return { debitMinor, creditMinor, netBalanceMinor, direction };
}

/**
 * Compute Cari Aging Buckets (0-30, 31-60, 61-90, 90+ days overdue) from open invoices.
 */
export function computeCariAgingBuckets(openInvoices = [], nowMs = Date.now()) {
  const buckets = {
    currentMinor: 0,
    days1To30Minor: 0,
    days31To60Minor: 0,
    days61To90Minor: 0,
    days90PlusMinor: 0,
    totalOpenMinor: 0
  };
  const DAY_MS = 86_400_000;
  for (const inv of openInvoices) {
    const remaining = Math.max(0, Number(inv.totalMinor ?? 0) - Number(inv.paidMinor ?? 0));
    if (remaining === 0) continue;
    buckets.totalOpenMinor += remaining;
    const dueMs = typeof inv.dueAt === 'number' ? inv.dueAt : Date.parse(inv.dueAt);
    const overdueDays = Math.floor((nowMs - dueMs) / DAY_MS);
    if (overdueDays <= 0) buckets.currentMinor += remaining;
    else if (overdueDays <= 30) buckets.days1To30Minor += remaining;
    else if (overdueDays <= 60) buckets.days31To60Minor += remaining;
    else if (overdueDays <= 90) buckets.days61To90Minor += remaining;
    else buckets.days90PlusMinor += remaining;
  }
  return buckets;
}

export function computeCashflowSummary(entries = []) {
  let inflowMinor = 0;
  let outflowMinor = 0;
  const byCategory = {};
  for (const e of entries) {
    const amount = Number(e.amountMinor ?? 0);
    const cat = e.category || 'Genel';
    byCategory[cat] = (byCategory[cat] ?? 0) + (e.type === 'INFLOW' ? amount : -amount);
    if (e.type === 'INFLOW') inflowMinor += amount;
    else outflowMinor += amount;
  }
  return {
    inflowMinor,
    outflowMinor,
    netCashflowMinor: inflowMinor - outflowMinor,
    byCategory
  };
}
