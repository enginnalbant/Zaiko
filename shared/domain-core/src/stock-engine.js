import { FixedQuantity, MinorMoney } from './quantity.js';

export const StockStatus = Object.freeze({
  HEALTHY: 'HEALTHY',
  LOW: 'LOW',
  CRITICAL: 'CRITICAL',
  OUT_OF_STOCK: 'OUT_OF_STOCK',
  EXCESS: 'EXCESS',
  INCOMING: 'INCOMING'
});

export const StockStatusLabelsTr = Object.freeze({
  HEALTHY: 'Dengeli',
  LOW: 'Düşük Stok',
  CRITICAL: 'Kritik',
  OUT_OF_STOCK: 'Tükendi',
  EXCESS: 'Fazla Stok',
  INCOMING: 'Yolda / Beklenen'
});

export const StockStatusEngine = {
  evaluate({
    availableMilli = 0,
    incomingMilli = 0,
    minimumStockMilli = 0,
    reorderPointMilli = 0,
    targetStockMilli = 0,
    maximumStockMilli = 0
  }) {
    const safeAvailable = Math.max(0, Math.trunc(availableMilli));
    if (safeAvailable <= 0) {
      return incomingMilli > 0 ? StockStatus.INCOMING : StockStatus.OUT_OF_STOCK;
    }

    const effectiveCriticalThreshold =
      minimumStockMilli > 0
        ? minimumStockMilli
        : reorderPointMilli > 0
          ? Math.trunc(reorderPointMilli / 2)
          : 0;

    if (effectiveCriticalThreshold > 0 && safeAvailable <= effectiveCriticalThreshold) {
      return StockStatus.CRITICAL;
    }

    const effectiveLowThreshold = Math.max(reorderPointMilli, minimumStockMilli);
    if (effectiveLowThreshold > 0 && safeAvailable <= effectiveLowThreshold) {
      return StockStatus.LOW;
    }

    const effectiveExcessThreshold =
      maximumStockMilli > 0
        ? maximumStockMilli
        : targetStockMilli > 0
          ? Math.trunc((targetStockMilli * 3) / 2)
          : 0;

    if (effectiveExcessThreshold > 0 && safeAvailable > effectiveExcessThreshold) {
      return StockStatus.EXCESS;
    }

    return StockStatus.HEALTHY;
  },

  evaluateDeterministicInsight({
    availableMilli = 0,
    incomingMilli = 0,
    minimumStockMilli = 0,
    reorderPointMilli = 0,
    targetStockMilli = 0,
    maximumStockMilli = 0,
    movements = [],
    unitSymbol = 'adet',
    nowMs = Date.now()
  }) {
    const status = this.evaluate({
      availableMilli,
      incomingMilli,
      minimumStockMilli,
      reorderPointMilli,
      targetStockMilli,
      maximumStockMilli
    });

    const windowDays = 30;
    const windowStartMs = nowMs - windowDays * 24 * 60 * 60 * 1000;
    const outgoingMovements = movements.filter(
      (m) => m.movementType === 'STOCK_ISSUED' && m.createdAtMs >= windowStartMs
    );

    const hasSufficientHistory = outgoingMovements.length >= 3;
    const avgDailyDemandMilli = hasSufficientHistory
      ? Math.trunc(outgoingMovements.reduce((acc, m) => acc + (m.quantityMilli || 0), 0) / windowDays)
      : null;

    const coverageDays =
      avgDailyDemandMilli !== null && avgDailyDemandMilli > 0
        ? Math.ceil(Math.max(0, availableMilli) / avgDailyDemandMilli)
        : null;

    const effectiveTarget =
      targetStockMilli > 0
        ? targetStockMilli
        : reorderPointMilli > 0
          ? reorderPointMilli * 2
          : minimumStockMilli > 0
            ? minimumStockMilli * 2
            : 0;

    const suggestedOrderQtyMilli =
      effectiveTarget > 0
        ? Math.max(0, effectiveTarget - Math.max(0, availableMilli) - Math.max(0, incomingMilli))
        : 0;

    let explanationTr;
    if (status === StockStatus.OUT_OF_STOCK) {
      explanationTr = 'Kullanılabilir stok tükenmiş durumda. Acil stok girişi veya tedarik planlaması önerilir.';
    } else if (status === StockStatus.CRITICAL) {
      explanationTr = `Kullanılabilir stok kritik eşiğin altında (${FixedQuantity.formatWithUnit(availableMilli, unitSymbol)}). Yenileme öncelikli değerlendirilmelidir.`;
    } else if (status === StockStatus.LOW) {
      explanationTr = `Mevcut stok sipariş eşiğine ulaştı. Hedef seviyeye ulaşmak için ${FixedQuantity.formatWithUnit(suggestedOrderQtyMilli, unitSymbol)} yenileme planlanabilir.`;
    } else if (status === StockStatus.EXCESS) {
      explanationTr = 'Stok miktarı tanımlı hedef/maksimum seviyenin üzerinde. Yeni alım öncesinde tüketim hızı gözden geçirilmelidir.';
    } else if (!hasSufficientHistory) {
      explanationTr = 'Talep tahmini için yeterli geçmiş çıkış hareketi henüz oluşmadı (en az 3 çıkış kaydı gereklidir).';
    } else {
      explanationTr = `Mevcut stok dengeli seviyede. Son 30 günlük çıkış verisine göre tahmini kapsam: ${coverageDays ?? 0} gün.`;
    }

    return {
      riskLevel: status,
      suggestedOrderQtyMilli,
      averageDailyDemandMilli: avgDailyDemandMilli,
      estimatedCoverageDays: coverageDays,
      hasSufficientDemandHistory: hasSufficientHistory,
      explanationTr,
      computedAtMs: nowMs
    };
  }
};

export const QuoteComparisonEngine = {
  compareQuotations(quotes = [], requestedQtyMilli = 10000) {
    if (!quotes.length) {
      return { ranked: [], hasMixedCurrencies: false, summaryTr: 'Karşılaştırılacak tedarikçi teklifi bulunamadı.' };
    }
    const currencies = new Set(quotes.map((q) => (q.currencyCode || 'TRY').toUpperCase()));
    const hasMixedCurrencies = currencies.size > 1;

    const evaluated = quotes.map((q) => {
      const pack = Math.max(1000, q.packSizeMilli || 1000);
      const moq = Math.max(pack, q.minimumOrderQtyMilli || 1000);
      const rawNeeded = Math.max(requestedQtyMilli, moq);
      const packsNeeded = Math.ceil(rawNeeded / pack);
      const orderQtyMilli = packsNeeded * pack;
      const subtotalMinor = MinorMoney.computeLineValueMinor(orderQtyMilli, q.unitPriceMinor);
      const shippingMinor = q.shippingCostMinor || 0;
      const totalLandedMinor = subtotalMinor + shippingMinor;
      const effectiveUnitMinor = Math.round((totalLandedMinor * 1000) / Math.max(1000, orderQtyMilli));
      const leadTimePenaltyFactor = 1 + Math.max(0, (q.leadTimeDays || 1) - 1) * 0.015;
      const compositeScore = Math.round(effectiveUnitMinor * leadTimePenaltyFactor);

      return {
        ...q,
        orderQtyMilli,
        subtotalMinor,
        totalLandedMinor,
        effectiveUnitMinor,
        compositeScore
      };
    });

    evaluated.sort((a, b) => a.compositeScore - b.compositeScore);
    const best = evaluated[0];
    const summaryTr = hasMixedCurrencies
      ? 'Teklifler farklı para birimleri içeriyor; kur dönüşümü doğrulanmadan doğrudan toplam karşılaştırma yapılmamalıdır.'
      : `En avantajlı teklif: ${best.supplierName} (${MinorMoney.format(best.totalLandedMinor, best.currencyCode)}, ${best.leadTimeDays} gün termin).`;

    return {
      ranked: evaluated.map((item, idx) => ({ ...item, rank: idx + 1, isRecommended: idx === 0 && !hasMixedCurrencies })),
      hasMixedCurrencies,
      summaryTr
    };
  }
};
