import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FixedQuantity,
  MinorMoney,
  StockStatusEngine,
  QuoteComparisonEngine,
  UniversalRecordIdentity,
  ConflictPolicyEngine,
  LocalOperationStateMachine,
  LocalOpState,
  AdaptiveViewportEngine,
  ColorGamutAndThemeEngine,
  TypographyTreeEngine,
  HighFpsPerformanceEngine,
  InteractionMotionEngine,
  TurkishNluAndGovernance
} from '../src/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const vectors = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../../test-vectors/domain-vectors.json'), 'utf8')
);

test('Shared FixedQuantity vectors match Android Kotlin bit-for-bit', () => {
  for (const v of vectors.quantityVectors) {
    const parsed = FixedQuantity.fromDecimalString(v.raw);
    assert.equal(parsed, v.expectedMilli, `parse failed for ${v.raw}`);
    assert.equal(FixedQuantity.formatTurkish(parsed), v.expectedFormattedTr, `format failed for ${v.raw}`);
  }
});

test('Shared MinorMoney & line-value vectors match Android Kotlin bit-for-bit', () => {
  for (const v of vectors.moneyVectors) {
    const minor = MinorMoney.parseTurkishMajorToMinor(v.rawMajorTr);
    assert.equal(minor, v.expectedMinor);
    assert.equal(MinorMoney.format(minor, v.currency), v.expectedFormatted);
  }
  for (const lv of vectors.lineValueVectors) {
    assert.equal(
      MinorMoney.computeLineValueMinor(lv.quantityMilli, lv.unitCostMinor),
      lv.expectedLineMinor
    );
  }
});

test('Shared StockStatusEngine & UniversalRecordIdentity vectors match Android Kotlin', () => {
  for (const sv of vectors.stockStatusVectors) {
    const actual = StockStatusEngine.evaluate(sv);
    assert.equal(actual, sv.expectedStatus, `status mismatch for ${sv.name}`);
  }
  for (const uv of vectors.uriVectors) {
    assert.equal(UniversalRecordIdentity.buildUri(uv.entityType, uv.localId), uv.expectedUri);
    assert.equal(UniversalRecordIdentity.nodeIdFor(uv.entityType, uv.localId), uv.expectedNodeId);
  }
});

test('QuoteComparisonEngine & ConflictPolicyEngine enforce non-LWW business safety', () => {
  const quoteRes = QuoteComparisonEngine.compareQuotations(
    [
      { supplierId: 'sup_1', supplierName: 'Anadolu Rulman', unitPriceMinor: 42000, leadTimeDays: 9, packSizeMilli: 1000, minimumOrderQtyMilli: 5000, currencyCode: 'TRY' },
      { supplierId: 'sup_2', supplierName: 'Marmara Otomasyon', unitPriceMinor: 41000, leadTimeDays: 2, packSizeMilli: 1000, minimumOrderQtyMilli: 2000, currencyCode: 'TRY' }
    ],
    10000
  );
  assert.equal(quoteRes.ranked[0].supplierId, 'sup_2');
  assert.equal(quoteRes.ranked[0].isRecommended, true);

  assert.equal(ConflictPolicyEngine.policyForCommand('STOCK_ISSUE').allowLastWriteWins, false);
  assert.equal(ConflictPolicyEngine.policyForCommand('PURCHASE_ORDER_APPROVE').allowLastWriteWins, false);

  let op = { id: 'op1', state: LocalOpState.DRAFT, history: [] };
  op = LocalOperationStateMachine.transition(op, LocalOpState.QUEUED);
  op = LocalOperationStateMachine.transition(op, LocalOpState.SENDING);
  op = LocalOperationStateMachine.transition(op, LocalOpState.CONFLICT, 'Sunucu sürümü ilerlemiş');
  assert.equal(op.state, LocalOpState.CONFLICT);
  assert.equal(op.history.length, 3);
});

test('AdaptiveViewport, DCI-P3/OLED, Wide Font Tree, High-FPS & Choreography engines cover all form factors', () => {
  const phone = AdaptiveViewportEngine.evaluate({ widthPx: 390, heightPx: 844, dpr: 3, pointerType: 'coarse', platform: 'ANDROID' });
  assert.equal(phone.deviceClass, 'PHONE_COMPACT');
  assert.equal(phone.navigationMode, 'BOTTOM_BAR');
  assert.equal(phone.paneCount, 1);
  assert.equal(phone.minTouchTargetPx, 48);

  const tablet = AdaptiveViewportEngine.evaluate({ widthPx: 1024, heightPx: 768, dpr: 2, pointerType: 'coarse', platform: 'ANDROID' });
  assert.equal(tablet.deviceClass, 'TABLET_LANDSCAPE_LAPTOP');
  assert.equal(tablet.paneCount, 2);

  const pcWide = AdaptiveViewportEngine.evaluate({ widthPx: 1920, heightPx: 1080, dpr: 1.5, pointerType: 'fine', platform: 'WINDOWS' });
  assert.equal(pcWide.deviceClass, 'DESKTOP_WIDE');
  assert.equal(pcWide.paneCount, 3);

  const oledP3 = ColorGamutAndThemeEngine.resolve({ themeMode: 'oled', gamutMode: 'auto', hardwareSupportsP3: true });
  assert.equal(oledP3.isOledTrueBlack, true);
  assert.equal(oledP3.activeGamut, 'display-p3');
  assert.equal(oledP3.wcagGrade, 'AAA');

  assert.equal(TypographyTreeEngine.listPrimaryFonts().length, 6);
  assert.equal(TypographyTreeEngine.listMonoFonts().length, 4);

  const fps120 = HighFpsPerformanceEngine.analyzeFrameSamples(new Array(60).fill(8.3), 16, 8, false);
  assert.equal(fps120.targetRefreshHz, 120);
  assert.equal(fps120.tier, 'TIER_A_PREMIUM');

  const downsampled = HighFpsPerformanceEngine.downsampleLttb(
    Array.from({ length: 500 }, (_, i) => ({ x: i, value: Math.sin(i / 10) * 100 })),
    60
  );
  assert.equal(downsampled.length, 60);

  const reduced = InteractionMotionEngine.resolveSpec('APPROVAL_STAMP', { reducedMotion: true });
  assert.equal(reduced.durationMs, 0);
  assert.equal(TurkishNluAndGovernance.classifyIntent('Kritik stoktaki ürünleri göster'), 'CRITICAL_STOCK');
});
