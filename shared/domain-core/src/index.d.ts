export declare const QUANTITY_SCALE = 1000;

export declare const FixedQuantity: {
  SCALE: number;
  fromWhole(whole: number): number;
  fromDecimalString(raw: string): number | null;
  formatTurkish(milliUnits: number): string;
  formatWithUnit(milliUnits: number, unitSymbol?: string): string;
};

export declare const MinorMoney: {
  parseTurkishMajorToMinor(raw: string): number | null;
  format(minorUnits: number, currencyCode?: string): string;
  computeLineValueMinor(quantityMilli: number, unitCostMinor: number): number;
};

export type StockStatusCode = 'HEALTHY' | 'LOW' | 'CRITICAL' | 'OUT_OF_STOCK' | 'EXCESS' | 'INCOMING';

export declare const StockStatus: Record<StockStatusCode, StockStatusCode>;
export declare const StockStatusLabelsTr: Record<StockStatusCode, string>;

export interface DeterministicInsightResult {
  riskLevel: StockStatusCode;
  suggestedOrderQtyMilli: number;
  averageDailyDemandMilli: number | null;
  estimatedCoverageDays: number | null;
  hasSufficientDemandHistory: boolean;
  explanationTr: string;
  computedAtMs: number;
}

export declare const StockStatusEngine: {
  evaluate(params: {
    availableMilli?: number;
    incomingMilli?: number;
    minimumStockMilli?: number;
    reorderPointMilli?: number;
    targetStockMilli?: number;
    maximumStockMilli?: number;
  }): StockStatusCode;
  evaluateDeterministicInsight(params: {
    availableMilli?: number;
    incomingMilli?: number;
    minimumStockMilli?: number;
    reorderPointMilli?: number;
    targetStockMilli?: number;
    maximumStockMilli?: number;
    movements?: Array<{ movementType: string; quantityMilli: number; createdAtMs: number }>;
    unitSymbol?: string;
    nowMs?: number;
  }): DeterministicInsightResult;
};

export declare const QuoteComparisonEngine: {
  compareQuotations(quotes: any[], requestedQtyMilli?: number): {
    ranked: any[];
    hasMixedCurrencies: boolean;
    summaryTr: string;
  };
};

export declare const ZaikoEntityType: Record<string, string>;
export declare const UniversalRecordIdentity: {
  buildUri(entityType: string, localId: string): string;
  nodeIdFor(entityType: string, localId: string): string;
  parseUri(uri: string): { entityType: string; localId: string } | null;
};

export declare const LocalOpState: Record<string, string>;
export declare const LocalOperationStateMachine: {
  canTransition(fromState: string, toState: string): boolean;
  transition(record: any, nextState: string, reasonTr?: string | null, nowIso?: string): any;
};

export declare function deterministicPayloadHash(payload: any): string;
export declare const ConflictPolicyEngine: {
  policyForCommand(commandType: string): {
    policy: string;
    allowLastWriteWins: boolean;
    requiresOnlineOrExplicitProvisional: boolean;
    descriptionTr: string;
  };
};

export declare function buildSyncCommandEnvelope(params: Record<string, any>): any;

export declare const AdaptiveViewportEngine: {
  evaluate(params: {
    widthPx?: number;
    heightPx?: number;
    dpr?: number;
    pointerType?: 'coarse' | 'fine';
    platform?: 'ANDROID' | 'WEB' | 'WINDOWS';
    densityPreference?: 'comfortable' | 'compact';
  }): {
    widthPx: number;
    heightPx: number;
    dpr: number;
    aspectRatio: number;
    isLandscape: boolean;
    platform: string;
    deviceClass: 'PHONE_COMPACT' | 'TABLET_PORTRAIT' | 'TABLET_LANDSCAPE_LAPTOP' | 'DESKTOP_STANDARD' | 'DESKTOP_WIDE' | 'ULTRAWIDE_4K';
    labelTr: string;
    navigationMode: 'BOTTOM_BAR' | 'COLLAPSIBLE_RAIL' | 'PERSISTENT_RAIL' | 'EXPANDED_SIDEBAR';
    paneCount: 1 | 2 | 3;
    inventoryLayout: string;
    kpiColumns: number;
    gutterPx: number;
    inspectorWidthPx: number;
    minTouchTargetPx: number;
    tableRowHeightPx: number;
    isHighDpi4kReady: boolean;
    maxReadableProseCh: number;
  };
};

export declare const ColorGamutAndThemeEngine: {
  resolve(params: {
    themeMode?: 'light' | 'dark' | 'oled' | 'system';
    gamutMode?: 'auto' | 'p3' | 'srgb';
    systemPrefersDark?: boolean;
    hardwareSupportsP3?: boolean;
    highContrast?: boolean;
    oledBurnInGuard?: boolean;
  }): {
    themeMode: string;
    resolvedTheme: 'light' | 'dark' | 'oled';
    gamutMode: string;
    activeGamut: 'display-p3' | 'srgb';
    hardwareSupportsP3: boolean;
    isOledTrueBlack: boolean;
    highContrast: boolean;
    oledPixelShiftGuard: boolean;
    estimatedOledBlackPixelRatio: number;
    contrastRatioTextBg: number;
    wcagGrade: 'AAA' | 'AA';
    domDataset: Record<string, string>;
    summaryTr: string;
  };
};

export declare const TypographyTreeEngine: {
  listPrimaryFonts(): Array<{ id: string; labelTr: string; categoryTr: string; sansStack: string; headingStack: string; googleFontUrl: string }>;
  listMonoFonts(): Array<{ id: string; labelTr: string; monoStack: string; googleFontUrl: string }>;
  resolve(params: { fontTreeId?: string; monoTreeId?: string; fontScale?: number }): {
    fontTreeId: string;
    monoTreeId: string;
    primaryLabelTr: string;
    categoryTr: string;
    monoLabelTr: string;
    fontScale: number;
    cssVariables: Record<string, string>;
    fontStylesheetUrls: string[];
    tabularNumeralsEnforced: boolean;
    turkishGlyphSupportVerified: boolean;
  };
};

export declare const HighFpsPerformanceEngine: {
  classifyRefreshHz(measuredFps: number): number;
  analyzeFrameSamples(frameDurationsMs?: number[], deviceMemoryGb?: number, hardwareConcurrency?: number, saveData?: boolean): {
    fps: number;
    targetRefreshHz: number;
    frameBudgetMs: number;
    p50Ms: number;
    p95Ms: number;
    p99Ms: number;
    tier: 'TIER_A_PREMIUM' | 'TIER_B_MAINSTREAM' | 'TIER_C_EFFICIENCY';
    tierLabelTr: string;
    maxChartPoints: number;
    virtualOverscanRows: number;
  };
  computeVirtualWindow(params: { totalItems: number; scrollTopPx: number; viewportHeightPx: number; rowHeightPx: number; overscan?: number }): {
    startIndex: number;
    endIndex: number;
    topSpacerPx: number;
    bottomSpacerPx: number;
  };
  downsampleLttb<T>(points: T[], threshold?: number, valueSelector?: (p: T) => number): T[];
};

export declare const InteractionMotionEngine: {
  presets: Record<string, any>;
  resolveSpec(presetId: string, opts?: { reducedMotion?: boolean; tier?: string }): any;
};

export declare const TurkishNluAndGovernance: {
  normalizeTurkish(text: string): string;
  classifyIntent(query: string): string;
  governanceForRisk(riskLevel: string): { riskLevel: string; requiresExplicitApproval: boolean; labelTr: string };
};

export { ZAIKO_MASTER_TOKENS } from '../../design-tokens/generated/zaiko-tokens.ts';
