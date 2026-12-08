import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdaptiveViewportEngine,
  ColorGamutAndThemeEngine,
  FixedQuantity,
  HighFpsPerformanceEngine,
  InteractionMotionEngine,
  MinorMoney,
  QuoteComparisonEngine,
  StockStatusLabelsTr,
  TurkishNluAndGovernance,
  TypographyTreeEngine,
  translateNaturalLanguageStockQuery
} from '@zaiko/domain-core';
import './liquid-glass/liquid-glass.css';
import {
  DEFAULT_LIQUID_GLASS_CONFIG,
  GlassActivityRings,
  GlassAurora,
  GlassEffectsRuntime,
  GlassFloatingDock,
  GlassIconButton,
  LiquidGLProvider,
  LiquidGlassStudioPanel,
  LiquidGlassSurface,
  ZAIKO_GLASS_MATERIALS,
  ZAIKO_GLASS_PALETTES,
  resolveLiquidGlassTheme,
  type LiquidGlassThemeConfig
} from './liquid-glass';
import { ZaikoSvgIcons } from './components/ZaikoIcons';
import {
  ZaikoAnimatedNumber,
  ZaikoDualGraphCanvasExplorer,
  ZaikoMultiSeriesTrendChart,
  ZaikoStatusDonutInfographic,
  ZaikoStockThresholdBulletGauge
} from './components/ZaikoChartsAndGraph';
import { MultiClientSyncCoordinator } from './engines/sync-and-platform-port';
import { SmartIdentifierInput } from './components/SmartIdentifierInput';
import { FinanceAccountingCalcPanel, WorkNotifCalendarPanel } from './components/Systems11To21Panels';
import {
  BulkIntakeWizardModal,
  RichProductDetailModal,
  SingleItemCreationWizardModal,
  UnifiedMovementAndOcrModal
} from './components/InventoryExpansionWizards';
// Section 15 Architecture Split: Lightweight Nova Visual Runtime statically loaded;
// Heavy Nova Visual Studio code-split and lazy-loaded on demand!
import { NovaVisualProvider } from './nova-visual-engine/NovaVisualContext';
import { NovaWallpaperProvider } from './nova-wallpaper-engine/NovaWallpaperContext';
import { WallpaperBackdropCanvas } from './nova-wallpaper-engine/WallpaperBackdropCanvas';

const LazyNovaVisualStudio = React.lazy(() =>
  import('./nova-visual-engine/NovaVisualStudio').then((m) => ({ default: m.NovaVisualStudio }))
);
const LazyNovaWallpaperStudio = React.lazy(() =>
  import('./nova-wallpaper-engine/NovaWallpaperStudio').then((m) => ({ default: m.NovaWallpaperStudio }))
);
const LazyNovaVisualAtelier = React.lazy(() =>
  import('./nova-visual-atelier/NovaVisualAtelierStudio').then((m) => ({ default: m.NovaVisualAtelierStudio }))
);

export interface WindowsNativeDesktopCapabilities {
  isWindowsDesktop: boolean;
  onSimulateHidScan?: (barcode: string) => { symbology: string; accepted: boolean; duplicateSuppressed: boolean };
  onRenderThermalZpl?: (spec: { sku: string; productName: string; locationCode: string; barcode: string; quantityLabel: string }) => string;
}

type NavRouteId =
  | 'dashboard'
  | 'inventory'
  | 'procurement'
  | 'finance'
  | 'work'
  | 'analytics'
  | 'ai'
  | 'sync'
  | 'graph'
  | 'studio'
  | 'wallpaper'
  | 'atelier';

const NAV_ITEMS: Array<{ id: NavRouteId; labelTr: string; shortTr: string; icon: React.FC<{ size?: number }> }> = [
  { id: 'dashboard', labelTr: 'Ana Sayfa Kokpiti', shortTr: 'Özet', icon: ZaikoSvgIcons.Dashboard },
  { id: 'inventory', labelTr: 'Stoklar & Barkod', shortTr: 'Stoklar', icon: ZaikoSvgIcons.Inventory },
  { id: 'procurement', labelTr: 'Satın Alma & Teklif', shortTr: 'Tedarik', icon: ZaikoSvgIcons.Procurement },
  { id: 'finance', labelTr: 'Finans • Cari • Hesaplama', shortTr: 'Finans', icon: ZaikoSvgIcons.Analytics },
  { id: 'work', labelTr: 'Bildirim • Takvim • Görev', shortTr: 'Çalışma', icon: ZaikoSvgIcons.SyncHub },
  { id: 'analytics', labelTr: 'Analitik & Raporlar', shortTr: 'Analitik', icon: ZaikoSvgIcons.Analytics },
  { id: 'ai', labelTr: 'Zaiko AI Asistanı', shortTr: 'Zaiko AI', icon: ZaikoSvgIcons.AiSpark },
  { id: 'sync', labelTr: 'Senkronizasyon & Cihaz', shortTr: 'Eşitleme', icon: ZaikoSvgIcons.SyncHub },
  { id: 'graph', labelTr: 'Veritabanı & Çift Graf', shortTr: 'Çift Graf', icon: ZaikoSvgIcons.DualGraph },
  { id: 'studio', labelTr: 'Nova Visual Engine X', shortTr: 'Nova X', icon: ZaikoSvgIcons.DisplayStudio },
  { id: 'wallpaper', labelTr: 'Nova Wallpaper Studio', shortTr: 'Duvar Kağıdı', icon: ZaikoSvgIcons.DisplayStudio },
  { id: 'atelier', labelTr: 'Nova Visual Atelier X', shortTr: 'Atelier X', icon: ZaikoSvgIcons.AiSpark }
];

const SIMULATED_VIEWPORTS: Array<{ id: string; labelTr: string; width: number | null; height: number | null; pointer: 'coarse' | 'fine'; platform: 'ANDROID' | 'WEB' | 'WINDOWS' }> = [
  { id: 'AUTO', labelTr: 'Akıllı Otomatik (Canlı Ekran)', width: null, height: null, pointer: 'fine', platform: 'WEB' },
  { id: 'PHONE', labelTr: 'Android Telefon (390×844)', width: 390, height: 844, pointer: 'coarse', platform: 'ANDROID' },
  { id: 'TABLET_P', labelTr: 'Tablet Dikey (768×1024)', width: 768, height: 1024, pointer: 'coarse', platform: 'ANDROID' },
  { id: 'TABLET_L', labelTr: 'Tablet Yatay (1080×810)', width: 1080, height: 810, pointer: 'coarse', platform: 'ANDROID' },
  { id: 'PC_STD', labelTr: 'Web / Dizüstü (1366×840)', width: 1366, height: 840, pointer: 'fine', platform: 'WEB' },
  { id: 'WIN_WIDE', labelTr: 'Windows İstasyon (1720×960)', width: 1720, height: 960, pointer: 'fine', platform: 'WINDOWS' }
];

export const ZaikoMultiPlatformWorkspace: React.FC<{
  coordinator: MultiClientSyncCoordinator;
  platformKind: 'WEB' | 'WINDOWS';
  windowsBridge?: WindowsNativeDesktopCapabilities;
}> = ({ coordinator, platformKind, windowsBridge }) => {
  const [, setTick] = useState(0);
  const [activeRoute, setActiveRoute] = useState<NavRouteId>('dashboard');
  const [selectedPartId, setSelectedPartId] = useState<string>('part_hid_040');

  // Liquid Glass (Glasscn 109-Primitive + liquidGL v3) Master State
  const [glassConfig, setGlassConfig] = useState<LiquidGlassThemeConfig>(() => ({
    ...DEFAULT_LIQUID_GLASS_CONFIG,
    density: platformKind === 'WINDOWS' ? 'compact' : 'default'
  }));

  // Display, Gamut, OLED, Font Tree, Motion & Viewport States
  const [themeMode, setThemeMode] = useState<'light' | 'dark' | 'oled' | 'system'>('dark');
  const [gamutMode, setGamutMode] = useState<'auto' | 'p3' | 'srgb'>('auto');
  const [highContrast, setHighContrast] = useState(false);
  const [oledGuard, setOledGuard] = useState(true);
  const [fontTreeId, setFontTreeId] = useState('PRECISION_INTER');
  const [monoTreeId, setMonoTreeId] = useState('JETBRAINS_MONO');
  const [fontScale, setFontScale] = useState(1.0);
  const [density, setDensity] = useState<'comfortable' | 'compact'>(
    platformKind === 'WINDOWS' ? 'compact' : 'comfortable'
  );
  const [reducedMotion, setReducedMotion] = useState(false);
  const [simViewportId, setSimViewportId] = useState('AUTO');
  const [liveWindowSize, setLiveWindowSize] = useState({
    w: typeof window !== 'undefined' ? window.innerWidth : 1440,
    h: typeof window !== 'undefined' ? window.innerHeight : 900,
    dpr: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    p3Capable: typeof window !== 'undefined' ? window.matchMedia?.('(color-gamut: p3)')?.matches ?? true : true,
    sysDark: typeof window !== 'undefined' ? window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ?? true : true
  });

  // Live FPS Profiler State
  const [fpsStats, setFpsStats] = useState(() => HighFpsPerformanceEngine.analyzeFrameSamples([], 8, 8, false));

  // Inventory Filters & Operation Modal State
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'sku_asc' | 'avail_asc' | 'avail_desc' | 'value_desc'>('sku_asc');
  const [savedViews, setSavedViews] = useState<any[]>([]);
  const [aiInsights, setAiInsights] = useState<any>(null);
  const [pageSize, setPageSize] = useState<number>(25);
  const [pageIndex, setPageIndex] = useState<number>(0);
  const [selectedPartIds, setSelectedPartIds] = useState<string[]>([]);
  const [bulkTagInput, setBulkTagInput] = useState('');
  const [hiddenCols, setHiddenCols] = useState<Record<string, boolean>>({ incoming: true, unitCost: true });
  const [expansionModal, setExpansionModal] = useState<
    null | { kind: 'BULK_INTAKE' | 'SINGLE_ITEM_WIZARD' | 'RICH_DETAIL' | 'UNIFIED_MOVEMENT'; partId?: string; movementType?: string }
  >(null);
  const [activeModal, setActiveModal] = useState<
    null | { kind: 'STOCK_RECEIPT' | 'STOCK_ISSUE' | 'STOCK_TRANSFER' | 'PRODUCT_CREATE' | 'ZPL_LABEL' | 'CMD_PALETTE' }
  >(null);
  const [opQtyText, setOpQtyText] = useState('5');
  const [opLocationId, setOpLocationId] = useState('loc_main_wh');
  const [opDestLocationId, setOpDestLocationId] = useState('loc_a1');
  const [opReason, setOpReason] = useState('Depo operasyonel hareket');
  const [newSku, setNewSku] = useState('');
  const [newName, setNewName] = useState('');
  const [newOpeningQty, setNewOpeningQty] = useState('12');
  const [newCostMajor, setNewCostMajor] = useState('450,00');
  const [paletteQuery, setPaletteQuery] = useState('');
  const [zplPreview, setZplPreview] = useState<string>('');
  const [shakeError, setShakeError] = useState<string | null>(null);
  const [approvalToast, setApprovalToast] = useState<string | null>(null);

  // AI & Graph & Ledger States
  const [aiInput, setAiInput] = useState('');
  const [aiHistory, setAiHistory] = useState<any[]>([
    {
      role: 'assistant',
      text: 'Merhaba! Ben Zaiko Intelligence. Stok durumu, kritik ürünler, tedarikçi teklif karşılaştırması, mimari sağlık veya R4 onaylı stok hareketi taslağı için Türkçe sorabilirsiniz.',
      governance: { labelTr: 'R0 • Yetkili Sistem Hazır' },
      evidenceUris: ['zaiko://system/dual_database_health']
    }
  ]);
  const [graphData, setGraphData] = useState<any>(null);
  const [graphFocusNode, setGraphFocusNode] = useState('PRODUCT:part_hid_040');
  const [ledgerReport, setLedgerReport] = useState<any>(null);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);

  // Subscribe to real-time sync coordinator
  useEffect(() => {
    const unsub = coordinator.subscribe(() => setTick((t) => t + 1));
    void coordinator.initialize();
    return () => unsub();
  }, [coordinator]);

  // Measure live viewport resize & Ctrl+K keyboard shortcut
  useEffect(() => {
    const onResize = () => {
      setLiveWindowSize({
        w: window.innerWidth,
        h: window.innerHeight,
        dpr: window.devicePixelRatio || 1,
        p3Capable: window.matchMedia?.('(color-gamut: p3)')?.matches ?? true,
        sysDark: window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ?? true
      });
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k') {
        ev.preventDefault();
        setActiveModal((m) => (m?.kind === 'CMD_PALETTE' ? null : { kind: 'CMD_PALETTE' }));
      } else if (ev.key === 'Escape') {
        setActiveModal(null);
        setMobileInspectorOpen(false);
      }
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Short non-spinning burst FPS measurement on route/studio changes
  useEffect(() => {
    let raf = 0;
    const deltas: number[] = [];
    let last = performance.now();
    let count = 0;
    const sample = (now: number) => {
      const dt = now - last;
      last = now;
      if (count > 0) deltas.push(dt);
      count++;
      if (count < 28) {
        raf = requestAnimationFrame(sample);
      } else {
        const mem = (navigator as any).deviceMemory || 8;
        const cores = navigator.hardwareConcurrency || 8;
        setFpsStats(HighFpsPerformanceEngine.analyzeFrameSamples(deltas, mem, cores, false));
      }
    };
    raf = requestAnimationFrame(sample);
    return () => cancelAnimationFrame(raf);
  }, [activeRoute]);

  // Apply Color Gamut, OLED True-Black & Font Tree tokens to document root
  const resolvedColor = useMemo(
    () =>
      ColorGamutAndThemeEngine.resolve({
        themeMode,
        gamutMode,
        systemPrefersDark: liveWindowSize.sysDark,
        hardwareSupportsP3: liveWindowSize.p3Capable,
        highContrast,
        oledPixelShiftGuard: oledGuard
      }),
    [themeMode, gamutMode, liveWindowSize.sysDark, liveWindowSize.p3Capable, highContrast, oledGuard]
  );

  const resolvedTypography = useMemo(
    () => TypographyTreeEngine.resolve({ fontTreeId, monoTreeId, fontScale }),
    [fontTreeId, monoTreeId, fontScale]
  );

  const effectiveGlassConfig = useMemo<LiquidGlassThemeConfig>(
    () => ({
      ...glassConfig,
      highContrast,
      oledTrueBlack: glassConfig.oledTrueBlack || themeMode === 'oled',
      scheme:
        themeMode === 'light'
          ? 'light'
          : themeMode === 'oled'
            ? 'dark'
            : themeMode === 'system'
              ? liveWindowSize.sysDark
                ? 'dark'
                : 'light'
              : glassConfig.scheme
    }),
    [glassConfig, highContrast, themeMode, liveWindowSize.sysDark]
  );

  const resolvedLiquidGlass = useMemo(
    () => resolveLiquidGlassTheme(effectiveGlassConfig),
    [effectiveGlassConfig]
  );

  useEffect(() => {
    const root = document.documentElement;
    Object.entries(resolvedColor.domDataset).forEach(([k, v]) => root.setAttribute(k, v));
    root.setAttribute('data-theme', effectiveGlassConfig.scheme);
    root.classList.toggle('dark', effectiveGlassConfig.scheme === 'dark');
    root.classList.toggle('light', effectiveGlassConfig.scheme === 'light');
    root.setAttribute('data-reduced-motion', String(reducedMotion || effectiveGlassConfig.motion === 'still'));
    root.setAttribute('data-oled-guard', String(resolvedColor.oledPixelShiftGuard));
    if (effectiveGlassConfig.reduceTransparency) {
      root.setAttribute('data-glass-reduce-transparency', 'true');
    } else {
      root.removeAttribute('data-glass-reduce-transparency');
    }

    Object.entries(resolvedLiquidGlass.cssVariables).forEach(([k, v]) => root.style.setProperty(k, v));
    Object.entries(resolvedTypography.cssVariables).forEach(([k, v]) => root.style.setProperty(k, v));

    resolvedTypography.fontStylesheetUrls.forEach((url) => {
      const id = `zk-font-${btoa(url).slice(0, 16)}`;
      if (!document.getElementById(id)) {
        const link = document.createElement('link');
        link.id = id;
        link.rel = 'stylesheet';
        link.href = url;
        document.head.appendChild(link);
      }
    });
  }, [resolvedColor, resolvedLiquidGlass, effectiveGlassConfig, resolvedTypography, reducedMotion]);

  // Adaptive Viewport Computation (Live or Preview Simulator)
  const simPreset = SIMULATED_VIEWPORTS.find((s) => s.id === simViewportId) || SIMULATED_VIEWPORTS[0];
  const viewportProfile = useMemo(
    () =>
      AdaptiveViewportEngine.evaluate({
        widthPx: simPreset.width ?? liveWindowSize.w,
        heightPx: simPreset.height ?? liveWindowSize.h,
        dpr: liveWindowSize.dpr,
        pointerType: simPreset.width ? simPreset.pointer : liveWindowSize.w < 768 ? 'coarse' : 'fine',
        platform: simPreset.width ? simPreset.platform : platformKind,
        densityPreference: density
      }),
    [simPreset, liveWindowSize, platformKind, density]
  );

  // Load Dual-Graph when entering graph route or changing focus node
  useEffect(() => {
    if (activeRoute === 'graph') {
      coordinator.queryGraph(graphFocusNode).then(setGraphData).catch(() => {});
    }
  }, [activeRoute, graphFocusNode, coordinator, coordinator.snapshot?.cursor]);

  const snap = coordinator.snapshot;
  const products: any[] = snap?.products || [];
  const kpis = snap?.kpis || {
    totalActiveProducts: 0,
    totalPhysicalMilli: 0,
    totalAvailableMilli: 0,
    totalIncomingMilli: 0,
    healthyCount: 0,
    lowStockCount: 0,
    criticalStockCount: 0,
    outOfStockCount: 0,
    excessStockCount: 0,
    totalValuationMinor: 0
  };

  useEffect(() => {
    if (activeRoute === 'inventory') {
      fetch(`${coordinator.getApiBaseUrl()}/v1/inventory/saved-views`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.views) setSavedViews(d.views);
        })
        .catch(() => {});
      fetch(`${coordinator.getApiBaseUrl()}/v1/inventory/ai-insights`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d) setAiInsights(d);
        })
        .catch(() => {});
    }
  }, [activeRoute, coordinator, coordinator.snapshot?.cursor]);

  const nlSearchTranslation = useMemo(
    () => (searchQuery.trim() ? translateNaturalLanguageStockQuery(searchQuery) : null),
    [searchQuery]
  );

  const filteredProducts = useMemo(() => {
    const q = TurkishNluAndGovernance.normalizeTurkish(searchQuery);
    const effectiveStatus = statusFilter || nlSearchTranslation?.filters?.statusFilter || null;
    const nlCatCode = nlSearchTranslation?.filters?.categoryCode || null;
    const catCodeById = new Map<string, string>((snap?.categories || []).map((c: any) => [c.id, String(c.code || '').toUpperCase()]));

    const list = products.filter((p) => {
      if (effectiveStatus) {
        if (effectiveStatus === 'OUT_OF_STOCK') {
          if (p.status !== 'OUT_OF_STOCK' && p.status !== 'INCOMING') return false;
        } else if (p.status !== effectiveStatus) {
          return false;
        }
      }
      if (categoryFilter !== 'ALL' && p.categoryId !== categoryFilter) return false;
      if (nlCatCode && catCodeById.get(p.categoryId) !== nlCatCode) return false;
      if (q && !nlSearchTranslation?.filters?.statusFilter && !nlCatCode) {
        const hay = TurkishNluAndGovernance.normalizeTurkish(
          `${p.name} ${p.sku} ${p.primaryBarcode || ''} ${p.categoryName} ${p.preferredSupplierName || ''}`
        );
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'avail_asc') return (a.availableMilli || 0) - (b.availableMilli || 0);
      if (sortBy === 'avail_desc') return (b.availableMilli || 0) - (a.availableMilli || 0);
      if (sortBy === 'value_desc') return (b.totalValueMinor || 0) - (a.totalValueMinor || 0);
      return String(a.sku || '').localeCompare(String(b.sku || ''));
    });
  }, [products, searchQuery, statusFilter, categoryFilter, nlSearchTranslation, snap?.categories, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / pageSize));
  const safePageIndex = Math.min(pageIndex, totalPages - 1);
  const pagedProducts = useMemo(
    () => filteredProducts.slice(safePageIndex * pageSize, (safePageIndex + 1) * pageSize),
    [filteredProducts, safePageIndex, pageSize]
  );

  const exportCsvHref = useMemo(() => {
    const params = new URLSearchParams();
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (statusFilter) params.set('statusFilter', statusFilter);
    const qs = params.toString();
    return `${coordinator.getApiBaseUrl()}/v1/stock-items/export.csv${qs ? `?${qs}` : ''}`;
  }, [coordinator, searchQuery, statusFilter]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.partId === selectedPartId) || filteredProducts[0] || products[0] || null,
    [products, filteredProducts, selectedPartId]
  );

  const triggerToast = (msg: string) => {
    setApprovalToast(msg);
    setTimeout(() => setApprovalToast((cur) => (cur === msg ? null : cur)), 3800);
  };

  const handleStockModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeModal) return;

    if (activeModal.kind === 'PRODUCT_CREATE') {
      const openMilli = FixedQuantity.fromDecimalString(newOpeningQty) ?? 0;
      const costMinor = MinorMoney.parseTurkishMajorToMinor(newCostMajor) ?? 0;
      if (!newSku.trim() || !newName.trim()) {
        setShakeError('SKU kodu ve ürün adı zorunludur.');
        return;
      }
      const res = await coordinator.submitBusinessCommand({
        commandType: 'PRODUCT_CREATE',
        aggregateType: 'product',
        aggregateId: `part_${newSku.trim().toLowerCase()}`,
        summaryTr: `${newName} (${newSku.toUpperCase()}) yeni ürün kaydı`,
        payload: {
          sku: newSku.trim().toUpperCase(),
          name: newName.trim(),
          openingQuantityMilli: openMilli,
          openingLocationId: opLocationId,
          referenceCostMinor: costMinor,
          categoryId: 'cat_mech',
          unitId: 'uom_piece'
        }
      });
      if (res.outcome === 'ACCEPTED' || res.outcome === 'QUEUED_OFFLINE') {
        setActiveModal(null);
        setNewSku('');
        setNewName('');
        triggerToast(res.messageTr);
      } else {
        setShakeError(res.messageTr);
      }
      return;
    }

    if (!selectedProduct) return;
    const qtyMilli = FixedQuantity.fromDecimalString(opQtyText);
    if (!qtyMilli || qtyMilli <= 0) {
      setShakeError('Lütfen geçerli bir miktar girin (Örn: 5 veya 12,5).');
      return;
    }

    const res = await coordinator.submitBusinessCommand({
      commandType: activeModal.kind,
      aggregateType: 'product',
      aggregateId: selectedProduct.partId,
      baseServerVersion: selectedProduct.aggregateVersion,
      summaryTr: `${selectedProduct.sku} • ${activeModal.kind} (${FixedQuantity.formatWithUnit(qtyMilli, selectedProduct.unitSymbol)})`,
      payload: {
        partId: selectedProduct.partId,
        locationId: opLocationId,
        sourceLocationId: opLocationId,
        destinationLocationId: opDestLocationId,
        quantityMilli: qtyMilli,
        reason: opReason
      }
    });

    if (res.outcome === 'ACCEPTED' || res.outcome === 'QUEUED_OFFLINE') {
      setActiveModal(null);
      setShakeError(null);
      triggerToast(res.messageTr);
    } else {
      setShakeError(res.messageTr);
    }
  };

  const handleOpenThermalLabel = () => {
    if (!selectedProduct) return;
    const spec = {
      sku: selectedProduct.sku,
      productName: selectedProduct.name,
      locationCode: selectedProduct.locationBreakdown?.[0]?.locationCode || 'DEPO-ANA',
      barcode: selectedProduct.primaryBarcode || '8690001000401',
      quantityLabel: FixedQuantity.formatWithUnit(selectedProduct.availableMilli, selectedProduct.unitSymbol)
    };
    const zpl =
      windowsBridge?.onRenderThermalZpl?.(spec) ||
      `^XA\n^PW800\n^LL480\n^FO36,32^A0N,36,36^FDZAIKO PRECISION LOGISTICS^FS\n^FO36,82^A0N,30,30^FD${spec.productName}^FS\n^FO36,130^A0N,26,26^FDSKU: ${spec.sku} | RAF: ${spec.locationCode}^FS\n^FO36,184^BCN,88,Y,N,N^FD${spec.barcode}^FS\n^FO560,160^BQN,2,6^FDQA,zaiko://product/${spec.sku}^FS\n^XZ`;
    setZplPreview(zpl);
    setActiveModal({ kind: 'ZPL_LABEL' });
  };

  const handleSimulateBarcodeScan = (code: string) => {
    const found = products.find((p) => p.primaryBarcode === code || p.sku === code);
    if (found) {
      setSelectedPartId(found.partId);
      setActiveRoute('inventory');
      if (viewportProfile.paneCount === 1) setMobileInspectorOpen(true);
      const scanMeta = windowsBridge?.onSimulateHidScan?.(code);
      triggerToast(
        scanMeta?.duplicateSuppressed
          ? `Çift okuma engellendi (${code})`
          : `Barkod okundu (${scanMeta?.symbology || 'EAN_13'}): ${found.name} (${found.sku})`
      );
    }
  };

  const handleSendAiPrompt = async (promptText?: string) => {
    const q = (promptText ?? aiInput).trim();
    if (!q) return;
    setAiInput('');
    setAiHistory((prev) => [...prev, { role: 'user', text: q }]);
    try {
      const resp = await coordinator.askAi(q, {
        screenId: activeRoute,
        selectedEntityId: selectedProduct?.partId
      });
      setAiHistory((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: resp.answerTr,
          governance: resp.governance,
          evidenceUris: resp.evidenceUris || [],
          draftProposal: resp.draftProposal || null
        }
      ]);
    } catch {
      setAiHistory((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: 'Çevrimdışı deterministik özet: Ana veritabanı önbelleğinde ' + products.length + ' ürün bulunuyor.',
          governance: { labelTr: 'R0 • Yerel Önbellek Yanıtı' },
          evidenceUris: []
        }
      ]);
    }
  };

  const criticalAlertCount = (kpis.criticalStockCount || 0) + (kpis.outOfStockCount || 0);
  const pendingOutboxCount = coordinator.outbox.filter((o) => o.state === 'QUEUED' || o.state === 'RETRY_WAIT').length;

  const isCompactPhone = viewportProfile.navigationMode === 'BOTTOM_BAR';
  const isRail =
    viewportProfile.navigationMode === 'COLLAPSIBLE_RAIL' || viewportProfile.navigationMode === 'PERSISTENT_RAIL';
  const showStickyInspector = viewportProfile.paneCount >= 2 && (activeRoute === 'inventory' || viewportProfile.paneCount === 3);

  const renderProductInspectorContent = () => {
    if (!selectedProduct) {
      return <p style={{ color: 'var(--zk-text-muted)' }}>Denetlemek için bir stok kalemi seçin.</p>;
    }
    return (
      <>
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
          <div>
            <span className="zk-mono" style={{ color: 'var(--zk-text-secondary)' }}>
              {selectedProduct.sku} • v{selectedProduct.aggregateVersion}
            </span>
            <h2 style={{ fontSize: '1.08rem', marginTop: 2 }}>{selectedProduct.name}</h2>
          </div>
          <span className={`zk-badge ${String(selectedProduct.status).toLowerCase()}`}>
            {StockStatusLabelsTr[selectedProduct.status as keyof typeof StockStatusLabelsTr] || selectedProduct.status}
          </span>
        </div>

        <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--zk-text-secondary)' }}>
          {selectedProduct.description || 'Endüstriyel stok kalemi'} • <strong>{selectedProduct.categoryName}</strong>
        </p>

        <div className="zk-card" style={{ padding: 12, background: 'var(--zk-bg-elevated)' }}>
          <ZaikoStockThresholdBulletGauge
            available={Math.round(selectedProduct.availableMilli / 1000)}
            reserved={Math.round(selectedProduct.reservedMilli / 1000)}
            reorderPoint={Math.round(selectedProduct.reorderPointMilli / 1000)}
            targetStock={Math.round(selectedProduct.targetStockMilli / 1000)}
            unitSymbol={selectedProduct.unitSymbol}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button
            id="btn-inspector-stock-in"
            type="button"
            className="zk-btn primary sm"
            onClick={() => {
              setShakeError(null);
              setActiveModal({ kind: 'STOCK_RECEIPT' });
            }}
          >
            <ZaikoSvgIcons.ArrowDownIn size={15} /> Stok Girişi
          </button>
          <button
            id="btn-inspector-stock-out"
            type="button"
            className="zk-btn sm"
            onClick={() => {
              setShakeError(null);
              setActiveModal({ kind: 'STOCK_ISSUE' });
            }}
          >
            <ZaikoSvgIcons.ArrowUpOut size={15} /> Stok Çıkışı
          </button>
          <button
            id="btn-inspector-transfer"
            type="button"
            className="zk-btn ghost sm"
            onClick={() => {
              setShakeError(null);
              setActiveModal({ kind: 'STOCK_TRANSFER' });
            }}
          >
            <ZaikoSvgIcons.Transfer size={15} /> Raf Transferi
          </button>
          <button id="btn-inspector-label" type="button" className="zk-btn ghost sm" onClick={handleOpenThermalLabel}>
            <ZaikoSvgIcons.Printer size={15} /> Barkod/QR Etiket
          </button>
        </div>

        <div className="zk-card" style={{ padding: 12 }}>
          <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--zk-text-secondary)', marginBottom: 6 }}>
            DETERMİNİSTİK YENİLEME ANALİZİ
          </div>
          <div style={{ fontSize: '0.82rem', lineHeight: 1.45 }}>{selectedProduct.insight?.explanationTr}</div>
          {selectedProduct.insight?.suggestedOrderQtyMilli > 0 && (
            <div style={{ marginTop: 8, fontSize: '0.8rem', color: 'var(--zk-warning)' }}>
              Önerilen Sipariş: <strong className="zk-num">{FixedQuantity.formatWithUnit(selectedProduct.insight.suggestedOrderQtyMilli, selectedProduct.unitSymbol)}</strong>
            </div>
          )}
        </div>

        <div>
          <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--zk-text-secondary)', marginBottom: 6 }}>
            LOKASYON BAZLI BAKİYE
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {(selectedProduct.locationBreakdown || []).map((loc: any) => (
              <div
                key={loc.locationId}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '7px 10px',
                  borderRadius: 8,
                  background: 'var(--zk-bg-elevated)',
                  border: '1px solid var(--zk-border)',
                  fontSize: '0.81rem'
                }}
              >
                <span>
                  <strong className="zk-mono">{loc.locationCode}</strong> • {loc.locationName}
                </span>
                <strong className="zk-num">
                  {FixedQuantity.formatWithUnit(loc.availableMilli, selectedProduct.unitSymbol)}
                </strong>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--zk-text-secondary)', marginBottom: 6 }}>
            DEĞİŞTİRİLEMEZ SON HAREKETLER
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {(selectedProduct.recentMovements || []).slice(0, 5).map((m: any) => (
              <div
                key={m.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  padding: '6px 10px',
                  borderRadius: 7,
                  border: '1px solid var(--zk-border)',
                  fontSize: '0.78rem'
                }}
              >
                <div>
                  <span style={{ fontWeight: 600 }}>
                    {m.movementType === 'STOCK_RECEIVED'
                      ? 'Mal Kabul'
                      : m.movementType === 'STOCK_ISSUED'
                        ? 'Stok Çıkışı'
                        : 'Transfer'}
                  </span>
                  <div style={{ color: 'var(--zk-text-muted)', fontSize: '0.72rem' }}>
                    {m.reason} • {m.sourcePlatform}
                  </div>
                </div>
                <strong
                  className="zk-num"
                  style={{
                    color: m.movementType === 'STOCK_ISSUED' ? 'var(--zk-critical)' : 'var(--zk-success)'
                  }}
                >
                  {m.movementType === 'STOCK_ISSUED' ? '−' : '+'}
                  {FixedQuantity.formatWithUnit(m.quantityMilli, selectedProduct.unitSymbol)}
                </strong>
              </div>
            ))}
          </div>
        </div>
      </>
    );
  };

  const toggleLightDark = () => {
    const next = effectiveGlassConfig.scheme === 'dark' ? 'light' : 'dark';
    setThemeMode(next);
    setGlassConfig((prev) => ({ ...prev, scheme: next, oledTrueBlack: false }));
  };

  const healthyPct = products.length > 0 ? Math.round((kpis.healthyCount / products.length) * 100) : 100;
  const syncPct = coordinator.connectionState === 'LIVE_SSE' ? 100 : pendingOutboxCount > 0 ? 74 : 88;
  const stockReadinessPct =
    products.length > 0 ? Math.max(12, Math.round(((products.length - criticalAlertCount) / products.length) * 100)) : 100;

  return (
    <NovaWallpaperProvider>
    <NovaVisualProvider activeRouteId={activeRoute}>
      <LiquidGLProvider tint={resolvedLiquidGlass.liquidGLTint}>
      <GlassEffectsRuntime
        enabled={!reducedMotion && !effectiveGlassConfig.reduceTransparency}
        opticalMode={effectiveGlassConfig.opticalMode}
      />
      {/* Fundamental Architecture Rule (Section 1.1): Wallpaper Engine at Z = 0 directly behind Liquid Glass — NO intermediate visual layer */}
      <WallpaperBackdropCanvas />

      <div
        className="zk-app-outer"
        style={
          {
            '--zk-gutter': `${viewportProfile.gutterPx}px`,
            '--zk-inspector-w': `${viewportProfile.inspectorWidthPx}px`,
            '--zk-kpi-cols': String(viewportProfile.kpiColumns),
            '--zk-touch-min': `${viewportProfile.minTouchTargetPx}px`
          } as React.CSSProperties
        }
      >
        {/* Windows 11 Frameless Liquid Glass Titlebar when running in Windows Client */}
        {platformKind === 'WINDOWS' && (
          <header className="zk-win-titlebar" data-tauri-drag-region="true">
            <div className="zk-win-titlebar-left">
              <ZaikoSvgIcons.BrandMark size={20} />
              <span>Zaiko Liquid Glass Masaüstü • Windows (Native Rust + Çift SQLite WAL)</span>
              <span className="zk-badge neutral" style={{ fontSize: '0.67rem', padding: '1px 7px' }}>
                HID Barkod &amp; ZPL • liquidGL
              </span>
            </div>
            <div className="zk-win-controls">
              <button type="button" className="zk-win-ctrl-btn" aria-label="Küçült" title="Küçült">
                —
              </button>
              <button type="button" className="zk-win-ctrl-btn" aria-label="Ekranı Kapla" title="Ekranı Kapla">
                □
              </button>
              <button type="button" className="zk-win-ctrl-btn close" aria-label="Kapat" title="Kapat">
                ✕
              </button>
            </div>
          </header>
        )}

        {/* Optional Viewport Simulator Strip when testing responsive device breakpoints */}
        {simViewportId !== 'AUTO' && (
          <div
            className="glass-subtle"
            style={{
              padding: '6px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '0.78rem',
              zIndex: 18
            }}
          >
            <span>
              Canlı Ekran Boyutlandırma Önizlemesi: <strong>{viewportProfile.labelTr}</strong> ({viewportProfile.widthPx}×{viewportProfile.heightPx}px •{' '}
              {viewportProfile.paneCount} Bölme • Dokunma Hedefi ≥{viewportProfile.minTouchTargetPx}px)
            </span>
            <button type="button" className="zk-btn sm" onClick={() => setSimViewportId('AUTO')}>
              Gerçek Ekrana Dön
            </button>
          </div>
        )}

        <div className={`zk-sim-stage ${simViewportId !== 'AUTO' ? 'constrained' : ''}`}>
          <div
            className="zk-shell-frame"
            style={{
              maxWidth: simPreset.width ? `${simPreset.width}px` : '100%',
              maxHeight: simPreset.height ? `${simPreset.height}px` : '100%'
            }}
          >
            <div className="zk-shell-body">
              {/* Detached Floating Liquid Glass Sidebar / Rail */}
              {!isCompactPhone && (
                <nav
                  className={`zk-sidebar glass-liquid glass-illuminate ${isRail ? 'rail' : ''}`}
                  data-liquid-surface=""
                  aria-label="Zaiko Ana Navigasyon"
                >
                  <div className="zk-brand-header">
                    <ZaikoSvgIcons.BrandMark size={32} />
                    {!isRail && (
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                          <span style={{ fontWeight: 800, fontSize: '1.04rem', letterSpacing: '-0.025em' }}>ZAIKO</span>
                          <span className="zk-brand-jp-pill">在庫</span>
                        </div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--glass-label-secondary)' }}>
                          {platformKind === 'WINDOWS' ? 'Windows Liquid OS' : 'Liquid Glass PWA'}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="zk-nav-list">
                    {NAV_ITEMS.map((item) => {
                      const Icon = item.icon;
                      const active = activeRoute === item.id;
                      const badge =
                        item.id === 'inventory' && criticalAlertCount > 0
                          ? criticalAlertCount
                          : item.id === 'sync' && pendingOutboxCount > 0
                            ? pendingOutboxCount
                            : 0;
                      return (
                        <button
                          id={`nav-btn-${item.id}`}
                          key={item.id}
                          type="button"
                          className={`zk-nav-item glass-illuminate ${active ? 'active' : ''}`}
                          onClick={() => setActiveRoute(item.id)}
                        >
                          <span className="zk-nav-icon-pill">
                            <Icon size={17} />
                          </span>
                          <span>{isRail ? item.shortTr : item.labelTr}</span>
                          {badge > 0 && <span className="zk-nav-badge">{badge}</span>}
                        </button>
                      );
                    })}
                  </div>

                  {!isRail && (
                    <div
                      style={{
                        padding: '12px 13px',
                        borderTop: '1px solid color-mix(in oklch, var(--glass-label) 10%, transparent)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                        fontSize: '0.73rem',
                        color: 'var(--glass-label-secondary)'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <span className="zk-live-dot" />
                          Eşitleme
                        </span>
                        <strong style={{ color: coordinator.connectionState === 'LIVE_SSE' ? 'var(--zk-success)' : 'var(--zk-warning)' }}>
                          {coordinator.connectionState === 'LIVE_SSE' ? 'Canlı SSE' : coordinator.connectionState}
                        </strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>Optik / FPS:</span>
                        <span className="zk-mono">
                          {effectiveGlassConfig.material.toUpperCase()} • {fpsStats.targetRefreshHz}Hz
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: 5, alignItems: 'center', justifyContent: 'space-between' }}>
                        {ZAIKO_GLASS_PALETTES.slice(0, 6).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            title={`Palet: ${p.titleTr}`}
                            aria-label={`Palet ${p.titleTr}`}
                            onClick={() => setGlassConfig((prev) => ({ ...prev, palette: p.id, customHue: null }))}
                            style={{
                              width: 20,
                              height: 20,
                              borderRadius: 999,
                              background: p.swatchPrimary,
                              border:
                                effectiveGlassConfig.palette === p.id
                                  ? '2px solid var(--glass-label)'
                                  : '1px solid rgba(255,255,255,0.35)',
                              cursor: 'pointer',
                              transition: 'transform 180ms ease'
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </nav>
              )}

              {/* Center Primary Workspace + Optional Sticky 3rd-Pane Inspector */}
              <div className="zk-workspace-col">
                <header className="zk-topbar glass-liquid glass-illuminate" data-liquid-surface="">
                  <div className="zk-topbar-title">
                    <h1>{NAV_ITEMS.find((n) => n.id === activeRoute)?.labelTr || 'Zaiko'}</h1>
                    <div className="zk-topbar-subtitle">
                      <span>{viewportProfile.labelTr}</span>
                      <span>•</span>
                      <span>
                        Glasscn {ZAIKO_GLASS_MATERIALS.find((m) => m.id === effectiveGlassConfig.material)?.titleTr}
                      </span>
                      <span>•</span>
                      <span>{resolvedColor.activeGamut === 'display-p3' ? 'DCI-P3' : 'sRGB'}</span>
                    </div>
                  </div>

                  <div className="zk-topbar-actions">
                    <button
                      id="btn-open-command-palette"
                      type="button"
                      className="zk-btn sm ghost"
                      onClick={() => setActiveModal({ kind: 'CMD_PALETTE' })}
                      title="Hızlı Komut Paleti (Ctrl+K)"
                    >
                      <ZaikoSvgIcons.Search size={15} /> Komut <span className="zk-mono">Ctrl+K</span>
                    </button>

                    <GlassIconButton
                      id="btn-quick-scheme-toggle"
                      onClick={toggleLightDark}
                      title={effectiveGlassConfig.scheme === 'dark' ? 'Açık Cam Teması' : 'Koyu Cam Teması'}
                      aria-label="Açık / Koyu Liquid Glass Değiştir"
                    >
                      {effectiveGlassConfig.scheme === 'dark' ? <ZaikoSvgIcons.Sun size={17} /> : <ZaikoSvgIcons.Moon size={17} />}
                    </GlassIconButton>

                    <GlassIconButton
                      id="btn-quick-glass-studio"
                      active={activeRoute === 'studio'}
                      onClick={() => setActiveRoute('studio')}
                      title="Liquid Glass & liquidGL Stüdyo"
                      aria-label="Liquid Glass Stüdyo"
                    >
                      <ZaikoSvgIcons.DisplayStudio size={17} />
                    </GlassIconButton>

                    {platformKind === 'WINDOWS' && (
                      <button
                        id="btn-simulate-hid-scan"
                        type="button"
                        className="zk-btn sm"
                        onClick={() => handleSimulateBarcodeScan('8690001000104')}
                        title="USB HID Lazer Barkod Okuyucu Simülasyonu"
                      >
                        <ZaikoSvgIcons.Barcode size={15} /> HID Okut
                      </button>
                    )}

                    <button
                      id="btn-quick-new-product"
                      type="button"
                      className="zk-btn sm primary glass-prominent"
                      onClick={() => {
                        setShakeError(null);
                        setActiveModal({ kind: 'PRODUCT_CREATE' });
                      }}
                    >
                      <ZaikoSvgIcons.Plus size={15} /> Ürün Ekle
                    </button>
                  </div>
                </header>

                {coordinator.lastDeltaBannerTr && (
                  <div
                    role="status"
                    className="glass-subtle"
                    style={{
                      padding: '7px 16px',
                      borderRadius: 14,
                      color: 'var(--zk-info-fg)',
                      fontSize: '0.79rem',
                      fontWeight: 600,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}
                  >
                    <span>{coordinator.lastDeltaBannerTr}</span>
                    <span className="zk-mono">Cursor: {snap?.cursor || 'cur_0'}</span>
                  </div>
                )}

                <div className="zk-main-split">
                  <main className="zk-scroll-canvas zk-route-stage" key={activeRoute}>
                    {/* ===================== 1. LIQUID GLASS DASHBOARD COCKPIT ===================== */}
                    {activeRoute === 'dashboard' && (
                      <>
                        {/* Signature Liquid Glass Spatial Hero with Glasscn Activity Rings */}
                        <LiquidGlassSurface variant="liquid" tilt className="zk-hero-glass zk-stagger-item">
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                              <span className="zk-brand-jp-pill" style={{ fontSize: '0.73rem', padding: '3px 10px' }}>
                                在庫 • LIQUID GLASS OS
                              </span>
                              <span className="zk-badge healthy">Glasscn + liquidGL v3 Aktif</span>
                              <span className="zk-badge info">{fpsStats.targetRefreshHz}Hz Optik Motor</span>
                            </div>
                            <h2 style={{ fontSize: '1.46rem', fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.18 }}>
                              Anlık Çoklu İstemci Envanter &amp; Operasyon Komuta Merkezi
                            </h2>
                            <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--glass-label-secondary)', maxWidth: 560 }}>
                              Snell yasası mercek kırılımı, gerçek zamanlı WebGPU/WebGL sıvı cam yüzeyi ve salt-eklemeli stok defteri tek çatı altında.
                            </p>
                            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                              <button
                                type="button"
                                className="zk-btn sm primary glass-prominent"
                                onClick={() => setExpansionModal({ kind: 'SINGLE_ITEM_WIZARD' })}
                              >
                                <ZaikoSvgIcons.Plus size={15} /> 9 Adımda Stok Kartı
                              </button>
                              <button
                                type="button"
                                className="zk-btn sm"
                                onClick={() => setExpansionModal({ kind: 'BULK_INTAKE' })}
                              >
                                Toplu Excel / CSV Aktarım
                              </button>
                              <button
                                type="button"
                                className="zk-btn sm"
                                onClick={() => setExpansionModal({ kind: 'UNIFIED_MOVEMENT', partId: selectedProduct?.partId, movementType: 'STOCK_RECEIPT' })}
                              >
                                Birleşik Hareket &amp; OCR
                              </button>
                              <button
                                type="button"
                                className="zk-btn sm ghost"
                                onClick={() => setActiveRoute('studio')}
                              >
                                <ZaikoSvgIcons.DisplayStudio size={15} /> Liquid Glass Stüdyo
                              </button>
                            </div>
                          </div>

                          <div style={{ display: 'flex', justifyContent: 'center' }}>
                            <GlassActivityRings
                              size={150}
                              centerLabel={`%${stockReadinessPct}`}
                              centerSub="Hazırlık"
                              rings={[
                                { label: 'Stok Sağlığı', valuePct: healthyPct, color: 'var(--primary)' },
                                { label: 'Canlı Eşitleme', valuePct: syncPct, color: 'var(--zk-success)' },
                                { label: 'İkmal Güvenliği', valuePct: stockReadinessPct, color: 'var(--zk-info)' }
                              ]}
                            />
                          </div>
                        </LiquidGlassSurface>

                        <section className="zk-kpi-grid" aria-label="Temel Envanter Göstergeleri">
                          <button
                            type="button"
                            data-liquid-surface=""
                            className="zk-kpi-card glass-illuminate zk-stagger-item"
                            style={{ animationDelay: '0ms' }}
                            onClick={() => {
                              setStatusFilter(null);
                              setActiveRoute('inventory');
                            }}
                          >
                            <div className="zk-kpi-label">
                              <span>Kullanılabilir Stok</span>
                              <span className="zk-badge healthy">Canlı</span>
                            </div>
                            <div className="zk-kpi-value">
                              <ZaikoAnimatedNumber
                                value={Math.round(kpis.totalAvailableMilli / 1000)}
                                reducedMotion={reducedMotion}
                              />
                            </div>
                            <div className="zk-kpi-sub">{kpis.totalActiveProducts} aktif stok kalemi</div>
                          </button>

                          <button
                            type="button"
                            data-liquid-surface=""
                            className="zk-kpi-card glass-illuminate zk-stagger-item"
                            style={{ animationDelay: '36ms' }}
                            onClick={() => {
                              setStatusFilter('CRITICAL');
                              setActiveRoute('inventory');
                            }}
                          >
                            <div className="zk-kpi-label">
                              <span>Kritik &amp; Tükenen</span>
                              <span className={`zk-badge ${criticalAlertCount > 0 ? 'critical' : 'healthy'}`}>
                                {criticalAlertCount > 0 ? 'Öncelikli' : 'Normal'}
                              </span>
                            </div>
                            <div className="zk-kpi-value">
                              <ZaikoAnimatedNumber value={criticalAlertCount} reducedMotion={reducedMotion} />
                            </div>
                            <div className="zk-kpi-sub">
                              {kpis.criticalStockCount} kritik • {kpis.outOfStockCount} tükenen/yolda
                            </div>
                          </button>

                          <button
                            type="button"
                            data-liquid-surface=""
                            className="zk-kpi-card glass-illuminate zk-stagger-item"
                            style={{ animationDelay: '72ms' }}
                            onClick={() => setActiveRoute('analytics')}
                          >
                            <div className="zk-kpi-label">
                              <span>Toplam Stok Değeri</span>
                              <span className="zk-badge neutral">TRY</span>
                            </div>
                            <div className="zk-kpi-value">
                              <ZaikoAnimatedNumber
                                value={kpis.totalValuationMinor}
                                formatter={(v) => MinorMoney.format(Math.round(v), 'TRY')}
                                reducedMotion={reducedMotion}
                              />
                            </div>
                            <div className="zk-kpi-sub">Tam sayı kuruş hassasiyetli değerleme</div>
                          </button>

                          <button
                            type="button"
                            data-liquid-surface=""
                            className="zk-kpi-card glass-illuminate zk-stagger-item"
                            style={{ animationDelay: '108ms' }}
                            onClick={() => setActiveRoute('sync')}
                          >
                            <div className="zk-kpi-label">
                              <span>Çoklu İstemci Ağı</span>
                              <span className={`zk-badge ${coordinator.connectionState === 'LIVE_SSE' ? 'healthy' : 'warning'}`}>
                                {coordinator.connectionState === 'LIVE_SSE' ? 'Anlık' : 'Kuyrukta'}
                              </span>
                            </div>
                            <div className="zk-kpi-value">
                              {(snap?.devices || []).filter((d: any) => d.status === 'ACTIVE').length} Cihaz
                            </div>
                            <div className="zk-kpi-sub">Android • Web PWA • Windows Rust</div>
                          </button>
                        </section>

                      <div className="zk-two-col">
                        <section className="zk-card zk-stagger-item" style={{ animationDelay: '110ms' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                            <div>
                              <h2 style={{ fontSize: '0.98rem' }}>Stok Giriş / Çıkış Hareket Eğilimi</h2>
                              <div style={{ fontSize: '0.76rem', color: 'var(--zk-text-secondary)' }}>
                                LTTB örnekleme ve renk körlüğü güvenli çift seri
                              </div>
                            </div>
                          </div>
                          <ZaikoMultiSeriesTrendChart
                            points={snap?.trendPoints || []}
                            maxPoints={fpsStats.maxChartPoints}
                          />
                        </section>

                        <section className="zk-card zk-stagger-item" style={{ animationDelay: '140ms' }}>
                          <div style={{ marginBottom: 12 }}>
                            <h2 style={{ fontSize: '0.98rem' }}>Stok Sağlık Dağılımı (Tıkla & Filtrele)</h2>
                            <div style={{ fontSize: '0.76rem', color: 'var(--zk-text-secondary)' }}>
                              Kullanılabilir stok (eldeki − rezerve) üzerinden hesaplanır
                            </div>
                          </div>
                          <ZaikoStatusDonutInfographic
                            healthy={kpis.healthyCount}
                            low={kpis.lowStockCount}
                            critical={kpis.criticalStockCount}
                            outOfStock={kpis.outOfStockCount}
                            excess={kpis.excessStockCount}
                            onSelectStatus={(st) => {
                              setStatusFilter(st);
                              setActiveRoute('inventory');
                            }}
                          />
                        </section>
                      </div>

                      <section className="zk-card zk-stagger-item" style={{ animationDelay: '170ms' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                          <h2 style={{ fontSize: '0.98rem' }}>Tüm İstemcilerden Gelen Canlı Stok Hareket Akışı</h2>
                          <button type="button" className="zk-btn sm ghost" onClick={() => setActiveRoute('inventory')}>
                            Tüm Stokları Aç
                          </button>
                        </div>
                        <div className="zk-table-wrap">
                          <table className={`zk-table ${density === 'compact' ? 'compact' : ''}`}>
                            <thead>
                              <tr>
                                <th>Ürün / SKU</th>
                                <th>İşlem Türü</th>
                                <th>Miktar</th>
                                <th>Kaynak İstemci</th>
                                <th>Açıklama</th>
                              </tr>
                            </thead>
                            <tbody>
                              {(snap?.recentMovements || []).slice(0, 6).map((m: any) => (
                                <tr
                                  key={m.id}
                                  onClick={() => {
                                    setSelectedPartId(m.partId);
                                    setActiveRoute('inventory');
                                  }}
                                >
                                  <td>
                                    <strong>{m.partName}</strong>{' '}
                                    <span className="zk-mono" style={{ color: 'var(--zk-text-secondary)' }}>
                                      ({m.partSku})
                                    </span>
                                  </td>
                                  <td>
                                    <span
                                      className={`zk-badge ${
                                        m.movementType === 'STOCK_ISSUED' ? 'critical' : 'healthy'
                                      }`}
                                    >
                                      {m.movementType === 'STOCK_RECEIVED'
                                        ? 'Mal Kabul'
                                        : m.movementType === 'STOCK_ISSUED'
                                          ? 'Stok Çıkışı'
                                          : 'Transfer'}
                                    </span>
                                  </td>
                                  <td data-numeric="true">
                                    <strong>
                                      {m.movementType === 'STOCK_ISSUED' ? '−' : '+'}
                                      {FixedQuantity.formatWithUnit(m.quantityMilli, m.unitSymbol)}
                                    </strong>
                                  </td>
                                  <td>
                                    <span className="zk-badge neutral">{m.sourcePlatform}</span>
                                  </td>
                                  <td style={{ color: 'var(--zk-text-secondary)' }}>{m.reason}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </section>
                    </>
                  )}

                  {/* ===================== 2. INVENTORY WORKSPACE (WORKSTREAMS A–F) ===================== */}
                  {activeRoute === 'inventory' && (
                    <>
                      <section className="zk-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                            <button
                              id="btn-open-single-item-wizard"
                              type="button"
                              className="zk-btn primary sm"
                              onClick={() => setExpansionModal({ kind: 'SINGLE_ITEM_WIZARD' })}
                            >
                              + Yeni Stok Kartı (9 Adım)
                            </button>
                            <button
                              id="btn-open-bulk-intake-wizard"
                              type="button"
                              className="zk-btn sm"
                              onClick={() => setExpansionModal({ kind: 'BULK_INTAKE' })}
                            >
                              Toplu Excel / CSV Aktarım
                            </button>
                            <button
                              id="btn-open-unified-movement-wizard"
                              type="button"
                              className="zk-btn sm"
                              onClick={() => setExpansionModal({ kind: 'UNIFIED_MOVEMENT', partId: selectedProduct?.partId, movementType: 'STOCK_RECEIPT' })}
                            >
                              Birleşik Hareket &amp; Belge OCR
                            </button>
                          </div>

                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                            <select
                              className="zk-select"
                              style={{ width: 'auto', minWidth: 160 }}
                              aria-label="Kayıtlı Görünümler"
                              defaultValue=""
                              onChange={(e) => {
                                const v = savedViews.find((x) => x.id === e.target.value);
                                if (!v) return;
                                setStatusFilter(v.filters?.statusFilter || null);
                                if (v.sort?.[0]?.key === 'availableMilli') setSortBy('avail_asc');
                                else if (v.sort?.[0]?.key === 'totalValueMinor') setSortBy('value_desc');
                                triggerToast(`Görünüm uygulandı: ${v.nameTr}`);
                              }}
                            >
                              <option value="">Kayıtlı Görünümler ({savedViews.length})</option>
                              {savedViews.map((v) => (
                                <option key={v.id} value={v.id}>{v.nameTr}</option>
                              ))}
                            </select>
                            <button
                              type="button"
                              className="zk-btn ghost sm"
                              onClick={async () => {
                                const nameTr = `Görünüm (${statusFilter || 'Tümü'})`;
                                const res = await fetch(`${coordinator.getApiBaseUrl()}/v1/inventory/saved-views`, {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ nameTr, filters: { statusFilter }, sort: [{ key: sortBy, dir: 'asc' }] })
                                });
                                if (res.ok) {
                                  const created = await res.json();
                                  setSavedViews((prev) => [created, ...prev]);
                                  triggerToast(`Görünüm kaydedildi: ${nameTr}`);
                                }
                              }}
                            >
                              Görünümü Kaydet
                            </button>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                          <div style={{ flex: '1 1 240px' }}>
                            <input
                              id="input-inventory-search"
                              className="zk-input"
                              type="search"
                              placeholder="SKU, barkod, ürün ara veya doğal dil yaz (Örn: kritik stoklar, elektrik)..."
                              value={searchQuery}
                              onChange={(e) => setSearchQuery(e.target.value)}
                            />
                          </div>
                          <select
                            id="select-category-filter"
                            className="zk-select"
                            style={{ width: 'auto', minWidth: 165 }}
                            value={categoryFilter}
                            onChange={(e) => setCategoryFilter(e.target.value)}
                            aria-label="Kategori filtresi"
                          >
                            <option value="ALL">Tüm Kategoriler</option>
                            {(snap?.categories || []).map((c: any) => (
                              <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                          </select>
                          <select
                            className="zk-select"
                            style={{ width: 'auto', minWidth: 165 }}
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value as any)}
                            aria-label="Sıralama"
                          >
                            <option value="sku_asc">Sırala: SKU (A–Z)</option>
                            <option value="avail_asc">Sırala: Stok (Artan)</option>
                            <option value="avail_desc">Sırala: Stok (Azalan)</option>
                            <option value="value_desc">Sırala: Toplam Değer</option>
                          </select>
                          <button
                            type="button"
                            className="zk-btn sm ghost"
                            onClick={() => setHiddenCols((prev) => ({ ...prev, incoming: !prev.incoming }))}
                          >
                            {hiddenCols.incoming ? '+ Yoldaki' : '✓ Yoldaki'}
                          </button>
                          <button
                            type="button"
                            className="zk-btn sm ghost"
                            onClick={() => setHiddenCols((prev) => ({ ...prev, unitCost: !prev.unitCost }))}
                          >
                            {hiddenCols.unitCost ? '+ Birim Maliyet' : '✓ Birim Maliyet'}
                          </button>
                          <button
                            type="button"
                            className="zk-btn sm ghost"
                            onClick={() => setDensity((d) => (d === 'comfortable' ? 'compact' : 'comfortable'))}
                          >
                            Yoğunluk: {density === 'compact' ? 'Kompakt' : 'Rahat'}
                          </button>
                          <a
                            id="btn-export-stock-csv"
                            href={exportCsvHref}
                            download="zaiko-stok-listesi.csv"
                            className="zk-btn sm ghost"
                            style={{ textDecoration: 'none' }}
                          >
                            Listeyi Dışa Aktar (.csv)
                          </a>
                        </div>

                        {nlSearchTranslation && (nlSearchTranslation.filters?.statusFilter || nlSearchTranslation.filters?.categoryCode) && (
                          <div style={{ fontSize: '0.76rem', color: 'var(--zk-accent)', display: 'flex', gap: 8, alignItems: 'center' }}>
                            <strong>Akıllı Doğal Dil Filtresi:</strong>
                            <span>{nlSearchTranslation.explanationTr}</span>
                            <span style={{ color: 'var(--zk-text-muted)' }}>({nlSearchTranslation.method})</span>
                          </div>
                        )}

                        {selectedPartIds.length > 0 && (
                          <div className="zk-card" style={{ padding: 8, background: 'var(--zk-bg-elevated)', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                            <strong style={{ fontSize: '0.8rem' }}>{selectedPartIds.length} ürün seçildi</strong>
                            <input
                              className="zk-input"
                              style={{ width: 200 }}
                              placeholder="Toplu etiket ekle (Örn: A-Sınıfı)"
                              value={bulkTagInput}
                              onChange={(e) => setBulkTagInput(e.target.value)}
                            />
                            <button
                              type="button"
                              className="zk-btn primary sm"
                              disabled={!bulkTagInput.trim()}
                              onClick={async () => {
                                const res = await fetch(`${coordinator.getApiBaseUrl()}/v1/products/bulk-metadata`, {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({ partIds: selectedPartIds, addTag: bulkTagInput.trim() })
                                });
                                if (res.ok) {
                                  triggerToast(`${selectedPartIds.length} ürüne "${bulkTagInput.trim()}" etiketi eklendi (stok bakiyeleri değiştirilmedi).`);
                                  setBulkTagInput('');
                                  setSelectedPartIds([]);
                                }
                              }}
                            >
                              Güvenli Toplu Metadata Uygula
                            </button>
                            <button type="button" className="zk-btn ghost sm" onClick={() => setSelectedPartIds([])}>Seçimi Temizle</button>
                          </div>
                        )}

                        <div className="zk-chip-row">
                          <button
                            type="button"
                            className={`zk-chip ${statusFilter === null ? 'active' : ''}`}
                            onClick={() => {
                              setStatusFilter(null);
                              setPageIndex(0);
                            }}
                          >
                            Tümü ({products.length})
                          </button>
                          {(['CRITICAL', 'LOW', 'OUT_OF_STOCK', 'HEALTHY'] as const).map((st) => (
                            <button
                              key={st}
                              type="button"
                              className={`zk-chip ${statusFilter === st ? 'active' : ''}`}
                              onClick={() => {
                                setStatusFilter(statusFilter === st ? null : st);
                                setPageIndex(0);
                              }}
                            >
                              {StockStatusLabelsTr[st]}
                            </button>
                          ))}
                        </div>

                        {Array.isArray(aiInsights?.insights) && aiInsights.insights.length > 0 && (
                          <div
                            id="inventory-ai-insights-banner"
                            style={{
                              display: 'grid',
                              gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
                              gap: 10,
                              paddingTop: 4
                            }}
                          >
                            {aiInsights.insights.map((ins: any) => (
                              <div
                                key={ins.id}
                                style={{
                                  padding: '10px 12px',
                                  borderRadius: 8,
                                  border:
                                    ins.severity === 'CRITICAL'
                                      ? '1px solid var(--zk-danger)'
                                      : '1px solid var(--zk-warning)',
                                  background: 'var(--zk-bg-elevated)',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: 6
                                }}
                              >
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                  <span className={`zk-badge ${ins.isDeterministicRule ? 'critical' : 'warning'}`}>
                                    {ins.isDeterministicRule ? 'Deterministik Kural' : 'AI Önerisi'}
                                  </span>
                                  <span style={{ fontSize: '0.7rem', color: 'var(--zk-text-muted)' }}>
                                    Kanıt: {(ins.evidenceUris || []).length} URI •{' '}
                                    {ins.dataTimestamp ? new Date(ins.dataTimestamp).toLocaleTimeString('tr-TR') : ''}
                                  </span>
                                </div>
                                <strong style={{ fontSize: '0.84rem' }}>{ins.titleTr}</strong>
                                <div style={{ fontSize: '0.76rem', color: 'var(--zk-text-secondary)' }}>{ins.summaryTr}</div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                                  <span className="zk-mono" style={{ fontSize: '0.68rem', color: 'var(--zk-text-muted)' }}>
                                    {(ins.evidenceUris || []).slice(0, 2).join(' · ')}
                                  </span>
                                  {ins.suggestedFilter?.statusFilter && (
                                    <button
                                      type="button"
                                      className="zk-btn sm ghost"
                                      onClick={() => {
                                        setStatusFilter(ins.suggestedFilter.statusFilter);
                                        setPageIndex(0);
                                        triggerToast(`Öneri filtresi uygulandı: ${ins.titleTr}`);
                                      }}
                                    >
                                      Filtreyi Uygula
                                    </button>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </section>

                      {viewportProfile.inventoryLayout === 'MOBILE_CARDS' ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                          {pagedProducts.map((p) => (
                            <div
                              key={p.partId}
                              className="zk-card interactive"
                              onClick={() => {
                                setSelectedPartId(p.partId);
                                setMobileInspectorOpen(true);
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                                <div>
                                  <div className="zk-mono" style={{ color: 'var(--zk-text-secondary)' }}>
                                    {p.sku}
                                  </div>
                                  <strong>{p.name}</strong>
                                </div>
                                <span className={`zk-badge ${String(p.status).toLowerCase()}`}>
                                  {StockStatusLabelsTr[p.status as keyof typeof StockStatusLabelsTr] || p.status}
                                </span>
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 10, fontSize: '0.84rem' }}>
                                <span>
                                  Kullanılabilir: <strong className="zk-num">{FixedQuantity.formatWithUnit(p.availableMilli, p.unitSymbol)}</strong>
                                </span>
                                <span className="zk-num">{MinorMoney.format(p.totalValueMinor, p.currencyCode)}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="zk-table-wrap">
                          <table className={`zk-table ${density === 'compact' ? 'compact' : ''}`}>
                            <thead>
                              <tr>
                                <th style={{ width: 32 }}>Seç</th>
                                <th>SKU</th>
                                <th>Ürün Adı</th>
                                <th>Kategori</th>
                                <th title="Kullanılabilir Stok (Salt Okunur — Hareket Sihirbazı ile güncellenir)">Stok</th>
                                {!hiddenCols.incoming && <th>Yoldaki</th>}
                                {!hiddenCols.unitCost && <th>Birim Maliyet</th>}
                                <th>Durum</th>
                                <th>Hızlı İşlem</th>
                              </tr>
                            </thead>
                            <tbody>
                              {pagedProducts.map((p) => {
                                const flashed =
                                  coordinator.lastFlashedProductId?.partId === p.partId
                                    ? coordinator.lastFlashedProductId.direction === 'out'
                                      ? 'zk-row-flash-out'
                                      : 'zk-row-flash-in'
                                    : '';
                                const checked = selectedPartIds.includes(p.partId);
                                return (
                                  <tr
                                    key={p.partId}
                                    className={`${selectedProduct?.partId === p.partId ? 'selected' : ''} ${flashed}`}
                                    onClick={() => {
                                      setSelectedPartId(p.partId);
                                      if (viewportProfile.paneCount === 1) setMobileInspectorOpen(true);
                                    }}
                                  >
                                    <td onClick={(ev) => ev.stopPropagation()}>
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        aria-label={`${p.sku} seç`}
                                        onChange={(ev) => {
                                          setSelectedPartIds((prev) =>
                                            ev.target.checked ? [...prev, p.partId] : prev.filter((id) => id !== p.partId)
                                          );
                                        }}
                                      />
                                    </td>
                                    <td className="zk-mono">{p.sku}</td>
                                    <td>
                                      <strong>{p.name}</strong>
                                      <div style={{ fontSize: '0.73rem', color: 'var(--zk-text-muted)' }}>
                                        {p.preferredSupplierName || 'Genel Tedarik'}
                                      </div>
                                    </td>
                                    <td>{p.categoryName}</td>
                                    <td
                                      data-numeric="true"
                                      title="Bakiye satır içi düzenlenemez; hareket sihirbazını açmak için tıklayın"
                                      style={{ cursor: 'pointer' }}
                                      onClick={(ev) => {
                                        ev.stopPropagation();
                                        setExpansionModal({ kind: 'UNIFIED_MOVEMENT', partId: p.partId, movementType: 'STOCK_RECEIPT' });
                                      }}
                                    >
                                      <strong>{FixedQuantity.formatWithUnit(p.availableMilli, p.unitSymbol)}</strong>
                                    </td>
                                    {!hiddenCols.incoming && (
                                      <td data-numeric="true">
                                        {p.incomingMilli > 0 ? FixedQuantity.formatWithUnit(p.incomingMilli, p.unitSymbol) : '—'}
                                      </td>
                                    )}
                                    {!hiddenCols.unitCost && (
                                      <td data-numeric="true">{MinorMoney.format(p.referenceUnitCostMinor, p.currencyCode)}</td>
                                    )}
                                    <td>
                                      <span className={`zk-badge ${String(p.status).toLowerCase()}`}>
                                        {StockStatusLabelsTr[p.status as keyof typeof StockStatusLabelsTr] || p.status}
                                      </span>
                                    </td>
                                    <td onClick={(ev) => ev.stopPropagation()}>
                                      <div style={{ display: 'flex', gap: 4 }}>
                                        <button
                                          type="button"
                                          className="zk-btn sm ghost"
                                          onClick={() => setExpansionModal({ kind: 'RICH_DETAIL', partId: p.partId })}
                                        >
                                          Kart
                                        </button>
                                        <button
                                          type="button"
                                          className="zk-btn sm primary"
                                          onClick={() => {
                                            setSelectedPartId(p.partId);
                                            setShakeError(null);
                                            setActiveModal({ kind: 'STOCK_RECEIPT' });
                                          }}
                                        >
                                          +Giriş
                                        </button>
                                        <button
                                          type="button"
                                          className="zk-btn sm"
                                          onClick={() => {
                                            setSelectedPartId(p.partId);
                                            setShakeError(null);
                                            setActiveModal({ kind: 'STOCK_ISSUE' });
                                          }}
                                        >
                                          −Çıkış
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}

                      <div
                        className="zk-card"
                        style={{
                          padding: '8px 12px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: 10,
                          fontSize: '0.8rem'
                        }}
                      >
                        <span style={{ color: 'var(--zk-text-secondary)' }}>
                          Toplam <strong>{filteredProducts.length}</strong> kayıt • Gösterilen:{' '}
                          <strong>
                            {filteredProducts.length === 0 ? 0 : safePageIndex * pageSize + 1}–
                            {Math.min((safePageIndex + 1) * pageSize, filteredProducts.length)}
                          </strong>
                        </span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--zk-text-secondary)' }}>
                            Sayfa Boyutu:
                            <select
                              aria-label="Sayfa Boyutu"
                              className="zk-select"
                              style={{ width: 'auto', padding: '3px 8px' }}
                              value={pageSize}
                              onChange={(e) => {
                                setPageSize(Number(e.target.value));
                                setPageIndex(0);
                              }}
                            >
                              <option value={25}>25</option>
                              <option value={50}>50</option>
                              <option value={100}>100</option>
                            </select>
                          </label>
                          <button
                            type="button"
                            className="zk-btn sm ghost"
                            disabled={safePageIndex <= 0}
                            onClick={() => setPageIndex(Math.max(0, safePageIndex - 1))}
                          >
                            Önceki
                          </button>
                          <span className="zk-mono">
                            {safePageIndex + 1} / {totalPages}
                          </span>
                          <button
                            type="button"
                            className="zk-btn sm ghost"
                            disabled={safePageIndex >= totalPages - 1}
                            onClick={() => setPageIndex(Math.min(totalPages - 1, safePageIndex + 1))}
                          >
                            Sonraki
                          </button>
                        </div>
                      </div>
                    </>
                  )}

                  {/* ===================== 3. PROCUREMENT & QUOTES ===================== */}
                  {activeRoute === 'procurement' && (
                    <>
                      <div className="zk-two-col">
                        <section className="zk-card">
                          <h2 style={{ fontSize: '1rem', marginBottom: 8 }}>Deterministik Teklif Karşılaştırma Motoru</h2>
                          <p style={{ fontSize: '0.8rem', color: 'var(--zk-text-secondary)', marginTop: 0 }}>
                            MOQ paket yuvarlaması, nakliye ve termin süresi ağırlıklı maliyet analizi (SNS-010 • 10 adet baz)
                          </p>
                          {(() => {
                            const cmp = QuoteComparisonEngine.compareQuotations(
                              (snap?.quotations || []).filter((q: any) => q.partId === 'part_sns_010'),
                              10000
                            );
                            return (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                <div className="zk-badge info" style={{ alignSelf: 'flex-start' }}>
                                  {cmp.summaryTr}
                                </div>
                                {cmp.ranked.map((q: any) => (
                                  <div
                                    key={q.id}
                                    style={{
                                      padding: 12,
                                      borderRadius: 8,
                                      border: q.isRecommended ? '1.5px solid var(--zk-success)' : '1px solid var(--zk-border)',
                                      background: 'var(--zk-bg-elevated)',
                                      display: 'flex',
                                      justifyContent: 'space-between',
                                      alignItems: 'center',
                                      gap: 10
                                    }}
                                  >
                                    <div>
                                      <strong>
                                        #{q.rank} {q.supplierName}
                                      </strong>
                                      <div style={{ fontSize: '0.76rem', color: 'var(--zk-text-secondary)' }}>
                                        Birim: {MinorMoney.format(q.unitPriceMinor, q.currencyCode)} • Termin: {q.leadTimeDays} gün • MOQ:{' '}
                                        {FixedQuantity.formatTurkish(q.minimumOrderQtyMilli)}
                                      </div>
                                    </div>
                                    <div style={{ textAlign: 'right' }}>
                                      <div className="zk-num" style={{ fontWeight: 700 }}>
                                        {MinorMoney.format(q.totalLandedMinor, q.currencyCode)}
                                      </div>
                                      {q.isRecommended && <span className="zk-badge healthy">Önerilen</span>}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            );
                          })()}
                        </section>

                        <section className="zk-card">
                          <h2 style={{ fontSize: '1rem', marginBottom: 8 }}>Kayıtlı Tedarikçiler</h2>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {(snap?.suppliers || []).map((s: any) => (
                              <div
                                key={s.id}
                                style={{
                                  padding: 10,
                                  borderRadius: 8,
                                  border: '1px solid var(--zk-border)',
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center'
                                }}
                              >
                                <div>
                                  <strong>{s.companyName}</strong>
                                  <div style={{ fontSize: '0.76rem', color: 'var(--zk-text-secondary)' }}>
                                    {s.code} • {s.city} • Ortalama Termin: {s.leadTimeDays} gün
                                  </div>
                                </div>
                                <span className="zk-badge healthy">Güven: %{s.reliabilityScore}</span>
                              </div>
                            ))}
                          </div>
                        </section>
                      </div>

                      <section className="zk-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                          <h2 style={{ fontSize: '1rem' }}>Satın Alma Siparişleri (Durum Makinesi Korumalı)</h2>
                          <button
                            type="button"
                            className="zk-btn sm primary"
                            onClick={async () => {
                              const res = await coordinator.submitBusinessCommand({
                                commandType: 'PURCHASE_ORDER_CREATE',
                                aggregateType: 'purchase_order',
                                aggregateId: `po_${Date.now().toString(36)}`,
                                summaryTr: 'HID-040 için 10 adet yeni satın alma siparişi',
                                payload: {
                                  partId: 'part_hid_040',
                                  supplierId: 'sup_anadolu',
                                  quantityMilli: 10000,
                                  unitPriceMinor: 672000
                                }
                              });
                              triggerToast(res.messageTr);
                            }}
                          >
                            <ZaikoSvgIcons.Plus size={15} /> Hızlı Sipariş Oluştur (HID-040)
                          </button>
                        </div>

                        <div className="zk-table-wrap">
                          <table className="zk-table">
                            <thead>
                              <tr>
                                <th>Sipariş No</th>
                                <th>Ürün</th>
                                <th>Tedarikçi</th>
                                <th>Miktar</th>
                                <th>Toplam Tutar</th>
                                <th>Durum</th>
                                <th>İşlem</th>
                              </tr>
                            </thead>
                            <tbody>
                              {(snap?.purchaseOrders || []).map((po: any) => (
                                <tr key={po.poId}>
                                  <td className="zk-mono">{po.poNumber}</td>
                                  <td>{po.partName}</td>
                                  <td>{po.supplierName}</td>
                                  <td data-numeric="true">{FixedQuantity.formatWithUnit(po.quantityMilli, po.unitSymbol)}</td>
                                  <td data-numeric="true">{MinorMoney.format(po.totalMinor, po.currencyCode)}</td>
                                  <td>
                                    <span
                                      className={`zk-badge ${
                                        po.status === 'RECEIVED' ? 'healthy' : po.status === 'APPROVED' ? 'info' : 'warning'
                                      }`}
                                    >
                                      {po.status}
                                    </span>
                                  </td>
                                  <td>
                                    {po.status === 'SUBMITTED' && (
                                      <button
                                        type="button"
                                        className="zk-btn sm primary"
                                        onClick={async () => {
                                          const r = await coordinator.submitBusinessCommand({
                                            commandType: 'PURCHASE_ORDER_APPROVE',
                                            aggregateType: 'purchase_order',
                                            aggregateId: po.poId,
                                            summaryTr: `${po.poNumber} siparişi onaylandı`,
                                            payload: { poId: po.poId }
                                          });
                                          triggerToast(r.messageTr);
                                        }}
                                      >
                                        Onayla
                                      </button>
                                    )}
                                    {po.status === 'APPROVED' && (
                                      <button
                                        type="button"
                                        className="zk-btn sm success"
                                        onClick={async () => {
                                          const r = await coordinator.submitBusinessCommand({
                                            commandType: 'PURCHASE_ORDER_RECEIVE',
                                            aggregateType: 'purchase_order',
                                            aggregateId: po.poId,
                                            summaryTr: `${po.poNumber} mal kabul teslim alındı`,
                                            payload: { poId: po.poId }
                                          });
                                          triggerToast(r.messageTr);
                                        }}
                                      >
                                        Teslim Al (Stoğa İşle)
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </section>
                    </>
                  )}

                  {/* ===================== 4. ANALYTICS & LEDGER VERIFICATION ===================== */}
                  {activeRoute === 'analytics' && (
                    <>
                      <section className="zk-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                        <div>
                          <h2 style={{ fontSize: '1rem' }}>Stok Defteri (Movement Ledger) Bütünlük Denetimi</h2>
                          <div style={{ fontSize: '0.8rem', color: 'var(--zk-text-secondary)' }}>
                            Mevcut bakiye projeksiyonlarını değiştirilemez hareket geçmişiyle tek tek karşılaştırır
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button
                            id="btn-verify-ledger"
                            type="button"
                            className="zk-btn primary"
                            onClick={async () => {
                              const rep = await coordinator.verifyLedger();
                              setLedgerReport(rep);
                              triggerToast(
                                rep.isConsistent
                                  ? `Defter bütünlüğü doğrulandı (${rep.checkedBalanceCount} ürün %100 tutarlı)`
                                  : `${rep.discrepancyCount} uyuşmazlık bulundu`
                              );
                            }}
                          >
                            Defter Bütünlüğünü Doğrula
                          </button>
                          <button
                            type="button"
                            className="zk-btn"
                            onClick={() => {
                              const rows = ['SKU,Urun,Kullanilabilir,Birim,DegerTRY'].concat(
                                products.map(
                                  (p) =>
                                    `"${p.sku}","${p.name}",${(p.availableMilli / 1000).toFixed(2)},"${p.unitSymbol}",${(p.totalValueMinor / 100).toFixed(2)}`
                                )
                              );
                              const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' });
                              const a = document.createElement('a');
                              a.href = URL.createObjectURL(blob);
                              a.download = `zaiko-envanter-raporu-${new Date().toISOString().slice(0, 10)}.csv`;
                              a.click();
                              triggerToast('CSV envanter raporu dışa aktarıldı.');
                            }}
                          >
                            CSV Rapor İndir
                          </button>
                        </div>
                      </section>

                      {ledgerReport && (
                        <div className="zk-card" style={{ borderColor: ledgerReport.isConsistent ? 'var(--zk-success)' : 'var(--zk-critical)' }}>
                          <strong>
                            Sonuç: {ledgerReport.isConsistent ? '100% TUTARLI — Hiçbir bakiye sapması yok' : 'Sapma Tespit Edildi'}
                          </strong>
                          <div style={{ fontSize: '0.8rem', color: 'var(--zk-text-secondary)', marginTop: 4 }}>
                            Denetlenen stok kalemi: {ledgerReport.checkedBalanceCount} • Uyuşmazlık: {ledgerReport.discrepancyCount}
                          </div>
                        </div>
                      )}

                      <section className="zk-card">
                        <h2 style={{ fontSize: '1rem', marginBottom: 12 }}>En Yüksek Değerli Envanter Dağılımı</h2>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                          {[...products]
                            .sort((a, b) => b.totalValueMinor - a.totalValueMinor)
                            .map((p) => {
                              const maxV = Math.max(1, ...products.map((x) => x.totalValueMinor));
                              const pct = Math.round((p.totalValueMinor / maxV) * 100);
                              return (
                                <div key={p.partId} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
                                    <span>
                                      <strong>{p.name}</strong> <span className="zk-mono">({p.sku})</span>
                                    </span>
                                    <strong className="zk-num">{MinorMoney.format(p.totalValueMinor, p.currencyCode)}</strong>
                                  </div>
                                  <div style={{ height: 8, borderRadius: 4, background: 'var(--zk-surface-2)' }}>
                                    <div style={{ width: `${pct}%`, height: '100%', borderRadius: 4, background: 'var(--zk-brand)' }} />
                                  </div>
                                </div>
                              );
                            })}
                        </div>
                      </section>
                    </>
                  )}

                  {/* ===================== 5. ZAIKO AI ASSISTANT (GOVERNED R0-R4) ===================== */}
                  {activeRoute === 'ai' && (
                    <section className="zk-card" style={{ display: 'flex', flexDirection: 'column', gap: 12, minHeight: 460 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                        <div>
                          <h2 style={{ fontSize: '1rem' }}>Zaiko Intelligence & Mimari Denetçi</h2>
                          <div style={{ fontSize: '0.77rem', color: 'var(--zk-text-secondary)' }}>
                            Doğrudan SQL kapalıdır • R4 stok/sipariş işlemleri açık kullanıcı onayı gerektirir
                          </div>
                        </div>
                        <div className="zk-chip-row">
                          <button type="button" className="zk-chip" onClick={() => handleSendAiPrompt('Kritik stoktaki ürünleri analiz et')}>
                            Kritik Stok Analizi
                          </button>
                          <button type="button" className="zk-chip" onClick={() => handleSendAiPrompt('Tedarikçi teklif fiyat karşılaştır')}>
                            Teklif Karşılaştır
                          </button>
                          <button type="button" className="zk-chip" onClick={() => handleSendAiPrompt('SNS-010 için 8 adet stok giriş yap')}>
                            R4 Mal Kabul Taslağı
                          </button>
                          <button type="button" className="zk-chip" onClick={() => handleSendAiPrompt('Mimari ve veritabanı sağlığını denetle')}>
                            Mimari Denetçi
                          </button>
                        </div>
                      </div>

                      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto', padding: '4px 0' }}>
                        {aiHistory.map((m, idx) => (
                          <div
                            key={idx}
                            style={{
                              alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                              maxWidth: '86%',
                              padding: '11px 14px',
                              borderRadius: 12,
                              background: m.role === 'user' ? 'var(--zk-brand)' : 'var(--zk-bg-elevated)',
                              color: m.role === 'user' ? '#FFFFFF' : 'var(--zk-text)',
                              border: m.role === 'user' ? 'none' : '1px solid var(--zk-border)',
                              whiteSpace: 'pre-line',
                              fontSize: '0.88rem'
                            }}
                          >
                            {m.governance && (
                              <div style={{ marginBottom: 6 }}>
                                <span className="zk-badge info">{m.governance.labelTr}</span>
                              </div>
                            )}
                            <div>{m.text}</div>
                            {m.evidenceUris?.length > 0 && (
                              <div style={{ marginTop: 8, fontSize: '0.72rem', color: 'var(--zk-text-muted)' }}>
                                Kanıt Kaynakları: <span className="zk-mono">{m.evidenceUris.join(' • ')}</span>
                              </div>
                            )}
                            {m.draftProposal && (
                              <div
                                style={{
                                  marginTop: 10,
                                  padding: 12,
                                  borderRadius: 8,
                                  background: 'var(--zk-surface)',
                                  border: '1px solid var(--zk-warning)',
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: 8
                                }}
                              >
                                <strong>Onay Bekleyen R4 İşlem Taslağı: {m.draftProposal.partName} ({m.draftProposal.partSku})</strong>
                                <div style={{ fontSize: '0.8rem' }}>
                                  İşlem: <strong>{m.draftProposal.commandType}</strong> • Miktar: <strong>{m.draftProposal.formattedQty}</strong>
                                </div>
                                <div style={{ display: 'flex', gap: 8 }}>
                                  <button
                                    type="button"
                                    className="zk-btn sm success"
                                    onClick={async () => {
                                      const r = await coordinator.submitBusinessCommand({
                                        commandType: m.draftProposal.commandType,
                                        aggregateType: 'product',
                                        aggregateId: m.draftProposal.partId,
                                        summaryTr: `AI Taslak Onayı: ${m.draftProposal.partSku} (${m.draftProposal.formattedQty})`,
                                        payload: {
                                          partId: m.draftProposal.partId,
                                          locationId: m.draftProposal.locationId,
                                          quantityMilli: m.draftProposal.quantityMilli,
                                          reason: m.draftProposal.reason
                                        }
                                      });
                                      triggerToast(r.messageTr);
                                    }}
                                  >
                                    Taslağı Onayla ve Yürüt
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleSendAiPrompt();
                        }}
                        style={{ display: 'flex', gap: 8 }}
                      >
                        <input
                          id="input-ai-prompt"
                          className="zk-input"
                          placeholder="Türkçe operasyonel soru veya işlem komutu yazın..."
                          value={aiInput}
                          onChange={(e) => setAiInput(e.target.value)}
                        />
                        <button id="btn-send-ai" type="submit" className="zk-btn primary">
                          Gönder
                        </button>
                      </form>
                    </section>
                  )}

                  {/* ===================== 6. MULTI-CLIENT SYNC & OUTBOX HUB ===================== */}
                  {activeRoute === 'sync' && (
                    <>
                      <section className="zk-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                        <div>
                          <h2 style={{ fontSize: '1rem' }}>Çoklu Platform Senkronizasyon & Çevrimdışı Test Motoru</h2>
                          <div style={{ fontSize: '0.8rem', color: 'var(--zk-text-secondary)' }}>
                            At-least-once teslimat + Idempotency anahtarı + Opaque Cursor ({snap?.cursor || 'cur_0'}) — Asla LWW kullanılmaz
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button
                            id="btn-toggle-offline-sim"
                            type="button"
                            className={`zk-btn ${coordinator.connectionState === 'OFFLINE_SIMULATED' ? 'primary' : ''}`}
                            onClick={() => coordinator.setSimulatedOffline(coordinator.connectionState !== 'OFFLINE_SIMULATED')}
                          >
                            {coordinator.connectionState === 'OFFLINE_SIMULATED'
                              ? 'Çevrimiçi Moda Geç ve Kuyruğu Eşitle'
                              : 'Çevrimdışı Modu Simüle Et'}
                          </button>
                          <button type="button" className="zk-btn ghost" onClick={() => coordinator.refreshFromServer()}>
                            Şimdi Eşitle
                          </button>
                        </div>
                      </section>

                      <div className="zk-two-col">
                        <section className="zk-card">
                          <h2 style={{ fontSize: '0.98rem', marginBottom: 10 }}>Kayıtlı Ekosistem Cihazları (Android • Web • Windows)</h2>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            {(snap?.devices || []).map((d: any) => (
                              <div
                                key={d.deviceId}
                                style={{
                                  padding: 10,
                                  borderRadius: 8,
                                  border: '1px solid var(--zk-border)',
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  gap: 8
                                }}
                              >
                                <div>
                                  <strong>{d.deviceName}</strong>
                                  <div className="zk-mono" style={{ fontSize: '0.73rem', color: 'var(--zk-text-secondary)' }}>
                                    {d.platform} • {d.deviceId} • Cursor: {d.lastAckedCursor}
                                  </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                  <span className={`zk-badge ${d.status === 'ACTIVE' ? 'healthy' : 'critical'}`}>{d.status}</span>
                                  <button
                                    type="button"
                                    className="zk-btn sm ghost"
                                    onClick={() => coordinator.toggleDeviceStatus(d.deviceId, d.status === 'ACTIVE' ? 'revoke' : 'activate')}
                                  >
                                    {d.status === 'ACTIVE' ? 'Yetkiyi İptal Et' : 'Etkinleştir'}
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </section>

                        <section className="zk-card">
                          <h2 style={{ fontSize: '0.98rem', marginBottom: 10 }}>
                            Yerel Giden Kutusu (Client Outbox • {coordinator.outbox.length} Kayıt)
                          </h2>
                          {coordinator.outbox.length === 0 ? (
                            <p style={{ fontSize: '0.83rem', color: 'var(--zk-text-muted)' }}>
                              Henüz bu istemciden gönderilmiş yerel komut yok. Stok Girişi / Çıkışı yaptığınızda durum geçişleri (DRAFT → QUEUED → SENDING → ACCEPTED / CONFLICT) burada izlenir.
                            </p>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                              {coordinator.outbox.slice(0, 10).map((op) => (
                                <div
                                  key={op.commandId}
                                  style={{
                                    padding: 10,
                                    borderRadius: 8,
                                    border: '1px solid var(--zk-border)',
                                    fontSize: '0.81rem'
                                  }}
                                >
                                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                                    <strong>{op.summaryTr}</strong>
                                    <span
                                      className={`zk-badge ${
                                        op.state === 'ACCEPTED'
                                          ? 'healthy'
                                          : op.state === 'CONFLICT' || op.state === 'REJECTED'
                                            ? 'critical'
                                            : 'warning'
                                      }`}
                                    >
                                      {op.state}
                                    </span>
                                  </div>
                                  <div className="zk-mono" style={{ fontSize: '0.72rem', color: 'var(--zk-text-muted)', marginTop: 4 }}>
                                    Idempotency: {op.idempotencyKey}
                                  </div>
                                  {op.serverMessageTr && (
                                    <div style={{ marginTop: 4, color: 'var(--zk-text-secondary)' }}>{op.serverMessageTr}</div>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}
                        </section>
                      </div>
                    </>
                  )}

                  {/* ===================== 7. DUAL-DATABASE & DUAL-GRAPH EXPLORER ===================== */}
                  {activeRoute === 'graph' && (
                    <>
                      <div className="zk-two-col">
                        <section className="zk-card">
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h2 style={{ fontSize: '0.98rem' }}>Katman 1: Uygulama Veritabanı & Doğrulanmış Graf</h2>
                            <span className="zk-badge info">SIFIR AI SKORU</span>
                          </div>
                          <p style={{ fontSize: '0.8rem', color: 'var(--zk-text-secondary)' }}>
                            Merkez: <span className="zk-mono">{snap?.dualDbHealth?.appDbName}</span> • İstemci:{' '}
                            <span className="zk-mono">{coordinator.persistence.appStoreName}</span>
                          </p>
                          <div style={{ fontSize: '0.83rem' }}>
                            Aktif Düğüm: <strong>{snap?.dualDbHealth?.appGraphNodeCount || 0}</strong> • Doğrulanmış İlişki:{' '}
                            <strong>{snap?.dualDbHealth?.appGraphEdgeCount || 0}</strong> • Journal:{' '}
                            <strong className="zk-mono">{snap?.dualDbHealth?.appDbJournalMode || 'WAL'}</strong>
                          </div>
                        </section>

                        <section className="zk-card">
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <h2 style={{ fontSize: '0.98rem' }}>Katman 2: İzole AI Bilgi Veritabanı & Aday Grafı</h2>
                            <span className="zk-badge warning">YENİDEN KURULABİLİR</span>
                          </div>
                          <p style={{ fontSize: '0.8rem', color: 'var(--zk-text-secondary)' }}>
                            Merkez: <span className="zk-mono">{snap?.dualDbHealth?.aiDbName}</span> • İstemci:{' '}
                            <span className="zk-mono">{coordinator.persistence.aiStoreName}</span>
                          </p>
                          <div style={{ fontSize: '0.83rem' }}>
                            İndeksli Belge: <strong>{snap?.dualDbHealth?.aiDocCount || 0}</strong> • Ayrıştırılmış Aday İlişki:{' '}
                            <strong>{snap?.dualDbHealth?.aiCandidateCount || 0}</strong>
                          </div>
                        </section>
                      </div>

                      <section className="zk-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                          <div>
                            <h2 style={{ fontSize: '1rem' }}>WITH RECURSIVE Çok Adımlı Çift Graf Gezgini</h2>
                            <div style={{ fontSize: '0.78rem', color: 'var(--zk-text-secondary)' }}>
                              Düz çizgiler doğrulanmış iş ilişkilerini, kesikli sağ düğümler izole AI aday önerilerini gösterir
                            </div>
                          </div>
                          <select
                            className="zk-select"
                            style={{ width: 'auto', minWidth: 240 }}
                            value={graphFocusNode}
                            onChange={(e) => setGraphFocusNode(e.target.value)}
                            aria-label="Odak graf düğümü"
                          >
                            {products.map((p) => (
                              <option key={p.partId} value={`PRODUCT:${p.partId}`}>
                                {p.name} ({p.sku})
                              </option>
                            ))}
                          </select>
                        </div>

                        <ZaikoDualGraphCanvasExplorer
                          focusLabel={
                            products.find((p) => `PRODUCT:${p.partId}` === graphFocusNode)?.name || graphFocusNode
                          }
                          verifiedNeighbors={graphData?.appGraph?.recursiveNeighborhood || []}
                          aiCandidates={graphData?.aiGraph?.candidates || []}
                          onSelectNodeId={(nid) => setGraphFocusNode(nid)}
                        />
                      </section>
                    </>
                  )}

                  {/* ===================== 8. DISPLAY, DCI-P3, OLED, FONT TREE & FPS STUDIO ===================== */}
                  {activeRoute === 'finance' && (
                    <FinanceAccountingCalcPanel
                      apiBaseUrl={coordinator.getApiBaseUrl()}
                      products={products}
                      onNotify={triggerToast}
                    />
                  )}

                  {activeRoute === 'work' && (
                    <WorkNotifCalendarPanel
                      apiBaseUrl={coordinator.getApiBaseUrl()}
                      products={products}
                      onNotify={triggerToast}
                    />
                  )}

                  {activeRoute === 'wallpaper' && (
                    <Suspense
                      fallback={
                        <section className="zk-card" style={{ padding: 24, textAlign: 'center' }}>
                          <strong>Nova Wallpaper Studio yükleniyor…</strong>
                          <div style={{ fontSize: '0.78rem', color: 'var(--zk-text-secondary)', marginTop: 4 }}>
                            Wallpaper Studio, Z=0 Runtime’dan ayrı olarak isteğe bağlı yüklenir
                          </div>
                        </section>
                      }
                    >
                      <LazyNovaWallpaperStudio onNotify={triggerToast} />
                    </Suspense>
                  )}

                  {activeRoute === 'atelier' && (
                    <Suspense
                      fallback={
                        <section className="zk-card" style={{ padding: 24, textAlign: 'center' }}>
                          <strong>Nova Visual Atelier X yükleniyor…</strong>
                          <div style={{ fontSize: '0.78rem', color: 'var(--zk-text-secondary)', marginTop: 4 }}>
                            Atelier X, masaüstü runtime’dan ayrı olarak isteğe bağlı yüklenir (Section 15)
                          </div>
                        </section>
                      }
                    >
                      <LazyNovaVisualAtelier onNotify={triggerToast} />
                    </Suspense>
                  )}

                  {activeRoute === 'studio' && (
                    <>
                      <Suspense
                        fallback={
                          <section className="zk-card" style={{ padding: 24, textAlign: 'center' }}>
                            <strong>Nova Visual Engine X Studio yükleniyor…</strong>
                            <div style={{ fontSize: '0.78rem', color: 'var(--zk-text-secondary)', marginTop: 4 }}>
                              Studio modülleri ana runtime’dan ayrı olarak isteğe bağlı yüklenir (Section 15)
                            </div>
                          </section>
                        }
                      >
                        <LazyNovaVisualStudio onNotify={triggerToast} />
                      </Suspense>

                      <LiquidGlassStudioPanel
                        config={effectiveGlassConfig}
                        onChange={(updater) => {
                          setGlassConfig((prev) => {
                            const next = typeof updater === 'function' ? updater(prev) : updater;
                            if (next.oledTrueBlack) setThemeMode('oled');
                            else if (next.scheme === 'light') setThemeMode('light');
                            else setThemeMode('dark');
                            return next;
                          });
                        }}
                        legibility={resolvedLiquidGlass.legibility}
                        onNotify={triggerToast}
                      />

                      <div className="zk-two-col">
                        <section className="zk-card">
                          <h2 style={{ fontSize: '1rem', marginBottom: 8 }}>DCI-P3 / Display-P3 Renk Gamutu &amp; OLED Tam Siyah Motoru</h2>
                          <div style={{ fontSize: '0.8rem', color: 'var(--zk-text-secondary)', marginBottom: 10 }}>
                            {resolvedColor.summaryTr}
                          </div>

                          <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: 6 }}>Tema Modu</div>
                          <div className="zk-chip-row" style={{ marginBottom: 12 }}>
                            {[
                              { id: 'light', label: 'Açık Cam' },
                              { id: 'dark', label: 'Koyu Cam' },
                              { id: 'oled', label: 'OLED Saf Siyah (#000000)' },
                              { id: 'system', label: 'Sistem Otomatik' }
                            ].map((t) => (
                              <button
                                key={t.id}
                                id={`btn-theme-${t.id}`}
                                type="button"
                                className={`zk-chip ${themeMode === t.id ? 'active' : ''}`}
                                onClick={() => {
                                  setThemeMode(t.id as any);
                                  setGlassConfig((prev) => ({
                                    ...prev,
                                    scheme: t.id === 'light' ? 'light' : t.id === 'system' ? (liveWindowSize.sysDark ? 'dark' : 'light') : 'dark',
                                    oledTrueBlack: t.id === 'oled'
                                  }));
                                }}
                              >
                                {t.label}
                              </button>
                            ))}
                          </div>

                          <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: 6 }}>Renk Uzayı / Gamut Yönetimi</div>
                          <div className="zk-chip-row" style={{ marginBottom: 12 }}>
                            {[
                              { id: 'auto', label: 'Otomatik Display-P3 Algıla' },
                              { id: 'p3', label: 'Zorunlu DCI-P3 Geniş Gamut' },
                              { id: 'srgb', label: 'Standart sRGB Kilitli' }
                            ].map((g) => (
                              <button
                                key={g.id}
                                type="button"
                                className={`zk-chip ${gamutMode === g.id ? 'active' : ''}`}
                                onClick={() => setGamutMode(g.id as any)}
                              >
                                {g.label}
                              </button>
                            ))}
                          </div>

                          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', cursor: 'pointer' }}>
                              <input type="checkbox" checked={highContrast} onChange={(e) => setHighContrast(e.target.checked)} />
                              WCAG AAA Yüksek Kontrast
                            </label>
                            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', cursor: 'pointer' }}>
                              <input type="checkbox" checked={oledGuard} onChange={(e) => setOledGuard(e.target.checked)} />
                              OLED Yanma Koruması (Pixel-Shift)
                            </label>
                          </div>
                        </section>

                        <section className="zk-card">
                          <h2 style={{ fontSize: '1rem', marginBottom: 8 }}>Geniş Font Ağacı & Tablo Tipografisi Motoru</h2>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                            <div>
                              <label htmlFor="select-font-tree" style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: 4 }}>
                                Ana Arayüz Yazı Tipi Ailesi (6 Dal)
                              </label>
                              <select
                                id="select-font-tree"
                                className="zk-select"
                                value={fontTreeId}
                                onChange={(e) => setFontTreeId(e.target.value)}
                              >
                                {TypographyTreeEngine.listPrimaryFonts().map((f) => (
                                  <option key={f.id} value={f.id}>
                                    {f.labelTr} — {f.categoryTr}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label htmlFor="select-mono-tree" style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: 4 }}>
                                SKU, Barkod & Tablo Veri Yazı Tipi (4 Dal)
                              </label>
                              <select
                                id="select-mono-tree"
                                className="zk-select"
                                value={monoTreeId}
                                onChange={(e) => setMonoTreeId(e.target.value)}
                              >
                                {TypographyTreeEngine.listMonoFonts().map((m) => (
                                  <option key={m.id} value={m.id}>
                                    {m.labelTr}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label htmlFor="range-font-scale" style={{ fontSize: '0.78rem', fontWeight: 700, display: 'block', marginBottom: 4 }}>
                                Dinamik Ölçek: %{Math.round(fontScale * 100)} (İ/ı/Ş/ğ/Ü/ö/Ç + Tabular Numerals Etkin)
                              </label>
                              <input
                                id="range-font-scale"
                                type="range"
                                min="0.85"
                                max="1.30"
                                step="0.05"
                                value={fontScale}
                                onChange={(e) => setFontScale(Number(e.target.value))}
                                style={{ width: '100%' }}
                              />
                            </div>
                          </div>
                        </section>
                      </div>

                      <div className="zk-two-col">
                        <section className="zk-card">
                          <h2 style={{ fontSize: '1rem', marginBottom: 8 }}>Akıllı Ekran Boyutlandırma & Cihaz Önizleyici</h2>
                          <p style={{ fontSize: '0.8rem', color: 'var(--zk-text-secondary)', marginTop: 0 }}>
                            Android Telefon, Katlanabilir/Tablet, Dizüstü ve Windows PC düzenlerini anında test edin
                          </p>
                          <div className="zk-chip-row">
                            {SIMULATED_VIEWPORTS.map((vp) => (
                              <button
                                key={vp.id}
                                type="button"
                                className={`zk-chip ${simViewportId === vp.id ? 'active' : ''}`}
                                onClick={() => setSimViewportId(vp.id)}
                              >
                                {vp.labelTr}
                              </button>
                            ))}
                          </div>
                        </section>

                        <section className="zk-card">
                          <h2 style={{ fontSize: '1rem', marginBottom: 8 }}>Yüksek FPS Performans & Etkileşim Koreografisi</h2>
                          <div style={{ fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: 6 }}>
                            <div>
                              Cihaz Katmanı: <strong>{fpsStats.tierLabelTr}</strong>
                            </div>
                            <div className="zk-mono">
                              Hedef Yenileme: {fpsStats.targetRefreshHz} Hz • P50: {fpsStats.p50Ms}ms • P95: {fpsStats.p95Ms}ms • P99: {fpsStats.p99Ms}ms
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 6, flexWrap: 'wrap' }}>
                              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                                <input
                                  type="checkbox"
                                  checked={reducedMotion}
                                  onChange={(e) => setReducedMotion(e.target.checked)}
                                />
                                Azaltılmış Hareket (0ms Geçiş)
                              </label>
                              <button
                                type="button"
                                className="zk-btn sm success"
                                onClick={() => triggerToast('Onay Mührü ve Çizgisel Checkmark Animasyonu Test Edildi!')}
                              >
                                Onay Efekti Test Et ({InteractionMotionEngine.presets.APPROVAL_STAMP.durationMs}ms)
                              </button>
                            </div>
                          </div>
                        </section>
                      </div>
                    </>
                  )}
                </main>

                {/* Sticky 3rd-Pane Live Product Inspector Dock on Wide Screens */}
                {showStickyInspector && (
                  <aside
                    className="zk-inspector-dock glass-liquid glass-illuminate zk-inspector-spring"
                    data-liquid-surface=""
                    aria-label="Canlı Ürün ve Stok Denetçisi"
                  >
                    {renderProductInspectorContent()}
                  </aside>
                )}
              </div>

              {/* Compact Phone Bottom Navigation Bar (Liquid Glass Floating Capsule) */}
              {isCompactPhone && (
                <nav className="zk-bottom-nav glass-liquid" data-liquid-surface="" aria-label="Mobil Alt Navigasyon">
                  {NAV_ITEMS.slice(0, 5).map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        className={`zk-bottom-nav-btn ${activeRoute === item.id ? 'active' : ''}`}
                        onClick={() => setActiveRoute(item.id)}
                      >
                        <Icon size={19} />
                        <span>{item.shortTr}</span>
                      </button>
                    );
                  })}
                </nav>
              )}

              {/* Precision Liquid Glass Status Footer */}
              <footer className="zk-statusbar">
                <span>
                  Motor: <strong>Glasscn + liquidGL v3</strong> • Depo: <strong>{coordinator.persistence.storageEngineName}</strong>
                </span>
                <span className="zk-mono">
                  {viewportProfile.deviceClass} ({viewportProfile.widthPx}×{viewportProfile.heightPx}) • {effectiveGlassConfig.palette}/{effectiveGlassConfig.material}
                </span>
              </footer>
            </div>
          </div>
        </div>
      </div>

      {/* Floating liquidGL WebGPU/WebGL Dock on Desktop & Tablet */}
      {!isCompactPhone && (
        <GlassFloatingDock
          scheme={effectiveGlassConfig.scheme}
          activeId={activeRoute}
          onSelect={(id) => setActiveRoute(id as NavRouteId)}
          onQuickCommand={() => setActiveModal({ kind: 'CMD_PALETTE' })}
          onToggleScheme={toggleLightDark}
          items={[
            { id: 'dashboard', labelTr: 'Kokpit', icon: ZaikoSvgIcons.Dashboard },
            { id: 'inventory', labelTr: 'Stoklar', icon: ZaikoSvgIcons.Inventory, badge: criticalAlertCount },
            { id: 'procurement', labelTr: 'Tedarik', icon: ZaikoSvgIcons.Procurement },
            { id: 'finance', labelTr: 'Finans', icon: ZaikoSvgIcons.Analytics },
            { id: 'ai', labelTr: 'Zaiko AI', icon: ZaikoSvgIcons.AiSpark },
            { id: 'studio', labelTr: 'Liquid Stüdyo', icon: ZaikoSvgIcons.DisplayStudio }
          ]}
        />
      )}

      {/* Mobile / Portrait-Tablet Slide-over Product Inspector Drawer */}
      {mobileInspectorOpen && viewportProfile.paneCount === 1 && (
        <div className="zk-drawer-backdrop" onClick={() => setMobileInspectorOpen(false)}>
          <aside className="zk-drawer-sheet zk-inspector-spring" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong>Ürün Detay Denetçisi</strong>
              <button type="button" className="zk-btn sm ghost" onClick={() => setMobileInspectorOpen(false)}>
                <ZaikoSvgIcons.Close size={16} /> Kapat
              </button>
            </div>
            {renderProductInspectorContent()}
          </aside>
        </div>
      )}

      {/* Modals: Stock Operations, Product Create, Thermal ZPL Preview & Ctrl+K Command Palette */}
      {activeModal && (
        <div className="zk-modal-backdrop" onClick={() => setActiveModal(null)}>
          <div
            className={`zk-modal-card glass-liquid ${shakeError ? 'zk-shake' : ''}`}
            data-liquid-surface=""
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            {activeModal.kind === 'CMD_PALETTE' ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h2 style={{ fontSize: '1.02rem' }}>Liquid Glass Hızlı Komut Paleti</h2>
                  <span className="zk-mono">ESC</span>
                </div>
                <input
                  autoFocus
                  className="zk-input"
                  placeholder="Ekran aç, cam paleti/malzemesi değiştir veya ürün seç..."
                  value={paletteQuery}
                  onChange={(e) => setPaletteQuery(e.target.value)}
                />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 300, overflowY: 'auto' }}>
                  {NAV_ITEMS.filter((n) =>
                    TurkishNluAndGovernance.normalizeTurkish(n.labelTr).includes(
                      TurkishNluAndGovernance.normalizeTurkish(paletteQuery)
                    )
                  ).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      className="zk-btn"
                      style={{ justifyContent: 'flex-start' }}
                      onClick={() => {
                        setActiveRoute(n.id);
                        setActiveModal(null);
                        setPaletteQuery('');
                      }}
                    >
                      Ekranı Aç: {n.labelTr}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="zk-btn"
                    style={{ justifyContent: 'flex-start' }}
                    onClick={() => {
                      setGlassConfig((p) => ({ ...p, palette: 'ocean', material: 'crystal', customHue: null }));
                      setActiveModal(null);
                      triggerToast('Okyanus Kristal Liquid Glass teması uygulandı.');
                    }}
                  >
                    Cam Teması: Okyanus Kristal (Crystal)
                  </button>
                  <button
                    type="button"
                    className="zk-btn"
                    style={{ justifyContent: 'flex-start' }}
                    onClick={() => {
                      setGlassConfig((p) => ({ ...p, palette: 'zaiko-crimson', material: 'vivid', customHue: null }));
                      setActiveModal(null);
                      triggerToast('Zaiko Kristal Kırmızı (Vivid) teması uygulandı.');
                    }}
                  >
                    Cam Teması: Zaiko Kristal Kırmızı (Vivid)
                  </button>
                  <button
                    type="button"
                    className="zk-btn"
                    style={{ justifyContent: 'flex-start' }}
                    onClick={() => {
                      setThemeMode('oled');
                      setGlassConfig((p) => ({ ...p, scheme: 'dark', oledTrueBlack: true }));
                      setActiveModal(null);
                      triggerToast('OLED Saf Siyah Liquid Glass etkinleştirildi.');
                    }}
                  >
                    Temayı Değiştir: OLED Saf Siyah (#000000) + Liquid Glass
                  </button>
                </div>
              </>
            ) : activeModal.kind === 'ZPL_LABEL' ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h2 style={{ fontSize: '1.02rem' }}>Endüstriyel Termal Barkod / QR Etiket (ZPL II)</h2>
                  <button type="button" className="zk-btn sm ghost" onClick={() => setActiveModal(null)}>
                    Kapat
                  </button>
                </div>
                <pre
                  className="zk-mono"
                  style={{
                    margin: 0,
                    padding: 12,
                    borderRadius: 12,
                    background: 'var(--zk-bg-elevated)',
                    border: '1px solid var(--zk-border)',
                    overflowX: 'auto',
                    fontSize: '0.77rem'
                  }}
                >
                  {zplPreview}
                </pre>
                <button
                  type="button"
                  className="zk-btn primary"
                  onClick={() => {
                    setActiveModal(null);
                    triggerToast('Termal etiket yazdırma kuyruğuna (Spooler) iletildi.');
                  }}
                >
                  <ZaikoSvgIcons.Printer size={16} /> Yazıcı Kuyruğuna Gönder
                </button>
              </>
            ) : (
              <form onSubmit={handleStockModalSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h2 style={{ fontSize: '1.05rem' }}>
                    {activeModal.kind === 'PRODUCT_CREATE'
                      ? 'Yeni Stok Kalemi Oluştur'
                      : activeModal.kind === 'STOCK_RECEIPT'
                        ? `Stok Girişi (Mal Kabul) • ${selectedProduct?.sku}`
                        : activeModal.kind === 'STOCK_ISSUE'
                          ? `Stok Çıkışı (Sarf/Sevk) • ${selectedProduct?.sku}`
                          : `Depolar Arası Transfer • ${selectedProduct?.sku}`}
                  </h2>
                  <button type="button" className="zk-btn sm ghost" onClick={() => setActiveModal(null)}>
                    İptal
                  </button>
                </div>

                {shakeError && (
                  <div className="zk-badge critical" style={{ padding: '8px 12px', whiteSpace: 'normal' }}>
                    {shakeError}
                  </div>
                )}

                {activeModal.kind === 'PRODUCT_CREATE' ? (
                  <>
                    <div>
                      <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>SKU Kodu</label>
                      <input
                        id="input-new-sku"
                        className="zk-input"
                        placeholder="Örn: VLF-550"
                        value={newSku}
                        onChange={(e) => setNewSku(e.target.value)}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Ürün Adı</label>
                      <input
                        id="input-new-name"
                        className="zk-input"
                        placeholder="Örn: Oransal Basınç Valfi"
                        value={newName}
                        onChange={(e) => setNewName(e.target.value)}
                      />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                      <div>
                        <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Açılış Stoğu</label>
                        <input
                          id="input-new-qty"
                          className="zk-input"
                          value={newOpeningQty}
                          onChange={(e) => setNewOpeningQty(e.target.value)}
                        />
                      </div>
                      <div>
                        <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Birim Maliyet (₺)</label>
                        <input
                          id="input-new-cost"
                          className="zk-input"
                          value={newCostMajor}
                          onChange={(e) => setNewCostMajor(e.target.value)}
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label style={{ fontSize: '0.78rem', fontWeight: 600, display: 'block', marginBottom: 4 }}>
                        Ürün / Barkod / QR Seçimi (Klavye + USB HID + Entegre Kamera)
                      </label>
                      <SmartIdentifierInput
                        products={products}
                        apiBaseUrl={coordinator.getApiBaseUrl()}
                        mode={activeModal.kind === 'STOCK_ISSUE' ? 'STOCK_OUT' : 'STOCK_IN'}
                        onSelectCandidate={(cand, src) => {
                          setSelectedPartId(cand.stockItemId);
                          triggerToast(`Barkod/QR seçildi (${src}): ${cand.sku} — miktarı girip onaylayın.`);
                        }}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>
                        Miktar ({selectedProduct?.unitSymbol || 'adet'})
                      </label>
                      <input
                        id="input-op-qty"
                        className="zk-input"
                        value={opQtyText}
                        onChange={(e) => setOpQtyText(e.target.value)}
                      />
                    </div>
                    <div>
                      <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>
                        {activeModal.kind === 'STOCK_TRANSFER' ? 'Kaynak Lokasyon' : 'Depo Lokasyonu'}
                      </label>
                      <select
                        className="zk-select"
                        value={opLocationId}
                        onChange={(e) => setOpLocationId(e.target.value)}
                      >
                        {(snap?.locations || []).map((l: any) => (
                          <option key={l.id} value={l.id}>
                            {l.code} • {l.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    {activeModal.kind === 'STOCK_TRANSFER' && (
                      <div>
                        <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Hedef Lokasyon</label>
                        <select
                          className="zk-select"
                          value={opDestLocationId}
                          onChange={(e) => setOpDestLocationId(e.target.value)}
                        >
                          {(snap?.locations || []).map((l: any) => (
                            <option key={l.id} value={l.id}>
                              {l.code} • {l.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    <div>
                      <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>İşlem Açıklaması (Denetim İzi)</label>
                      <input
                        className="zk-input"
                        value={opReason}
                        onChange={(e) => setOpReason(e.target.value)}
                      />
                    </div>
                  </>
                )}

                <button id="btn-submit-modal-command" type="submit" className="zk-btn primary glass-prominent">
                  Onayla ve Tüm İstemcilerle Eşitle
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Inventory Expansion Modals (Workstreams A–F) */}
      {expansionModal?.kind === 'BULK_INTAKE' && (
        <BulkIntakeWizardModal
          apiBaseUrl={coordinator.getApiBaseUrl()}
          products={products}
          categories={snap?.categories || []}
          locations={snap?.locations || []}
          onClose={() => setExpansionModal(null)}
          onSuccessRefresh={(msg) => {
            coordinator.refreshFromServer().catch(() => {});
            triggerToast(msg);
          }}
        />
      )}
      {expansionModal?.kind === 'SINGLE_ITEM_WIZARD' && (
        <SingleItemCreationWizardModal
          apiBaseUrl={coordinator.getApiBaseUrl()}
          products={products}
          categories={snap?.categories || []}
          locations={snap?.locations || []}
          onClose={() => setExpansionModal(null)}
          onSuccessRefresh={(msg) => {
            coordinator.refreshFromServer().catch(() => {});
            triggerToast(msg);
          }}
          onOpenOpeningStock={(partId) =>
            setExpansionModal({ kind: 'UNIFIED_MOVEMENT', partId, movementType: 'OPENING_BALANCE' })
          }
        />
      )}
      {expansionModal?.kind === 'RICH_DETAIL' && expansionModal.partId && (
        <RichProductDetailModal
          apiBaseUrl={coordinator.getApiBaseUrl()}
          partId={expansionModal.partId}
          onClose={() => setExpansionModal(null)}
          onOpenMovementWizard={(partId, movementType) =>
            setExpansionModal({ kind: 'UNIFIED_MOVEMENT', partId, movementType: movementType || 'STOCK_RECEIPT' })
          }
        />
      )}
      {expansionModal?.kind === 'UNIFIED_MOVEMENT' && (
        <UnifiedMovementAndOcrModal
          apiBaseUrl={coordinator.getApiBaseUrl()}
          products={products}
          categories={snap?.categories || []}
          locations={snap?.locations || []}
          initialPartId={expansionModal.partId}
          initialMovementType={expansionModal.movementType}
          onClose={() => setExpansionModal(null)}
          onSuccessRefresh={(msg) => {
            coordinator.refreshFromServer().catch(() => {});
            triggerToast(msg);
          }}
        />
      )}

      {/* Choreographed Approval Stamp Toast */}
      {approvalToast && (
        <div className="zk-approval-toast glass-liquid" data-liquid-surface="" role="status">
          <ZaikoSvgIcons.CheckAnimated size={24} />
          <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>{approvalToast}</div>
        </div>
      )}
      </div>
    </LiquidGLProvider>
    </NovaVisualProvider>
    </NovaWallpaperProvider>
  );
};
