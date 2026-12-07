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

// Systems 11-21 Core Foundation & Business Engines
export declare const ENGINE_LIFECYCLE_STATES: readonly string[];
export declare const OFFLINE_COMMAND_STATES: readonly string[];
export declare const SHARED_EVENT_CATALOG: readonly string[];
export declare const ZAIKO_ROLES: Record<string, string>;
export declare const CAPABILITY_REGISTRY: Record<string, any>;
export declare class ZaikoEngineRegistry {
  register(opts: any): any;
  setState(engineId: string, healthState: string, meta?: any): any;
  getDiagnostics(): any[];
}
export declare function transitionOfflineCommand(command: any, nextState: string, metadata?: any): any;
export declare function createEventEnvelope(opts: any): any;
export declare function authorizeCapability(opts: { capabilityId: string; role?: string; isAiActor?: boolean; tenantMatch?: boolean }): any;
export declare function localWallClockToUtcIso(parts: { year: number; month: number; day: number; hour?: number; minute?: number; second?: number }, timeZone?: string): string;
export declare function parseConstrainedRrule(rruleString?: string): any;
export declare function expandDstSafeRecurrences(opts: any): any[];

export declare const NOTIFICATION_PRIORITIES: readonly string[];
export declare const NOTIFICATION_DELIVERY_CHANNELS: readonly string[];
export declare const NOTIFICATION_DELIVERY_STATUSES: readonly string[];
export declare function renderNotificationTemplate(templateKey: string, params?: Record<string, any>): { title: string; body: string };
export declare function evaluateNotificationDispatch(opts: any): any;
export declare function createNotificationWithDeliveries(opts: any): { notification: any; deliveries: any[] };
export declare function buildNotificationDigest(notifications?: any[]): any;
export declare function detectCalendarConflicts(events?: any[]): any[];
export declare function expandRecurringEvent(event: any, count?: number): any[];
export declare function exportCalendarToIcs(events?: any[], calendarName?: string): string;
export declare function evaluateReminderCondition(conditionDefinition: any, context?: Record<string, any>): any;
export declare function computeReminderSnooze(reminder: any, snoozeMinutes?: number, nowMs?: number): any;
export declare const TASK_STATUSES: readonly string[];
export declare function hasTaskDependencyCycle(tasks: any[], candidateFromId: string, candidateDependsOnId: string): boolean;
export declare function transitionTaskState(task: any, targetStatus: string, opts?: any): any;
export declare function evaluateTaskReadiness(task: any, allTasksById?: Map<string, any>, nowMs?: number): any;
export declare const SMART_WIDGET_CATALOG: readonly any[];
export declare const WIDGET_ROLE_PRESETS: Record<string, string[]>;
export declare function projectSmartWidgets(opts: any): any[];

export declare const CALC_SCALE: bigint;
export declare const CALCULATION_POLICY_VERSION: string;
export declare const ROUNDING_MODES: { HALF_UP: string; HALF_EVEN: string; TOWARD_ZERO: string };
export declare function divideRoundedBigInt(numerator: bigint, denominator: bigint, mode?: string): bigint;
export declare function toScaledBigInt(value: string | number | bigint): bigint;
export declare function fromScaledBigInt(scaled: bigint, decimals?: number): string;
export declare function createCalculationEnvelope(opts: any): any;
export declare function computeKdvBreakdown(opts: any): any;
export declare function allocateLandedCosts(opts: any): any;
export declare function computeMarginAndMarkup(costMinor: number, sellMinor: number): any;
export declare function computeWeightedAverageCost(existingQty: number, existingUnitCostMinor: number, incomingQty: number, incomingUnitCostMinor: number): number;
export declare function computeInventoryMath(opts: any): any;
export declare function convertUnit(value: number, fromUnit: string, toUnit: string, opts?: { supplierPackSize?: number | null }): number;
export declare function evaluateSafeExpression(expr: string): number;

export declare const FINANCE_TX_STATUSES: readonly string[];
export declare function transitionFinancialTransaction(tx: any, nextStatus: string, opts?: any): any;
export declare function allocatePaymentToDocument(opts: any): any;
export declare function buildCashflowForecast(opts: any): any;
export declare function validateJournalEntry(entry: any, opts?: { periodStatus?: string }): any;
export declare function createReversalJournalEntry(originalEntry: any, opts?: any): any;
export declare function buildJournalFromBusinessDocument(opts: any): any;
export declare function computeCariBalance(transactions?: any[]): any;
export declare function computeCariAgingBuckets(openInvoices?: any[], nowMs?: number): any;
export declare function computeCashflowSummary(entries?: any[]): any;

export declare const OFFLINE_STOCK_POLICIES: Record<string, string>;
export declare function evaluateOfflineStockOperation(opts: any): any;
export declare function computeStockAvailability(opts: any): any;
export declare function buildBalancedTransferMovements(opts: any): any;
export declare function classifyAbcInventory(items?: any[]): any[];
export declare function reconcileStockCount(expectedQty: number, countedQty: number, unitCostMinor?: number): any;
export declare function normalizeAndCompareSupplierQuotes(quotes?: any[], opts?: any): any;
export declare function validateProcurementApproval(opts: any): any;
export declare function evaluateThreeWayMatch(opts: any): any;
export declare function computeSupplierScorecard(opts: any): any;
export declare function parseBarcodePayload(rawInput: string): any;
export declare function resolveBarcodeIdentifier(opts: any): any;
export declare class BarcodeStabilityFilter {
  constructor(requiredConsecutiveFrames?: number);
  pushFrame(value: string): string | null;
  reset(): void;
}
export declare class RapidScanDeduplicator {
  constructor(windowMs?: number);
  shouldAccept(code: string, nowMs?: number): boolean;
}

// Inventory Expansion (Workstreams A-F)
export declare const IMPORT_TEMPLATE_ID: string;
export declare const IMPORT_TEMPLATE_VERSION: string;
export declare const PRODUCT_CATALOG_SCHEMA: readonly any[];
export declare const OPENING_STOCK_SCHEMA: readonly any[];
export declare const REGISTERED_UNIT_CODES: readonly string[];
export declare function normalizeTurkishHeader(raw: string): string;
export declare function mapSourceHeadersToSchema(sourceHeaders?: string[], schema?: readonly any[]): any[];
export declare function parseLocaleDecimalStrict(raw: any, locale?: string): any;
export declare function parseImportDateStrict(raw: any): any;
export declare function parseTurkishBoolean(raw: any, defaultValue?: boolean): any;
export declare function validateTypedAttribute(definition: any, rawValue: any): any;
export declare function validateProductDraft(draft?: any, opts?: any): any;
export declare function validateOpeningStockRow(row?: any, opts?: any): any;
export declare function resolveDuplicateCandidates(draft?: any, existingProducts?: any[], existingIdentifiers?: any[]): any;
export declare function buildInternalZaikoQrPayload(opts: { entityId: string; entityType?: string; tenantHint?: string }): string;
export declare function generateValidatedQrSvg(payloadString: string, sizePx?: number): string;
export declare function generateValidatedBarcodeSvg(codeValue: string, widthPx?: number, heightPx?: number): string;
export declare function createAiSuggestion(opts: any): any;
export declare function generateProductDraftSuggestions(draft?: any, opts?: any): any[];
export declare function scanDocumentForPromptInjection(rawText?: string): any;
export declare function extractOcrDocumentCandidates(opts: any): any;
export declare function translateNaturalLanguageStockQuery(queryTr?: string): any;

export { ZAIKO_MASTER_TOKENS } from '../../design-tokens/generated/zaiko-tokens.ts';

