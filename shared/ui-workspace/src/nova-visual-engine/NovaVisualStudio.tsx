/**
 * NOVA VISUAL ENGINE 2.0 — 5-PRODUCT MODULAR APPEARANCE & RENDERING STUDIO
 *
 * Product Pillars (Section 12):
 *  1. Material Studio   — 5 Flagship Glass Families, 10 Optical Pillars, 61 Visual Styles (Glass vs Physical),
 *                         Procedural Material Node Designer, 2D/3D Spatial WebGL2 Stage, 10 Lighting Models & 12 Micro-Surface
 *  2. Effect Studio     — Photoshop-Style Layered Effect Stack (Reorder, Blend, Mask, Anim Binding),
 *                         12 Blur Algorithms + 8 Flags, 8 Reflection Techs + 10 Params, 11 Refraction Modes, 94 Composable Effects
 *  3. Motion Studio     — 4 Animation Systems (Material/UI/Physical/Light), Synchronized Multi-Track Composition Timeline
 *                         with Play/Pause/Scrub Live Preview, 68 Animations, Harmonic Spring & 11 Curves, State Machine
 *  4. Visual Runtime    — 8 Consolidated Core Engines + Rust Crate Map, 15 Infrastructure Services,
 *                         Dynamic Dependency-Solved 12-Pass Render Graph, Visual Performance Profiler, Sandboxed WGSL Playground
 *  5. Appearance Center — Nova Obsidian Default Profile, 8-Scope Hierarchy (Live Dock/Window/Notification Overrides),
 *                         Color Management (sRGB, Display P3 != DCI-P3, Rec.2020, Linear, scRGB, HDR10/PQ, HLG, ACES),
 *                         A/B Comparator, Quality Profiles (Eco/Balanced/High/Ultra), Adaptive AI, Presets, JSON & Plugin SDK
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  NOVA_ANIMATIONS,
  NOVA_VISUAL_EFFECTS,
  NOVA_VISUAL_STYLES,
  STATE_CHOREOGRAPHY_TABLE,
  TIMING_CURVES,
  type AnimationCategory,
  type EffectCategory,
  type TimingCurveId,
  type VisualStyleCategory
} from './catalogs';
import {
  NOVA_QUALITY_PROFILES,
  getCatalogSummaryStats,
  type NovaQualityProfileId
} from './core-engines';
import {
  NOVA_GLSL_DUAL_KAWASE_PASS,
  NOVA_WGSL_OPTICAL_MATERIAL_SHADER,
  NovaShaderPreviewRenderer
} from './shaders';
import {
  NOVA_8_SCOPES,
  NOVA_BLUR_ALGORITHMS,
  NOVA_COLOR_STANDARDS,
  NOVA_EFFECT_SUB_ENGINES,
  NOVA_FLAGSHIP_GLASS_FAMILIES,
  NOVA_LIGHTING_MODELS,
  NOVA_MICRO_SURFACE_ITEMS,
  NOVA_OPTICAL_PILLARS,
  NOVA_REFLECTION_TECHNOLOGIES,
  NOVA_REFRACTION_CAPABILITIES,
  NOVA_V2_ANIMATION_SYSTEMS,
  NOVA_V2_CORE_ENGINES,
  NOVA_V2_INFRASTRUCTURE_SERVICES,
  WINDOW_OPEN_COMPOSITION_TRACKS,
  evaluateCompositionTimeline,
  validateWgslShaderSandbox,
  type ColorSpaceStandardId,
  type EffectBlendMode,
  type EffectMaskMode
} from './v2-architecture';
import { useNovaVisualEngine } from './NovaVisualContext';
import {
  NovaXControlCenterAndSignaturesPanel,
  NovaXMaterialAndSignaturePanel,
  NovaXMotionControlPanel,
  NovaXOpticalLabPanel,
  NovaXRenderArchitecturePanel
} from './NovaXPanels';

type ProductPillarTab = 'material' | 'effect' | 'motion' | 'runtime' | 'appearance';

const STYLE_CATEGORIES: Array<{ id: VisualStyleCategory; titleTr: string; count: number; badge: string }> = [
  { id: 'glass', titleTr: 'A. Cam Tabanlı Stiller', count: 18, badge: 'CAM' },
  { id: 'physical', titleTr: 'B. Fiziksel Materyaller', count: 16, badge: 'FİZİKSEL' },
  { id: 'geometric', titleTr: 'C. Geometrik & Yüzey', count: 15, badge: 'GEOMETRİ' },
  { id: 'atmosphere', titleTr: 'D. Işık & Atmosfer', count: 12, badge: 'ATMOSFER' }
];

const EFFECT_CATEGORIES: Array<{ id: EffectCategory; titleTr: string; count: number }> = [
  { id: 'optical', titleTr: 'Optik', count: 15 },
  { id: 'light', titleTr: 'Işık', count: 19 },
  { id: 'surface', titleTr: 'Yüzey', count: 20 },
  { id: 'depth', titleTr: 'Derinlik', count: 14 },
  { id: 'color', titleTr: 'Renk', count: 13 },
  { id: 'interactive', titleTr: 'Etkileşim', count: 13 }
];

const ANIM_CATEGORIES: Array<{ id: AnimationCategory; titleTr: string; count: number }> = [
  { id: 'ui', titleTr: 'Temel UI', count: 12 },
  { id: 'liquid', titleTr: 'Sıvı', count: 17 },
  { id: 'physics', titleTr: 'Fiziksel', count: 15 },
  { id: 'light', titleTr: 'Işık', count: 12 },
  { id: 'state', titleTr: 'Pencere/Durum', count: 12 }
];

const ROUTE_LIST = [
  { id: 'dashboard', labelTr: 'Ana Sayfa Kokpiti' },
  { id: 'inventory', labelTr: 'Stoklar & Barkod' },
  { id: 'procurement', labelTr: 'Satın Alma & Teklif' },
  { id: 'finance', labelTr: 'Finans & Cari' },
  { id: 'analytics', labelTr: 'Analitik & Raporlar' },
  { id: 'ai', labelTr: 'Zaiko AI Asistanı' }
];

const SliderRow: React.FC<{
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  warnAbove?: number;
  onChange: (val: number) => void;
}> = ({ label, value, min, max, step = 1, unit = '', warnAbove, onChange }) => (
  <div className="nova-slider-row">
    <div className="nova-slider-head">
      <span>
        {label}
        {warnAbove !== undefined && value > warnAbove && (
          <em style={{ color: '#f59e0b', marginLeft: 6, fontStyle: 'normal', fontSize: '0.68rem' }}>
            (Temiz Cam Önerisi ≤{warnAbove}{unit})
          </em>
        )}
      </span>
      <span className="nova-mono-val">
        {value}
        {unit}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  </div>
);

export const NovaVisualStudio: React.FC<{
  onNotify?: (msg: string) => void;
}> = ({ onNotify }) => {
  const {
    config,
    compiled,
    hardware,
    plugins,
    togglePlugin,
    presetsLibrary,
    canUndo,
    canRedo,
    undo,
    redo,
    selectStyle,
    applyFlagshipFamily,
    applyNovaObsidianDefault,
    patchV2,
    updateEffectStackLayer,
    reorderEffectStackLayer,
    addEffectStackLayer,
    removeEffectStackLayer,
    updateProceduralNode,
    setQualityProfile,
    toggleEffect,
    setEffectIntensity,
    patchMaterial,
    patchEdge,
    patchLighting,
    patchDepth,
    patchAnimation,
    patchAdaptive,
    setAmbientAnimation,
    setRouteTransition,
    setPerRouteStyle,
    saveCustomPreset,
    applyPreset,
    exportPresetJson,
    importPresetJson,
    resetToDefault
  } = useNovaVisualEngine();

  const [activePillar, setActivePillar] = useState<ProductPillarTab>('material');
  const [styleCat, setStyleCat] = useState<VisualStyleCategory>('glass');
  const [styleSearch, setStyleSearch] = useState('');
  const [effectCat, setEffectCat] = useState<EffectCategory>('optical');
  const [effectSearch, setEffectSearch] = useState('');
  const [animCat, setAnimCat] = useState<AnimationCategory>('liquid');
  const [selectedLayerId, setSelectedLayerId] = useState<string>('layer_02');
  const [addLayerEffectId, setAddLayerEffectId] = useState<string>('caustics');
  const [shaderLang, setShaderLang] = useState<'wgsl' | 'glsl'>('wgsl');
  const [compareSplitPct, setCompareSplitPct] = useState(50);
  const [compareStyleA, setCompareStyleA] = useState('smoked-glass');
  const [compareStyleB, setCompareStyleB] = useState('prism-glass');
  const [customPresetName, setCustomPresetName] = useState('');
  const [jsonBuffer, setJsonBuffer] = useState('');

  // Motion Studio Synchronized Animation Composition Timeline playback state
  const [timelinePct, setTimelinePct] = useState(65);
  const [timelinePlaying, setTimelinePlaying] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<NovaShaderPreviewRenderer | null>(null);
  const [shaderBackendLabel, setShaderBackendLabel] = useState('WebGL2');
  const [lastCompileMs, setLastCompileMs] = useState(0);

  const stats = useMemo(() => getCatalogSummaryStats(), []);
  const v2 = config.v2;
  const wgslCheck = useMemo(() => validateWgslShaderSandbox(v2.customWgslSource), [v2.customWgslSource]);
  const timelineFrame = useMemo(() => evaluateCompositionTimeline(timelinePct / 100), [timelinePct]);

  // Timeline animation loop when playing
  useEffect(() => {
    if (!timelinePlaying) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setTimelinePct((prev) => {
        const next = prev + dt * 42;
        return next > 100 ? 0 : next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [timelinePlaying]);

  // Mount live interactive WebGL2 Optical & 3D Spatial Renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new NovaShaderPreviewRenderer(canvas, {
      ...compiled.shaderUniforms,
      time: 0,
      resolution: [canvas.clientWidth || 640, canvas.clientHeight || 260],
      pointer: [0.52, 0.44]
    });
    rendererRef.current = renderer;
    setShaderBackendLabel(renderer.telemetry.backend);
    setLastCompileMs(renderer.telemetry.shaderCompiledMs);
    renderer.start();

    const onMove = (ev: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      renderer.updateUniforms({
        pointer: [(ev.clientX - rect.left) / rect.width, (ev.clientY - rect.top) / rect.height]
      });
    };
    canvas.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      canvas.removeEventListener('pointermove', onMove);
      renderer.destroy();
      rendererRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    rendererRef.current?.updateUniforms(compiled.shaderUniforms);
  }, [compiled.shaderUniforms]);

  const filteredStyles = useMemo(() => {
    const q = styleSearch.trim().toLowerCase();
    return NOVA_VISUAL_STYLES.filter(
      (s) =>
        (q ? true : s.category === styleCat) &&
        (!q || s.name.toLowerCase().includes(q) || s.nameTr.toLowerCase().includes(q) || s.characterTr.toLowerCase().includes(q))
    );
  }, [styleCat, styleSearch]);

  const filteredEffects = useMemo(() => {
    const q = effectSearch.trim().toLowerCase();
    return NOVA_VISUAL_EFFECTS.filter(
      (e) =>
        (q ? true : e.category === effectCat) &&
        (!q || e.name.toLowerCase().includes(q) || e.nameTr.toLowerCase().includes(q) || e.descriptionTr.toLowerCase().includes(q))
    );
  }, [effectCat, effectSearch]);

  const activeEffectMap = useMemo(() => {
    const m = new Map<string, (typeof compiled.activeEffects)[number]>();
    for (const fx of compiled.activeEffects) m.set(fx.effectId, fx);
    return m;
  }, [compiled.activeEffects]);

  const selectedStackLayer =
    v2.effectStack.find((l) => l.id === selectedLayerId) || v2.effectStack[0] || null;

  const styleObjA = NOVA_VISUAL_STYLES.find((s) => s.id === compareStyleA) || NOVA_VISUAL_STYLES[0];
  const styleObjB = NOVA_VISUAL_STYLES.find((s) => s.id === compareStyleB) || NOVA_VISUAL_STYLES[16];

  const notify = (msg: string) => onNotify?.(msg);

  const activeStackLayersCount = v2.effectStack.filter((l) => l.enabled).length;

  return (
    <section className="zk-card nova-studio" aria-label="Nova Visual Engine X">
      {/* ===== HEADER & RUNTIME TELEMETRY ===== */}
      <div className="nova-studio-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="zk-badge info" style={{ fontSize: '0.7rem' }}>
              NOVA VISUAL ENGINE X
            </span>
            <span className="zk-badge healthy" style={{ fontSize: '0.7rem' }}>
              {config.x.cleanGlassNoGrainNoGlow ? 'SAF OPTİK CAM (GRENSİZ · GLOWSUZ)' : compiled.style.nameTr}
            </span>
            <span className="zk-badge neutral" style={{ fontSize: '0.7rem' }}>
              {hardware.renderBackend} • {compiled.dynamicRenderGraph.totalFrameMs} ms/kare •{' '}
              {compiled.dynamicRenderGraph.estimatedVramMb} MB VRAM • {config.x.brdfModel.toUpperCase()}
            </span>
            <span className="zk-badge warning" style={{ fontSize: '0.7rem' }}>
              {v2.colorManagement.standard.toUpperCase()} • {config.x.renderQualityTier.toUpperCase()}
            </span>
          </div>
          <h2 style={{ fontSize: '1.22rem', margin: '6px 0 2px' }}>
            Nova Visual Engine X — Premium Optical Computing &amp; Lazy Studio Platformu
          </h2>
          <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--zk-text-secondary)' }}>
            48 Materyal Ailesi • 110+ Efekt • 68+ Animasyon • 7 BRDF • 14 Kontrol Bölümü • 6 Render Tier • 15 İmza Teknolojisi • Runtime/Studio Ayrımı
          </p>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            id="btn-nova-obsidian-default"
            type="button"
            className="zk-btn primary sm"
            onClick={() => {
              applyNovaObsidianDefault();
              notify('Nova Obsidian (Grensiz & Glowsuz) varsayılan profili uygulandı');
            }}
          >
            ◆ Nova Obsidian Varsayılan
          </button>
          <button
            id="btn-nova-undo"
            type="button"
            className="zk-btn sm ghost"
            disabled={!canUndo}
            onClick={() => {
              undo();
              notify('Önceki görsel duruma geri alındı');
            }}
          >
            ↶ Geri Al
          </button>
          <button
            id="btn-nova-redo"
            type="button"
            className="zk-btn sm ghost"
            disabled={!canRedo}
            onClick={() => {
              redo();
              notify('Görsel değişiklik yinelendi');
            }}
          >
            ↷ Yinele
          </button>
          <button
            id="btn-nova-reset"
            type="button"
            className="zk-btn sm ghost"
            onClick={() => {
              resetToDefault();
              notify('Nova Visual Engine X sıfırlandı');
            }}
          >
            Sıfırla
          </button>
        </div>
      </div>

      {/* ===== LIVE INTERACTIVE WEBGL2 OPTICAL & 3D SPATIAL STAGE ===== */}
      <div className="nova-shader-stage">
        <canvas ref={canvasRef} aria-label="Nova X WebGL2 Optik & 3D Uzamsal Shader Sahnesi" />
        <div className="nova-shader-overlay">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <span className="nova-shader-pill">
                {compiled.style.nameTr} ({config.x.materialFamilyId})
              </span>
              <span className="nova-shader-pill">
                IOR {config.material.ior.toFixed(config.x.iorPrecisionDecimals)} • {v2.blurAlgorithm} ({config.material.blurRadius}px) • BRDF: {config.x.brdfModel}
              </span>
              <span className="nova-shader-pill">
                Pass: {compiled.dynamicRenderGraph.activePassCount}/12 ({compiled.dynamicRenderGraph.skippedPassCount} Atlandı)
              </span>
            </div>
            <div style={{ display: 'flex', gap: 6, pointerEvents: 'auto' }}>
              <button
                id="btn-toggle-spatial-3d"
                type="button"
                className={`zk-btn sm ${v2.spatial3D ? 'primary' : 'ghost'}`}
                onClick={() => {
                  patchV2({ spatial3D: !v2.spatial3D });
                  notify(v2.spatial3D ? '2D Cam Panel Modu' : '3D Spatial Material System aktif');
                }}
              >
                {v2.spatial3D ? '◆ 3D Spatial Aktif' : '◇ 2D / 3D Spatial'}
              </button>
              <span className="nova-shader-pill">
                {shaderBackendLabel} • {lastCompileMs.toFixed(1)} ms
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 8, flexWrap: 'wrap' }}>
            <span className="nova-shader-pill">
              Karakter: Yüzey {config.x.characterBinding.surface} · Kenar {config.x.characterBinding.edges} · Hover {config.x.characterBinding.hover}
            </span>
            <span className="nova-shader-pill">
              Efekt Katmanı: {activeStackLayersCount} • GPU Bütçe: {compiled.usedEffectBudget}/{compiled.profile.maxEffectBudget}
            </span>
          </div>
        </div>
      </div>

      {/* ===== 5 CORE PRODUCT AREA TABS (COMPACT SINGLE-ROW AT 1440px) ===== */}
      <div className="nova-tab-bar" role="tablist" aria-label="Nova Visual Engine X Ürün Alanları">
        {[
          { id: 'material', label: `1. Material Studio (48+61)` },
          { id: 'effect', label: `2. Optical Lab (110+)` },
          { id: 'motion', label: `3. Motion Studio (68+)` },
          { id: 'runtime', label: `4. Visual Runtime (6 Tier)` },
          { id: 'appearance', label: `5. Control Center (14 Bölüm)` }
        ].map((t) => (
          <button
            key={t.id}
            id={`nova-tab-${t.id}`}
            role="tab"
            aria-selected={activePillar === t.id}
            type="button"
            className={`nova-tab-btn ${activePillar === t.id ? 'active' : ''}`}
            onClick={() => setActivePillar(t.id as ProductPillarTab)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* ========================================================================
          PRODUCT 1: MATERIAL STUDIO (48 FAMILIES + 10 SIGNATURES + 4 CHARACTERS + 0.0001 IOR + 61 STYLES + PROCEDURAL NODES)
          ======================================================================== */}
      {activePillar === 'material' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <NovaXMaterialAndSignaturePanel onNotify={notify} />
          {/* 10 Optical Pillars */}
          <div className="nova-panel-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
              <h3 style={{ margin: 0, fontSize: '0.9rem' }}>Gerçek Liquid Glass — 10 Optik Temel Özellik &amp; 5 Amiral Cam Ailesi</h3>
              <span className="zk-badge neutral" style={{ fontSize: '0.68rem' }}>
                Dengeli Materyal Sentezi · Su/Metal/Seramik ayrı Fiziksel Model olarak sınıflandırılır
              </span>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
              {NOVA_OPTICAL_PILLARS.map((p) => (
                <span key={p.id} className="zk-badge info" title={p.descriptionTr} style={{ fontSize: '0.68rem' }}>
                  {p.name} · {p.nameTr}
                </span>
              ))}
            </div>

            {/* 5 Premium Glass Families */}
            <div className="nova-flagship-grid">
              {NOVA_FLAGSHIP_GLASS_FAMILIES.map((fam) => {
                const isSelected = v2.flagshipFamilyId === fam.id;
                return (
                  <button
                    key={fam.id}
                    id={`btn-family-${fam.id}`}
                    type="button"
                    className={`nova-flagship-card ${isSelected ? 'active' : ''}`}
                    onClick={() => {
                      applyFlagshipFamily(fam.id);
                      notify(`Amiral materyal ailesi: ${fam.nameTr}`);
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: '0.84rem' }}>{fam.nameTr}</strong>
                      {fam.isDefaultProfile && (
                        <span className="zk-badge healthy" style={{ fontSize: '0.6rem' }}>
                          VARSAYILAN
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--zk-text-secondary)', marginTop: 4 }}>{fam.taglineTr}</div>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 6 }}>
                      {fam.traitsTr.slice(0, 3).map((tr) => (
                        <span key={tr} className="nova-mini-pill">
                          {tr}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Procedural Material Node Designer (No-Code Node Graph) */}
          <div className="nova-panel-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '0.9rem' }}>Procedural Material Designer (Kodsuz Düğüm Grafiği)</h3>
                <span style={{ fontSize: '0.73rem', color: 'var(--zk-text-secondary)' }}>
                  Düğümleri açıp kapatın veya kaydırın — Nova BSDF çıktısı canlı WebGL2 materyalini anında günceller
                </span>
              </div>
              <span className="zk-badge info" style={{ fontSize: '0.68rem' }}>
                {v2.proceduralNodes.filter((n) => n.enabled).length}/{v2.proceduralNodes.length} Düğüm Bağlı
              </span>
            </div>
            <div className="nova-node-graph">
              {v2.proceduralNodes.map((node, idx) => (
                <div key={node.id} className={`nova-proc-node ${node.enabled ? 'active' : 'muted'}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span className="nova-mono-val" style={{ fontSize: '0.67rem' }}>
                      N{idx + 1}
                    </span>
                    <strong style={{ fontSize: '0.76rem', flex: 1 }}>{node.titleTr}</strong>
                    {node.kind !== 'output' && (
                      <input
                        type="checkbox"
                        checked={node.enabled}
                        aria-label={node.titleTr}
                        onChange={(e) => updateProceduralNode(node.id, { enabled: e.target.checked })}
                      />
                    )}
                  </div>
                  {node.kind !== 'output' ? (
                    <div style={{ marginTop: 6 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.69rem' }}>
                        <span>{node.paramLabel}</span>
                        <span className="nova-mono-val">{node.value}%</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={node.value}
                        disabled={!node.enabled}
                        onChange={(e) => updateProceduralNode(node.id, { value: Number(e.target.value) })}
                        style={{ width: '100%' }}
                      />
                    </div>
                  ) : (
                    <div style={{ fontSize: '0.7rem', color: 'var(--zk-text-secondary)', marginTop: 6 }}>
                      → IOR {config.material.ior} • Opaklık {config.material.opacity}% • Pürüz {config.material.roughness}%
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Full 61 Visual Styles Catalog */}
          <div className="nova-panel-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
              <div className="zk-chip-row">
                {STYLE_CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`zk-chip ${styleCat === c.id && !styleSearch ? 'active' : ''}`}
                    onClick={() => {
                      setStyleSearch('');
                      setStyleCat(c.id);
                    }}
                  >
                    {c.titleTr} ({c.count})
                  </button>
                ))}
              </div>
              <input
                type="search"
                className="zk-input"
                style={{ width: 250 }}
                placeholder="61 stilde ara (Elmas, Karbon, Kristal...)"
                value={styleSearch}
                onChange={(e) => setStyleSearch(e.target.value)}
              />
            </div>
            <div className="nova-style-grid">
              {filteredStyles.map((st) => {
                const isSelected = compiled.style.id === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    className={`nova-style-card ${isSelected ? 'active' : ''}`}
                    onClick={() => {
                      selectStyle(st.id);
                      notify(`Materyal uygulandı: ${st.nameTr}`);
                    }}
                  >
                    <div className="nova-style-swatch" style={{ background: st.swatchGradient }}>
                      <span className="nova-swatch-tag">
                        {st.category === 'physical' ? 'Fiziksel' : st.pattern}
                      </span>
                    </div>
                    <div className="nova-style-title">{st.nameTr}</div>
                    <div className="nova-style-sub">
                      {st.name} • {st.characterTr}
                    </div>
                    <div className="nova-style-meta">
                      <span>IOR {(st.material.ior ?? 1.5).toFixed(2)}</span>
                      <span>Blur {st.material.blurRadius ?? 20}px</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3-Column Material Parameters + 10 Advanced Lighting Models + 12 Subtle Micro-Surface Controls */}
          <div className="nova-control-grid">
            <div className="nova-panel-box">
              <h3 style={{ margin: '0 0 10px', fontSize: '0.88rem' }}>Material Editor (16 Parametre)</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                <SliderRow label="Opaklık (Opacity)" value={config.material.opacity} min={10} max={96} unit="%" onChange={(v) => patchMaterial({ opacity: v, transparency: 100 - v })} />
                <SliderRow label="Bulanıklık (Blur Radius)" value={config.material.blurRadius} min={0} max={64} unit="px" onChange={(v) => patchMaterial({ blurRadius: v })} />
                <SliderRow label="Kırılma İndisi (IOR)" value={config.material.ior} min={1.0} max={2.42} step={0.02} onChange={(v) => patchMaterial({ ior: v })} />
                <SliderRow label="Dispersiyon (RGB)" value={config.material.dispersion} min={0} max={100} unit="%" onChange={(v) => patchMaterial({ dispersion: v })} />
                <SliderRow label="Pürüzlülük (Roughness)" value={config.material.roughness} min={0} max={100} unit="%" onChange={(v) => patchMaterial({ roughness: v })} />
                <SliderRow label="Metallik (Metalness)" value={config.material.metalness} min={0} max={100} unit="%" onChange={(v) => patchMaterial({ metalness: v })} />
                <SliderRow label="Kalınlık (Thickness)" value={config.material.thickness} min={1} max={40} unit="px" onChange={(v) => patchMaterial({ thickness: v })} />
                <SliderRow label="Işık Geçirgenliği (Transmission)" value={config.material.transmission} min={0} max={100} unit="%" onChange={(v) => patchMaterial({ transmission: v })} />
                <SliderRow label="Köşe Yuvarlaklığı" value={config.edge.cornerRadius} min={0} max={36} unit="px" onChange={(v) => patchEdge({ cornerRadius: v })} />
                <SliderRow label="Kenar Pahı (Bevel Depth)" value={config.edge.bevelDepth} min={0} max={100} unit="%" onChange={(v) => patchEdge({ bevelDepth: v })} />
              </div>
            </div>

            <div className="nova-panel-box">
              <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>3.1 Advanced Lighting (10 Işık Modeli)</h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 10 }}>
                {NOVA_LIGHTING_MODELS.map((lm) => (
                  <button
                    key={lm.id}
                    type="button"
                    className={`zk-chip ${v2.lightingModel === lm.id ? 'active' : ''}`}
                    title={lm.descTr}
                    onClick={() => patchV2({ lightingModel: lm.id })}
                  >
                    {lm.name}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                <SliderRow label="Işık Açısı (Direction)" value={config.lighting.lightDirection} min={0} max={360} unit="°" onChange={(v) => patchLighting({ lightDirection: v })} />
                <SliderRow label="Işık Şiddeti (Intensity)" value={config.lighting.lightIntensity} min={0} max={150} unit="%" onChange={(v) => patchLighting({ lightIntensity: v })} />
                <SliderRow label="Renk Sıcaklığı (Kelvin)" value={config.lighting.lightTemperature} min={2700} max={10000} step={100} unit="K" onChange={(v) => patchLighting({ lightTemperature: v })} />
                <SliderRow label="Fresnel Kenar Gücü" value={config.lighting.fresnelStrength} min={0} max={100} unit="%" onChange={(v) => patchLighting({ fresnelStrength: v })} />
                <SliderRow label="Specular Parlama" value={config.lighting.specularStrength} min={0} max={100} unit="%" onChange={(v) => patchLighting({ specularStrength: v })} />
                <SliderRow label="Z-Yüksekliği (Elevation)" value={config.depth.elevation} min={0} max={5} onChange={(v) => patchDepth({ elevation: v })} />
              </div>
            </div>

            <div className="nova-panel-box">
              <h3 style={{ margin: '0 0 4px', fontSize: '0.88rem' }}>3.2 Advanced Surface System (12 Mikro Yüzey)</h3>
              <p style={{ margin: '0 0 8px', fontSize: '0.72rem', color: 'var(--zk-text-secondary)' }}>
                Premium görünüm için varsayılan olarak çok hafif tutulur (Temiz Cam Koruması aktiftir)
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {NOVA_MICRO_SURFACE_ITEMS.map((item) => (
                  <SliderRow
                    key={item.key}
                    label={item.name}
                    value={v2.microSurface[item.key]}
                    min={0}
                    max={60}
                    unit="%"
                    warnAbove={item.recommendedMax}
                    onChange={(val) => patchV2({ microSurface: { ...v2.microSurface, [item.key]: val } })}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          PRODUCT 2: EFFECT STUDIO (PHOTOSHOP EFFECT STACK + 12 BLUR + 8 REFLECTION + 11 REFRACTION + 94 EFFECTS)
          ======================================================================== */}
      {activePillar === 'effect' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <NovaXOpticalLabPanel onNotify={notify} />
          {/* Photoshop-Style Layered Effect Stack Editor */}
          <div className="nova-panel-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '0.94rem' }}>
                  5.2 Material Effect Stack Editor (Katmanlı Photoshop Stili)
                </h3>
                <span style={{ fontSize: '0.74rem', color: 'var(--zk-text-secondary)' }}>
                  Reflection veya Bloom katmanını kapatırsanız Dynamic Render Graph ilgili GPU pass’ini anında atlar!
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                <select
                  className="zk-select"
                  style={{ width: 200 }}
                  value={addLayerEffectId}
                  onChange={(e) => setAddLayerEffectId(e.target.value)}
                  aria-label="Katmana eklenecek efekt"
                >
                  {NOVA_VISUAL_EFFECTS.map((fx) => (
                    <option key={fx.id} value={fx.id}>
                      {fx.nameTr} ({fx.gpuCost} GPU)
                    </option>
                  ))}
                </select>
                <button
                  id="btn-add-stack-layer"
                  type="button"
                  className="zk-btn primary sm"
                  onClick={() => {
                    addEffectStackLayer(addLayerEffectId);
                    notify('Efekt yığınına yeni katman eklendi');
                  }}
                >
                  + Katman Ekle
                </button>
              </div>
            </div>

            <div className="nova-stack-workspace">
              {/* Left: Reorderable Layer Stack */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {v2.effectStack.map((layer, idx) => (
                  <div
                    key={layer.id}
                    className={`nova-stack-row ${selectedStackLayer?.id === layer.id ? 'selected' : ''} ${layer.enabled ? '' : 'disabled'}`}
                    onClick={() => setSelectedLayerId(layer.id)}
                  >
                    <input
                      type="checkbox"
                      checked={layer.enabled}
                      aria-label={`${layer.label} katmanını aç/kapat`}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => updateEffectStackLayer(layer.id, { enabled: e.target.checked })}
                    />
                    <span className="nova-mono-val" style={{ width: 24 }}>
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '0.82rem', fontWeight: 700 }}>{layer.label}</div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--zk-text-secondary)' }}>
                        {layer.detail} • {layer.blendMode} • Mask: {layer.mask}
                      </div>
                    </div>
                    <span className="zk-badge neutral" style={{ fontSize: '0.64rem' }}>
                      {layer.category}
                    </span>
                    <span className="nova-mono-val" style={{ fontSize: '0.7rem' }}>
                      {layer.gpuCost} GPU
                    </span>
                    <div style={{ display: 'flex', gap: 3 }} onClick={(e) => e.stopPropagation()}>
                      <button type="button" className="zk-btn ghost sm" style={{ padding: '2px 6px' }} disabled={idx === 0} onClick={() => reorderEffectStackLayer(layer.id, -1)}>
                        ↑
                      </button>
                      <button type="button" className="zk-btn ghost sm" style={{ padding: '2px 6px' }} disabled={idx === v2.effectStack.length - 1} onClick={() => reorderEffectStackLayer(layer.id, 1)}>
                        ↓
                      </button>
                      {idx > 0 && (
                        <button type="button" className="zk-btn ghost sm" style={{ padding: '2px 6px' }} onClick={() => removeEffectStackLayer(layer.id)}>
                          ✕
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Right: Selected Layer Inspector */}
              {selectedStackLayer && (
                <div className="nova-panel-box" style={{ background: 'rgba(255,255,255,0.03)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <strong style={{ fontSize: '0.86rem' }}>Katman Özellikleri: {selectedStackLayer.label}</strong>
                    <span className="zk-badge info" style={{ fontSize: '0.66rem' }}>
                      Maliyet: {selectedStackLayer.gpuCost} GPU • Min: {selectedStackLayer.qualityLevel.toUpperCase()}
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <SliderRow
                      label="Yoğunluk (Intensity)"
                      value={selectedStackLayer.intensity}
                      min={0}
                      max={100}
                      unit="%"
                      onChange={(val) => updateEffectStackLayer(selectedStackLayer.id, { intensity: val })}
                    />
                    <SliderRow
                      label="Katman Opaklığı (Opacity)"
                      value={selectedStackLayer.opacity}
                      min={0}
                      max={100}
                      unit="%"
                      onChange={(val) => updateEffectStackLayer(selectedStackLayer.id, { opacity: val })}
                    />
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <div>
                        <label style={{ fontSize: '0.72rem', fontWeight: 700, display: 'block', marginBottom: 4 }}>
                          Blend Mode
                        </label>
                        <select
                          className="zk-select"
                          value={selectedStackLayer.blendMode}
                          onChange={(e) => updateEffectStackLayer(selectedStackLayer.id, { blendMode: e.target.value as EffectBlendMode })}
                        >
                          {['normal', 'screen', 'overlay', 'soft-light', 'add', 'multiply'].map((m) => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label style={{ fontSize: '0.72rem', fontWeight: 700, display: 'block', marginBottom: 4 }}>
                          Maskeleme (Mask)
                        </label>
                        <select
                          className="zk-select"
                          value={selectedStackLayer.mask}
                          onChange={(e) => updateEffectStackLayer(selectedStackLayer.id, { mask: e.target.value as EffectMaskMode })}
                        >
                          {['full', 'edges', 'radial', 'top-highlight', 'per-corner'].map((m) => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label style={{ fontSize: '0.72rem', fontWeight: 700, display: 'block', marginBottom: 4 }}>
                          Animasyon Bağlantısı
                        </label>
                        <select
                          className="zk-select"
                          value={selectedStackLayer.animationBinding}
                          onChange={(e) =>
                            updateEffectStackLayer(selectedStackLayer.id, {
                              animationBinding: e.target.value as typeof selectedStackLayer.animationBinding
                            })
                          }
                        >
                          <option value="none">Sabit (Bağlantı Yok)</option>
                          <option value="hover">Hover Tepkili</option>
                          <option value="focus">Odak (Focus) Tepkili</option>
                          <option value="scroll">Scroll Hızına Bağlı</option>
                          <option value="cursor-light">İmleç Işık Takibi</option>
                          <option value="time-loop">Sürekli Zaman Döngüsü</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ fontSize: '0.72rem', fontWeight: 700, display: 'block', marginBottom: 4 }}>
                          Minimum Kalite Seviyesi
                        </label>
                        <select
                          className="zk-select"
                          value={selectedStackLayer.qualityLevel}
                          onChange={(e) =>
                            updateEffectStackLayer(selectedStackLayer.id, {
                              qualityLevel: e.target.value as NovaQualityProfileId
                            })
                          }
                        >
                          <option value="eco">Eco</option>
                          <option value="balanced">Balanced</option>
                          <option value="high">High</option>
                          <option value="ultra">Ultra</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 3 Dedicated Optical Sub-Engines: Blur (12) + Reflection (8) + Refraction (11) */}
          <div className="nova-control-grid">
            {/* 2.1 Blur Engine */}
            <div className="nova-panel-box">
              <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>2.1 Blur Engine (12 Algoritma + 8 İleri Özellik)</h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 10 }}>
                {NOVA_BLUR_ALGORITHMS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    className={`zk-chip ${v2.blurAlgorithm === b.id ? 'active' : ''}`}
                    title={`${b.usageTr} (${b.passes} pass · ${b.gpuCost} GPU)`}
                    onClick={() => patchV2({ blurAlgorithm: b.id })}
                  >
                    {b.name}
                  </button>
                ))}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: '0.74rem' }}>
                {[
                  { key: 'perCornerMask', label: 'Per-corner blur mask' },
                  { key: 'independentBgBlur', label: 'Independent bg blur' },
                  { key: 'foregroundIsolation', label: 'Foreground isolation' },
                  { key: 'intensityMap', label: 'Blur intensity map' },
                  { key: 'dynamicTransition', label: 'Dynamic transition' },
                  { key: 'multiLayerComposition', label: 'Multi-layer composition' }
                ].map((opt) => (
                  <label key={opt.key} style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(v2.blurAdvanced[opt.key as keyof typeof v2.blurAdvanced])}
                      onChange={(e) =>
                        patchV2({ blurAdvanced: { ...v2.blurAdvanced, [opt.key]: e.target.checked } })
                      }
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
              <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                <SliderRow
                  label="Blur Falloff"
                  value={v2.blurAdvanced.blurFalloff}
                  min={0}
                  max={100}
                  unit="%"
                  onChange={(val) => patchV2({ blurAdvanced: { ...v2.blurAdvanced, blurFalloff: val } })}
                />
                <SliderRow
                  label="Blur Quality Scaling"
                  value={v2.blurAdvanced.qualityScaling}
                  min={50}
                  max={100}
                  unit="%"
                  onChange={(val) => patchV2({ blurAdvanced: { ...v2.blurAdvanced, qualityScaling: val } })}
                />
              </div>
            </div>

            {/* 2.2 Reflection Engine */}
            <div className="nova-panel-box">
              <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>2.2 Reflection Engine (8 Teknoloji + 10 Parametre)</h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 10 }}>
                {NOVA_REFLECTION_TECHNOLOGIES.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className={`zk-chip ${v2.reflection.technology === r.id ? 'active' : ''}`}
                    title={r.roleTr}
                    onClick={() => patchV2({ reflection: { ...v2.reflection, technology: r.id } })}
                  >
                    {r.name}
                    {r.optionalBackend ? ' ★' : ''}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                <SliderRow label="Reflection Intensity" value={v2.reflection.intensity} min={0} max={100} unit="%" onChange={(val) => patchV2({ reflection: { ...v2.reflection, intensity: val } })} />
                <SliderRow label="Reflection Roughness" value={v2.reflection.roughness} min={0} max={100} unit="%" onChange={(val) => patchV2({ reflection: { ...v2.reflection, roughness: val } })} />
                <SliderRow label="Reflection Distortion" value={v2.reflection.distortion} min={0} max={100} unit="%" onChange={(val) => patchV2({ reflection: { ...v2.reflection, distortion: val } })} />
                <SliderRow label="Resolution Scale" value={v2.reflection.resolutionScale} min={25} max={100} unit="%" onChange={(val) => patchV2({ reflection: { ...v2.reflection, resolutionScale: val } })} />
                <SliderRow label="Update Frequency" value={v2.reflection.updateFrequencyHz} min={15} max={120} step={15} unit="Hz" onChange={(val) => patchV2({ reflection: { ...v2.reflection, updateFrequencyHz: val } })} />
              </div>
            </div>

            {/* 2.3 Refraction Engine */}
            <div className="nova-panel-box">
              <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>2.3 Refraction Engine (11 Kırılım Yeteneği)</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {NOVA_REFRACTION_CAPABILITIES.map((cap) => {
                  const active = v2.enabledRefractionIds.includes(cap.id);
                  return (
                    <label key={cap.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', cursor: 'pointer' }}>
                      <span>
                        <strong>{cap.name}</strong> <span style={{ color: 'var(--zk-text-muted)' }}>· {cap.nameTr}</span>
                      </span>
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...v2.enabledRefractionIds, cap.id]
                            : v2.enabledRefractionIds.filter((id) => id !== cap.id);
                          patchV2({ enabledRefractionIds: next });
                        }}
                      />
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Full 94 Composable Effects + 10 Dedicated Sub-Engines */}
          <div className="nova-panel-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
              <strong style={{ fontSize: '0.88rem' }}>
                94 Bağımsız Efekt Kütüphanesi (GPU Bütçe: {compiled.usedEffectBudget}/{compiled.profile.maxEffectBudget} · %{compiled.budgetUtilizationPct})
              </strong>
              <input
                type="search"
                className="zk-input"
                style={{ width: 220 }}
                placeholder="94 efekte ara (Kostik, Fresnel...)"
                value={effectSearch}
                onChange={(e) => setEffectSearch(e.target.value)}
              />
            </div>
            <div className="nova-budget-bar" style={{ marginBottom: 10 }}>
              <div className="nova-budget-fill" style={{ width: `${compiled.budgetUtilizationPct}%` }} />
            </div>
            <div className="zk-chip-row" style={{ marginBottom: 10 }}>
              {EFFECT_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`zk-chip ${effectCat === c.id && !effectSearch ? 'active' : ''}`}
                  onClick={() => {
                    setEffectSearch('');
                    setEffectCat(c.id);
                  }}
                >
                  {c.titleTr} ({c.count})
                </button>
              ))}
            </div>
            <div className="nova-effect-grid">
              {filteredEffects.map((fx) => {
                const state = activeEffectMap.get(fx.id);
                const enabled = Boolean(state?.enabled);
                const throttled = Boolean(state?.enabled && !state.activeUnderBudget);
                return (
                  <div key={fx.id} className={`nova-effect-card ${enabled ? 'active' : ''} ${throttled ? 'throttled' : ''}`}>
                    <div className="nova-effect-header">
                      <div>
                        <div style={{ fontSize: '0.79rem', fontWeight: 700 }}>{fx.nameTr}</div>
                        <div style={{ fontSize: '0.67rem', color: 'var(--zk-text-muted)' }}>
                          {fx.name} • {fx.gpuCost} GPU
                        </div>
                      </div>
                      <button
                        type="button"
                        className={`zk-btn sm ${enabled ? 'primary' : 'ghost'}`}
                        style={{ padding: '3px 9px', fontSize: '0.7rem' }}
                        onClick={() => toggleEffect(fx.id)}
                      >
                        {enabled ? (throttled ? 'Bütçe Dışı' : 'Aktif') : 'Ekle'}
                      </button>
                    </div>
                    <div style={{ fontSize: '0.71rem', color: 'var(--zk-text-secondary)' }}>{fx.descriptionTr}</div>
                    {enabled && (
                      <SliderRow
                        label="Yoğunluk"
                        value={state?.intensity ?? fx.defaultIntensity}
                        min={5}
                        max={100}
                        unit="%"
                        onChange={(v) => setEffectIntensity(fx.id, v)}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="nova-panel-box">
            <h3 style={{ margin: '0 0 8px', fontSize: '0.86rem' }}>2.4 10 Uzman Alt Efekt Motoru</h3>
            <div className="nova-subengine-grid">
              {NOVA_EFFECT_SUB_ENGINES.map((se) => (
                <div key={se.id} className="nova-subengine-chip">
                  <strong>{se.name}</strong>
                  <span>{se.featuresTr}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          PRODUCT 3: MOTION STUDIO (ANIMATION COMPOSITION TIMELINE + 4 SYSTEMS + 68 ANIMATIONS + SPRING)
          ======================================================================== */}
      {activePillar === 'motion' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <NovaXMotionControlPanel />
          {/* Synchronized Multi-Track Animation Composition Timeline */}
          <div className="nova-panel-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '0.94rem' }}>
                  Animation Composition Timeline — Çok Kanallı Pencere Açılış Koreografisi
                </h3>
                <span style={{ fontSize: '0.74rem', color: 'var(--zk-text-secondary)' }}>
                  Scale + Opacity + Blur + Kenar Fresnel + Harmonik Spring + Z-Derinlik tek zaman çizelgesinde senkronize edilir
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <button
                  id="btn-timeline-play"
                  type="button"
                  className="zk-btn primary sm"
                  onClick={() => setTimelinePlaying((p) => !p)}
                >
                  {timelinePlaying ? '⏸ Duraklat' : '▶ Oynat'}
                </button>
                <button type="button" className="zk-btn ghost sm" onClick={() => { setTimelinePlaying(false); setTimelinePct(0); }}>
                  ⏮ 0%
                </button>
                <span className="nova-mono-val" style={{ minWidth: 46, textAlign: 'right' }}>
                  {timelineFrame.progressPct}%
                </span>
              </div>
            </div>

            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(timelinePct)}
              onChange={(e) => {
                setTimelinePlaying(false);
                setTimelinePct(Number(e.target.value));
              }}
              aria-label="Animasyon zaman çizelgesi kaydırıcısı"
              style={{ width: '100%', marginBottom: 10 }}
            />

            <div className="nova-timeline-layout">
              {/* Tracks */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {WINDOW_OPEN_COMPOSITION_TRACKS.map((tr) => (
                  <div key={tr.id} className="nova-track-row">
                    <div style={{ width: 210, fontSize: '0.73rem', fontWeight: 600 }}>
                      <span style={{ color: tr.color, marginRight: 6 }}>●</span>
                      {tr.labelTr}
                    </div>
                    <div className="nova-track-rail">
                      <div
                        className="nova-track-bar"
                        style={{
                          left: `${tr.startPct}%`,
                          width: `${tr.endPct - tr.startPct}%`,
                          background: tr.color
                        }}
                      />
                      <div className="nova-track-playhead" style={{ left: `${timelineFrame.progressPct}%` }} />
                    </div>
                  </div>
                ))}
              </div>

              {/* Live Animated Preview Window */}
              <div className="nova-timeline-preview-box">
                <div
                  className="nova-timeline-glass-window"
                  style={{
                    transform: `translateY(${timelineFrame.springYPx}px) scale(${timelineFrame.scale})`,
                    opacity: Math.max(0.12, timelineFrame.opacity),
                    backdropFilter: `blur(${timelineFrame.blurPx}px)`,
                    boxShadow: `0 16px 38px rgba(0,0,0,0.45), inset 0 0 0 1px rgba(255,255,255,${(timelineFrame.fresnelPct / 180).toFixed(2)})`
                  }}
                >
                  <div style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.06em' }}>NOVA WINDOW PREVIEW</div>
                  <div className="nova-mono-val" style={{ fontSize: '0.68rem', marginTop: 6 }}>
                    Scale {timelineFrame.scale}× • Opacity {Math.round(timelineFrame.opacity * 100)}%
                  </div>
                  <div className="nova-mono-val" style={{ fontSize: '0.68rem' }}>
                    Blur {timelineFrame.blurPx}px • Fresnel {timelineFrame.fresnelPct}% • Spring Y {timelineFrame.springYPx}px
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4 Animation Systems (Section 4) */}
          <div className="nova-control-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
            {Object.values(NOVA_V2_ANIMATION_SYSTEMS).map((sys) => (
              <div key={sys.title} className="nova-panel-box">
                <strong style={{ fontSize: '0.84rem' }}>{sys.title}</strong>
                <div style={{ fontSize: '0.71rem', color: 'var(--zk-text-secondary)', margin: '3px 0 8px' }}>{sys.descTr}</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                  {sys.items.map((item) => (
                    <span key={item} className="nova-mini-pill">
                      {item}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Spring Physics & 11 Curves + Full 68 Animations */}
          <div className="nova-control-grid">
            <div className="nova-panel-box">
              <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>Yay Fiziği (Spring Solver) &amp; 11 Zamanlama Eğrisi</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                <div>
                  <label style={{ fontSize: '0.74rem', fontWeight: 700, display: 'block', marginBottom: 4 }}>
                    Zamanlama Eğrisi (11 Curve)
                  </label>
                  <select
                    className="zk-select"
                    value={config.animation.transitionCurve}
                    onChange={(e) => patchAnimation({ transitionCurve: e.target.value as TimingCurveId })}
                  >
                    {TIMING_CURVES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.labelTr} ({c.id})
                      </option>
                    ))}
                  </select>
                </div>
                <SliderRow label="Süre (Duration)" value={config.animation.transitionDurationMs} min={80} max={900} step={20} unit="ms" onChange={(v) => patchAnimation({ transitionDurationMs: v })} />
                <SliderRow label="Yay Sertliği (Stiffness)" value={config.animation.springStiffness} min={60} max={500} step={10} onChange={(v) => patchAnimation({ springStiffness: v })} />
                <SliderRow label="Sönümleme (Damping)" value={config.animation.dampingRatio} min={0.2} max={1.4} step={0.04} onChange={(v) => patchAnimation({ dampingRatio: v })} />
                <SliderRow label="Kütle (Mass)" value={config.animation.mass} min={0.4} max={3.0} step={0.1} onChange={(v) => patchAnimation({ mass: v })} />
                <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.8rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={config.animation.reducedMotion} onChange={(e) => patchAnimation({ reducedMotion: e.target.checked })} />
                  Reduced Motion (Erişilebilirlik Modu)
                </label>
              </div>
            </div>

            <div className="nova-panel-box">
              <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>Durum Makinesi &amp; 68 Animasyon</h3>
              <div className="zk-chip-row" style={{ marginBottom: 8 }}>
                {ANIM_CATEGORIES.map((c) => (
                  <button key={c.id} type="button" className={`zk-chip ${animCat === c.id ? 'active' : ''}`} onClick={() => setAnimCat(c.id)}>
                    {c.titleTr} ({c.count})
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 10 }}>
                {NOVA_ANIMATIONS.filter((a) => a.category === animCat).map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    className={`zk-chip ${config.activeAmbientAnimation === a.id || config.activeRouteTransition === a.id ? 'active' : ''}`}
                    onClick={() => {
                      if (a.category === 'state') setRouteTransition(a.id);
                      else setAmbientAnimation(a.id);
                      notify(`Animasyon seçildi: ${a.nameTr}`);
                    }}
                  >
                    {a.nameTr}
                  </button>
                ))}
              </div>
              <div style={{ fontSize: '0.73rem', color: 'var(--zk-text-secondary)' }}>
                State Machine: {STATE_CHOREOGRAPHY_TABLE.slice(0, 5).map((r) => `${r.labelTr} (${r.curve})`).join(' · ')}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================
          PRODUCT 4: VISUAL RUNTIME (8 CORE ENGINES + 15 INFRA SERVICES + DYNAMIC RENDER GRAPH + PROFILER + WGSL PLAYGROUND)
          ======================================================================== */}
      {activePillar === 'runtime' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <NovaXRenderArchitecturePanel onNotify={notify} />
          {/* Dynamic Dependency-Solved 12-Pass Render Graph & Visual Performance Intelligence */}
          <div className="nova-panel-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '0.94rem' }}>
                  6.3 Dinamik Bağımlılık Çözümlü Render Graph &amp; Visual Performance Intelligence
                </h3>
                <span style={{ fontSize: '0.74rem', color: 'var(--zk-text-secondary)' }}>
                  Ortak Scene Capture + Bölgesel Kawase Blur + Paylaşılabilir Doku Önbelleği • Kapalı efektlerin GPU pass’i otomatik atlanır
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <label style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: '0.76rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={v2.dirtyRegionUpdates}
                    onChange={(e) => patchV2({ dirtyRegionUpdates: e.target.checked })}
                  />
                  Dirty Region Updates
                </label>
                <span className="zk-badge healthy">
                  Aktif: {compiled.dynamicRenderGraph.totalFrameMs} ms
                </span>
                <span className="zk-badge info">
                  Tasarruf: {compiled.dynamicRenderGraph.savedFrameMs} ms ({compiled.dynamicRenderGraph.skippedPassCount} pass atlandı)
                </span>
                <span className="zk-badge neutral">
                  VRAM: {compiled.dynamicRenderGraph.estimatedVramMb} / {compiled.profile.maxGpuMemoryMb} MB
                </span>
              </div>
            </div>

            <div className="nova-render-graph-v2">
              {compiled.dynamicRenderGraph.passes.map((pass) => (
                <div key={pass.id} className={`nova-pass-card ${pass.active ? 'active' : 'skipped'}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span className="nova-mono-val">P{String(pass.order).padStart(2, '0')}</span>
                    <span className={`zk-badge ${pass.active ? 'healthy' : 'warning'}`} style={{ fontSize: '0.6rem' }}>
                      {pass.active ? `${pass.estimatedMs} ms` : 'ATLANDI'}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, marginTop: 4 }}>{pass.name}</div>
                  <div style={{ fontSize: '0.69rem', color: 'var(--zk-text-secondary)', marginTop: 2 }}>
                    {pass.active ? pass.stageTr : pass.skippedReasonTr}
                  </div>
                  {pass.sharedResource && pass.active && (
                    <div className="nova-mini-pill" style={{ marginTop: 5, display: 'inline-block' }}>
                      Cache: {pass.sharedResource}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* 8 Consolidated Core Engines + Rust Crate Map & 15 Infrastructure Services */}
          <div className="nova-control-grid">
            <div className="nova-panel-box">
              <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>6.1 8 Ana Motor &amp; Rust Crate Mimarisi (nova-visual/crates/)</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {NOVA_V2_CORE_ENGINES.map((eng) => (
                  <div key={eng.id} className="nova-engine-row">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: '0.8rem' }}>{eng.name}</strong>
                      <span className="nova-mono-val" style={{ fontSize: '0.68rem' }}>{eng.rustCratePath}</span>
                    </div>
                    <div style={{ fontSize: '0.71rem', color: 'var(--zk-text-secondary)' }}>{eng.roleTr}</div>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
                      {eng.submodules.map((sub) => (
                        <span key={sub} className="nova-mini-pill">{sub}</span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="nova-panel-box">
              <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>6.2 15 Altyapı Hizmeti (Infrastructure Services)</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                {NOVA_V2_INFRASTRUCTURE_SERVICES.map((svc) => (
                  <div key={svc.name} className="nova-subengine-chip">
                    <strong>{svc.name}</strong>
                    <span>{svc.roleTr}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Live Sandboxed WGSL Shader Playground */}
          <div className="nova-panel-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '0.9rem' }}>5.3 Live WGSL Shader Playground (Sandbox &amp; Kaynak Limitli)</h3>
                <span style={{ fontSize: '0.72rem', color: 'var(--zk-text-secondary)' }}>
                  Sonsuz döngü ve read_write storage erişimi GPU kararlılığı için sandbox tarafından engellenir
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <span className={`zk-badge ${wgslCheck.valid ? 'healthy' : 'critical'}`}>
                  {wgslCheck.valid ? '✓ WGSL Sandbox Geçerli' : `✕ ${wgslCheck.errorsTr.length} Hata`}
                </span>
                <span className="nova-mono-val">
                  Komut: {wgslCheck.estimatedInstructions}/{wgslCheck.sandboxLimitMaxInstructions}
                </span>
                <button type="button" className={`zk-chip ${shaderLang === 'wgsl' ? 'active' : ''}`} onClick={() => setShaderLang('wgsl')}>
                  WGSL Editor
                </button>
                <button type="button" className={`zk-chip ${shaderLang === 'glsl' ? 'active' : ''}`} onClick={() => setShaderLang('glsl')}>
                  Dual Kawase GLSL
                </button>
                <button
                  type="button"
                  className="zk-btn ghost sm"
                  onClick={() => patchV2({ customWgslSource: NOVA_WGSL_OPTICAL_MATERIAL_SHADER })}
                >
                  Varsayılan WGSL
                </button>
              </div>
            </div>
            {shaderLang === 'wgsl' ? (
              <>
                <textarea
                  className="nova-code-box"
                  style={{ width: '100%', minHeight: 190, resize: 'vertical' }}
                  value={v2.customWgslSource}
                  onChange={(e) => patchV2({ customWgslSource: e.target.value })}
                  aria-label="WGSL Shader Editor"
                />
                {wgslCheck.errorsTr.length > 0 && (
                  <div style={{ marginTop: 6, color: '#f87171', fontSize: '0.76rem' }}>
                    {wgslCheck.errorsTr.map((err) => (
                      <div key={err}>• {err}</div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <pre className="nova-code-box">{NOVA_GLSL_DUAL_KAWASE_PASS.trim()}</pre>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================
          PRODUCT 5: APPEARANCE CENTER (NOVA OBSIDIAN + 8 SCOPES + COLOR MANAGEMENT + A/B + QUALITY + PRESETS + SDK)
          ======================================================================== */}
      {activePillar === 'appearance' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <NovaXControlCenterAndSignaturesPanel onNotify={notify} />
          {/* Nova Obsidian Default Profile Hero */}
          <div className="nova-panel-box" style={{ borderColor: 'rgba(99, 102, 241, 0.45)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
              <div>
                <span className="zk-badge info" style={{ fontSize: '0.68rem' }}>SECTION 11 · DEFAULT PROFILE</span>
                <h3 style={{ margin: '4px 0 0', fontSize: '1rem' }}>
                  Nova Obsidian — Hybrid Smoked Optical Glass · Balanced · Dark · Subtle Motion
                </h3>
              </div>
              <button
                type="button"
                className="zk-btn primary sm"
                onClick={() => {
                  applyNovaObsidianDefault();
                  notify('Nova Obsidian varsayılan profiline geçildi');
                }}
              >
                Nova Obsidian Profilini Yükle
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8, fontSize: '0.74rem' }}>
              <div className="nova-subengine-chip"><strong>Materyal</strong><span>Smoked Optical Glass · Hafif Frosted · İnce Beveled</span></div>
              <div className="nova-subengine-chip"><strong>Optik</strong><span>Dual Kawase Blur · Subtle Refraction · Fresnel · Selective Bloom</span></div>
              <div className="nova-subengine-chip"><strong>Aydınlatma</strong><span>Ambient · Soft Specular · Dynamic Edge · Adaptive Tint</span></div>
              <div className="nova-subengine-chip"><strong>Animasyon</strong><span>Subtle Spring · Smooth Morph · Light Sweep · Gentle Hover</span></div>
              <div className="nova-subengine-chip"><strong>Performans</strong><span>Shared Render Passes · Shader Cache · Adaptive · Dirty Region</span></div>
            </div>
          </div>

          {/* Section 5.5: 8-Scope Hierarchy Overrides & Section 8: Color Management */}
          <div className="nova-control-grid">
            <div className="nova-panel-box">
              <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>5.5 8-Kapsamlı Hiyerarşi (Global → Display) &amp; Bileşen Atamaları</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 10 }}>
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, display: 'block', marginBottom: 3 }}>Dock Materyali (Component)</label>
                  <select
                    className="zk-select"
                    value={v2.componentScopes.dockStyleId}
                    onChange={(e) => patchV2({ componentScopes: { ...v2.componentScopes, dockStyleId: e.target.value } })}
                  >
                    {NOVA_VISUAL_STYLES.slice(0, 18).map((s) => (
                      <option key={s.id} value={s.id}>{s.nameTr}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, display: 'block', marginBottom: 3 }}>Pencere / Kart Materyali</label>
                  <select
                    className="zk-select"
                    value={v2.componentScopes.windowPanelStyleId}
                    onChange={(e) => patchV2({ componentScopes: { ...v2.componentScopes, windowPanelStyleId: e.target.value } })}
                  >
                    {NOVA_VISUAL_STYLES.slice(0, 18).map((s) => (
                      <option key={s.id} value={s.id}>{s.nameTr}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, display: 'block', marginBottom: 3 }}>Bildirim / Toast Materyali</label>
                  <select
                    className="zk-select"
                    value={v2.componentScopes.notificationStyleId}
                    onChange={(e) => patchV2({ componentScopes: { ...v2.componentScopes, notificationStyleId: e.target.value } })}
                  >
                    {NOVA_VISUAL_STYLES.slice(0, 18).map((s) => (
                      <option key={s.id} value={s.id}>{s.nameTr}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, display: 'block', marginBottom: 3 }}>Buton Materyali</label>
                  <select
                    className="zk-select"
                    value={v2.componentScopes.buttonStyleId}
                    onChange={(e) => patchV2({ componentScopes: { ...v2.componentScopes, buttonStyleId: e.target.value } })}
                  >
                    {NOVA_VISUAL_STYLES.slice(0, 18).map((s) => (
                      <option key={s.id} value={s.id}>{s.nameTr}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
                {NOVA_8_SCOPES.map((sc) => (
                  <div key={sc.level} className="nova-subengine-chip">
                    <strong>{sc.nameTr}</strong>
                    <span>{sc.exampleTr}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="nova-panel-box">
              <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>8. Renk Yönetimi &amp; Ekran Kalitesi (Display P3 ≠ DCI-P3)</h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 10 }}>
                {NOVA_COLOR_STANDARDS.map((cs) => (
                  <button
                    key={cs.id}
                    type="button"
                    className={`zk-chip ${v2.colorManagement.standard === cs.id ? 'active' : ''}`}
                    title={cs.gamutNoteTr}
                    onClick={() => patchV2({ colorManagement: { ...v2.colorManagement, standard: cs.id as ColorSpaceStandardId } })}
                  >
                    {cs.name}
                    {cs.isHdr ? ' HDR' : ''}
                  </button>
                ))}
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--zk-text-secondary)', marginBottom: 10 }}>
                {NOVA_COLOR_STANDARDS.find((c) => c.id === v2.colorManagement.standard)?.gamutNoteTr}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.76rem' }}>
                  <input
                    type="checkbox"
                    checked={v2.colorManagement.linearLightCompositing}
                    onChange={(e) => patchV2({ colorManagement: { ...v2.colorManagement, linearLightCompositing: e.target.checked } })}
                  />
                  Linear-light compositing (Doğru fiziksel bulanıklık/ışık toplama)
                </label>
                <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.76rem' }}>
                  <input
                    type="checkbox"
                    checked={v2.colorManagement.hdrAwareBloom}
                    onChange={(e) => patchV2({ colorManagement: { ...v2.colorManagement, hdrAwareBloom: e.target.checked } })}
                  />
                  HDR-aware Selective Bloom &amp; Per-Display Calibration
                </label>
                <SliderRow
                  label="Gamma Correction"
                  value={v2.colorManagement.gammaCorrection}
                  min={1.8}
                  max={2.6}
                  step={0.1}
                  onChange={(val) => patchV2({ colorManagement: { ...v2.colorManagement, gammaCorrection: val } })}
                />
                <SliderRow
                  label="Dynamic Contrast Management"
                  value={v2.colorManagement.dynamicContrastBoost}
                  min={0}
                  max={40}
                  unit="%"
                  onChange={(val) => patchV2({ colorManagement: { ...v2.colorManagement, dynamicContrastBoost: val } })}
                />
              </div>
            </div>
          </div>

          {/* Quality Profiles (Eco / Balanced / High / Ultra) & 10 Smart Adaptive Toggles */}
          <div className="nova-panel-box">
            <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>Donanım Kalite Profilleri &amp; 10 Akıllı Adaptif Sistem</h3>
            <div className="nova-quality-grid" style={{ marginBottom: 12 }}>
              {(Object.keys(NOVA_QUALITY_PROFILES) as NovaQualityProfileId[]).map((pid) => {
                const prof = NOVA_QUALITY_PROFILES[pid];
                const active = config.qualityProfile === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    className={`nova-quality-card ${active ? 'active' : ''}`}
                    onClick={() => {
                      setQualityProfile(pid);
                      notify(`Kalite profili: ${prof.titleTr}`);
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: '0.86rem' }}>{prof.titleTr}</strong>
                      <span className="nova-mono-val">{prof.targetFps} FPS</span>
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--zk-text-secondary)', margin: '4px 0' }}>{prof.descriptionTr}</div>
                    <div className="nova-style-meta">
                      <span>Bütçe: {prof.maxEffectBudget}</span>
                      <span>VRAM: {prof.maxGpuMemoryMb}MB</span>
                      <span>Ölçek: {prof.resolutionScale}×</span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="nova-adaptive-grid">
              {[
                { key: 'adaptiveOpacity', label: 'Adaptive Opacity' },
                { key: 'adaptiveBlur', label: 'Adaptive Blur' },
                { key: 'dynamicContrast', label: 'Dynamic Contrast' },
                { key: 'wallpaperAwareness', label: 'Wallpaper Awareness' },
                { key: 'ambientLightAwareness', label: 'Ambient Light' },
                { key: 'contextualMaterial', label: 'Contextual Material' },
                { key: 'focusAwareRendering', label: 'Focus-Aware' },
                { key: 'performanceAwareQuality', label: 'Performance-Aware' },
                { key: 'powerAwareEffects', label: 'Power-Aware' },
                { key: 'accessibilityAdaptation', label: 'Accessibility' }
              ].map((sw) => (
                <label key={sw.key} className="nova-adaptive-switch">
                  <input
                    type="checkbox"
                    checked={Boolean(config.adaptive[sw.key as keyof typeof config.adaptive])}
                    onChange={(e) => patchAdaptive({ [sw.key]: e.target.checked })}
                  />
                  <span style={{ fontSize: '0.76rem', fontWeight: 600 }}>{sw.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* A/B Live Split Comparator */}
          <div className="nova-panel-box">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
              <h3 style={{ margin: 0, fontSize: '0.88rem' }}>Canlı A/B Materyal Karşılaştırma</h3>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <select className="zk-select" style={{ width: 170 }} value={compareStyleA} onChange={(e) => setCompareStyleA(e.target.value)}>
                  {NOVA_VISUAL_STYLES.map((s) => <option key={s.id} value={s.id}>A: {s.nameTr}</option>)}
                </select>
                <select className="zk-select" style={{ width: 170 }} value={compareStyleB} onChange={(e) => setCompareStyleB(e.target.value)}>
                  {NOVA_VISUAL_STYLES.map((s) => <option key={s.id} value={s.id}>B: {s.nameTr}</option>)}
                </select>
                <button type="button" className="zk-btn sm ghost" onClick={() => selectStyle(compareStyleA)}>A’yı Uygula</button>
                <button type="button" className="zk-btn sm primary" onClick={() => selectStyle(compareStyleB)}>B’yi Uygula</button>
              </div>
            </div>
            <div className="nova-compare-wrap">
              <div className="nova-compare-pane" style={{ background: styleObjA.swatchGradient }}>
                <strong>A · {styleObjA.nameTr}</strong>
                <span style={{ fontSize: '0.74rem' }}>IOR {(styleObjA.material.ior ?? 1.5).toFixed(2)} • Blur {styleObjA.material.blurRadius ?? 20}px</span>
              </div>
              <div className="nova-compare-pane right" style={{ background: styleObjB.swatchGradient, clipPath: `inset(0 0 0 ${compareSplitPct}%)` }}>
                <strong>B · {styleObjB.nameTr}</strong>
                <span style={{ fontSize: '0.74rem' }}>IOR {(styleObjB.material.ior ?? 1.5).toFixed(2)} • Blur {styleObjB.material.blurRadius ?? 20}px</span>
              </div>
              <div className="nova-compare-divider" style={{ left: `${compareSplitPct}%` }} />
            </div>
            <input type="range" min={10} max={90} value={compareSplitPct} onChange={(e) => setCompareSplitPct(Number(e.target.value))} style={{ width: '100%', marginTop: 8 }} />
          </div>

          {/* Presets Library, JSON Import/Export, Per-Route Profiles & Plugin SDK */}
          <div className="nova-control-grid">
            <div className="nova-panel-box">
              <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>Sürümlü Preset Kütüphanesi &amp; JSON İçe/Dışa Aktar</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 10 }}>
                {presetsLibrary.map((pr) => (
                  <div key={pr.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, padding: '6px 8px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.1)' }}>
                    <div>
                      <strong style={{ fontSize: '0.79rem' }}>{pr.name}</strong>
                      <div style={{ fontSize: '0.68rem', color: 'var(--zk-text-muted)' }}>v{pr.version} • {pr.author}</div>
                    </div>
                    <button type="button" className="zk-btn sm ghost" onClick={() => { applyPreset(pr); notify(`Preset uygulandı: ${pr.name}`); }}>
                      Uygula
                    </button>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', gap: 6, marginBottom: 8 }}>
                <input type="text" className="zk-input" placeholder="Yeni preset adı..." value={customPresetName} onChange={(e) => setCustomPresetName(e.target.value)} />
                <button type="button" className="zk-btn primary sm" onClick={() => { const p = saveCustomPreset(customPresetName); setCustomPresetName(''); notify(`Kaydedildi: ${p.name}`); }}>
                  Kaydet
                </button>
              </div>
              <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                <button type="button" className="zk-btn sm ghost" onClick={() => { setJsonBuffer(exportPresetJson()); notify('Preset JSON dışa aktarıldı'); }}>
                  JSON Dışa Aktar
                </button>
                <button type="button" className="zk-btn sm primary" disabled={!jsonBuffer.trim()} onClick={() => { const r = importPresetJson(jsonBuffer); notify(r.ok ? 'Preset JSON içe aktarıldı' : r.errorTr || 'Hata'); }}>
                  JSON İçe Aktar
                </button>
              </div>
              <textarea
                className="zk-input"
                rows={4}
                style={{ fontFamily: 'var(--zk-font-mono)', fontSize: '0.7rem' }}
                placeholder='{"schema":"nova.visual.preset/v2", ...}'
                value={jsonBuffer}
                onChange={(e) => setJsonBuffer(e.target.value)}
              />
            </div>

            <div className="nova-panel-box">
              <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>Rota Profilleri &amp; Plugin SDK Registry</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12 }}>
                {ROUTE_LIST.map((r) => (
                  <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: '0.76rem', fontWeight: 600 }}>{r.labelTr}</span>
                    <select
                      className="zk-select"
                      style={{ width: 175 }}
                      value={config.perRouteStyles[r.id] || ''}
                      onChange={(e) => setPerRouteStyle(r.id, e.target.value || null)}
                    >
                      <option value="">Global Stil</option>
                      {NOVA_VISUAL_STYLES.map((s) => (
                        <option key={s.id} value={s.id}>{s.nameTr}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {plugins.map((pl) => (
                  <label key={pl.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 10, border: '1px solid rgba(255,255,255,0.1)', fontSize: '0.74rem', cursor: 'pointer' }}>
                    <span>
                      <strong>{pl.name}</strong> <span className="nova-mono-val">v{pl.version}</span>
                    </span>
                    <input type="checkbox" checked={pl.enabled} onChange={() => togglePlugin(pl.id)} />
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
