/**
 * LIQUID GLASS STUDIO — NOVA VISUAL ATELIER X
 * Redesigned From Scratch: Unified AI-Assisted Visual Configuration & Design Wizard
 *
 * 5-Area Coordinated GUI (Section 12):
 *  - Top Command Bar  : Studio Identity, Draft/Applied Status, Mode Switcher, Precision Selector, Human Approval CTA
 *  - 12.1 Left Panel  : Act-Grouped 20-Chapter Adaptive Story Navigation (CH 00 – CH 19)
 *  - 12.2 Center Area : Narrative Hero, Contextual Subsystem Panels (ALL Zaiko features), Adaptive Precision Controls,
 *                       7-Question Knowledge Card, SVG Influence Graph, Impact Lab, 5-Mode Comparison Theatre,
 *                       7-Level Hierarchy & Procedural Node Graph
 *  - 12.3 Right Panel : Expandable Live Preview 2.0 (8 Environments, 12 Modes, Pointer Specular, Fidelity Banner)
 *                       + Contextual 8-Mode AI Copilot (Propose → Simulate → Explain → Compare → Approve → Apply)
 *  - 12.4 Bottom Dock : Branch Switcher, Undo/Redo, Snapshot Vault, Reset, Validation & Transactional Apply
 */
import React, { useMemo, useState } from 'react';
import './atelier-x.css';
import {
  ATELIER_STORY_ACTS,
  ATELIER_STORY_CHAPTERS_20,
  BUILTIN_ATELIER_PARAMETERS,
  createInitialAtelierBranches,
  diffAtelierValues,
  generateAiProposal,
  getAdaptiveChapterBranchNote,
  getDefaultAtelierValues,
  runParameterSweep,
  searchAtelierParameters,
  validateAtelierConfiguration,
  type AtelierAiMode,
  type AtelierAiProposal,
  type AtelierBranch,
  type AtelierConfigValues,
  type AtelierParameterDefinition,
  type AtelierPrecisionMode
} from './atelier-core';
import { AtelierIcons } from './AtelierIcons';
import {
  AtelierInfluenceGraphSvg,
  AtelierPrecisionControl,
  AtelierProceduralNodeGraph,
  AtelierSensitivityCurveSvg
} from './AtelierVisualWidgets';
import {
  AtelierChapterContextualPanel,
  type AtelierWorkspaceBridge
} from './AtelierChapterPanels';
import {
  LiquidGlassStudioPanel,
  type LegibilityReport
} from '../liquid-glass';
import { useNovaVisualEngine } from '../nova-visual-engine/NovaVisualContext';
import { useNovaWallpaperEngine } from '../nova-wallpaper-engine/NovaWallpaperContext';

type CenterWorkspaceMode = 'story' | 'glasscn' | 'impact' | 'compare' | 'nodes' | 'hierarchy' | 'library';
type CompareVisualMode = 'split' | 'side-by-side' | 'overlay' | 'flicker' | 'diff-map';
type PreviewEnvId =
  | 'active-z0'
  | 'dark-obsidian'
  | 'bright-studio'
  | 'high-contrast'
  | 'colorful-aurora'
  | 'photo-detail'
  | 'animated-wave'
  | 'hdr-calib';
type PreviewFidelityId = 'interactive' | 'high-fidelity' | 'production';
type LibraryFilterId = 'all' | 'gpu' | 'animatable' | 'expert';

const PREVIEW_ENVS: Record<PreviewEnvId, { labelTr: string; bgCss: string }> = {
  'active-z0': {
    labelTr: '1. Aktif Z=0 Duvar Kağıdı',
    bgCss: 'radial-gradient(circle at 25% 30%, #0ea5e9 0%, transparent 48%), radial-gradient(circle at 75% 70%, #6366f1 0%, transparent 52%), linear-gradient(135deg, #050814, #0f172a)'
  },
  'dark-obsidian': {
    labelTr: '2. Koyu OLED Obsidyen',
    bgCss: 'radial-gradient(circle at 30% 25%, rgba(148,163,184,0.22), transparent 45%), linear-gradient(145deg, #02040a, #0b1020)'
  },
  'bright-studio': {
    labelTr: '3. Aydınlık Stüdyo',
    bgCss: 'radial-gradient(circle at 20% 20%, #bae6fd, transparent 48%), linear-gradient(135deg, #e2e8f0, #cbd5e1)'
  },
  'high-contrast': {
    labelTr: '4. Yüksek Kontrast Izgara',
    bgCss: 'repeating-linear-gradient(45deg, #0f172a 0px, #0f172a 14px, #38bdf8 14px, #38bdf8 18px)'
  },
  'colorful-aurora': {
    labelTr: '5. Renkli Aurora',
    bgCss: 'radial-gradient(circle at 20% 30%, #ec4899, transparent 48%), radial-gradient(circle at 80% 70%, #14b8a6, transparent 50%), #090d16'
  },
  'photo-detail': {
    labelTr: '6. Detaylı Mimari Doku',
    bgCss: 'repeating-linear-gradient(0deg, rgba(255,255,255,0.08) 0 1px, transparent 1px 16px), repeating-linear-gradient(90deg, rgba(255,255,255,0.08) 0 1px, transparent 1px 16px), linear-gradient(135deg, #1e293b, #0f172a)'
  },
  'animated-wave': {
    labelTr: '7. Hareketli Dalga Sahnesi',
    bgCss: 'conic-gradient(from 120deg at 50% 50%, #0284c7, #312e81, #0f766e, #0284c7)'
  },
  'hdr-calib': {
    labelTr: '8. HDR / P3 Ton Ölçeği',
    bgCss: 'linear-gradient(90deg, #020617 0%, #1e293b 22%, #0284c7 45%, #38bdf8 68%, #f8fafc 100%)'
  }
};

const PREVIEW_MODES_12 = [
  '1. Full Desktop', '2. Wallpaper Only', '3. Glass Components', '4. Material Studio',
  '5. Optical Laboratory', '6. Lighting Studio', '7. Geometry', '8. Motion Timeline',
  '9. Interaction Simulation', '10. Render Diagnostics', '11. Multi-Display', '12. A/B Experiment'
];

const AI_MODES_8: Array<{ id: AtelierAiMode; label: string }> = [
  { id: 'recommend', label: 'Recommend' },
  { id: 'explain', label: 'Explain' },
  { id: 'build', label: 'Build' },
  { id: 'diagnose', label: 'Diagnose' },
  { id: 'compare', label: 'Compare' },
  { id: 'optimize', label: 'Optimize' },
  { id: 'teach', label: 'Teach' },
  { id: 'experiment', label: 'Experiment' }
];

const FIDELITY_NOTES: Record<PreviewFidelityId, string> = {
  interactive: 'Hızlı etkileşimli önizleme — düşük örnekleme yaklaşımı (üretim çıktısıyla birebir değildir).',
  'high-fidelity': 'Yüksek sadakatli karşılaştırma önizlemesi — dengeli optik yaklaşım.',
  production: 'Üretim Sadakati — Nova Visual Engine X & Z=0 çalışma zamanı değerleriyle eşdeğer.'
};

const STORY_STEPS_10 = [
  '1. Anlatı', '2. Hedef', '3. Analiz', '4. Açıklama', '5. Kontroller',
  '6. AI Rehber', '7. Deney', '8. Kıyasla', '9. Doğrula', '10. Onay'
];

export const NovaVisualAtelierStudio: React.FC<{
  workspace?: AtelierWorkspaceBridge;
  onNotify?: (msg: string) => void;
}> = ({ workspace, onNotify }) => {
  const visual = useNovaVisualEngine();
  const wallpaper = useNovaWallpaperEngine();

  // Extensible Schema-Driven Parameter Registry (supports live plugin registration without wizard rewrite!)
  const [registry, setRegistry] = useState<AtelierParameterDefinition[]>(() => BUILTIN_ATELIER_PARAMETERS);

  // Strict Draft vs Applied Isolation (Section 1.1.4 & 16 — Active Desktop Protected Until Explicit Approval!)
  const [appliedValues, setAppliedValues] = useState<AtelierConfigValues>(() =>
    getDefaultAtelierValues(BUILTIN_ATELIER_PARAMETERS)
  );
  const [draftValues, setDraftValues] = useState<AtelierConfigValues>(() =>
    getDefaultAtelierValues(BUILTIN_ATELIER_PARAMETERS)
  );
  const [draftPast, setDraftPast] = useState<AtelierConfigValues[]>([]);
  const [draftFuture, setDraftFuture] = useState<AtelierConfigValues[]>([]);
  const [lockedParams, setLockedParams] = useState<Record<string, boolean>>({});
  const [branches, setBranches] = useState<AtelierBranch[]>(() =>
    createInitialAtelierBranches(getDefaultAtelierValues(BUILTIN_ATELIER_PARAMETERS))
  );
  const [snapshots, setSnapshots] = useState<Array<{ id: string; label: string; values: AtelierConfigValues }>>([]);

  // Navigation & Workspace State
  const [activeChapterIdx, setActiveChapterIdx] = useState<number>(7); // Start at CH 07 Optical Laboratory
  const [visitedChapters, setVisitedChapters] = useState<number[]>([0, 7]);
  const [centerMode, setCenterMode] = useState<CenterWorkspaceMode>('story');
  const [selectedParamId, setSelectedParamId] = useState<string>('glass.material.ior');
  const [precisionMode, setPrecisionMode] = useState<AtelierPrecisionMode>('fine');
  const [customStep, setCustomStep] = useState<number>(0.005);
  const [discoveryQuery, setDiscoveryQuery] = useState<string>('');
  const [libraryFilter, setLibraryFilter] = useState<LibraryFilterId>('all');
  const [impactCustomVal, setImpactCustomVal] = useState<string>('');

  // Live Preview 2.0 State
  const [previewEnv, setPreviewEnv] = useState<PreviewEnvId>('active-z0');
  const [previewModeLabel, setPreviewModeLabel] = useState<string>(PREVIEW_MODES_12[4]);
  const [previewFidelity, setPreviewFidelity] = useState<PreviewFidelityId>('high-fidelity');
  const [simState, setSimState] = useState<string>('idle');
  const [previewExpanded, setPreviewExpanded] = useState<boolean>(false);
  const [pointerNorm, setPointerNorm] = useState<{ x: number; y: number }>({ x: 0.5, y: 0.35 });

  // Comparison Theatre State (5 Visual Modes)
  const [compareBranchAId, setCompareBranchAId] = useState<string>('branch_a_crystal');
  const [compareBranchBId, setCompareBranchBId] = useState<string>('branch_b_obsidian');
  const [compareMode, setCompareMode] = useState<CompareVisualMode>('split');
  const [compareSplitPct, setCompareSplitPct] = useState<number>(50);
  const [flickerShowB, setFlickerShowB] = useState<boolean>(false);

  // AI Copilot State (can be disabled — Section 2.1)
  const [aiEnabled, setAiEnabled] = useState<boolean>(true);
  const [aiMode, setAiMode] = useState<AtelierAiMode>('recommend');
  const [aiPrompt, setAiPrompt] = useState<string>(
    'Cam daha berrak, daha az sütlü ve hafif daha yansıtıcı olsun, duvar kağıdı detayını kaybetmesin'
  );
  const [activeProposal, setActiveProposal] = useState<AtelierAiProposal | null>(null);

  const notify = (msg: string) => onNotify?.(msg);

  const activeChapter = ATELIER_STORY_CHAPTERS_20[activeChapterIdx] || ATELIER_STORY_CHAPTERS_20[0];
  const selectedParam = useMemo(
    () => registry.find((p) => p.id === selectedParamId) || registry[0],
    [registry, selectedParamId]
  );

  const validation = useMemo(
    () =>
      validateAtelierConfiguration(draftValues, registry, {
        hasHdrDisplay: false,
        hasWebGpu: visual.hardware.webgpu
      }),
    [draftValues, registry, visual.hardware.webgpu]
  );

  const pendingDiffs = useMemo(
    () => diffAtelierValues(appliedValues, draftValues, registry),
    [appliedValues, draftValues, registry]
  );

  const visibleChapterParams = useMemo(() => {
    let base = discoveryQuery.trim() ? searchAtelierParameters(discoveryQuery, registry) : registry;
    if (!discoveryQuery.trim() && centerMode === 'story') {
      const focus = activeChapter.categoryFocus;
      if (focus !== 'overview' && focus !== 'comparison' && focus !== 'validation') {
        const exact = base.filter((p) => p.category === focus);
        if (exact.length > 0) base = exact;
      }
    }
    if (libraryFilter === 'gpu') base = base.filter((p) => p.performanceSensitive);
    if (libraryFilter === 'animatable') base = base.filter((p) => p.animatable);
    if (libraryFilter === 'expert') base = base.filter((p) => p.expertOnly);
    return base;
  }, [activeChapter.categoryFocus, centerMode, discoveryQuery, libraryFilter, registry]);

  const parsedCustomImpact = impactCustomVal.trim() !== '' && !Number.isNaN(Number(impactCustomVal))
    ? Number(impactCustomVal)
    : undefined;

  const impactSamples = useMemo(
    () => runParameterSweep(selectedParam, draftValues[selectedParam.id] ?? selectedParam.defaultValue, parsedCustomImpact),
    [draftValues, parsedCustomImpact, selectedParam]
  );

  const goToChapter = (idx: number) => {
    const clamped = Math.max(0, Math.min(ATELIER_STORY_CHAPTERS_20.length - 1, idx));
    setActiveChapterIdx(clamped);
    setVisitedChapters((prev) => (prev.includes(clamped) ? prev : [...prev, clamped]));
    const ch = ATELIER_STORY_CHAPTERS_20[clamped];
    if (ch.categoryFocus === 'comparison') setCenterMode('compare');
    else setCenterMode('story');
  };

  const commitDraftValues = (next: AtelierConfigValues) => {
    setDraftPast((p) => [...p.slice(-24), draftValues]);
    setDraftFuture([]);
    setDraftValues(next);
  };

  const setDraftParam = (paramId: string, rawVal: number) => {
    if (lockedParams[paramId]) return;
    const def = registry.find((p) => p.id === paramId);
    if (!def) return;
    const clamped = Number(Math.max(def.min, Math.min(def.max, rawVal)).toFixed(def.displayPrecision));
    commitDraftValues({ ...draftValues, [paramId]: clamped });
  };

  const undoDraft = () => {
    if (draftPast.length === 0) return;
    const prev = draftPast[draftPast.length - 1];
    setDraftFuture((f) => [draftValues, ...f.slice(0, 24)]);
    setDraftPast((p) => p.slice(0, -1));
    setDraftValues(prev);
  };

  const redoDraft = () => {
    if (draftFuture.length === 0) return;
    const next = draftFuture[0];
    setDraftPast((p) => [...p.slice(-24), draftValues]);
    setDraftFuture((f) => f.slice(1));
    setDraftValues(next);
  };

  const syncDraftFromEngines = () => {
    const m = visual.config.material;
    commitDraftValues({
      ...draftValues,
      'glass.material.ior': Number(m.ior.toFixed(4)),
      'glass.material.roughness': Number((m.roughness / 100).toFixed(3)),
      'glass.material.opacity': Number((m.opacity / 100).toFixed(3)),
      'glass.material.transmission': Number((m.transmission / 100).toFixed(3)),
      'glass.material.metalness': Number((m.metalness / 100).toFixed(3)),
      'glass.material.thickness': m.thickness,
      'glass.blur.radius': m.blurRadius,
      'glass.optical.dispersion': Number((m.dispersion / 100).toFixed(3))
    });
  };

  /** Transactional Commit: Only applies Draft to Active Desktop on explicit user approval! */
  const applyDraftToActiveDesktop = (valuesToApply: AtelierConfigValues = draftValues) => {
    const check = validateAtelierConfiguration(valuesToApply, registry);
    if (!check.valid) {
      notify('Geçersiz parametre değeri var — uygulama engellendi');
      return;
    }

    visual.patchMaterial({
      ior: valuesToApply['glass.material.ior'] ?? 1.52,
      roughness: Math.round((valuesToApply['glass.material.roughness'] ?? 0.12) * 100),
      blurRadius: Math.round(valuesToApply['glass.blur.radius'] ?? 20),
      opacity: Math.round((valuesToApply['glass.material.opacity'] ?? 0.68) * 100),
      transparency: Math.round((1 - (valuesToApply['glass.material.opacity'] ?? 0.68)) * 100),
      transmission: Math.round((valuesToApply['glass.material.transmission'] ?? 0.78) * 100),
      metalness: Math.round((valuesToApply['glass.material.metalness'] ?? 0.08) * 100),
      thickness: Math.round(valuesToApply['glass.material.thickness'] ?? 12),
      dispersion: Math.round((valuesToApply['glass.optical.dispersion'] ?? 0.18) * 100)
    });
    visual.patchEdge({
      borderWidth: valuesToApply['glass.edge.width'] ?? 1.0,
      cornerRadius: Math.round(valuesToApply['glass.geometry.corner_radius'] ?? 18)
    });
    visual.patchLighting({
      fresnelStrength: Math.round((valuesToApply['glass.optical.fresnel.power'] ?? 0.58) * 100),
      reflectionIntensity: Math.round((valuesToApply['glass.optical.reflection.intensity'] ?? 0.55) * 100),
      lightDirection: Math.round(valuesToApply['lighting.direction_deg'] ?? 135),
      lightTemperature: Math.round(valuesToApply['lighting.kelvin'] ?? 6200)
    });
    visual.patchDepth({
      elevation: Math.round(valuesToApply['glass.depth.elevation'] ?? 18)
    });
    visual.patchAnimation({
      springStiffness: Math.round(valuesToApply['motion.spring.stiffness'] ?? 260),
      animationSpeed: valuesToApply['motion.duration_scale'] ?? 1.0
    });
    wallpaper.patchEffects({
      exposure: Math.round(valuesToApply['wallpaper.color.exposure'] ?? 0),
      contrast: Math.round(valuesToApply['wallpaper.color.contrast'] ?? 100),
      saturation: Math.round(valuesToApply['wallpaper.color.saturation'] ?? 100),
      vignette: Math.round(valuesToApply['wallpaper.color.vignette'] ?? 0)
    });

    setAppliedValues({ ...valuesToApply });
    setDraftValues({ ...valuesToApply });
    notify('Onaylanan Liquid Glass Studio · Atelier X yapılandırması aktif masaüstüne uygulandı (Grensiz & Glowsuz)');
  };

  const handleRunAiCopilot = (overridePrompt?: string) => {
    const promptToUse = overridePrompt ?? aiPrompt;
    const proposal = generateAiProposal({
      prompt: promptToUse,
      mode: aiMode,
      currentValues: draftValues,
      selectedParameterId: selectedParam.id,
      registry
    });
    setActiveProposal(proposal);
    notify(`AI Copilot öneri seti oluşturdu (${proposal.changes.length} değişiklik — insan onayı bekliyor)`);
  };

  const handleSimulateProposalInDraft = () => {
    if (!activeProposal) return;
    const next = { ...draftValues };
    for (const ch of activeProposal.changes) next[ch.parameter] = ch.proposed;
    commitDraftValues(next);
    notify('AI önerisi Taslak/Önizleme dalında simüle edildi (Aktif masaüstü hâlâ korunuyor)');
  };

  const handleApproveAndApplyProposal = () => {
    if (!activeProposal) return;
    const next = { ...draftValues };
    for (const ch of activeProposal.changes) next[ch.parameter] = ch.proposed;
    applyDraftToActiveDesktop(next);
    setActiveProposal(null);
  };

  const handleRegisterSampleExtensionParam = () => {
    const extId = 'plugin.caustics.focus_sharpness';
    if (registry.some((p) => p.id === extId)) {
      notify('Eklenti parametresi zaten kayıtlı');
      return;
    }
    const extParam: AtelierParameterDefinition = {
      id: extId,
      name: 'Caustic Focus Sharpness (Plugin)',
      nameTr: 'Kostik Odak Keskinliği (Eklenti)',
      category: 'optical',
      engine: 'ExtensionPlugin',
      type: 'normalized_float',
      defaultValue: 0.35,
      min: 0,
      max: 1,
      recommendedMin: 0.15,
      recommendedMax: 0.65,
      standardStep: 0.05,
      fineStep: 0.01,
      ultraStep: 0.001,
      displayPrecision: 3,
      unit: 'norm',
      mapping: 'linear',
      scopes: ['global', 'component'],
      dependencies: [
        { targetParamId: 'glass.material.ior', relation: 'direct-dependency', noteTr: 'Eklenti parametresi çekirdek IOR’a bağlandı' }
      ],
      animatable: true,
      comparisonSupported: true,
      performanceSensitive: true,
      keywords: ['plugin', 'eklenti', 'caustics', 'kostik'],
      explanation: {
        whatIsItTr: 'Extension & Plugin Engine tarafından dinamik olarak kaydedilen özel optik parametre.',
        whatItControlsTr: 'Sihirbazı yeniden yazmadan yeni motor parametrelerinin şema-tabanlı kontrolünü gösterir.',
        increaseEffectTr: 'Kostik odak çizgileri keskinleşir.',
        decreaseEffectTr: 'Daha yumuşak optik yayılım elde edilir.',
        affectedSystems: ['Extension SDK', 'Optical Engine'],
        outputDeltaTr: 'Eklenti shader uniformunu anlık günceller.',
        performanceImpactTr: 'Tahmini düşük-orta shader maliyeti.'
      }
    };
    setRegistry((prev) => [...prev, extParam]);
    setDraftValues((prev) => ({ ...prev, [extId]: extParam.defaultValue }));
    setAppliedValues((prev) => ({ ...prev, [extId]: extParam.defaultValue }));
    setSelectedParamId(extId);
    setActiveChapterIdx(7);
    setCenterMode('story');
    notify('Yeni eklenti parametresi şema kaydına eklendi (Sihirbaz yeniden yazılmadan!)');
  };

  const getActiveStep = (p: AtelierParameterDefinition) => {
    if (precisionMode === 'standard') return p.standardStep;
    if (precisionMode === 'fine') return p.fineStep;
    if (precisionMode === 'ultra') return p.ultraStep;
    return Math.max(0.0001, customStep);
  };

  const branchA = branches.find((b) => b.id === compareBranchAId) || branches[0];
  const branchB = branches.find((b) => b.id === compareBranchBId) || branches[1];
  const branchDiffs = useMemo(
    () => diffAtelierValues(branchA.values, branchB.values, registry),
    [branchA, branchB, registry]
  );

  // Live Preview 2.0 computed draft optics (NEVER mutates active desktop until Apply!)
  const draftOpacity = draftValues['glass.material.opacity'] ?? 0.68;
  const draftBlur = draftValues['glass.blur.radius'] ?? 20;
  const draftFresnel = draftValues['glass.optical.fresnel.power'] ?? 0.58;
  const draftElevation = draftValues['glass.depth.elevation'] ?? 18;
  const draftRadius = draftValues['glass.geometry.corner_radius'] ?? 18;
  const draftEdgeWidth = draftValues['glass.edge.width'] ?? 1.0;
  const draftExposure = draftValues['wallpaper.color.exposure'] ?? 0;
  const draftContrast = draftValues['wallpaper.color.contrast'] ?? 100;
  const draftSaturation = draftValues['wallpaper.color.saturation'] ?? 100;
  const draftParallax = draftValues['glass.depth.parallax'] ?? 0.25;
  const draftSpeed = draftValues['motion.duration_scale'] ?? 1.0;

  const pxShift = (pointerNorm.x - 0.5) * 18 * draftParallax;
  const pyShift = (pointerNorm.y - 0.5) * 14 * draftParallax;

  const simTransform =
    simState === 'hover'
      ? `translate3d(${pxShift.toFixed(1)}px, ${(pyShift - 3).toFixed(1)}px, 0) scale(1.018)`
      : simState === 'press'
        ? `translate3d(${pxShift.toFixed(1)}px, ${pyShift.toFixed(1)}px, 0) scale(0.972)`
        : simState === 'drag'
          ? `translate3d(${(pxShift + 9).toFixed(1)}px, ${(pyShift - 6).toFixed(1)}px, 0) rotate(-1.2deg)`
          : `translate3d(${pxShift.toFixed(1)}px, ${pyShift.toFixed(1)}px, 0)`;

  const progressPct = Math.round((visitedChapters.length / ATELIER_STORY_CHAPTERS_20.length) * 100);

  return (
    <section
      className="atelier-root glass-liquid glass-illuminate"
      data-liquid-surface=""
      aria-label="Liquid Glass Studio — Nova Visual Atelier X"
    >
      {/* ===== 1. TOP STUDIO COMMAND BAR ===== */}
      <header className="atelier-topbar">
        <div>
          <div className="atelier-brand-row">
            <span className="atelier-pill sky">
              <AtelierIcons.Spark size={12} />
              LIQUID GLASS STUDIO · ATELIER X
            </span>
            <span className="atelier-pill emerald">
              <AtelierIcons.Shield size={12} />
              GLASSCN + LIQUIDGL · SAF ŞEFFAF CAM · GRENSİZ
            </span>
            <span
              id="atelier-draft-badge"
              className={`atelier-pill ${pendingDiffs.length > 0 ? 'amber' : ''}`}
              role="status"
              aria-live="polite"
            >
              {pendingDiffs.length > 0
                ? `TASLAK: ${pendingDiffs.length} Bekleyen Değişiklik (Aktif Masaüstü Korunuyor)`
                : 'SENKRON (Taslak = Aktif Masaüstü)'}
            </span>
          </div>
          <h2 className="atelier-title">
            Liquid Glass Studio · Nova Visual Atelier X
          </h2>
          <p className="atelier-subtitle">
            Glasscn 109-Primitif + liquidGL v3 WebGPU/WebGL2 · 20 Bölüm · {registry.length} Parametre · 48 Materyal · Z=0 Doğrudan Duvar Kağıdı · AI Copilot
          </p>
        </div>

        <div className="atelier-topbar-actions">
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.75rem', cursor: 'pointer', color: 'var(--glass-label-secondary)' }}>
            <input type="checkbox" checked={aiEnabled} onChange={(e) => setAiEnabled(e.target.checked)} />
            AI Copilot {aiEnabled ? 'Aktif' : 'Kapalı'}
          </label>
          <button
            id="btn-atelier-register-plugin"
            type="button"
            className="zk-btn ghost sm"
            onClick={handleRegisterSampleExtensionParam}
          >
            <AtelierIcons.Plus size={13} /> Eklenti Parametresi
          </button>
          <button
            id="btn-atelier-apply-desktop"
            type="button"
            className="zk-btn primary sm"
            disabled={!validation.valid}
            onClick={() => applyDraftToActiveDesktop()}
          >
            <AtelierIcons.Check size={14} /> Onayla &amp; Masaüstüne Uygula
          </button>
        </div>
      </header>

      {/* ===== 2. WORKSPACE MODE STRIP + PRECISION SELECTOR ===== */}
      <div className="atelier-mode-strip">
        <div className="atelier-mode-tabs" role="tablist" aria-label="Atelier X Çalışma Alanları">
          {(
            [
              { id: 'story', label: 'Hikaye Sihirbazı (20)', icon: AtelierIcons.Story },
              { id: 'glasscn', label: 'Glasscn + liquidGL', icon: AtelierIcons.Spark },
              { id: 'impact', label: 'Impact Lab', icon: AtelierIcons.Impact },
              { id: 'compare', label: `Tiyatro (${branches.length})`, icon: AtelierIcons.Compare },
              { id: 'nodes', label: 'Düğüm Grafiği', icon: AtelierIcons.Nodes },
              { id: 'hierarchy', label: 'Hiyerarşi (7)', icon: AtelierIcons.Layers },
              { id: 'library', label: `Kütüphane (${validation.findings.length})`, icon: AtelierIcons.Search }
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                id={`atelier-tab-${t.id}`}
                role="tab"
                aria-selected={centerMode === t.id}
                type="button"
                className={`atelier-mode-btn ${centerMode === t.id ? 'active' : ''}`}
                onClick={() => setCenterMode(t.id)}
              >
                <Icon size={14} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: '0.68rem', color: '#94a3b8', fontWeight: 700 }}>HASSASİYET:</span>
          <div className="atelier-segmented" role="group" aria-label="Sayısal hassasiyet modu">
            {(['standard', 'fine', 'ultra', 'custom'] as AtelierPrecisionMode[]).map((pm) => (
              <button
                key={pm}
                id={`btn-precision-${pm}`}
                type="button"
                className={`atelier-seg-btn ${precisionMode === pm ? 'active' : ''}`}
                onClick={() => setPrecisionMode(pm)}
              >
                {pm === 'standard' ? 'Std' : pm === 'fine' ? 'Fine' : pm === 'ultra' ? 'Ultra' : 'Özel'}
              </button>
            ))}
          </div>
          {precisionMode === 'custom' && (
            <input
              type="number"
              className="zk-input atelier-mono"
              style={{ width: 76, fontSize: '0.73rem', padding: '4px 6px' }}
              step={0.001}
              min={0.0001}
              value={customStep}
              onChange={(e) => setCustomStep(Number(e.target.value) || 0.001)}
              aria-label="Özel hassasiyet adımı"
            />
          )}
        </div>
      </div>

      {/* ===== 3. COORDINATED 5-AREA ATELIER SHELL ===== */}
      <div className={`atelier-shell ${previewExpanded ? 'preview-expanded' : ''}`}>
        {/* ----- 12.1 LEFT PANEL: ACT-GROUPED 20-CHAPTER ADAPTIVE STORY RAIL ----- */}
        <aside className="atelier-surface atelier-story-rail" aria-label="20 Bölümlü Adaptif Hikaye Navigasyonu">
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.76rem' }}>
              <strong>Hikaye Sihirbazı</strong>
              <span className="atelier-mono" style={{ color: '#7dd3fc', fontSize: '0.7rem' }}>
                {visitedChapters.length}/20 · %{progressPct}
              </span>
            </div>
            <div className="atelier-progress-track">
              <div className="atelier-progress-fill" style={{ width: `${progressPct}%` }} />
            </div>
          </div>

          {ATELIER_STORY_ACTS.map((act) => {
            const actChapters = ATELIER_STORY_CHAPTERS_20.filter((c) => c.actId === act.id);
            return (
              <div key={act.id} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                <div className="atelier-act-heading">{act.titleTr}</div>
                {actChapters.map((ch) => {
                  const isCurrent = activeChapterIdx === ch.index;
                  const isVisited = visitedChapters.includes(ch.index) && !isCurrent;
                  const branchNote = getAdaptiveChapterBranchNote(ch.index, wallpaper.activeWallpaper.contentType);
                  return (
                    <button
                      key={ch.code}
                      id={`btn-chapter-${ch.index}`}
                      type="button"
                      className={`atelier-chapter-btn ${isCurrent ? 'active' : ''} ${isVisited ? 'visited' : ''}`}
                      onClick={() => goToChapter(ch.index)}
                    >
                      <span className="atelier-chapter-dot atelier-mono">
                        {isVisited ? <AtelierIcons.Check size={11} /> : String(ch.index).padStart(2, '0')}
                      </span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: '0.73rem', fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {ch.titleTr}
                        </div>
                        {branchNote.status === 'ADAPTED' && (
                          <div style={{ fontSize: '0.58rem', color: '#7dd3fc' }}>ADAPTİF DAL</div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            );
          })}
        </aside>

        {/* ----- 12.2 CENTER PANEL: INTERACTIVE CONFIGURATION WORKSPACE ----- */}
        <div className="atelier-center">
          {/* Natural-Language Parameter Discovery Bar (Section 13) */}
          <div className="atelier-surface" style={{ padding: '10px 12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', flex: 1, minWidth: 210 }}>
                <input
                  id="input-atelier-param-search"
                  type="search"
                  className="zk-input"
                  style={{ width: '100%', paddingLeft: 10, fontSize: '0.78rem' }}
                  placeholder='Doğal dille ara ("cam daha az bulanık", "kenar yansıması", "derinlik", "kırılma")...'
                  value={discoveryQuery}
                  onChange={(e) => {
                    setDiscoveryQuery(e.target.value);
                    if (e.target.value.trim() && centerMode !== 'story' && centerMode !== 'library') {
                      setCenterMode('story');
                    }
                  }}
                />
              </div>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {(
                  [
                    { id: 'all', label: 'Tümü' },
                    { id: 'gpu', label: 'GPU Duyarlı' },
                    { id: 'animatable', label: 'Animasyonlu' },
                    { id: 'expert', label: 'Uzman' }
                  ] as const
                ).map((flt) => (
                  <button
                    key={flt.id}
                    type="button"
                    className={`atelier-icon-btn ${libraryFilter === flt.id ? 'active' : ''}`}
                    onClick={() => setLibraryFilter(flt.id)}
                  >
                    {flt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* ===== MODE 1: 20-CHAPTER STORY WIZARD ===== */}
          {centerMode === 'story' && (
            <>
              {/* Narrative Chapter Hero Banner + Prev/Next Wizard Controls */}
              <div className="atelier-chapter-hero">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                    <span className="atelier-pill sky atelier-mono">{activeChapter.code} · {activeChapter.title}</span>
                    <span className="atelier-pill">
                      {getAdaptiveChapterBranchNote(activeChapter.index, wallpaper.activeWallpaper.contentType).badgeTr}
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 5 }}>
                    <button
                      type="button"
                      className="atelier-icon-btn"
                      disabled={activeChapterIdx === 0}
                      onClick={() => goToChapter(activeChapterIdx - 1)}
                    >
                      <AtelierIcons.ChevronLeft size={13} /> Önceki
                    </button>
                    <button
                      type="button"
                      className="atelier-icon-btn active"
                      disabled={activeChapterIdx === ATELIER_STORY_CHAPTERS_20.length - 1}
                      onClick={() => goToChapter(activeChapterIdx + 1)}
                    >
                      Sonraki <AtelierIcons.ChevronRight size={13} />
                    </button>
                  </div>
                </div>

                <div>
                  <h3 style={{ margin: '2px 0 3px', fontSize: '1.02rem', color: '#f8fafc' }}>{activeChapter.titleTr}</h3>
                  <p style={{ margin: 0, fontSize: '0.76rem', color: '#cbd5e1', lineHeight: 1.45 }}>
                    <em>“{activeChapter.storyTr}”</em> — <strong>Hedef:</strong> {activeChapter.goalTr}
                  </p>
                </div>

                <div className="atelier-journey-dots" aria-label="Bölüm akış adımları">
                  {STORY_STEPS_10.map((stepLabel, i) => (
                    <span key={stepLabel} className={`atelier-journey-step ${i <= 5 ? 'done' : ''}`}>
                      {stepLabel}
                    </span>
                  ))}
                </div>
              </div>

              {/* Chapter-Specific Unified Feature Panel (All 20 Chapters wired to Real Engines!) */}
              <AtelierChapterContextualPanel
                chapterIndex={activeChapterIdx}
                workspace={workspace}
                simState={simState}
                onSelectSimState={setSimState}
                onTriggerDirectionPrompt={(prompt) => {
                  setAiPrompt(prompt);
                  setAiMode('build');
                  handleRunAiCopilot(prompt);
                }}
                onSyncDraftFromEngines={syncDraftFromEngines}
                validation={validation}
                onNotify={notify}
              />

              {/* Adaptive Fine-Grained Precision Parameter Controls */}
              {visibleChapterParams.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {visibleChapterParams.map((param) => (
                    <AtelierPrecisionControl
                      key={param.id}
                      param={param}
                      value={draftValues[param.id] ?? param.defaultValue}
                      appliedValue={appliedValues[param.id] ?? param.defaultValue}
                      step={getActiveStep(param)}
                      precisionMode={precisionMode}
                      isSelected={selectedParam.id === param.id}
                      isLocked={Boolean(lockedParams[param.id])}
                      onSelect={() => setSelectedParamId(param.id)}
                      onChange={(nextVal) => setDraftParam(param.id, nextVal)}
                      onToggleLock={() => setLockedParams((prev) => ({ ...prev, [param.id]: !prev[param.id] }))}
                      onReset={() => setDraftParam(param.id, param.defaultValue)}
                      onOpenImpact={() => {
                        setSelectedParamId(param.id);
                        setCenterMode('impact');
                      }}
                    />
                  ))}
                </div>
              )}

              {/* Section 5: 7-Question Parameter Knowledge Card + Interactive SVG Influence Graph */}
              <div className="atelier-surface">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                  <strong style={{ fontSize: '0.86rem' }}>
                    5. Parametre Bilgi Kartı (7 Soru): {selectedParam.nameTr}
                  </strong>
                  <div style={{ display: 'flex', gap: 5 }}>
                    <span className="atelier-pill sky">{selectedParam.engine}</span>
                    <span className="atelier-pill atelier-mono">{selectedParam.type}</span>
                  </div>
                </div>

                <div className="atelier-knowledge-grid">
                  <div className="atelier-q-cell"><strong>1. Nedir?</strong>{selectedParam.explanation.whatIsItTr}</div>
                  <div className="atelier-q-cell"><strong>2. Neyi Kontrol Eder?</strong>{selectedParam.explanation.whatItControlsTr}</div>
                  <div className="atelier-q-cell"><strong>3. Artırıldığında (+)</strong>{selectedParam.explanation.increaseEffectTr}</div>
                  <div className="atelier-q-cell"><strong>4. Azaltıldığında (−)</strong>{selectedParam.explanation.decreaseEffectTr}</div>
                  <div className="atelier-q-cell"><strong>5. Beklenen Çıktı Farkı</strong>{selectedParam.explanation.outputDeltaTr}</div>
                  <div className="atelier-q-cell"><strong>6. Performans Etkisi</strong>{selectedParam.explanation.performanceImpactTr}</div>
                </div>

                <div style={{ marginTop: 10 }}>
                  <strong style={{ fontSize: '0.75rem', color: '#7dd3fc' }}>
                    7. Etkilenen Sistemler ({selectedParam.explanation.affectedSystems.join(' · ')}) &amp; Etki Grafiği:
                  </strong>
                  <AtelierInfluenceGraphSvg
                    param={selectedParam}
                    registry={registry}
                    onSelectParamId={(id) => setSelectedParamId(id)}
                  />
                </div>
              </div>
            </>
          )}

          {/* ===== MODE 2: IMPACT LAB — 4-POINT SWEEP + SENSITIVITY CURVE ===== */}
          {centerMode === 'impact' && (
            <div className="atelier-surface">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '0.96rem' }}>8. Impact Lab — Kontrollü 4-Noktalı Parametre Taraması</h3>
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                    Sabit duvar kağıdı karesi, sabit ışık ve sabit geometri altında tek parametre değişiminin görsel &amp; süre farkı
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                  <select
                    className="zk-select"
                    style={{ width: 215 }}
                    value={selectedParam.id}
                    onChange={(e) => {
                      setSelectedParamId(e.target.value);
                      setImpactCustomVal('');
                    }}
                    aria-label="Impact Lab parametresi"
                  >
                    {registry.map((p) => (
                      <option key={p.id} value={p.id}>{p.nameTr}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    className="zk-input atelier-mono"
                    style={{ width: 95, fontSize: '0.75rem' }}
                    placeholder="Özel Test C"
                    value={impactCustomVal}
                    onChange={(e) => setImpactCustomVal(e.target.value)}
                    aria-label="Özel Test C değeri"
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 9 }}>
                {impactSamples.map((samp) => (
                  <div
                    key={samp.label}
                    style={{
                      padding: 10,
                      borderRadius: 13,
                      background: 'rgba(2, 6, 23, 0.5)',
                      border: `1px solid ${samp.deltaFromCurrent === 0 ? 'rgba(56,189,248,0.5)' : 'rgba(226,238,255,0.1)'}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 7
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: '0.76rem' }}>{samp.label}</strong>
                      <span className="atelier-mono" style={{ fontSize: '0.76rem', color: '#7dd3fc' }}>
                        {samp.value} {selectedParam.unit}
                      </span>
                    </div>

                    <div
                      style={{
                        height: 68,
                        borderRadius: 10,
                        background: PREVIEW_ENVS[previewEnv].bgCss,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 8
                      }}
                    >
                      <div
                        style={{
                          width: '86%',
                          height: 44,
                          borderRadius: Math.min(20, draftRadius),
                          background: `rgba(11,16,32,${selectedParam.id === 'glass.material.opacity' ? samp.value : draftOpacity})`,
                          backdropFilter: `blur(${selectedParam.id === 'glass.blur.radius' ? samp.value : draftBlur}px)`,
                          border: `${draftEdgeWidth}px solid rgba(226,238,255,${selectedParam.id === 'glass.optical.fresnel.power' ? samp.value : draftFresnel})`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '0.68rem',
                          color: '#f8fafc',
                          fontWeight: 700
                        }}
                      >
                        Δ {samp.deltaFromCurrent >= 0 ? `+${samp.deltaFromCurrent}` : samp.deltaFromCurrent} · Piksel ~%{samp.estimatedPixelDeltaPct}
                      </div>
                    </div>

                    <div style={{ fontSize: '0.69rem', color: '#94a3b8', lineHeight: 1.4 }}>{samp.visualNoteTr}</div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto' }}>
                      <span className="atelier-mono" style={{ fontSize: '0.64rem', color: '#cbd5e1' }}>
                        Tahmini: {samp.estimatedFrameDeltaMs >= 0 ? `+${samp.estimatedFrameDeltaMs}` : samp.estimatedFrameDeltaMs} ms
                      </span>
                      <button
                        type="button"
                        className="atelier-icon-btn"
                        onClick={() => {
                          setDraftParam(selectedParam.id, samp.value);
                          notify(`Impact testi taslağa alındı: ${selectedParam.nameTr} = ${samp.value}`);
                        }}
                      >
                        Taslağa Al
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <AtelierSensitivityCurveSvg
                param={selectedParam}
                currentValue={draftValues[selectedParam.id] ?? selectedParam.defaultValue}
                onSelectValue={(v) => {
                  setDraftParam(selectedParam.id, v);
                  notify(`Duyarlılık eğrisinden seçildi: ${selectedParam.nameTr} = ${v}`);
                }}
              />
            </div>
          )}

          {/* ===== MODE 3: COMPARISON THEATRE (5 MODES + MULTI-BRANCH A/B/C/D) ===== */}
          {centerMode === 'compare' && (
            <div className="atelier-surface">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '0.96rem' }}>10. Comparison Theatre — 5 Modlu Çoklu Dal Tiyatrosu</h3>
                  <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                    Tüm deney dalları aktif masaüstünden izoledir; dilediğiniz dalı karşılaştırıp onayınızla terfi ettirebilirsiniz
                  </div>
                </div>
                <button
                  id="btn-atelier-new-branch"
                  type="button"
                  className="zk-btn sm ghost"
                  onClick={() => {
                    const nb: AtelierBranch = {
                      id: `branch_custom_${Date.now().toString(36)}`,
                      name: `Branch ${String.fromCharCode(65 + branches.length)}: Taslak Kopyası`,
                      kind: 'experiment',
                      descriptionTr: 'Mevcut taslaktan türetilen özel deney dalı',
                      values: { ...draftValues },
                      createdAtIso: new Date().toISOString()
                    };
                    setBranches((prev) => [...prev, nb]);
                    setCompareBranchBId(nb.id);
                    notify(`Yeni deney dalı oluşturuldu: ${nb.name}`);
                  }}
                >
                  <AtelierIcons.GitBranch size={13} /> + Taslaktan Dal Oluştur
                </button>
              </div>

              {/* 5 Comparison Visual Modes */}
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 10 }}>
                {(
                  [
                    { id: 'split', label: 'Bölünmüş Slider' },
                    { id: 'side-by-side', label: 'Yan Yana' },
                    { id: 'overlay', label: 'Üst Üste (Overlay)' },
                    { id: 'flicker', label: 'Flaş (Flicker A/B)' },
                    { id: 'diff-map', label: 'Fark Haritası' }
                  ] as const
                ).map((cm) => (
                  <button
                    key={cm.id}
                    type="button"
                    className={`atelier-icon-btn ${compareMode === cm.id ? 'active' : ''}`}
                    onClick={() => setCompareMode(cm.id)}
                  >
                    {cm.label}
                  </button>
                ))}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
                <select className="zk-select" value={compareBranchAId} onChange={(e) => setCompareBranchAId(e.target.value)} aria-label="Sol Dal A">
                  {branches.map((b) => <option key={b.id} value={b.id}>Sol (A): {b.name}</option>)}
                </select>
                <select className="zk-select" value={compareBranchBId} onChange={(e) => setCompareBranchBId(e.target.value)} aria-label="Sağ Dal B">
                  {branches.map((b) => <option key={b.id} value={b.id}>Sağ (B): {b.name}</option>)}
                </select>
              </div>

              {/* Interactive Comparison Viewport */}
              {compareMode === 'side-by-side' ? (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  {[
                    { tag: 'A', br: branchA },
                    { tag: 'B', br: branchB }
                  ].map(({ tag, br }) => (
                    <div
                      key={br.id}
                      style={{
                        height: 175,
                        borderRadius: 14,
                        background: PREVIEW_ENVS[previewEnv].bgCss,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        padding: 14
                      }}
                    >
                      <div
                        style={{
                          width: '90%',
                          padding: 14,
                          borderRadius: 14,
                          background: `rgba(10,16,30,${br.values['glass.material.opacity'] ?? 0.5})`,
                          backdropFilter: `blur(${br.values['glass.blur.radius'] ?? 16}px)`,
                          border: `1px solid rgba(226,238,255,${br.values['glass.optical.fresnel.power'] ?? 0.6})`,
                          color: '#f8fafc'
                        }}
                      >
                        <strong style={{ fontSize: '0.78rem' }}>{tag} · {br.name}</strong>
                        <div className="atelier-mono" style={{ fontSize: '0.67rem', marginTop: 4 }}>
                          IOR {br.values['glass.material.ior']} · Blur {br.values['glass.blur.radius']}px · Rough {br.values['glass.material.roughness']}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : compareMode === 'flicker' ? (
                <div className="atelier-compare-stage" style={{ background: PREVIEW_ENVS[previewEnv].bgCss, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
                  {(() => {
                    const activeBr = flickerShowB ? branchB : branchA;
                    return (
                      <div
                        style={{
                          width: '86%',
                          padding: 18,
                          borderRadius: 16,
                          background: `rgba(10,16,30,${activeBr.values['glass.material.opacity'] ?? 0.6})`,
                          backdropFilter: `blur(${activeBr.values['glass.blur.radius'] ?? 18}px)`,
                          border: `1px solid rgba(226,238,255,${activeBr.values['glass.optical.fresnel.power'] ?? 0.6})`,
                          color: '#f8fafc',
                          textAlign: 'center'
                        }}
                      >
                        <strong>{flickerShowB ? `B · ${branchB.name}` : `A · ${branchA.name}`}</strong>
                        <div style={{ marginTop: 8 }}>
                          <button type="button" className="zk-btn sm primary" onClick={() => setFlickerShowB((v) => !v)}>
                            Anlık Geçiş (A ⇄ B)
                          </button>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ) : (
                <>
                  <div className="atelier-compare-stage" style={{ background: PREVIEW_ENVS[previewEnv].bgCss }}>
                    <div
                      className="atelier-compare-split-pane"
                      style={{
                        background:
                          compareMode === 'diff-map'
                            ? 'rgba(2, 6, 23, 0.85)'
                            : `rgba(10,16,30,${branchA.values['glass.material.opacity'] ?? 0.5})`,
                        backdropFilter: `blur(${branchA.values['glass.blur.radius'] ?? 16}px)`
                      }}
                    >
                      <strong>A · {branchA.name}</strong>
                      <span className="atelier-mono" style={{ fontSize: '0.7rem' }}>
                        IOR {branchA.values['glass.material.ior']} · Blur {branchA.values['glass.blur.radius']}px · Rough {branchA.values['glass.material.roughness']}
                      </span>
                    </div>
                    <div
                      className="atelier-compare-split-pane"
                      style={{
                        background:
                          compareMode === 'diff-map'
                            ? 'rgba(56, 189, 248, 0.28)'
                            : `rgba(10,16,30,${branchB.values['glass.material.opacity'] ?? 0.7})`,
                        backdropFilter: `blur(${branchB.values['glass.blur.radius'] ?? 20}px)`,
                        opacity: compareMode === 'overlay' ? compareSplitPct / 100 : 1,
                        mixBlendMode: compareMode === 'diff-map' ? 'difference' : 'normal',
                        clipPath: compareMode === 'split' ? `inset(0 0 0 ${compareSplitPct}%)` : undefined
                      }}
                    >
                      <strong>B · {branchB.name}</strong>
                      <span className="atelier-mono" style={{ fontSize: '0.7rem' }}>
                        IOR {branchB.values['glass.material.ior']} · Blur {branchB.values['glass.blur.radius']}px · Rough {branchB.values['glass.material.roughness']}
                      </span>
                    </div>
                    {compareMode === 'split' && <div className="atelier-compare-divider" style={{ left: `${compareSplitPct}%` }} />}
                  </div>
                  <input
                    type="range"
                    className="atelier-range-input"
                    min={5}
                    max={95}
                    value={compareSplitPct}
                    onChange={(e) => setCompareSplitPct(Number(e.target.value))}
                    style={{ marginTop: 8 }}
                    aria-label="Karşılaştırma bölme oranı"
                  />
                </>
              )}

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10, marginBottom: 12 }}>
                <button type="button" className="zk-btn sm ghost" onClick={() => { commitDraftValues({ ...branchA.values }); notify(`${branchA.name} taslağa yüklendi`); }}>
                  A’yı Taslağa Yükle
                </button>
                <button type="button" className="zk-btn sm ghost" onClick={() => { commitDraftValues({ ...branchB.values }); notify(`${branchB.name} taslağa yüklendi`); }}>
                  B’yi Taslağa Yükle
                </button>
                <button type="button" className="zk-btn sm primary" onClick={() => applyDraftToActiveDesktop(branchA.values)}>
                  A’yı Masaüstüne Terfi Ettir
                </button>
                <button type="button" className="zk-btn sm primary" onClick={() => applyDraftToActiveDesktop(branchB.values)}>
                  B’yi Masaüstüne Terfi Ettir
                </button>
              </div>

              <div>
                <strong style={{ fontSize: '0.76rem' }}>10.1 Karşılaştırma Raporu — Parametre Farkları ({branchDiffs.length}):</strong>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 6, marginTop: 6 }}>
                  {branchDiffs.map((d) => (
                    <div key={d.id} className="atelier-q-cell">
                      <strong>{d.nameTr}</strong>
                      <span className="atelier-mono">A: {d.valueA} {d.unit} → B: {d.valueB} {d.unit}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ===== MODE 4: EXPERT PROCEDURAL NODE GRAPH ===== */}
          {centerMode === 'nodes' && (
            <AtelierProceduralNodeGraph
              nodes={visual.config.v2.proceduralNodes}
              onToggleNode={(nodeId, enabled) => visual.updateProceduralNode(nodeId, { enabled })}
              onChangeValue={(nodeId, value) => visual.updateProceduralNode(nodeId, { value })}
            />
          )}

          {/* ===== MODE 5: 7-LEVEL SMART CONFIGURATION HIERARCHY ===== */}
          {centerMode === 'hierarchy' && (
            <AtelierChapterContextualPanel
              chapterIndex={12}
              workspace={workspace}
              simState={simState}
              onSelectSimState={setSimState}
              onTriggerDirectionPrompt={() => {}}
              onSyncDraftFromEngines={syncDraftFromEngines}
              validation={validation}
              onNotify={notify}
            />
          )}

          {/* ===== MODE 1B: COMPLETE GLASSCN + LIQUIDGL ENGINE & COMPONENT STUDIO ===== */}
          {centerMode === 'glasscn' && workspace && (
            <LiquidGlassStudioPanel
              config={workspace.glassConfig}
              onChange={(updater) =>
                workspace.onChangeGlassConfig((prev) =>
                  typeof updater === 'function' ? updater(prev) : updater
                )
              }
              legibility={workspace.legibility as LegibilityReport}
              onNotify={notify}
            />
          )}

          {/* ===== MODE 6: COMPLETE PARAMETER LIBRARY & VALIDATION ===== */}
          {centerMode === 'library' && (
            <>
              <AtelierChapterContextualPanel
                chapterIndex={19}
                workspace={workspace}
                simState={simState}
                onSelectSimState={setSimState}
                onTriggerDirectionPrompt={() => {}}
                onSyncDraftFromEngines={syncDraftFromEngines}
                validation={validation}
                onNotify={notify}
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {visibleChapterParams.map((param) => (
                  <AtelierPrecisionControl
                    key={param.id}
                    param={param}
                    value={draftValues[param.id] ?? param.defaultValue}
                    appliedValue={appliedValues[param.id] ?? param.defaultValue}
                    step={getActiveStep(param)}
                    precisionMode={precisionMode}
                    isSelected={selectedParam.id === param.id}
                    isLocked={Boolean(lockedParams[param.id])}
                    onSelect={() => setSelectedParamId(param.id)}
                    onChange={(nextVal) => setDraftParam(param.id, nextVal)}
                    onToggleLock={() => setLockedParams((prev) => ({ ...prev, [param.id]: !prev[param.id] }))}
                    onReset={() => setDraftParam(param.id, param.defaultValue)}
                    onOpenImpact={() => {
                      setSelectedParamId(param.id);
                      setCenterMode('impact');
                    }}
                  />
                ))}
              </div>
            </>
          )}
        </div>

        {/* ----- 12.3 RIGHT PANEL: DYNAMIC LIVE PREVIEW 2.0 + 12.5 CONTEXTUAL AI COPILOT ----- */}
        <aside className="atelier-right-dock" aria-label="Dynamic Live Preview 2.0 ve AI Copilot">
          {/* 7. Dynamic Live Preview 2.0 */}
          <div className="atelier-surface glass-liquid glass-illuminate" data-liquid-surface="">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 6, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: '0.82rem' }}>7. Dynamic Live Preview 2.0</strong>
              <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                <span className="atelier-pill sky">{previewFidelity.toUpperCase()}</span>
                <button
                  type="button"
                  className="atelier-icon-btn"
                  onClick={() => setPreviewExpanded((v) => !v)}
                  title={previewExpanded ? 'Normal Boyut' : 'Önizlemeyi Genişlet'}
                  aria-label="Önizlemeyi genişlet veya daralt"
                >
                  <AtelierIcons.Expand size={12} />
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, marginBottom: 8 }}>
              <select className="zk-select" value={previewEnv} onChange={(e) => setPreviewEnv(e.target.value as PreviewEnvId)} aria-label="Önizleme ortamı">
                {(Object.keys(PREVIEW_ENVS) as PreviewEnvId[]).map((k) => (
                  <option key={k} value={k}>{PREVIEW_ENVS[k].labelTr}</option>
                ))}
              </select>
              <select className="zk-select" value={previewModeLabel} onChange={(e) => setPreviewModeLabel(e.target.value)} aria-label="Önizleme modu">
                {PREVIEW_MODES_12.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>

            {/* Interactive Pointer-Tracked Multi-Environment Pure Glass Stage */}
            <div
              className={`atelier-preview-stage ${previewExpanded ? 'expanded' : ''}`}
              style={{
                background: previewEnv === 'active-z0' ? 'transparent' : PREVIEW_ENVS[previewEnv].bgCss,
                filter: `brightness(${100 + draftExposure}%) contrast(${draftContrast}%) saturate(${draftSaturation}%)`
              }}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                setPointerNorm({
                  x: (e.clientX - rect.left) / Math.max(1, rect.width),
                  y: (e.clientY - rect.top) / Math.max(1, rect.height)
                });
              }}
              onMouseLeave={() => setPointerNorm({ x: 0.5, y: 0.35 })}
            >
              <div
                className="atelier-preview-card glass-liquid glass-illuminate"
                data-liquid-surface=""
                style={{
                  borderRadius: draftRadius,
                  background: `linear-gradient(${Math.round(draftValues['lighting.direction_deg'] ?? 135)}deg, rgba(255,255,255,${(draftFresnel * 0.14).toFixed(2)}), transparent 62%)`,
                  backdropFilter: `blur(${draftBlur}px) saturate(180%) var(--glass-optical-filter, blur(0px))`,
                  border: `${draftEdgeWidth}px solid ${simState === 'error' ? 'rgba(251,113,133,0.85)' : simState === 'focus' ? 'rgba(56,189,248,0.9)' : `rgba(226,238,255,${Math.min(0.88, draftFresnel)})`}`,
                  boxShadow: `inset 0 1px 0 rgba(255,255,255,${(draftFresnel * 0.5).toFixed(2)}), 0 ${Math.round(draftElevation * 0.6)}px ${Math.round(draftElevation * 1.5)}px rgba(0,0,0,0.28)`,
                  transform: simTransform,
                  transition: `transform ${Math.round(210 / Math.max(0.25, draftSpeed))}ms cubic-bezier(0.22, 1, 0.36, 1), border-color 160ms ease`
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.7rem', fontWeight: 800 }}>
                  <span>SAF LIQUID GLASS ÖNİZLEME</span>
                  <span className="atelier-pill sky atelier-mono" style={{ fontSize: '0.58rem', padding: '1px 6px' }}>
                    {simState.toUpperCase()}
                  </span>
                </div>
                <div className="atelier-mono" style={{ fontSize: '0.68rem', marginTop: 7, color: '#f8fafc' }}>
                  IOR {(draftValues['glass.material.ior'] ?? 1.52).toFixed(4)} · Blur {draftBlur}px · Rough {(draftValues['glass.material.roughness'] ?? 0.12).toFixed(3)}
                </div>
                <div className="atelier-mono" style={{ fontSize: '0.63rem', marginTop: 3, color: '#cbd5e1' }}>
                  Z=0: {wallpaper.activeWallpaper.name} · Şeffaf · Grensiz
                </div>
              </div>
            </div>

            {/* Interactive State Simulator + Fidelity Modes */}
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 8 }}>
              {(['idle', 'hover', 'focus', 'press', 'drag', 'error'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`atelier-icon-btn ${simState === st ? 'active' : ''}`}
                  onClick={() => setSimState(st)}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="atelier-fidelity-bar">
              <span>{FIDELITY_NOTES[previewFidelity]}</span>
            </div>

            <div style={{ display: 'flex', gap: 4, marginTop: 6 }}>
              {(['interactive', 'high-fidelity', 'production'] as PreviewFidelityId[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  className={`atelier-icon-btn ${previewFidelity === f ? 'active' : ''}`}
                  style={{ flex: 1 }}
                  onClick={() => setPreviewFidelity(f)}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          {/* 9. & 12.5 Contextual AI Copilot Panel */}
          {aiEnabled && (
            <div className="atelier-surface" style={{ borderColor: 'rgba(99, 102, 241, 0.45)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 6 }}>
                <strong style={{ fontSize: '0.83rem', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <AtelierIcons.Spark size={14} /> AI Copilot (8 Mod · İnsan Onaylı)
                </strong>
                <span className="atelier-pill" style={{ fontSize: '0.6rem' }}>{activeChapter.code} Bağlamı</span>
              </div>

              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 8 }}>
                {AI_MODES_8.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`atelier-icon-btn ${aiMode === m.id ? 'active' : ''}`}
                    onClick={() => setAiMode(m.id)}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <textarea
                id="input-atelier-ai-prompt"
                className="zk-input"
                rows={2}
                style={{ fontSize: '0.75rem', marginBottom: 7 }}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                aria-label="AI Copilot doğal dil görsel isteği"
              />

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                <button id="btn-atelier-ai-propose" type="button" className="zk-btn primary sm" onClick={() => handleRunAiCopilot()}>
                  <AtelierIcons.Spark size={13} /> Öneri Seti Oluştur
                </button>
                <button
                  type="button"
                  className="zk-btn ghost sm"
                  onClick={() => {
                    const p = 'GPU performansını ve pil ömrünü optimize et';
                    setAiPrompt(p);
                    setAiMode('optimize');
                    handleRunAiCopilot(p);
                  }}
                >
                  Optimize Et
                </button>
                <button
                  type="button"
                  className="zk-btn ghost sm"
                  onClick={() => {
                    setAiMode('diagnose');
                    handleRunAiCopilot('Mevcut taslağı tanıla');
                  }}
                >
                  Tanıla
                </button>
              </div>

              {activeProposal && (
                <div
                  id="atelier-ai-proposal-card"
                  style={{
                    padding: 10,
                    borderRadius: 12,
                    border: '1px solid rgba(56, 189, 248, 0.48)',
                    background: 'rgba(2, 6, 23, 0.68)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    fontSize: '0.72rem'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <strong style={{ color: '#f8fafc' }}>{activeProposal.goalTr}</strong>
                    <span className="atelier-pill emerald" style={{ fontSize: '0.58rem' }}>
                      %{activeProposal.confidencePct} · {activeProposal.measurementKind}
                    </span>
                  </div>
                  <div style={{ color: '#cbd5e1', lineHeight: 1.4 }}>{activeProposal.summaryTr}</div>

                  {activeProposal.changes.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {activeProposal.changes.map((c) => (
                        <div key={c.parameter} className="atelier-q-cell" style={{ padding: '6px 8px' }}>
                          <span className="atelier-mono" style={{ color: '#e2e8f0' }}>
                            {c.parameterNameTr}: {c.current} → <strong style={{ display: 'inline', color: '#7dd3fc' }}>{c.proposed} {c.unit}</strong>
                          </span>
                          <div style={{ fontSize: '0.67rem', color: '#94a3b8' }}>{c.reasonTr}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div style={{ fontSize: '0.64rem', color: '#64748b' }}>
                    {activeProposal.sourceLabel} · {activeProposal.assumptionsTr}
                  </div>

                  <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 2 }}>
                    <button id="btn-ai-simulate-draft" type="button" className="zk-btn sm ghost" onClick={handleSimulateProposalInDraft}>
                      Simüle Et (Taslak)
                    </button>
                    <button id="btn-ai-approve-apply" type="button" className="zk-btn sm primary" onClick={handleApproveAndApplyProposal}>
                      Onayla &amp; Uygula
                    </button>
                    <button id="btn-ai-reject" type="button" className="zk-btn sm ghost" onClick={() => setActiveProposal(null)}>
                      Reddet
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </aside>
      </div>

      {/* ===== 4. BOTTOM PERSISTENT EXPERIMENT DOCK (Section 12.4) ===== */}
      <footer className="atelier-experiment-dock" aria-label="Deney ve Sürüm Geçmişi Çubuğu">
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <strong style={{ fontSize: '0.76rem', color: '#cbd5e1', marginRight: 2 }}>Experiment Dock:</strong>
          <button type="button" className="atelier-icon-btn" disabled={draftPast.length === 0} onClick={undoDraft}>
            <AtelierIcons.Undo size={13} /> Geri Al ({draftPast.length})
          </button>
          <button type="button" className="atelier-icon-btn" disabled={draftFuture.length === 0} onClick={redoDraft}>
            <AtelierIcons.Redo size={13} /> Yinele
          </button>
          <button
            type="button"
            className="atelier-icon-btn"
            onClick={() => {
              const id = `snap_${Date.now().toString(36)}`;
              setSnapshots((prev) => [{ id, label: `Anlık #${prev.length + 1}`, values: { ...draftValues } }, ...prev.slice(0, 5)]);
              notify('Taslak anlık görüntüsü (snapshot) kaydedildi');
            }}
          >
            <AtelierIcons.Camera size={13} /> Anlık Görüntü ({snapshots.length})
          </button>
          {snapshots.map((sn) => (
            <button
              key={sn.id}
              type="button"
              className="atelier-icon-btn"
              onClick={() => {
                commitDraftValues({ ...sn.values });
                notify(`${sn.label} taslağa geri yüklendi`);
              }}
            >
              ↺ {sn.label}
            </button>
          ))}
          <button
            type="button"
            className="atelier-icon-btn"
            onClick={() => {
              commitDraftValues({ ...appliedValues });
              notify('Taslak aktif masaüstü değerlerine geri döndürüldü');
            }}
          >
            <AtelierIcons.Reset size={12} /> Taslağı Sıfırla
          </button>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className={`atelier-pill ${validation.valid ? 'emerald' : 'rose'}`}>
            {validation.valid ? <AtelierIcons.Check size={12} /> : <AtelierIcons.Alert size={12} />}
            {validation.valid ? 'Doğrulama Geçti' : 'Geçersiz Değer'}
          </span>
          <button
            type="button"
            className="zk-btn primary sm"
            disabled={!validation.valid || pendingDiffs.length === 0}
            onClick={() => applyDraftToActiveDesktop()}
          >
            <AtelierIcons.Check size={13} /> {pendingDiffs.length} Değişikliği Masaüstüne Uygula
          </button>
        </div>
      </footer>
    </section>
  );
};
