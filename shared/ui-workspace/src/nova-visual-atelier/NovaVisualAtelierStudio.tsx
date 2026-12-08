/**
 * NOVA VISUAL ATELIER X — INTERACTIVE SCHEMA-DRIVEN DESIGN & AI CONFIGURATION WORKSPACE
 * (Lazy-Loaded Studio Workspace — Keeps Main Desktop Runtime Lightweight)
 *
 * 5-Area Coordinated Interface (Section 12):
 *  12.1 Left Panel   — 20-Chapter Adaptive Story Navigation (CH 00 – CH 19)
 *  12.2 Center Panel — Precision Parameter Controls (Standard/Fine/Ultra/Custom),
 *                      7-Question Knowledge Card, Influence Graph, Impact Lab, Comparison Theatre
 *  12.3 Right Panel  — Dynamic Live Preview 2.0 (Multi-Environment, 12 Modes, Fidelity Indicator, State Sim)
 *  12.5 AI Copilot   — 8 AI Modes, Natural-Language Structured Changesets, Explicit Human Approval
 *  12.4 Bottom Dock  — Multi-Branch Experiment Dock, Draft Isolation, Undo/Redo, Transactional Apply
 */
import React, { useMemo, useState } from 'react';
import {
  ATELIER_ROADMAP_PHASES_14,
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
import { useNovaVisualEngine } from '../nova-visual-engine/NovaVisualContext';
import { useNovaWallpaperEngine } from '../nova-wallpaper-engine/NovaWallpaperContext';

type CenterWorkspaceMode = 'story' | 'impact' | 'compare' | 'discover';
type PreviewEnvId = 'active-z0' | 'dark-obsidian' | 'bright-studio' | 'high-contrast' | 'colorful-aurora';
type PreviewFidelityId = 'interactive' | 'high-fidelity' | 'production';
type SimStateId = 'idle' | 'hover' | 'focus' | 'press' | 'drag';

const PREVIEW_ENVS: Record<PreviewEnvId, { labelTr: string; bgCss: string }> = {
  'active-z0': {
    labelTr: 'Aktif Z=0 Duvar Kağıdı',
    bgCss: 'radial-gradient(circle at 25% 30%, #0ea5e9 0%, transparent 48%), radial-gradient(circle at 75% 70%, #6366f1 0%, transparent 52%), linear-gradient(135deg, #050814, #0f172a)'
  },
  'dark-obsidian': {
    labelTr: 'Koyu OLED Obsidyen',
    bgCss: 'radial-gradient(circle at 30% 25%, rgba(148,163,184,0.22), transparent 45%), linear-gradient(145deg, #02040a, #0b1020)'
  },
  'bright-studio': {
    labelTr: 'Aydınlık Stüdyo',
    bgCss: 'radial-gradient(circle at 20% 20%, #bae6fd, transparent 48%), linear-gradient(135deg, #e2e8f0, #cbd5e1)'
  },
  'high-contrast': {
    labelTr: 'Yüksek Kontrast Kalibrasyon',
    bgCss: 'repeating-linear-gradient(45deg, #0f172a 0px, #0f172a 14px, #38bdf8 14px, #38bdf8 18px)'
  },
  'colorful-aurora': {
    labelTr: 'Renkli Aurora',
    bgCss: 'radial-gradient(circle at 20% 30%, #ec4899, transparent 48%), radial-gradient(circle at 80% 70%, #14b8a6, transparent 50%), #090d16'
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

export const NovaVisualAtelierStudio: React.FC<{ onNotify?: (msg: string) => void }> = ({ onNotify }) => {
  const visual = useNovaVisualEngine();
  const wallpaper = useNovaWallpaperEngine();

  // Extensible Schema-Driven Parameter Registry (supports live plugin registration!)
  const [registry, setRegistry] = useState<AtelierParameterDefinition[]>(() => BUILTIN_ATELIER_PARAMETERS);

  // Separate Applied vs Draft values (Section 1.1.4 & 16 — Active Desktop Protected Until Approval!)
  const [appliedValues, setAppliedValues] = useState<AtelierConfigValues>(() => getDefaultAtelierValues(BUILTIN_ATELIER_PARAMETERS));
  const [draftValues, setDraftValues] = useState<AtelierConfigValues>(() => getDefaultAtelierValues(BUILTIN_ATELIER_PARAMETERS));
  const [draftPast, setDraftPast] = useState<AtelierConfigValues[]>([]);
  const [draftFuture, setDraftFuture] = useState<AtelierConfigValues[]>([]);
  const [lockedParams, setLockedParams] = useState<Record<string, boolean>>({});
  const [branches, setBranches] = useState<AtelierBranch[]>(() =>
    createInitialAtelierBranches(getDefaultAtelierValues(BUILTIN_ATELIER_PARAMETERS))
  );
  const [snapshots, setSnapshots] = useState<Array<{ id: string; label: string; values: AtelierConfigValues }>>([]);

  // Navigation & Workspace State
  const [activeChapterIdx, setActiveChapterIdx] = useState<number>(7); // Start at CH 07 Optical Laboratory
  const [centerMode, setCenterMode] = useState<CenterWorkspaceMode>('story');
  const [selectedParamId, setSelectedParamId] = useState<string>('glass.material.ior');
  const [precisionMode, setPrecisionMode] = useState<AtelierPrecisionMode>('fine');
  const [customStep, setCustomStep] = useState<number>(0.005);
  const [discoveryQuery, setDiscoveryQuery] = useState<string>('');

  // Live Preview 2.0 State
  const [previewEnv, setPreviewEnv] = useState<PreviewEnvId>('active-z0');
  const [previewModeLabel, setPreviewModeLabel] = useState<string>(PREVIEW_MODES_12[4]);
  const [previewFidelity, setPreviewFidelity] = useState<PreviewFidelityId>('high-fidelity');
  const [simState, setSimState] = useState<SimStateId>('idle');

  // Comparison Theatre State
  const [compareBranchAId, setCompareBranchAId] = useState<string>('branch_a_crystal');
  const [compareBranchBId, setCompareBranchBId] = useState<string>('branch_b_obsidian');
  const [compareSplitPct, setCompareSplitPct] = useState<number>(50);

  // AI Copilot State (can be disabled by user — Section 2.1)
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
    () => validateAtelierConfiguration(draftValues, registry, { hasHdrDisplay: false, hasWebGpu: visual.hardware.webgpu }),
    [draftValues, registry, visual.hardware.webgpu]
  );

  const pendingDiffs = useMemo(
    () => diffAtelierValues(appliedValues, draftValues, registry),
    [appliedValues, draftValues, registry]
  );

  const visibleChapterParams = useMemo(() => {
    if (discoveryQuery.trim()) {
      return searchAtelierParameters(discoveryQuery, registry);
    }
    const focus = activeChapter.categoryFocus;
    if (focus === 'overview' || focus === 'comparison' || focus === 'validation') {
      return registry;
    }
    const exact = registry.filter((p) => p.category === focus);
    return exact.length > 0 ? exact : registry;
  }, [activeChapter.categoryFocus, discoveryQuery, registry]);

  const impactSamples = useMemo(
    () => runParameterSweep(selectedParam, draftValues[selectedParam.id] ?? selectedParam.defaultValue),
    [draftValues, selectedParam]
  );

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

  /** Transactional Commit: Only applies Draft to Active Desktop (Nova Visual Engine X + Wallpaper Engine) on explicit user approval! */
  const applyDraftToActiveDesktop = (valuesToApply: AtelierConfigValues = draftValues) => {
    const check = validateAtelierConfiguration(valuesToApply, registry);
    if (!check.valid) {
      notify('Geçersiz parametre değeri var — uygulama engellendi');
      return;
    }
    // Commit cleanly into Nova Visual Engine X (preserving Clean Optical Glass: zero grain / zero glow!)
    visual.patchMaterial({
      ior: valuesToApply['glass.material.ior'] ?? 1.52,
      roughness: Math.round((valuesToApply['glass.material.roughness'] ?? 0.12) * 100),
      blurRadius: Math.round(valuesToApply['glass.blur.radius'] ?? 20),
      opacity: Math.round((valuesToApply['glass.material.opacity'] ?? 0.68) * 100),
      transparency: Math.round((1 - (valuesToApply['glass.material.opacity'] ?? 0.68)) * 100),
      transmission: Math.round((valuesToApply['glass.material.transmission'] ?? 0.78) * 100),
      thickness: Math.round(valuesToApply['glass.material.thickness'] ?? 12),
      dispersion: Math.round((valuesToApply['glass.optical.dispersion'] ?? 0.18) * 100)
    });
    visual.patchLighting({
      fresnelStrength: Math.round((valuesToApply['glass.optical.fresnel.power'] ?? 0.58) * 100),
      reflectionIntensity: Math.round((valuesToApply['glass.optical.reflection.intensity'] ?? 0.55) * 100)
    });
    visual.patchDepth({
      elevation: Math.round(valuesToApply['glass.depth.elevation'] ?? 18)
    });
    visual.patchAnimation({
      springStiffness: Math.round(valuesToApply['motion.spring.stiffness'] ?? 260)
    });
    // Commit wallpaper-only parameters cleanly into Z=0 Wallpaper Engine
    wallpaper.patchEffects({
      exposure: Math.round(valuesToApply['wallpaper.color.exposure'] ?? 0),
      contrast: Math.round(valuesToApply['wallpaper.color.contrast'] ?? 100)
    });

    setAppliedValues({ ...valuesToApply });
    setDraftValues({ ...valuesToApply });
    notify('Onaylanan Atelier X yapılandırması aktif masaüstüne uygulandı (Grensiz & Glowsuz)');
  };

  const handleRunAiCopilot = (overridePrompt?: string) => {
    const proposal = generateAiProposal({
      prompt: overridePrompt ?? aiPrompt,
      mode: aiMode,
      currentValues: draftValues,
      selectedParameterId: selectedParam.id,
      registry
    });
    setActiveProposal(proposal);
    notify(`AI Copilot öneri seti oluşturdu (${proposal.changes.length} değişiklik — onay bekliyor)`);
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
      dependencies: [{ targetParamId: 'glass.material.ior', relation: 'direct-dependency', noteTr: 'Eklenti parametresi çekirdek IOR’a bağlandı' }],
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

  // Live Preview 2.0 computed card style from DRAFT values (never leaks to desktop!)
  const draftOpacity = draftValues['glass.material.opacity'] ?? 0.68;
  const draftBlur = draftValues['glass.blur.radius'] ?? 20;
  const draftFresnel = draftValues['glass.optical.fresnel.power'] ?? 0.58;
  const draftElevation = draftValues['glass.depth.elevation'] ?? 18;
  const draftExposure = draftValues['wallpaper.color.exposure'] ?? 0;
  const draftContrast = draftValues['wallpaper.color.contrast'] ?? 100;

  const simTransform =
    simState === 'hover'
      ? 'translateY(-3px) scale(1.015)'
      : simState === 'press'
        ? 'scale(0.975)'
        : simState === 'drag'
          ? 'translate(8px, -6px) rotate(-1.2deg)'
          : 'none';

  return (
    <section className="zk-card nova-studio" aria-label="Nova Visual Atelier X">
      {/* ===== ATELIER HEADER ===== */}
      <div className="nova-studio-header">
        <div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="zk-badge info" style={{ fontSize: '0.7rem' }}>
              NOVA VISUAL ATELIER X
            </span>
            <span className="zk-badge healthy" style={{ fontSize: '0.7rem' }}>
              USER + AI + ENGINES · İNSAN KONTROLLÜ
            </span>
            <span
              id="atelier-draft-badge"
              className={`zk-badge ${pendingDiffs.length > 0 ? 'warning' : 'neutral'}`}
              style={{ fontSize: '0.7rem' }}
            >
              {pendingDiffs.length > 0
                ? `TASLAK: ${pendingDiffs.length} Bekleyen Değişiklik (Aktif Masaüstü Korunuyor)`
                : 'SENKRON (Taslak = Aktif Masaüstü)'}
            </span>
          </div>
          <h2 style={{ fontSize: '1.2rem', margin: '6px 0 2px' }}>
            Nova Visual Atelier X — Akıllı Görsel Tasarım, Deney &amp; Kalibrasyon Ortamı
          </h2>
          <p style={{ margin: 0, fontSize: '0.79rem', color: 'var(--zk-text-secondary)' }}>
            20 Bölümlü Adaptif Hikaye • {registry.length} Şema Parametresi • 7 Soruluk Bilgi Kartı • Impact Lab • A/B/C/D Tiyatrosu • 8 Modlu AI Copilot
          </p>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: '0.75rem', cursor: 'pointer' }}>
            <input type="checkbox" checked={aiEnabled} onChange={(e) => setAiEnabled(e.target.checked)} />
            AI Copilot {aiEnabled ? 'Aktif' : 'Kapalı (Çevrimdışı)'}
          </label>
          <button
            id="btn-atelier-register-plugin"
            type="button"
            className="zk-btn ghost sm"
            onClick={handleRegisterSampleExtensionParam}
          >
            + Eklenti Parametresi Kaydet
          </button>
          <button
            id="btn-atelier-apply-desktop"
            type="button"
            className="zk-btn primary sm"
            disabled={!validation.valid}
            onClick={() => applyDraftToActiveDesktop()}
          >
            ✓ Onayla &amp; Masaüstüne Uygula
          </button>
        </div>
      </div>

      {/* ===== WORKSPACE MODE TABS ===== */}
      <div className="nova-tab-bar" role="tablist" aria-label="Nova Visual Atelier X Çalışma Alanları">
        {[
          { id: 'story', label: '1. Hikaye & Hassas Parametreler (20 Bölüm)' },
          { id: 'impact', label: '2. Impact Lab (4-Noktalı Tarama)' },
          { id: 'compare', label: `3. Karşılaştırma Tiyatrosu (${branches.length} Dal)` },
          { id: 'discover', label: `4. Keşif & Doğrulama (${validation.findings.length} Bulgu)` }
        ].map((t) => (
          <button
            key={t.id}
            id={`atelier-tab-${t.id}`}
            role="tab"
            aria-selected={centerMode === t.id}
            type="button"
            className={`nova-tab-btn ${centerMode === t.id ? 'active' : ''}`}
            onClick={() => setCenterMode(t.id as CenterWorkspaceMode)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ===== 3-COLUMN COORDINATED ATELIER WORKSPACE (12.1 Left Story · 12.2 Center Controls · 12.3/12.5 Right Preview & AI) ===== */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(205px, 0.72fr) minmax(0, 1.55fr) minmax(280px, 1.05fr)',
          gap: 12,
          alignItems: 'start'
        }}
      >
        {/* ----- 12.1 LEFT PANEL: 20-CHAPTER ADAPTIVE STORY NAVIGATION ----- */}
        <aside className="nova-panel-box" style={{ maxHeight: 680, overflow: 'auto', padding: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <strong style={{ fontSize: '0.8rem' }}>Adaptif Hikaye (20 Bölüm)</strong>
            <span className="nova-mono-val" style={{ fontSize: '0.68rem' }}>
              {activeChapter.code}
            </span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {ATELIER_STORY_CHAPTERS_20.map((ch) => {
              const branchNote = getAdaptiveChapterBranchNote(ch.index, wallpaper.activeWallpaper.contentType);
              const isCurrent = activeChapterIdx === ch.index;
              return (
                <button
                  key={ch.code}
                  id={`btn-chapter-${ch.index}`}
                  type="button"
                  onClick={() => {
                    setActiveChapterIdx(ch.index);
                    if (ch.categoryFocus === 'comparison') setCenterMode('compare');
                    else if (ch.categoryFocus === 'validation') setCenterMode('discover');
                    else setCenterMode('story');
                  }}
                  style={{
                    textAlign: 'left',
                    padding: '6px 8px',
                    borderRadius: 10,
                    border: isCurrent ? '1px solid var(--primary)' : '1px solid rgba(255,255,255,0.08)',
                    background: isCurrent ? 'color-mix(in oklch, var(--primary) 16%, transparent)' : 'rgba(255,255,255,0.02)',
                    color: 'inherit',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                    <span className="nova-mono-val" style={{ fontSize: '0.65rem' }}>{ch.code}</span>
                    {branchNote.status === 'ADAPTED' && (
                      <span className="zk-badge info" style={{ fontSize: '0.54rem', padding: '1px 5px' }}>ADAPTİF</span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.74rem', fontWeight: 700, marginTop: 1 }}>{ch.titleTr}</div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* ----- 12.2 CENTER PANEL: CONFIGURATION WORKSPACE / IMPACT LAB / COMPARISON THEATRE ----- */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Natural-Language Parameter Discovery Bar (Section 13) */}
          <div className="nova-panel-box" style={{ padding: 10 }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                id="input-atelier-param-search"
                type="search"
                className="zk-input"
                style={{ flex: 1, minWidth: 200 }}
                placeholder='Doğal dille parametre ara (Örn: "cam daha az bulanık", "kenar yansıması", "derinlik", "blur")...'
                value={discoveryQuery}
                onChange={(e) => {
                  setDiscoveryQuery(e.target.value);
                  if (e.target.value.trim()) setCenterMode('story');
                }}
              />
              <div style={{ display: 'flex', gap: 4 }}>
                {(['standard', 'fine', 'ultra', 'custom'] as AtelierPrecisionMode[]).map((pm) => (
                  <button
                    key={pm}
                    id={`btn-precision-${pm}`}
                    type="button"
                    className={`zk-chip ${precisionMode === pm ? 'active' : ''}`}
                    onClick={() => setPrecisionMode(pm)}
                  >
                    {pm === 'standard' ? 'Std' : pm === 'fine' ? 'Fine' : pm === 'ultra' ? 'Ultra' : 'Özel'}
                  </button>
                ))}
              </div>
              {precisionMode === 'custom' && (
                <input
                  type="number"
                  className="zk-input"
                  style={{ width: 78, fontFamily: 'var(--zk-font-mono)' }}
                  step={0.001}
                  min={0.0001}
                  value={customStep}
                  onChange={(e) => setCustomStep(Number(e.target.value) || 0.001)}
                  aria-label="Özel adım büyüklüğü"
                />
              )}
            </div>
          </div>

          {/* MODE 1: STORY & ADAPTIVE PRECISION CONTROLS + 7-QUESTION KNOWLEDGE CARD */}
          {centerMode === 'story' && (
            <>
              <div className="nova-panel-box" style={{ borderColor: 'rgba(56, 189, 248, 0.35)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                  <span className="zk-badge info" style={{ fontSize: '0.66rem' }}>
                    {activeChapter.code} · {activeChapter.title}
                  </span>
                  <span className="nova-mini-pill">
                    {getAdaptiveChapterBranchNote(activeChapter.index, wallpaper.activeWallpaper.contentType).badgeTr}
                  </span>
                </div>
                <h3 style={{ margin: '5px 0 3px', fontSize: '0.96rem' }}>{activeChapter.titleTr}</h3>
                <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--zk-text-secondary)' }}>
                  <em>“{activeChapter.storyTr}”</em> — <strong>Hedef:</strong> {activeChapter.goalTr}
                </p>
              </div>

              {/* Schema-Driven Fine-Grained Parameter Controls */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {visibleChapterParams.map((param) => {
                  const val = draftValues[param.id] ?? param.defaultValue;
                  const step = getActiveStep(param);
                  const isSelected = selectedParam.id === param.id;
                  const isLocked = Boolean(lockedParams[param.id]);
                  const isChanged = Math.abs(val - (appliedValues[param.id] ?? param.defaultValue)) > 1e-6;

                  return (
                    <div
                      key={param.id}
                      className="nova-panel-box"
                      onClick={() => setSelectedParamId(param.id)}
                      style={{
                        cursor: 'pointer',
                        borderColor: isSelected ? 'var(--primary)' : isChanged ? 'rgba(251, 191, 36, 0.5)' : undefined
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <div>
                          <strong style={{ fontSize: '0.82rem' }}>{param.nameTr}</strong>{' '}
                          <span className="nova-mono-val" style={{ fontSize: '0.67rem', opacity: 0.75 }}>
                            ({param.id})
                          </span>
                          {isChanged && (
                            <span className="zk-badge warning" style={{ marginLeft: 6, fontSize: '0.58rem' }}>
                              TASLAK
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', gap: 5, alignItems: 'center' }} onClick={(e) => e.stopPropagation()}>
                          <input
                            type="number"
                            className="zk-input"
                            style={{ width: 90, fontFamily: 'var(--zk-font-mono)', fontSize: '0.76rem', padding: '3px 6px' }}
                            min={param.min}
                            max={param.max}
                            step={step}
                            disabled={isLocked}
                            value={Number(val.toFixed(param.displayPrecision))}
                            onChange={(e) => {
                              const n = Number(e.target.value);
                              if (!Number.isNaN(n)) setDraftParam(param.id, n);
                            }}
                            aria-label={`${param.nameTr} sayısal giriş`}
                          />
                          <span className="nova-mono-val" style={{ fontSize: '0.7rem', minWidth: 28 }}>{param.unit}</span>
                          <button
                            type="button"
                            className="zk-btn ghost sm"
                            style={{ padding: '2px 6px', fontSize: '0.68rem' }}
                            onClick={() => setLockedParams((prev) => ({ ...prev, [param.id]: !prev[param.id] }))}
                          >
                            {isLocked ? '🔒' : '🔓'}
                          </button>
                          <button
                            type="button"
                            className="zk-btn ghost sm"
                            style={{ padding: '2px 6px', fontSize: '0.68rem' }}
                            disabled={isLocked}
                            onClick={() => setDraftParam(param.id, param.defaultValue)}
                          >
                            ↺
                          </button>
                          <button
                            type="button"
                            className="zk-btn ghost sm"
                            style={{ padding: '2px 6px', fontSize: '0.68rem' }}
                            onClick={() => {
                              setSelectedParamId(param.id);
                              setCenterMode('impact');
                            }}
                          >
                            Impact
                          </button>
                        </div>
                      </div>
                      <input
                        type="range"
                        min={param.min}
                        max={param.max}
                        step={step}
                        disabled={isLocked}
                        value={val}
                        onChange={(e) => setDraftParam(param.id, Number(e.target.value))}
                        style={{ width: '100%', marginTop: 6 }}
                      />
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.66rem', color: 'var(--zk-text-muted)' }}>
                        <span>Aralık: {param.min} – {param.max} {param.unit} (Önerilen: {param.recommendedMin}–{param.recommendedMax})</span>
                        <span>Adım ({precisionMode}): {step} • {param.mapping}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Section 5: 7-Question Parameter Knowledge Card + Influence Graph */}
              <div className="nova-panel-box" style={{ background: 'rgba(15, 23, 42, 0.45)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, flexWrap: 'wrap', gap: 6 }}>
                  <strong style={{ fontSize: '0.86rem' }}>
                    5. Parametre Bilgi Kartı (7 Soru): {selectedParam.nameTr}
                  </strong>
                  <span className="nova-mini-pill">{selectedParam.engine} · {selectedParam.type}</span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: '0.72rem' }}>
                  <div><strong>1. Nedir?</strong> {selectedParam.explanation.whatIsItTr}</div>
                  <div><strong>2. Neyi Kontrol Eder?</strong> {selectedParam.explanation.whatItControlsTr}</div>
                  <div><strong>3. Artırıldığında (+):</strong> {selectedParam.explanation.increaseEffectTr}</div>
                  <div><strong>4. Azaltıldığında (−):</strong> {selectedParam.explanation.decreaseEffectTr}</div>
                  <div><strong>5. Çıktı Farkı:</strong> {selectedParam.explanation.outputDeltaTr}</div>
                  <div><strong>6. Performans Etkisi:</strong> {selectedParam.explanation.performanceImpactTr}</div>
                </div>
                <div style={{ marginTop: 8, fontSize: '0.72rem' }}>
                  <strong>7. Bağımlılık &amp; Etki Grafiği:</strong>{' '}
                  {selectedParam.dependencies.length > 0 ? (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 4 }}>
                      {selectedParam.dependencies.map((d) => (
                        <span key={d.targetParamId} className="nova-mini-pill">
                          → {d.targetParamId} ({d.relation}: {d.noteTr})
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span style={{ color: 'var(--zk-text-secondary)' }}>Bağımsız parametre (doğrudan alt bağımlılık yok)</span>
                  )}
                </div>
              </div>
            </>
          )}

          {/* MODE 2: IMPACT LAB — 4-POINT CONTROLLED PARAMETER SWEEP (Section 8) */}
          {centerMode === 'impact' && (
            <div className="nova-panel-box">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '0.94rem' }}>8. Impact Lab — 4 Noktalı Kontrollü Parametre Taraması</h3>
                  <span style={{ fontSize: '0.72rem', color: 'var(--zk-text-secondary)' }}>
                    Sabit duvar kağıdı karesi, sabit ışık ve sabit geometri altında tek parametre değişiminin görsel ve süre etkisi
                  </span>
                </div>
                <select
                  className="zk-select"
                  style={{ width: 220 }}
                  value={selectedParam.id}
                  onChange={(e) => setSelectedParamId(e.target.value)}
                  aria-label="Impact Lab parametresi"
                >
                  {registry.map((p) => (
                    <option key={p.id} value={p.id}>{p.nameTr}</option>
                  ))}
                </select>
              </div>

              <div className="nova-flagship-grid">
                {impactSamples.map((samp) => (
                  <div key={samp.label} className="nova-panel-box" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: '0.78rem' }}>{samp.label}</strong>
                      <span className="nova-mono-val" style={{ fontSize: '0.78rem' }}>
                        {samp.value} {selectedParam.unit}
                      </span>
                    </div>
                    <div
                      style={{
                        height: 62,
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
                          height: 40,
                          borderRadius: 8,
                          background: `rgba(15,23,42,${selectedParam.id === 'glass.material.opacity' ? samp.value : draftOpacity})`,
                          backdropFilter: `blur(${selectedParam.id === 'glass.blur.radius' ? samp.value : draftBlur}px)`,
                          border: `1px solid rgba(226,238,255,${selectedParam.id === 'glass.optical.fresnel.power' ? samp.value : draftFresnel})`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '0.68rem',
                          color: '#f8fafc',
                          fontWeight: 700
                        }}
                      >
                        Δ {samp.deltaFromCurrent >= 0 ? `+${samp.deltaFromCurrent}` : samp.deltaFromCurrent}
                      </div>
                    </div>
                    <div style={{ fontSize: '0.69rem', color: 'var(--zk-text-secondary)' }}>{samp.visualNoteTr}</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'auto' }}>
                      <span className="nova-mono-val" style={{ fontSize: '0.66rem' }}>
                        Tahmini: {samp.estimatedFrameDeltaMs >= 0 ? `+${samp.estimatedFrameDeltaMs}` : samp.estimatedFrameDeltaMs} ms
                      </span>
                      <button
                        type="button"
                        className="zk-btn ghost sm"
                        style={{ padding: '2px 8px', fontSize: '0.68rem' }}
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
            </div>
          )}

          {/* MODE 3: COMPARISON THEATRE (Section 10 — Multi-Branch A/B/C/D) */}
          {centerMode === 'compare' && (
            <div className="nova-panel-box">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '0.94rem' }}>10. Comparison Theatre — Çoklu Dal Deney &amp; Karşılaştırma</h3>
                  <span style={{ fontSize: '0.72rem', color: 'var(--zk-text-secondary)' }}>
                    Her dal aktif masaüstünden izoledir; dilediğiniz dalı taslağa veya üretime terfi ettirebilirsiniz
                  </span>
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
                  + Mevcut Taslaktan Dal Oluştur
                </button>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                <select className="zk-select" style={{ flex: 1, minWidth: 180 }} value={compareBranchAId} onChange={(e) => setCompareBranchAId(e.target.value)}>
                  {branches.map((b) => <option key={b.id} value={b.id}>Sol (A): {b.name}</option>)}
                </select>
                <select className="zk-select" style={{ flex: 1, minWidth: 180 }} value={compareBranchBId} onChange={(e) => setCompareBranchBId(e.target.value)}>
                  {branches.map((b) => <option key={b.id} value={b.id}>Sağ (B): {b.name}</option>)}
                </select>
              </div>

              {/* Split-Slider Live Glass Comparison */}
              <div className="nova-compare-wrap" style={{ height: 155, background: PREVIEW_ENVS[previewEnv].bgCss }}>
                <div
                  className="nova-compare-pane"
                  style={{
                    background: `rgba(10,16,30,${branchA.values['glass.material.opacity'] ?? 0.5})`,
                    backdropFilter: `blur(${branchA.values['glass.blur.radius'] ?? 16}px)`
                  }}
                >
                  <strong>A · {branchA.name}</strong>
                  <span className="nova-mono-val" style={{ fontSize: '0.7rem' }}>
                    IOR {branchA.values['glass.material.ior']} · Blur {branchA.values['glass.blur.radius']}px · Rough {branchA.values['glass.material.roughness']}
                  </span>
                </div>
                <div
                  className="nova-compare-pane right"
                  style={{
                    background: `rgba(10,16,30,${branchB.values['glass.material.opacity'] ?? 0.7})`,
                    backdropFilter: `blur(${branchB.values['glass.blur.radius'] ?? 20}px)`,
                    clipPath: `inset(0 0 0 ${compareSplitPct}%)`
                  }}
                >
                  <strong>B · {branchB.name}</strong>
                  <span className="nova-mono-val" style={{ fontSize: '0.7rem' }}>
                    IOR {branchB.values['glass.material.ior']} · Blur {branchB.values['glass.blur.radius']}px · Rough {branchB.values['glass.material.roughness']}
                  </span>
                </div>
                <div className="nova-compare-divider" style={{ left: `${compareSplitPct}%` }} />
              </div>
              <input type="range" min={10} max={90} value={compareSplitPct} onChange={(e) => setCompareSplitPct(Number(e.target.value))} style={{ width: '100%', marginTop: 6 }} />

              <div style={{ display: 'flex', gap: 6, marginTop: 8, marginBottom: 10 }}>
                <button type="button" className="zk-btn sm ghost" onClick={() => { commitDraftValues({ ...branchA.values }); notify(`${branchA.name} taslağa yüklendi`); }}>
                  A’yı Taslağa Yükle
                </button>
                <button type="button" className="zk-btn sm ghost" onClick={() => { commitDraftValues({ ...branchB.values }); notify(`${branchB.name} taslağa yüklendi`); }}>
                  B’yi Taslağa Yükle
                </button>
                <button type="button" className="zk-btn sm primary" onClick={() => applyDraftToActiveDesktop(branchA.values)}>
                  A’yı Masaüstüne Terfi Ettir
                </button>
              </div>

              <div style={{ fontSize: '0.73rem' }}>
                <strong>Parametre Farkları ({branchDiffs.length}):</strong>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5, marginTop: 6 }}>
                  {branchDiffs.map((d) => (
                    <div key={d.id} className="nova-subengine-chip">
                      <strong>{d.nameTr}</strong>
                      <span className="nova-mono-val">A: {d.valueA} {d.unit} → B: {d.valueB} {d.unit}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* MODE 4: CONSTRAINT VALIDATION REPORT & 14-PHASE ROADMAP */}
          {centerMode === 'discover' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="nova-panel-box">
                <h3 style={{ margin: '0 0 8px', fontSize: '0.92rem' }}>
                  3.5 Constraint &amp; Compatibility Engine Doğrulama Raporu ({validation.valid ? 'GEÇERLİ' : 'GEÇERSİZ'})
                </h3>
                {validation.findings.length === 0 ? (
                  <div className="zk-badge healthy">✓ Çakışma, geçersiz aralık veya maliyet uyarısı yok — aktif masaüstüne uygulamaya hazır.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {validation.findings.map((f) => (
                      <div key={f.id} className="nova-subengine-chip">
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <strong>{f.parameterId}</strong>
                          <span className={`zk-badge ${f.severity === 'INVALID' ? 'critical' : 'warning'}`} style={{ fontSize: '0.6rem' }}>
                            {f.severity}
                          </span>
                        </div>
                        <span>{f.messageTr} — <em>{f.suggestionTr}</em></span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="nova-panel-box">
                <h3 style={{ margin: '0 0 8px', fontSize: '0.9rem' }}>19. Nova Visual Atelier X Yol Haritası (Faz 0–13)</h3>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5, fontSize: '0.72rem' }}>
                  {ATELIER_ROADMAP_PHASES_14.map((ph) => (
                    <div key={ph.phase} className="nova-subengine-chip">
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <strong>Faz {ph.phase} · {ph.focus}</strong>
                        <span className="zk-badge healthy" style={{ fontSize: '0.56rem' }}>{ph.status}</span>
                      </div>
                      <span>{ph.deliverableTr}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* ----- 12.3 RIGHT PANEL: DYNAMIC LIVE PREVIEW 2.0 + 12.5 CONTEXTUAL AI COPILOT ----- */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* 7. Dynamic Live Preview 2.0 */}
          <div className="nova-panel-box" style={{ padding: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 6, flexWrap: 'wrap' }}>
              <strong style={{ fontSize: '0.82rem' }}>7. Dynamic Live Preview 2.0</strong>
              <span className="zk-badge info" style={{ fontSize: '0.6rem' }}>
                Sadakat: {previewFidelity.toUpperCase()}
              </span>
            </div>

            {/* Multi-Environment & Mode Selectors */}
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

            {/* Live Simulated Multi-Environment Glass Viewport */}
            <div
              style={{
                height: 185,
                borderRadius: 14,
                background: PREVIEW_ENVS[previewEnv].bgCss,
                filter: `brightness(${100 + draftExposure}%) contrast(${draftContrast}%)`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 16,
                position: 'relative',
                overflow: 'hidden'
              }}
            >
              <div
                style={{
                  width: '90%',
                  padding: 14,
                  borderRadius: 16,
                  background: `rgba(11, 16, 32, ${draftOpacity})`,
                  backdropFilter: `blur(${draftBlur}px) saturate(145%)`,
                  border: `1px solid rgba(226, 238, 255, ${Math.min(0.85, draftFresnel)})`,
                  boxShadow: `inset 0 1px 0 rgba(255,255,255,${(draftFresnel * 0.45).toFixed(2)}), 0 ${Math.round(draftElevation * 0.7)}px ${Math.round(draftElevation * 1.8)}px rgba(0,0,0,0.42)`,
                  transform: simTransform,
                  transition: 'all 220ms ease',
                  color: '#f8fafc'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', fontWeight: 700 }}>
                  <span>TASLAK CAM ÖNİZLEME</span>
                  <span className="nova-mono-val">{simState.toUpperCase()}</span>
                </div>
                <div className="nova-mono-val" style={{ fontSize: '0.67rem', marginTop: 6, opacity: 0.9 }}>
                  IOR {(draftValues['glass.material.ior'] ?? 1.52).toFixed(4)} • Blur {draftBlur}px • Rough {(draftValues['glass.material.roughness'] ?? 0.12).toFixed(3)}
                </div>
                <div className="nova-mono-val" style={{ fontSize: '0.65rem', marginTop: 2, opacity: 0.78 }}>
                  Grensiz · Glowsuz • Z=0 Doğrudan Örnekleme
                </div>
              </div>
            </div>

            {/* Simulated Interaction States & Fidelity Selector */}
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 8 }}>
              {(['idle', 'hover', 'focus', 'press', 'drag'] as SimStateId[]).map((st) => (
                <button key={st} type="button" className={`zk-chip ${simState === st ? 'active' : ''}`} onClick={() => setSimState(st)}>
                  {st}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 4, marginTop: 6 }}>
              {(['interactive', 'high-fidelity', 'production'] as PreviewFidelityId[]).map((f) => (
                <button key={f} type="button" className={`zk-chip ${previewFidelity === f ? 'active' : ''}`} onClick={() => setPreviewFidelity(f)}>
                  {f}
                </button>
              ))}
            </div>
          </div>

          {/* 9. & 12.5 Contextual AI Copilot Panel (PROPOSE -> SIMULATE -> EXPLAIN -> COMPARE -> APPROVAL -> APPLY) */}
          {aiEnabled && (
            <div className="nova-panel-box" style={{ padding: 10, borderColor: 'rgba(99, 102, 241, 0.45)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <strong style={{ fontSize: '0.84rem' }}>9. AI Copilot (8 Mod · İnsan Onaylı)</strong>
                <span className="nova-mini-pill">Offline Şema Motoru</span>
              </div>

              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 8 }}>
                {AI_MODES_8.map((m) => (
                  <button key={m.id} type="button" className={`zk-chip ${aiMode === m.id ? 'active' : ''}`} onClick={() => setAiMode(m.id)}>
                    {m.label}
                  </button>
                ))}
              </div>

              <textarea
                id="input-atelier-ai-prompt"
                className="zk-input"
                rows={2}
                style={{ fontSize: '0.74rem', marginBottom: 6 }}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                aria-label="AI Copilot doğal dil isteği"
              />
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 8 }}>
                <button id="btn-atelier-ai-propose" type="button" className="zk-btn primary sm" onClick={() => handleRunAiCopilot()}>
                  ✦ Öneri Seti Oluştur
                </button>
                <button
                  type="button"
                  className="zk-btn ghost sm"
                  onClick={() => {
                    const p = 'GPU performansını optimize et';
                    setAiPrompt(p);
                    setAiMode('optimize');
                    handleRunAiCopilot(p);
                  }}
                >
                  Performans Optimize Et
                </button>
              </div>

              {activeProposal && (
                <div
                  id="atelier-ai-proposal-card"
                  style={{
                    padding: 10,
                    borderRadius: 12,
                    border: '1px solid rgba(56, 189, 248, 0.45)',
                    background: 'rgba(15, 23, 42, 0.62)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    fontSize: '0.72rem'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>{activeProposal.goalTr}</strong>
                    <span className="zk-badge healthy" style={{ fontSize: '0.58rem' }}>
                      %{activeProposal.confidencePct} · {activeProposal.measurementKind}
                    </span>
                  </div>
                  <div style={{ color: 'var(--zk-text-secondary)' }}>{activeProposal.summaryTr}</div>

                  {activeProposal.changes.length > 0 && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {activeProposal.changes.map((c) => (
                        <div key={c.parameter} className="nova-subengine-chip">
                          <span className="nova-mono-val">
                            {c.parameterNameTr}: {c.current} → <strong>{c.proposed} {c.unit}</strong>
                          </span>
                          <span>{c.reasonTr}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div style={{ fontSize: '0.66rem', color: 'var(--zk-text-muted)' }}>
                    Kaynak: {activeProposal.sourceLabel} • {activeProposal.assumptionsTr}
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
        </div>
      </div>

      {/* ===== 12.4 BOTTOM PANEL: EXPERIMENT DOCK ===== */}
      <div
        className="nova-panel-box"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
          padding: '10px 14px'
        }}
      >
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <strong style={{ fontSize: '0.78rem' }}>12.4 Experiment Dock:</strong>
          <button type="button" className="zk-btn ghost sm" disabled={draftPast.length === 0} onClick={undoDraft}>
            ↶ Taslak Geri Al
          </button>
          <button type="button" className="zk-btn ghost sm" disabled={draftFuture.length === 0} onClick={redoDraft}>
            ↷ Yinele
          </button>
          <button
            type="button"
            className="zk-btn ghost sm"
            onClick={() => {
              const id = `snap_${Date.now().toString(36)}`;
              setSnapshots((prev) => [{ id, label: `Anlık Görüntü #${prev.length + 1}`, values: { ...draftValues } }, ...prev]);
              notify('Taslak anlık görüntüsü (snapshot) kaydedildi');
            }}
          >
            📸 Anlık Görüntü ({snapshots.length})
          </button>
          <button
            type="button"
            className="zk-btn ghost sm"
            onClick={() => {
              commitDraftValues({ ...appliedValues });
              notify('Taslak aktif masaüstü değerlerine geri döndürüldü');
            }}
          >
            Taslağı Sıfırla
          </button>
        </div>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className={`zk-badge ${validation.valid ? 'healthy' : 'critical'}`} style={{ fontSize: '0.68rem' }}>
            {validation.valid ? '✓ Doğrulama Geçti' : '✕ Geçersiz Değer'}
          </span>
          <button
            type="button"
            className="zk-btn primary sm"
            disabled={!validation.valid || pendingDiffs.length === 0}
            onClick={() => applyDraftToActiveDesktop()}
          >
            ✓ {pendingDiffs.length} Değişikliği Masaüstüne Uygula
          </button>
        </div>
      </div>
    </section>
  );
};
