/**
 * NOVA VISUAL ENGINE STUDIO — MODULAR VISUAL EXPERIENCE PLATFORM CONTROL CENTER
 *
 * Full-featured interactive engineering studio exposing:
 *  1) 61 Visual Styles (Glass · Physical · Geometric · Light & Atmosphere) + Live WebGL2/WGSL Optical Shader Preview
 *  2) 94 Composable Visual Effects Stack Editor with GPU Effect Budgeting
 *  3) 68 Animations & 11 Timing Curves + Harmonic Spring Physics Lab & Window State Choreography
 *  4) Advanced Parameters (Material · Edge · Light · Depth · 10 Smart Adaptive Toggles)
 *  5) Draggable A/B Split-Screen Live Comparator + L0–L9 Render & Material Graph + WGSL/GLSL Shader Inspector
 *  6) Eco/Balanced/High/Ultra Quality Profiles + Per-Route Profiles + Undo/Redo + JSON Import/Export + Plugin SDK
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ANIMATION_CATEGORIES,
  EFFECT_CATEGORIES,
  NOVA_ANIMATIONS,
  NOVA_VISUAL_EFFECTS,
  NOVA_VISUAL_STYLES,
  STATE_CHOREOGRAPHY_TABLE,
  TIMING_CURVES,
  VISUAL_STYLE_CATEGORIES,
  type AnimationCategory,
  type EffectCategory,
  type TimingCurveId,
  type VisualStyleCategory
} from './catalogs';
import {
  NOVA_ARCHITECTURE_LAYERS,
  NOVA_QUALITY_PROFILES,
  compileNovaVisualState,
  createConfigFromStyle,
  getCatalogSummaryStats,
  type NovaQualityProfileId
} from './core-engines';
import {
  NOVA_GLSL_DUAL_KAWASE_PASS,
  NOVA_WGSL_OPTICAL_MATERIAL_SHADER,
  NovaShaderPreviewRenderer,
  type ShaderRendererTelemetry
} from './shaders';
import { useNovaVisualEngine } from './NovaVisualContext';
import { GlassSwitch, LiquidGlassSurface } from '../liquid-glass';

type StudioTabId = 'styles' | 'effects' | 'motion' | 'params' | 'ab-graph' | 'performance';

const ROUTE_OPTIONS = [
  { id: 'dashboard', labelTr: 'Ana Sayfa Kokpiti' },
  { id: 'inventory', labelTr: 'Stoklar & Barkod' },
  { id: 'procurement', labelTr: 'Satın Alma & Teklif' },
  { id: 'finance', labelTr: 'Finans • Cari' },
  { id: 'ai', labelTr: 'Zaiko AI Asistanı' },
  { id: 'graph', labelTr: 'Veritabanı & Çift Graf' }
];

export const NovaVisualStudio: React.FC<{
  onNotify: (msg: string) => void;
}> = ({ onNotify }) => {
  const nova = useNovaVisualEngine();
  const { config, compiled, hardware } = nova;

  const [activeTab, setActiveTab] = useState<StudioTabId>('styles');
  const [styleCat, setStyleCat] = useState<VisualStyleCategory>('glass');
  const [styleSearch, setStyleSearch] = useState('');
  const [effectCat, setEffectCat] = useState<EffectCategory>('optical');
  const [animCat, setAnimCat] = useState<AnimationCategory>('liquid');
  const [playgroundAnim, setPlaygroundAnim] = useState<string>('liquid-morphing');
  const [playgroundPulse, setPlaygroundPulse] = useState(0);

  // A/B Comparison State
  const [abStyleA, setAbStyleA] = useState<string>('liquid-glass');
  const [abStyleB, setAbStyleB] = useState<string>('diamond');
  const [abSplitPct, setAbSplitPct] = useState<number>(50);
  const [shaderCodeTab, setShaderCodeTab] = useState<'wgsl' | 'kawase'>('wgsl');

  // Preset Save & Import/Export State
  const [newPresetName, setNewPresetName] = useState('');
  const [presetJsonBox, setPresetJsonBox] = useState('');
  const [shaderTelemetry, setShaderTelemetry] = useState<ShaderRendererTelemetry | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<NovaShaderPreviewRenderer | null>(null);
  const stats = useMemo(() => getCatalogSummaryStats(), []);

  // Mount Real WebGL2 Optical Material Shader Canvas inside Studio
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new NovaShaderPreviewRenderer(canvas, {
      ...compiled.shaderUniforms,
      time: 0,
      resolution: [canvas.clientWidth || 640, canvas.clientHeight || 270],
      pointer: [0.5, 0.5]
    });
    rendererRef.current = renderer;
    setShaderTelemetry(renderer.telemetry);
    renderer.start();
    return () => {
      renderer.destroy();
      rendererRef.current = null;
    };
  }, [activeTab === 'styles' || activeTab === 'params' || activeTab === 'effects']);

  // Live uniform sync without recompiling shader program
  useEffect(() => {
    rendererRef.current?.updateUniforms(compiled.shaderUniforms);
  }, [compiled.shaderUniforms]);

  const filteredStyles = useMemo(() => {
    const q = styleSearch.trim().toLocaleLowerCase('tr-TR');
    return NOVA_VISUAL_STYLES.filter((s) => {
      if (q) {
        return (
          s.name.toLocaleLowerCase('tr-TR').includes(q) ||
          s.nameTr.toLocaleLowerCase('tr-TR').includes(q) ||
          s.characterTr.toLocaleLowerCase('tr-TR').includes(q)
        );
      }
      return s.category === styleCat;
    });
  }, [styleCat, styleSearch]);

  const filteredEffects = useMemo(
    () => NOVA_VISUAL_EFFECTS.filter((e) => e.category === effectCat),
    [effectCat]
  );

  const filteredAnims = useMemo(
    () => NOVA_ANIMATIONS.filter((a) => a.category === animCat),
    [animCat]
  );

  const abCompiledA = useMemo(() => compileNovaVisualState(createConfigFromStyle(abStyleA)), [abStyleA]);
  const abCompiledB = useMemo(() => compileNovaVisualState(createConfigFromStyle(abStyleB)), [abStyleB]);

  return (
    <div id="nova-visual-engine-studio" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Header Telemetry & Power Bar */}
      <LiquidGlassSurface variant="liquid" className="zk-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="zk-brand-jp-pill">NOVA VISUAL ENGINE v2.0</span>
              <span className="zk-badge healthy">{stats.visualStylesCount} Görünüm Stili</span>
              <span className="zk-badge info">{stats.visualEffectsCount} Efekt</span>
              <span className="zk-badge neutral">{stats.animationsCount} Animasyon • {stats.architectureLayersCount} Katman (L0–L9)</span>
            </div>
            <h2 style={{ fontSize: '1.22rem', marginTop: 6 }}>
              Modüler Visual Rendering &amp; Interaction System
            </h2>
            <div style={{ fontSize: '0.79rem', color: 'var(--glass-label-secondary)', marginTop: 2 }}>
              Aktif Materyal: <strong>{compiled.style.nameTr}</strong> ({compiled.style.name}) • Profil:{' '}
              <strong>{compiled.profile.titleTr}</strong> • GPU Bütçesi:{' '}
              <strong className="zk-mono">
                {compiled.usedEffectBudget}/{compiled.profile.maxEffectBudget} ({compiled.budgetUtilizationPct}%)
              </strong>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              id="btn-nova-undo"
              type="button"
              className="zk-btn sm ghost"
              disabled={!nova.canUndo}
              onClick={() => {
                nova.undo();
                onNotify('Son görsel değişiklik geri alındı (Undo).');
              }}
            >
              ↶ Geri Al
            </button>
            <button
              id="btn-nova-redo"
              type="button"
              className="zk-btn sm ghost"
              disabled={!nova.canRedo}
              onClick={() => {
                nova.redo();
                onNotify('Görsel değişiklik yinelendi (Redo).');
              }}
            >
              ↷ Yinele
            </button>
            <button
              id="btn-nova-reset"
              type="button"
              className="zk-btn sm ghost"
              onClick={() => {
                nova.resetToDefault();
                onNotify('Nova Visual Engine varsayılan Liquid Glass profiline sıfırlandı.');
              }}
            >
              Sıfırla
            </button>
          </div>
        </div>

        {/* Studio Navigation Tabs */}
        <div className="nova-studio-tabs glass-subtle" style={{ marginTop: 12 }} role="tablist" aria-label="Nova Visual Studio Sekmeleri">
          {[
            { id: 'styles', label: `1. Görünüm Stilleri (${stats.visualStylesCount})` },
            { id: 'effects', label: `2. Efekt Yığını (${stats.visualEffectsCount})` },
            { id: 'motion', label: `3. Animasyon & Fizik (${stats.animationsCount})` },
            { id: 'params', label: '4. Gelişmiş Ayarlar & Adaptif' },
            { id: 'ab-graph', label: '5. A/B Karşılaştırma & Node Graf' },
            { id: 'performance', label: '6. Kalite Profilleri & Preset/SDK' }
          ].map((tab) => (
            <button
              key={tab.id}
              id={`nova-tab-${tab.id}`}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`zk-chip ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id as StudioTabId)}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </LiquidGlassSurface>

      {/* Live WebGL2 Optical Material Shader Stage (visible on Styles, Effects, Params tabs) */}
      {(activeTab === 'styles' || activeTab === 'effects' || activeTab === 'params') && (
        <div
          className="nova-shader-stage"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
            const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
            rendererRef.current?.updateUniforms({ pointer: [nx, ny] });
          }}
          onMouseLeave={() => rendererRef.current?.updateUniforms({ pointer: [0.5, 0.5] })}
        >
          <canvas ref={canvasRef} aria-label="Nova WebGL2 Gerçek Zamanlı Optik Materyal Shader Önizlemesi" />
          <div className="nova-shader-overlay-hud">
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <span className="zk-badge info" style={{ background: 'rgba(10,16,28,0.68)', color: '#f8fafc' }}>
                {shaderTelemetry?.backend || 'WebGL2 Shader'} • Derleme: {shaderTelemetry?.shaderCompiledMs ?? 1.2} ms
              </span>
              <span className="zk-badge healthy" style={{ background: 'rgba(10,16,28,0.68)', color: '#a7f3d0' }}>
                IOR {config.material.ior.toFixed(2)} • Dispersiyon %{config.material.dispersion} • Pürüz %{config.material.roughness} • Metal %{config.material.metalness}
              </span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ background: 'rgba(10,16,28,0.62)', padding: '8px 12px', borderRadius: 12, backdropFilter: 'blur(8px)' }}>
                <div style={{ fontSize: '0.7rem', letterSpacing: '0.08em', textTransform: 'uppercase', color: '#cbd5e1' }}>
                  CANLI OPTİK MATERYAL SAHNESİ (İMLECİ GEZDİRİN)
                </div>
                <strong style={{ fontSize: '1.05rem', color: '#ffffff' }}>
                  {compiled.style.nameTr} — {compiled.style.characterTr}
                </strong>
              </div>
              <span className="zk-badge neutral" style={{ background: 'rgba(10,16,28,0.68)', color: '#e2e8f0' }}>
                Aktif Efekt: {compiled.activeEffects.filter((e) => e.activeUnderBudget).length} • Işık: {config.lighting.lightDirection}°
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 1: 61 VISUAL STYLES ==================== */}
      {activeTab === 'styles' && (
        <LiquidGlassSurface variant="regular" className="zk-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
            <div className="zk-chip-row">
              {VISUAL_STYLE_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  id={`nova-style-cat-${cat.id}`}
                  type="button"
                  className={`zk-chip ${styleCat === cat.id && !styleSearch ? 'active' : ''}`}
                  onClick={() => {
                    setStyleCat(cat.id);
                    setStyleSearch('');
                  }}
                >
                  {cat.titleTr}
                </button>
              ))}
            </div>
            <input
              className="zk-input"
              style={{ width: 240, minHeight: 34 }}
              placeholder="61 stil içinde ara (Örn: Diamond, Karbon, Neon)..."
              value={styleSearch}
              onChange={(e) => setStyleSearch(e.target.value)}
            />
          </div>

          <div className="nova-style-grid">
            {filteredStyles.map((st) => {
              const active = config.styleId === st.id;
              return (
                <button
                  key={st.id}
                  id={`nova-style-${st.id}`}
                  type="button"
                  className={`nova-style-tile ${active ? 'active' : ''}`}
                  onClick={() => {
                    nova.selectStyle(st.id);
                    onNotify(`Görünüm stili uygulandı: ${st.nameTr} (${st.name})`);
                  }}
                >
                  <div className="nova-style-swatch" style={{ background: st.swatchGradient }} />
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                    <strong style={{ fontSize: '0.8rem' }}>{st.nameTr}</strong>
                    <span className="zk-mono" style={{ fontSize: '0.66rem', color: 'var(--glass-label-secondary)' }}>
                      IOR {(st.material.ior ?? 1.5).toFixed(2)}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.7rem', color: 'var(--glass-label-secondary)', lineHeight: 1.3 }}>
                    {st.characterTr}
                  </div>
                </button>
              );
            })}
          </div>
        </LiquidGlassSurface>
      )}

      {/* ==================== TAB 2: 94 COMPOSABLE EFFECTS STACK ==================== */}
      {activeTab === 'effects' && (
        <LiquidGlassSurface variant="regular" className="zk-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
            <div>
              <h3 style={{ fontSize: '1rem' }}>Bağımsız Birleştirilebilir Efekt Yığını (Effect Stack Editor)</h3>
              <div style={{ fontSize: '0.77rem', color: 'var(--glass-label-secondary)' }}>
                Herhangi bir görünüm stili üzerine optik, ışık, yüzey, derinlik, renk ve etkileşim efektlerini ayrı ayrı yığabilirsiniz.
              </div>
            </div>
            <div style={{ minWidth: 210 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.73rem', marginBottom: 3 }}>
                <span>GPU Efekt Bütçesi ({compiled.profile.id.toUpperCase()})</span>
                <strong className="zk-mono">{compiled.usedEffectBudget} / {compiled.profile.maxEffectBudget}</strong>
              </div>
              <div style={{ height: 7, borderRadius: 99, background: 'rgba(255,255,255,0.12)', overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${compiled.budgetUtilizationPct}%`,
                    height: '100%',
                    background: compiled.budgetUtilizationPct > 85 ? 'var(--zk-warning)' : 'var(--zk-success)',
                    transition: 'width 240ms ease'
                  }}
                />
              </div>
            </div>
          </div>

          <div className="zk-chip-row" style={{ marginBottom: 12 }}>
            {EFFECT_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                id={`nova-fx-cat-${cat.id}`}
                type="button"
                className={`zk-chip ${effectCat === cat.id ? 'active' : ''}`}
                onClick={() => setEffectCat(cat.id)}
              >
                {cat.titleTr} ({cat.countLabel})
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 370, overflowY: 'auto', paddingRight: 4 }}>
            {filteredEffects.map((fx) => {
              const stackEntry = config.effects.find((e) => e.effectId === fx.id);
              const compiledEntry = compiled.activeEffects.find((e) => e.effectId === fx.id);
              const isOn = Boolean(stackEntry?.enabled);
              const intensity = stackEntry?.intensity ?? fx.defaultIntensity;
              const throttled = isOn && compiledEntry && !compiledEntry.activeUnderBudget;

              return (
                <div key={fx.id} className="nova-effect-row">
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <strong>{fx.nameTr}</strong>
                      <span className="zk-mono" style={{ fontSize: '0.68rem', color: 'var(--glass-label-secondary)' }}>{fx.name}</span>
                      {throttled && <span className="zk-badge warning">Bütçe Dışı ({compiled.profile.id})</span>}
                    </div>
                    <div style={{ fontSize: '0.71rem', color: 'var(--glass-label-secondary)' }}>
                      {fx.descriptionTr} • Yol: {fx.renderPaths.join('/')}
                    </div>
                  </div>
                  <span className="zk-mono" style={{ fontSize: '0.71rem', color: 'var(--glass-label-secondary)' }}>
                    GPU: {fx.gpuCost} birim
                  </span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={intensity}
                    disabled={!isOn}
                    aria-label={`${fx.nameTr} yoğunluk`}
                    onChange={(e) => nova.setEffectIntensity(fx.id, Number(e.target.value))}
                  />
                  <button
                    id={`btn-toggle-fx-${fx.id}`}
                    type="button"
                    className={`zk-btn sm ${isOn ? 'primary' : 'ghost'}`}
                    onClick={() => nova.toggleEffect(fx.id)}
                  >
                    {isOn ? 'Açık' : 'Ekle'}
                  </button>
                </div>
              );
            })}
          </div>
        </LiquidGlassSurface>
      )}

      {/* ==================== TAB 3: 68 ANIMATIONS & PHYSICS LAB ==================== */}
      {activeTab === 'motion' && (
        <div className="zk-two-col">
          <LiquidGlassSurface variant="regular" className="zk-card">
            <h3 style={{ fontSize: '1rem', marginBottom: 8 }}>Animasyon Kataloğu (68 Stil) &amp; Canlı Test</h3>
            <div className="zk-chip-row" style={{ marginBottom: 10 }}>
              {ANIMATION_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`zk-chip ${animCat === c.id ? 'active' : ''}`}
                  onClick={() => setAnimCat(c.id)}
                >
                  {c.titleTr}
                </button>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 7, maxHeight: 280, overflowY: 'auto', marginBottom: 12 }}>
              {filteredAnims.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className={`nova-style-tile ${playgroundAnim === a.id ? 'active' : ''}`}
                  onClick={() => {
                    setPlaygroundAnim(a.id);
                    setPlaygroundPulse((p) => p + 1);
                    if (a.category === 'liquid' || a.category === 'light') {
                      nova.setAmbientAnimation(a.id);
                    }
                    onNotify(`Animasyon test ediliyor: ${a.nameTr} (${a.defaultDurationMs}ms)`);
                  }}
                >
                  <strong style={{ fontSize: '0.78rem' }}>{a.nameTr}</strong>
                  <span style={{ fontSize: '0.68rem', color: 'var(--glass-label-secondary)' }}>{a.usageTr}</span>
                </button>
              ))}
            </div>

            <div
              key={playgroundPulse}
              className="glass-liquid glass-illuminate zk-stagger-item"
              data-liquid-surface=""
              style={{
                padding: '16px 18px',
                borderRadius: 'var(--nova-radius, 20px)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 10
              }}
            >
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--glass-label-secondary)' }}>CANLI HAREKET ÖNİZLEME</div>
                <strong>{NOVA_ANIMATIONS.find((a) => a.id === playgroundAnim)?.nameTr || playgroundAnim}</strong>
              </div>
              <button
                type="button"
                className="zk-btn sm primary"
                onClick={() => setPlaygroundPulse((p) => p + 1)}
              >
                Oynat ▶
              </button>
            </div>
          </LiquidGlassSurface>

          <LiquidGlassSurface variant="regular" className="zk-card">
            <h3 style={{ fontSize: '1rem', marginBottom: 8 }}>Yay Fiziği (Harmonic Spring) &amp; 11 Zamanlama Eğrisi</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
              <label style={{ fontSize: '0.76rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span>Zamanlama Eğrisi (11 Eğri)</span>
                <select
                  className="zk-select"
                  value={config.animation.transitionCurve}
                  onChange={(e) => nova.patchAnimation({ transitionCurve: e.target.value as TimingCurveId })}
                >
                  {TIMING_CURVES.map((c) => (
                    <option key={c.id} value={c.id}>{c.labelTr}</option>
                  ))}
                </select>
              </label>
              <label style={{ fontSize: '0.76rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span>Ortam Animasyonu (Canlı)</span>
                <select
                  className="zk-select"
                  value={config.activeAmbientAnimation}
                  onChange={(e) => nova.setAmbientAnimation(e.target.value)}
                >
                  <option value="none">Kapalı (Statik)</option>
                  <option value="floating">Floating (Süzülme)</option>
                  <option value="breathing-light">Breathing Light (Nefes)</option>
                  <option value="surface-wave">Surface Wave (Yüzey Dalgası)</option>
                  <option value="spectral-shift">Spectral Shift (Spektral Kayma)</option>
                </select>
              </label>
              <label style={{ fontSize: '0.76rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span>Yay Sertliği (Stiffness): {config.animation.springStiffness}</span>
                <input type="range" min="80" max="500" step="10" value={config.animation.springStiffness} onChange={(e) => nova.patchAnimation({ springStiffness: Number(e.target.value) })} />
              </label>
              <label style={{ fontSize: '0.76rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span>Sönümleme (Damping): {config.animation.dampingRatio.toFixed(2)}</span>
                <input type="range" min="0.2" max="1.4" step="0.04" value={config.animation.dampingRatio} onChange={(e) => nova.patchAnimation({ dampingRatio: Number(e.target.value) })} />
              </label>
              <label style={{ fontSize: '0.76rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span>Kütle (Mass): {config.animation.mass.toFixed(1)}</span>
                <input type="range" min="0.5" max="3.0" step="0.1" value={config.animation.mass} onChange={(e) => nova.patchAnimation({ mass: Number(e.target.value) })} />
              </label>
              <label style={{ fontSize: '0.76rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
                <span>Hız Çarpanı: {config.animation.animationSpeed.toFixed(2)}×</span>
                <input type="range" min="0.25" max="2.5" step="0.05" value={config.animation.animationSpeed} onChange={(e) => nova.patchAnimation({ animationSpeed: Number(e.target.value) })} />
              </label>
            </div>

            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 12 }}>
              <GlassSwitch checked={config.animation.cursorTracking} onCheckedChange={(v) => nova.patchAnimation({ cursorTracking: v })} label="İmleç Takibi" />
              <GlassSwitch checked={config.animation.interruptible} onCheckedChange={(v) => nova.patchAnimation({ interruptible: v })} label="Kesilebilir (Interruptible)" />
              <GlassSwitch checked={config.animation.reducedMotion} onCheckedChange={(v) => nova.patchAnimation({ reducedMotion: v })} label="Azaltılmış Hareket" />
            </div>

            <div style={{ fontSize: '0.76rem', fontWeight: 700, marginBottom: 6 }}>Pencere &amp; Durum Koreografisi Tablosu</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 6, maxHeight: 155, overflowY: 'auto' }}>
              {STATE_CHOREOGRAPHY_TABLE.map((row) => (
                <div key={row.stateId} className="glass-subtle" style={{ padding: '6px 9px', borderRadius: 10, fontSize: '0.72rem' }}>
                  <strong>{row.labelTr}</strong>
                  <div style={{ color: 'var(--glass-label-secondary)' }}>{row.animationName} • {row.durationMs}ms</div>
                </div>
              ))}
            </div>
          </LiquidGlassSurface>
        </div>
      )}

      {/* ==================== TAB 4: ADVANCED CUSTOMIZATION & SMART ADAPTIVE ==================== */}
      {activeTab === 'params' && (
        <div className="zk-two-col">
          <LiquidGlassSurface variant="regular" className="zk-card">
            <h3 style={{ fontSize: '0.98rem', marginBottom: 10 }}>A. Materyal &amp; B. Kenar Parametreleri</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
              <label style={{ fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span>Opaklık: %{config.material.opacity}</span>
                <input type="range" min="10" max="98" value={config.material.opacity} onChange={(e) => nova.patchMaterial({ opacity: Number(e.target.value), transparency: 100 - Number(e.target.value) })} />
              </label>
              <label style={{ fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span>Bulanıklık (Blur): {config.material.blurRadius}px</span>
                <input type="range" min="0" max="64" value={config.material.blurRadius} onChange={(e) => nova.patchMaterial({ blurRadius: Number(e.target.value) })} />
              </label>
              <label style={{ fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span>Kırılma İndisi (IOR): {config.material.ior.toFixed(2)}</span>
                <input type="range" min="1.00" max="2.42" step="0.02" value={config.material.ior} onChange={(e) => nova.patchMaterial({ ior: Number(e.target.value) })} />
              </label>
              <label style={{ fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span>Dispersiyon: %{config.material.dispersion}</span>
                <input type="range" min="0" max="100" value={config.material.dispersion} onChange={(e) => nova.patchMaterial({ dispersion: Number(e.target.value) })} />
              </label>
              <label style={{ fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span>Pürüzlülük (Roughness): %{config.material.roughness}</span>
                <input type="range" min="0" max="100" value={config.material.roughness} onChange={(e) => nova.patchMaterial({ roughness: Number(e.target.value) })} />
              </label>
              <label style={{ fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span>Metallik (Metalness): %{config.material.metalness}</span>
                <input type="range" min="0" max="100" value={config.material.metalness} onChange={(e) => nova.patchMaterial({ metalness: Number(e.target.value) })} />
              </label>
              <label style={{ fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span>Cam Kalınlığı: {config.material.thickness}px</span>
                <input type="range" min="2" max="40" value={config.material.thickness} onChange={(e) => nova.patchMaterial({ thickness: Number(e.target.value) })} />
              </label>
              <label style={{ fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span>Doygunluk: %{config.material.saturation}</span>
                <input type="range" min="60" max="280" step="5" value={config.material.saturation} onChange={(e) => nova.patchMaterial({ saturation: Number(e.target.value) })} />
              </label>
              <label style={{ fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span>Köşe Yarıçapı: {config.edge.cornerRadius}px</span>
                <input type="range" min="0" max="36" value={config.edge.cornerRadius} onChange={(e) => nova.patchEdge({ cornerRadius: Number(e.target.value), perCornerRadius: null })} />
              </label>
              <label style={{ fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span>Kenar Eğimi (Bevel): %{config.edge.bevelDepth}</span>
                <input type="range" min="0" max="100" value={config.edge.bevelDepth} onChange={(e) => nova.patchEdge({ bevelDepth: Number(e.target.value) })} />
              </label>
              <label style={{ fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span>Kenar Genişliği: {config.edge.borderWidth}px</span>
                <input type="range" min="0" max="3.5" step="0.2" value={config.edge.borderWidth} onChange={(e) => nova.patchEdge({ borderWidth: Number(e.target.value) })} />
              </label>
              <label style={{ fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span>Kenar Parıltısı: %{config.edge.edgeGlow}</span>
                <input type="range" min="0" max="100" value={config.edge.edgeGlow} onChange={(e) => nova.patchEdge({ edgeGlow: Number(e.target.value) })} />
              </label>
            </div>
          </LiquidGlassSurface>

          <LiquidGlassSurface variant="regular" className="zk-card">
            <h3 style={{ fontSize: '0.98rem', marginBottom: 10 }}>C. Işık · D. Derinlik &amp; F. 10 Akıllı Adaptif Motor</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10, marginBottom: 14 }}>
              <label style={{ fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span>Işık Yönü: {config.lighting.lightDirection}°</span>
                <input type="range" min="0" max="360" step="5" value={config.lighting.lightDirection} onChange={(e) => nova.patchLighting({ lightDirection: Number(e.target.value) })} />
              </label>
              <label style={{ fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span>Işık Sıcaklığı: {config.lighting.lightTemperature}K</span>
                <input type="range" min="2700" max="10000" step="100" value={config.lighting.lightTemperature} onChange={(e) => nova.patchLighting({ lightTemperature: Number(e.target.value) })} />
              </label>
              <label style={{ fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span>Fresnel Gücü: %{config.lighting.fresnelStrength}</span>
                <input type="range" min="0" max="100" value={config.lighting.fresnelStrength} onChange={(e) => nova.patchLighting({ fresnelStrength: Number(e.target.value) })} />
              </label>
              <label style={{ fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span>Speküler Parlama: %{config.lighting.specularStrength}</span>
                <input type="range" min="0" max="100" value={config.lighting.specularStrength} onChange={(e) => nova.patchLighting({ specularStrength: Number(e.target.value) })} />
              </label>
              <label style={{ fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span>Yükseklik (Elevation): {config.depth.elevation}px</span>
                <input type="range" min="0" max="48" value={config.depth.elevation} onChange={(e) => nova.patchDepth({ elevation: Number(e.target.value) })} />
              </label>
              <label style={{ fontSize: '0.75rem', display: 'flex', flexDirection: 'column', gap: 3 }}>
                <span>Gölge Bulanıklığı: {config.depth.shadowBlur}px</span>
                <input type="range" min="0" max="80" value={config.depth.shadowBlur} onChange={(e) => nova.patchDepth({ shadowBlur: Number(e.target.value) })} />
              </label>
            </div>

            <div style={{ fontSize: '0.76rem', fontWeight: 700, marginBottom: 8 }}>L9 Intelligence Core — Akıllı Adaptif Kurallar</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: 8 }}>
              {[
                { key: 'adaptiveOpacity', label: 'Adaptive Opacity' },
                { key: 'adaptiveBlur', label: 'Adaptive Blur' },
                { key: 'dynamicContrast', label: 'Dynamic Contrast' },
                { key: 'wallpaperAwareness', label: 'Wallpaper Awareness' },
                { key: 'ambientLightAwareness', label: 'Ambient Light Awareness' },
                { key: 'contextualMaterial', label: 'Contextual Material (Rota)' },
                { key: 'focusAwareRendering', label: 'Focus-Aware Rendering' },
                { key: 'performanceAwareQuality', label: 'Performance-Aware Bütçe' },
                { key: 'powerAwareEffects', label: 'Power-Aware (Güç Tasarrufu)' },
                { key: 'accessibilityAdaptation', label: 'Accessibility Adaptation' }
              ].map((item) => (
                <GlassSwitch
                  key={item.key}
                  checked={Boolean((config.adaptive as any)[item.key])}
                  onCheckedChange={(v) => nova.patchAdaptive({ [item.key]: v })}
                  label={item.label}
                />
              ))}
            </div>
          </LiquidGlassSurface>
        </div>
      )}

      {/* ==================== TAB 5: A/B COMPARATOR, L0-L9 RENDER GRAPH & WGSL SHADER ==================== */}
      {activeTab === 'ab-graph' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <LiquidGlassSurface variant="regular" className="zk-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
              <div>
                <h3 style={{ fontSize: '1rem' }}>Canlı A/B Materyal Karşılaştırma (Split-View Comparator)</h3>
                <div style={{ fontSize: '0.76rem', color: 'var(--glass-label-secondary)' }}>
                  61 stilden herhangi ikisini yan yana kıyaslayın ve bölme çizgisini sürükleyin.
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <select className="zk-select" style={{ width: 175 }} value={abStyleA} onChange={(e) => setAbStyleA(e.target.value)} aria-label="Stil A">
                  {NOVA_VISUAL_STYLES.map((s) => <option key={s.id} value={s.id}>A: {s.nameTr}</option>)}
                </select>
                <select className="zk-select" style={{ width: 175 }} value={abStyleB} onChange={(e) => setAbStyleB(e.target.value)} aria-label="Stil B">
                  {NOVA_VISUAL_STYLES.map((s) => <option key={s.id} value={s.id}>B: {s.nameTr}</option>)}
                </select>
              </div>
            </div>

            <div className="nova-ab-container" style={{ background: 'linear-gradient(135deg, #0f172a, #1d4ed8 48%, #be123c)' }}>
              {/* Side B (Right / Base) */}
              <div className="nova-ab-layer" data-nova-pattern={abCompiledB.style.pattern} data-nova-geometry={abCompiledB.style.geometry}>
                <div
                  className="zk-card"
                  style={{
                    width: 320,
                    background: abCompiledB.style.swatchGradient,
                    backdropFilter: `blur(${abCompiledB.cssVariables['--nova-blur']})`,
                    borderRadius: abCompiledB.cssVariables['--nova-radius']
                  }}
                >
                  <span className="zk-badge info">B: {abCompiledB.style.nameTr}</span>
                  <div style={{ fontWeight: 800, fontSize: '1.15rem', marginTop: 6 }}>IOR {abCompiledB.style.material.ior ?? 1.5}</div>
                  <div style={{ fontSize: '0.76rem' }}>{abCompiledB.style.characterTr}</div>
                </div>
              </div>

              {/* Side A (Left / Clipped) */}
              <div
                className="nova-ab-layer"
                style={{ clipPath: `inset(0 ${100 - abSplitPct}% 0 0)` }}
                data-nova-pattern={abCompiledA.style.pattern}
                data-nova-geometry={abCompiledA.style.geometry}
              >
                <div
                  className="zk-card"
                  style={{
                    width: 320,
                    background: abCompiledA.style.swatchGradient,
                    backdropFilter: `blur(${abCompiledA.cssVariables['--nova-blur']})`,
                    borderRadius: abCompiledA.cssVariables['--nova-radius']
                  }}
                >
                  <span className="zk-badge healthy">A: {abCompiledA.style.nameTr}</span>
                  <div style={{ fontWeight: 800, fontSize: '1.15rem', marginTop: 6 }}>IOR {abCompiledA.style.material.ior ?? 1.5}</div>
                  <div style={{ fontSize: '0.76rem' }}>{abCompiledA.style.characterTr}</div>
                </div>
              </div>

              <div className="nova-ab-divider" style={{ left: `${abSplitPct}%` }} />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 10 }}>
              <span style={{ fontSize: '0.75rem' }}>Bölme: %{abSplitPct}</span>
              <input type="range" min="5" max="95" value={abSplitPct} onChange={(e) => setAbSplitPct(Number(e.target.value))} style={{ flex: 1 }} />
              <button type="button" className="zk-btn sm" onClick={() => { nova.selectStyle(abStyleA); onNotify(`A stili uygulandı: ${abCompiledA.style.nameTr}`); }}>A’yı Uygula</button>
              <button type="button" className="zk-btn sm primary" onClick={() => { nova.selectStyle(abStyleB); onNotify(`B stili uygulandı: ${abCompiledB.style.nameTr}`); }}>B’yi Uygula</button>
            </div>
          </LiquidGlassSurface>

          <LiquidGlassSurface variant="regular" className="zk-card">
            <h3 style={{ fontSize: '1rem', marginBottom: 8 }}>Canlı Render Graph &amp; L0–L9 Katmanlı Mimari</h3>
            <div className="nova-graph-pipeline" style={{ marginBottom: 14 }}>
              {compiled.renderGraphNodes.map((node) => (
                <div key={node.id} className={`nova-graph-node ${node.active ? 'active' : ''}`}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span className="zk-badge neutral">{node.layer}</span>
                    <span className="zk-mono">{node.costMs.toFixed(1)}ms</span>
                  </div>
                  <strong>{node.label}</strong>
                </div>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 8 }}>
              {NOVA_ARCHITECTURE_LAYERS.map((layer) => (
                <div key={layer.level} className="glass-subtle" style={{ padding: '8px 10px', borderRadius: 12, fontSize: '0.74rem' }}>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginBottom: 3 }}>
                    <span className="zk-badge info">{layer.level}</span>
                    <strong>{layer.name}</strong>
                  </div>
                  <div style={{ color: 'var(--glass-label-secondary)', marginBottom: 4 }}>{layer.responsibilityTr}</div>
                  <div className="zk-mono" style={{ fontSize: '0.66rem', opacity: 0.82 }}>{layer.engines.join(' • ')}</div>
                </div>
              ))}
            </div>
          </LiquidGlassSurface>

          <LiquidGlassSurface variant="regular" className="zk-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
              <h3 style={{ fontSize: '0.98rem' }}>L1 Shader Engine — WGSL (WebGPU) &amp; Dual Kawase Blur GLSL</h3>
              <div className="zk-chip-row">
                <button type="button" className={`zk-chip ${shaderCodeTab === 'wgsl' ? 'active' : ''}`} onClick={() => setShaderCodeTab('wgsl')}>WebGPU WGSL Optical</button>
                <button type="button" className={`zk-chip ${shaderCodeTab === 'kawase' ? 'active' : ''}`} onClick={() => setShaderCodeTab('kawase')}>WebGL2 Dual Kawase</button>
              </div>
            </div>
            <pre
              className="zk-mono"
              style={{
                margin: 0,
                padding: 12,
                borderRadius: 12,
                maxHeight: 200,
                overflow: 'auto',
                background: 'rgba(8, 12, 22, 0.72)',
                border: '1px solid var(--zk-border)',
                fontSize: '0.72rem',
                color: '#cbd5e1'
              }}
            >
              {shaderCodeTab === 'wgsl' ? NOVA_WGSL_OPTICAL_MATERIAL_SHADER : NOVA_GLSL_DUAL_KAWASE_PASS}
            </pre>
          </LiquidGlassSurface>
        </div>
      )}

      {/* ==================== TAB 6: QUALITY PROFILES, PER-ROUTE, PRESETS & PLUGIN SDK ==================== */}
      {activeTab === 'performance' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <LiquidGlassSurface variant="regular" className="zk-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
              <div>
                <h3 style={{ fontSize: '1rem' }}>Donanım &amp; Kalite Profilleri (Eco · Balanced · High · Ultra)</h3>
                <div style={{ fontSize: '0.76rem', color: 'var(--glass-label-secondary)' }}>
                  Algılanan Donanım: <strong>{hardware.renderBackend}</strong> • {hardware.cpuCores} Çekirdek • {hardware.deviceMemoryGb} GB RAM • Önerilen:{' '}
                  <strong className="zk-mono">{hardware.recommendedProfile.toUpperCase()}</strong>
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
              {(Object.keys(NOVA_QUALITY_PROFILES) as NovaQualityProfileId[]).map((pid) => {
                const prof = NOVA_QUALITY_PROFILES[pid];
                const active = config.qualityProfile === pid;
                return (
                  <button
                    key={pid}
                    id={`btn-nova-quality-${pid}`}
                    type="button"
                    className={`nova-style-tile ${active ? 'active' : ''}`}
                    onClick={() => {
                      nova.setQualityProfile(pid);
                      onNotify(`Kalite profili değiştirildi: ${prof.titleTr} (${prof.targetFps} FPS / ${prof.maxGpuMemoryMb} MB bütçe)`);
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong>{prof.titleTr}</strong>
                      <span className="zk-badge info">{prof.targetFps} FPS</span>
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--glass-label-secondary)' }}>{prof.descriptionTr}</div>
                    <div className="zk-mono" style={{ fontSize: '0.67rem', marginTop: 4 }}>
                      Bütçe: {prof.maxEffectBudget} • VRAM: {prof.maxGpuMemoryMb}MB • Ölçek: {prof.resolutionScale}× • Blur ≤{prof.maxBlurPx}px
                    </div>
                  </button>
                );
              })}
            </div>
          </LiquidGlassSurface>

          <div className="zk-two-col">
            {/* Versioned Preset Library & JSON Import/Export */}
            <LiquidGlassSurface variant="regular" className="zk-card">
              <h3 style={{ fontSize: '0.98rem', marginBottom: 8 }}>Özel Materyal Kütüphanesi &amp; JSON İçe/Dışa Aktarım</h3>
              <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
                <input
                  className="zk-input"
                  placeholder="Yeni preset adı (Örn: Depo Gece Kristal)"
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                />
                <button
                  type="button"
                  className="zk-btn sm primary"
                  onClick={() => {
                    const saved = nova.saveCustomPreset(newPresetName);
                    setNewPresetName('');
                    onNotify(`Versiyonlu preset kaydedildi: ${saved.name} (v${saved.version})`);
                  }}
                >
                  Kaydet
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 170, overflowY: 'auto', marginBottom: 10 }}>
                {nova.presetsLibrary.map((pr) => (
                  <div key={pr.id} className="glass-subtle" style={{ padding: '7px 10px', borderRadius: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div>
                      <strong style={{ fontSize: '0.8rem' }}>{pr.name}</strong>
                      <div style={{ fontSize: '0.69rem', color: 'var(--glass-label-secondary)' }}>
                        v{pr.version} • {pr.author} • Stil: {pr.config.styleId} ({pr.config.qualityProfile})
                      </div>
                    </div>
                    <button type="button" className="zk-btn sm" onClick={() => { nova.applyPreset(pr); onNotify(`Preset uygulandı: ${pr.name}`); }}>
                      Uygula
                    </button>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
                <button
                  id="btn-nova-export-json"
                  type="button"
                  className="zk-btn sm"
                  onClick={() => {
                    setPresetJsonBox(nova.exportPresetJson());
                    onNotify('Aktif Nova Visual preset JSON olarak üretildi.');
                  }}
                >
                  JSON Dışa Aktar
                </button>
                <button
                  id="btn-nova-import-json"
                  type="button"
                  className="zk-btn sm primary"
                  disabled={!presetJsonBox.trim()}
                  onClick={() => {
                    const res = nova.importPresetJson(presetJsonBox);
                    if (res.ok) onNotify('JSON preset doğrulandı ve uygulandı!');
                    else onNotify(res.errorTr || 'İçe aktarım başarısız.');
                  }}
                >
                  JSON İçe Aktar
                </button>
              </div>
              <textarea
                className="zk-input zk-mono"
                rows={4}
                placeholder="Dışa aktarılan veya içe aktarılacak Nova Visual Preset JSON..."
                value={presetJsonBox}
                onChange={(e) => setPresetJsonBox(e.target.value)}
                style={{ fontSize: '0.7rem' }}
              />
            </LiquidGlassSurface>

            {/* Per-Route Contextual Profiles & Plugin SDK Registry */}
            <LiquidGlassSurface variant="regular" className="zk-card">
              <h3 style={{ fontSize: '0.98rem', marginBottom: 8 }}>Ekran Bazlı Materyal Profilleri &amp; Plugin SDK</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 14 }}>
                {ROUTE_OPTIONS.map((rt) => (
                  <div key={rt.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, fontSize: '0.78rem' }}>
                    <span>{rt.labelTr}</span>
                    <select
                      className="zk-select"
                      style={{ width: 190, minHeight: 30, padding: '2px 8px', fontSize: '0.75rem' }}
                      value={config.perRouteStyles[rt.id] || ''}
                      onChange={(e) => nova.setPerRouteStyle(rt.id, e.target.value || null)}
                    >
                      <option value="">Global Stil ({compiled.style.nameTr})</option>
                      {NOVA_VISUAL_STYLES.map((s) => (
                        <option key={s.id} value={s.id}>{s.nameTr}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <div style={{ fontSize: '0.76rem', fontWeight: 700, marginBottom: 6 }}>Plugin SDK Registry ({nova.plugins.length} Eklenti)</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {nova.plugins.map((pl) => (
                  <div key={pl.id} className="glass-subtle" style={{ padding: '7px 10px', borderRadius: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div>
                      <strong style={{ fontSize: '0.78rem' }}>{pl.name}</strong>{' '}
                      <span className="zk-mono" style={{ fontSize: '0.67rem' }}>v{pl.version}</span>
                      <div style={{ fontSize: '0.69rem', color: 'var(--glass-label-secondary)' }}>{pl.descriptionTr}</div>
                    </div>
                    <GlassSwitch checked={pl.enabled} onCheckedChange={() => nova.togglePlugin(pl.id)} />
                  </div>
                ))}
              </div>
            </LiquidGlassSurface>
          </div>
        </div>
      )}
    </div>
  );
};
