/**
 * NOVA VISUAL ENGINE X — STUDIO PANELS (LAZY-LOADED WITH STUDIO CHUNK)
 * Implements Sections 1–15 of Nova Visual Engine X:
 *  - Clean Optical Glass (Zero Grain / Zero Glow) mandate
 *  - 4 Composable Visual Characters (Surface / Edge / Hover)
 *  - 48 Premium Material Families across 4 groups + 10 Signature Design Styles
 *  - 0.0001 Precision Parameter Control (Numeric + Slider + Precision + Lock + Copy + Randomize)
 *  - 7 BRDF Models (Cook-Torrance GGX primary) + 4 Effect Combo Presets + 16 Next-Gen Optical Effects
 *  - 13 Motion Engine Controls + Live Frame-Rate Independence Proof (60 FPS == 144 FPS)
 *  - 6 Render Quality Tiers + Per-Pass Independent Quality Controls + 3-Tier Engine Catalog (18+14+8)
 *  - Control Center (14 Sections) + Override Priority Cascade with Inheritance Lock
 *  - 15 Nova Visual Signatures + Strict Typed `nova.obsidian.optical.v1` Schema + 11-Phase Roadmap
 */
import React, { useMemo, useState } from 'react';
import {
  NOVA_X_3TIER_ENGINES,
  NOVA_X_BRDF_MODELS,
  NOVA_X_CHARACTERS,
  NOVA_X_CONTROL_SECTIONS_14,
  NOVA_X_DATA_MODELS_14,
  NOVA_X_EFFECT_CATEGORIES_10,
  NOVA_X_EFFECT_COMBO_PRESETS,
  NOVA_X_INTERACTION_STATES_9,
  NOVA_X_MATERIAL_FAMILIES,
  NOVA_X_MOTION_FAMILIES_10,
  NOVA_X_NEXTGEN_EFFECTS_16,
  NOVA_X_RENDER_QUALITY_TIERS,
  NOVA_X_RENDER_SYSTEMS_12,
  NOVA_X_ROADMAP_PHASES_11,
  NOVA_X_SIGNATURES_15,
  NOVA_X_SIGNATURE_STYLES_10,
  NOVA_X_SMART_COMPOSITOR_FEATURES,
  simulateFrameRateIndependentSpring,
  type MaterialFamilyGroup,
  type PassQualityLevel,
  type VisualCharacterId
} from './x-architecture';
import { useNovaVisualEngine } from './NovaVisualContext';

const MATERIAL_GROUPS: Array<{ id: MaterialFamilyGroup; titleTr: string; count: number }> = [
  { id: 'optical-glass', titleTr: '2.1 Optical Glass', count: 12 },
  { id: 'premium-surface', titleTr: '2.2 Premium Surface (Grensiz)', count: 12 },
  { id: 'advanced-optical', titleTr: '2.3 Advanced Optical', count: 12 },
  { id: 'fluid-hybrid', titleTr: '2.4 Fluid & Hybrid', count: 12 }
];

/* ============================================================================
   A. MATERIAL STUDIO X — CLEAN GLASS GUARD, 4 CHARACTERS, 48 FAMILIES, 10 SIGNATURES, 0.0001 IOR
   ============================================================================ */
export const NovaXMaterialAndSignaturePanel: React.FC<{ onNotify?: (m: string) => void }> = ({ onNotify }) => {
  const {
    config,
    patchMaterial,
    patchX,
    applyMaterialFamily48,
    applySignatureStyle10
  } = useNovaVisualEngine();

  const [matGroup, setMatGroup] = useState<MaterialFamilyGroup>('optical-glass');
  const [iorLocked, setIorLocked] = useState(false);

  const x = config.x;
  const step = x.iorPrecisionDecimals === 4 ? 0.0001 : x.iorPrecisionDecimals === 3 ? 0.001 : 0.01;
  const filteredFamilies = useMemo(
    () => NOVA_X_MATERIAL_FAMILIES.filter((m) => m.group === matGroup),
    [matGroup]
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Clean Optical Glass Mandate + 4 Composable Characters (Section 1) */}
      <div className="nova-panel-box" style={{ borderColor: 'rgba(56, 189, 248, 0.35)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <div>
            <span className="zk-badge info" style={{ fontSize: '0.67rem' }}>NOVA VISUAL ENGINE X · PREMIUM OPTICAL COMPUTING</span>
            <h3 style={{ margin: '4px 0 0', fontSize: '0.94rem' }}>
              1. 4 Birleştirilebilir Görsel Karakter &amp; Saf Optik Cam Garantisi
            </h3>
          </div>
          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '5px 10px',
              borderRadius: 999,
              background: 'rgba(16, 185, 129, 0.14)',
              border: '1px solid rgba(16, 185, 129, 0.45)',
              fontSize: '0.73rem',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            <input
              id="chk-clean-glass-no-grain-no-glow"
              type="checkbox"
              checked={x.cleanGlassNoGrainNoGlow}
              onChange={(e) => {
                patchX({ cleanGlassNoGrainNoGlow: e.target.checked });
                onNotify?.(e.target.checked ? 'Saf Optik Cam: Gren ve Glow tamamen kapalı' : 'Özel efekt modu');
              }}
            />
            ✓ Grensiz &amp; Glowsuz Saf Cam Modu
          </label>
        </div>

        {/* Non-mutually-exclusive Character Composition (Surface + Edge + Hover) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 8, marginBottom: 10 }}>
          {[
            { slot: 'surface' as const, label: 'Pencere Yüzeyi (Surface)' },
            { slot: 'edges' as const, label: 'Kenar Optiği (Edges)' },
            { slot: 'hover' as const, label: 'Hover Davranışı (Hover)' }
          ].map((b) => (
            <div key={b.slot} className="nova-subengine-chip">
              <strong style={{ marginBottom: 4 }}>{b.label}</strong>
              <select
                className="zk-select"
                value={x.characterBinding[b.slot]}
                onChange={(e) =>
                  patchX({
                    characterBinding: { ...x.characterBinding, [b.slot]: e.target.value as VisualCharacterId }
                  })
                }
              >
                {NOVA_X_CHARACTERS.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.code}. {ch.name}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>

        <div className="nova-flagship-grid">
          {NOVA_X_CHARACTERS.map((ch) => (
            <div key={ch.id} className="nova-subengine-chip" style={{ borderColor: `${ch.accentHex}55` }}>
              <strong>{ch.code}. {ch.name} — {ch.nameTr}</strong>
              <span>{ch.traitsTr.join(' · ')}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Section 6.2: 0.0001 High-Precision Refraction Index Control */}
      <div className="nova-precision-box">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <strong style={{ fontSize: '0.84rem' }}>6.2 Hassas Optik Parametre Kontrolü — Refraction Index (IOR)</strong>
            <div style={{ fontSize: '0.71rem', color: 'var(--zk-text-secondary)' }}>
              Hassasiyet: {step.toFixed(x.iorPrecisionDecimals)} • Aralık: 1.0000 – 2.5000 • Opacity / Transmission / Thickness fiziksel olarak ayrılmıştır
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
            <span id="nova-ior-precision-readout" className="nova-precision-readout">
              {config.material.ior.toFixed(x.iorPrecisionDecimals)}
            </span>
            <select
              className="zk-select"
              style={{ width: 92 }}
              value={x.iorPrecisionDecimals}
              aria-label="IOR ondalık hassasiyeti"
              onChange={(e) => patchX({ iorPrecisionDecimals: Number(e.target.value) as 2 | 3 | 4 })}
            >
              <option value={2}>0.01</option>
              <option value={3}>0.001</option>
              <option value={4}>0.0001</option>
            </select>
            <input
              type="number"
              className="zk-input"
              style={{ width: 98, fontFamily: 'var(--zk-font-mono)' }}
              min={1.0}
              max={2.5}
              step={step}
              disabled={iorLocked}
              value={Number(config.material.ior.toFixed(x.iorPrecisionDecimals))}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (!Number.isNaN(v) && v >= 1 && v <= 2.5) patchMaterial({ ior: v });
              }}
              aria-label="Sayısal IOR değeri"
            />
            <button type="button" className="zk-btn ghost sm" onClick={() => setIorLocked((l) => !l)}>
              {iorLocked ? '🔒 Kilitli' : '🔓 Kilitle'}
            </button>
            <button type="button" className="zk-btn ghost sm" disabled={iorLocked} onClick={() => patchMaterial({ ior: 1.52 })}>
              Varsayılan
            </button>
            <button
              type="button"
              className="zk-btn ghost sm"
              disabled={iorLocked}
              onClick={() => patchMaterial({ ior: Number((1.3 + Math.random() * 1.12).toFixed(x.iorPrecisionDecimals)) })}
            >
              Rastgele
            </button>
          </div>
        </div>
        <input
          type="range"
          min={1.0}
          max={2.5}
          step={step}
          disabled={iorLocked}
          value={config.material.ior}
          onChange={(e) => patchMaterial({ ior: Number(e.target.value) })}
        />
      </div>

      {/* Section 2: 48 Premium Material Families */}
      <div className="nova-panel-box">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <h3 style={{ margin: 0, fontSize: '0.92rem' }}>2. 48 Premium Materyal Ailesi (Fiziksel PBR &amp; Shader-Esinli Ayrımı)</h3>
          <div className="zk-chip-row">
            {MATERIAL_GROUPS.map((g) => (
              <button
                key={g.id}
                type="button"
                className={`zk-chip ${matGroup === g.id ? 'active' : ''}`}
                onClick={() => setMatGroup(g.id)}
              >
                {g.titleTr} ({g.count})
              </button>
            ))}
          </div>
        </div>
        <div className="nova-flagship-grid">
          {filteredFamilies.map((mf) => {
            const active = x.materialFamilyId === mf.id;
            return (
              <button
                key={mf.id}
                type="button"
                className={`nova-flagship-card ${active ? 'active' : ''}`}
                onClick={() => {
                  applyMaterialFamily48(mf.id);
                  onNotify?.(`Materyal ailesi: ${mf.nameTr} (IOR ${mf.ior.toFixed(4)})`);
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <strong style={{ fontSize: '0.8rem' }}>{mf.name}</strong>
                  <span className={`zk-badge ${mf.modelKind === 'physical-pbr' ? 'healthy' : 'info'}`} style={{ fontSize: '0.58rem' }}>
                    {mf.modelKind === 'physical-pbr' ? 'PBR' : 'SHADER'}
                  </span>
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--zk-text-secondary)', marginTop: 3 }}>{mf.characterTr}</div>
                <div className="nova-style-meta" style={{ marginTop: 5 }}>
                  <span>IOR {mf.ior.toFixed(4)}</span>
                  <span>T {(mf.transmission * 100).toFixed(0)}%</span>
                  <span>d {mf.thickness.toFixed(1)}</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section 4.1: 10 Ultra-Premium Signature Design Styles */}
      <div className="nova-panel-box">
        <h3 style={{ margin: '0 0 8px', fontSize: '0.92rem' }}>4.1 10 Özel İmza Tasarım Stili (Ultra-Premium Koleksiyon)</h3>
        <div className="nova-flagship-grid">
          {NOVA_X_SIGNATURE_STYLES_10.map((sig) => {
            const active = x.activeSignatureStyleId === sig.id;
            return (
              <button
                key={sig.id}
                id={`btn-sig-style-${sig.id}`}
                type="button"
                className={`nova-flagship-card ${active ? 'active' : ''}`}
                onClick={() => {
                  applySignatureStyle10(sig.id);
                  onNotify?.(`İmza tasarım stili: ${sig.name}`);
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <strong style={{ fontSize: '0.82rem' }}>{sig.name}</strong>
                  <span className="nova-mini-pill">{sig.brdf}</span>
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--zk-text-secondary)', marginTop: 4 }}>{sig.descTr}</div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   B. OPTICAL EFFECTS LABORATORY — 7 BRDF MODELS, 4 COMBO PRESETS, 16 NEXT-GEN EFFECTS
   ============================================================================ */
export const NovaXOpticalLabPanel: React.FC<{ onNotify?: (m: string) => void }> = ({ onNotify }) => {
  const { config, patchX, applyEffectComboPreset } = useNovaVisualEngine();
  const x = config.x;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* 3.3 BRDF Model Selector + 4.3 4 Effect Combination Presets */}
      <div className="nova-control-grid">
        <div className="nova-panel-box">
          <h3 style={{ margin: '0 0 8px', fontSize: '0.9rem' }}>3.3 PBR BRDF Modelleri (Cook-Torrance GGX Ana Model)</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
            {NOVA_X_BRDF_MODELS.map((b) => (
              <button
                key={b.id}
                type="button"
                className={`zk-chip ${x.brdfModel === b.id ? 'active' : ''}`}
                title={b.roleTr}
                onClick={() => {
                  patchX({ brdfModel: b.id });
                  onNotify?.(`BRDF modeli: ${b.name}`);
                }}
              >
                {b.name}
                {b.primary ? ' ★' : ''}
              </button>
            ))}
          </div>
          <div style={{ fontSize: '0.73rem', color: 'var(--zk-text-secondary)' }}>
            {NOVA_X_BRDF_MODELS.find((b) => b.id === x.brdfModel)?.roleTr}
          </div>
        </div>

        <div className="nova-panel-box">
          <h3 style={{ margin: '0 0 8px', fontSize: '0.9rem' }}>4.3 4 Optik Efekt Kombinasyon Preseti</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {NOVA_X_EFFECT_COMBO_PRESETS.map((combo) => (
              <button
                key={combo.id}
                id={`btn-combo-${combo.id}`}
                type="button"
                className={`nova-flagship-card ${x.activeComboId === combo.id ? 'active' : ''}`}
                onClick={() => {
                  applyEffectComboPreset(combo.id);
                  onNotify?.(`Kombinasyon uygulandı: ${combo.code}. ${combo.name}`);
                }}
              >
                <strong style={{ fontSize: '0.78rem' }}>{combo.code}. {combo.name}</strong>
                <div style={{ fontSize: '0.67rem', color: 'var(--zk-text-secondary)', marginTop: 3 }}>
                  {combo.ingredients.join(' · ')}
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4.2 16 Next-Gen Optical Effects + 3.4 10 Premium Effect Categories */}
      <div className="nova-panel-box">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 6 }}>
          <h3 style={{ margin: 0, fontSize: '0.9rem' }}>4.2 16 Yeni Nesil Optik Efekt (Toplam 110+ Birleştirilebilir Efekt)</h3>
          <span className="zk-badge healthy" style={{ fontSize: '0.66rem' }}>Grensiz &amp; Glowsuz Optik Model</span>
        </div>
        <div className="nova-subengine-grid" style={{ marginBottom: 10 }}>
          {NOVA_X_NEXTGEN_EFFECTS_16.map((fx) => (
            <div key={fx.id} className="nova-subengine-chip">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{fx.name}</strong>
                <span className="nova-mono-val" style={{ fontSize: '0.65rem' }}>{fx.gpuCost} GPU</span>
              </div>
              <span>{fx.behaviorTr} ({fx.category})</span>
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {NOVA_X_EFFECT_CATEGORIES_10.map((cat) => (
            <span key={cat.id} className="nova-mini-pill" title={cat.items}>
              <strong>{cat.name}:</strong> {cat.items}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   C. MOTION SYSTEM X — 13 PARAMETERS, 60 vs 144 FPS PROOF, 10 FAMILIES, 9 STATES
   ============================================================================ */
export const NovaXMotionControlPanel: React.FC = () => {
  const { config, patchX } = useNovaVisualEngine();
  const m = config.x.motion13;

  const fpsProof60 = useMemo(() => simulateFrameRateIndependentSpring(m, 0.25, 60), [m]);
  const fpsProof144 = useMemo(() => simulateFrameRateIndependentSpring(m, 0.25, 144), [m]);

  const updateM = (patch: Partial<typeof m>) => patchX({ motion13: { ...m, ...patch } });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="nova-panel-box">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '0.92rem' }}>5.3 13 Motion Engine Fizik Parametresi &amp; Frame-Rate Bağımsızlık Doğrulaması</h3>
            <span style={{ fontSize: '0.73rem', color: 'var(--zk-text-secondary)' }}>
              Sabit 480 Hz fizik alt-adımı: 60 FPS ve 144 FPS ekranlarda özdeş fiziksel yörünge
            </span>
          </div>
          <span className="zk-badge healthy" style={{ fontSize: '0.7rem' }}>
            60 FPS: x={fpsProof60.position} · 144 FPS: x={fpsProof144.position} (Δ={(Math.abs(fpsProof60.position - fpsProof144.position)).toFixed(4)})
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 8 }}>
          {[
            { key: 'mass', label: 'Mass', min: 0.05, max: 20, step: 0.05 },
            { key: 'stiffness', label: 'Stiffness', min: 1, max: 1500, step: 5 },
            { key: 'damping', label: 'Damping', min: 0, max: 200, step: 1 },
            { key: 'initialVelocity', label: 'Initial Velocity', min: -1000, max: 1000, step: 20 },
            { key: 'overshoot', label: 'Overshoot', min: 0, max: 2, step: 0.05 },
            { key: 'elasticity', label: 'Elasticity', min: 0, max: 1, step: 0.05 },
            { key: 'inertia', label: 'Inertia', min: 0, max: 1, step: 0.05 },
            { key: 'friction', label: 'Friction', min: 0, max: 1, step: 0.05 },
            { key: 'delayMs', label: 'Delay (ms)', min: 0, max: 5000, step: 25 },
            { key: 'durationMs', label: 'Duration (ms)', min: 0, max: 10000, step: 50 },
            { key: 'motionScale', label: 'Motion Scale', min: 0, max: 2, step: 0.05 },
            { key: 'followStrength', label: 'Follow Strength', min: 0, max: 1, step: 0.05 },
            { key: 'transitionBlend', label: 'Transition Blend', min: 0, max: 1, step: 0.05 }
          ].map((ctrl) => (
            <div key={ctrl.key} className="nova-slider-row">
              <div className="nova-slider-head">
                <span>{ctrl.label}</span>
                <span className="nova-mono-val">{m[ctrl.key as keyof typeof m]}</span>
              </div>
              <input
                type="range"
                min={ctrl.min}
                max={ctrl.max}
                step={ctrl.step}
                value={m[ctrl.key as keyof typeof m]}
                onChange={(e) => updateM({ [ctrl.key]: Number(e.target.value) })}
              />
            </div>
          ))}
        </div>
      </div>

      <div className="nova-control-grid">
        <div className="nova-panel-box">
          <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>5.1 10 Premium Animasyon Ailesi</h3>
          <div className="nova-subengine-grid">
            {NOVA_X_MOTION_FAMILIES_10.map((f) => (
              <div key={f.id} className="nova-subengine-chip">
                <strong>{f.name}</strong>
                <span>{f.items}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="nova-panel-box">
          <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>5.2 9 Etkileşim Durumu (Contextual Optical States)</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {NOVA_X_INTERACTION_STATES_9.map((st) => (
              <div key={st.state} style={{ fontSize: '0.73rem' }}>
                <strong>{st.state}:</strong> <span style={{ color: 'var(--zk-text-secondary)' }}>{st.behaviorTr}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   D. VISUAL RUNTIME X — 6 RENDER TIERS, PER-PASS QUALITY, 3-TIER ENGINES, SMART COMPOSITOR
   ============================================================================ */
export const NovaXRenderArchitecturePanel: React.FC<{ onNotify?: (m: string) => void }> = ({ onNotify }) => {
  const { config, patchX } = useNovaVisualEngine();
  const x = config.x;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* 7.5 6 Render Quality Profiles + 7.6 Independent Per-Pass Quality Controls */}
      <div className="nova-panel-box">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
          <h3 style={{ margin: 0, fontSize: '0.92rem' }}>
            7.5 6 Render Kalite Profili &amp; 7.6 Pass Bazlı Bağımsız Kalite Kontrolü
          </h3>
          <span className="zk-badge info" style={{ fontSize: '0.67rem' }}>
            Section 15: Runtime Hafif · Studio Lazy-Loaded
          </span>
        </div>

        <div className="nova-flagship-grid" style={{ marginBottom: 12 }}>
          {NOVA_X_RENDER_QUALITY_TIERS.map((tier) => (
            <button
              key={tier.id}
              id={`btn-render-tier-${tier.id}`}
              type="button"
              className={`nova-flagship-card ${x.renderQualityTier === tier.id ? 'active' : ''}`}
              onClick={() => {
                patchX({ renderQualityTier: tier.id });
                onNotify?.(`Render kalite profili: ${tier.name}`);
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: '0.82rem' }}>{tier.name}</strong>
                <span className="nova-mono-val" style={{ fontSize: '0.68rem' }}>
                  {tier.renderScale}× · {tier.msaaSamples}×MSAA
                </span>
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--zk-text-secondary)', marginTop: 3 }}>
                {tier.usageTr} — {tier.detailsTr}
              </div>
            </button>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: 8 }}>
          {(Object.keys(x.perPassQuality) as Array<keyof typeof x.perPassQuality>).map((passKey) => (
            <div key={passKey} className="nova-subengine-chip">
              <strong style={{ textTransform: 'capitalize', marginBottom: 3 }}>{passKey} Pass</strong>
              <select
                className="zk-select"
                value={x.perPassQuality[passKey]}
                onChange={(e) =>
                  patchX({
                    perPassQuality: { ...x.perPassQuality, [passKey]: e.target.value as PassQualityLevel }
                  })
                }
              >
                <option value="off">Off (Atla)</option>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="ultra">Ultra</option>
              </select>
            </div>
          ))}
        </div>
      </div>

      {/* Section 8 & 9: 3-Tier Engine Platform (18 Core + 14 Specialized + 8 Lazy Studio) & Smart Compositor */}
      <div className="nova-control-grid">
        <div className="nova-panel-box">
          <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>
            8. 3 Katmanlı Engine Platformu (18 Core · 14 Specialized · 8 Lazy Studio)
          </h3>
          <div style={{ fontSize: '0.72rem', marginBottom: 6 }}>
            <strong>Core Engines (18):</strong> {NOVA_X_3TIER_ENGINES.core18.join(' · ')}
          </div>
          <div style={{ fontSize: '0.72rem', marginBottom: 6, color: 'var(--zk-text-secondary)' }}>
            <strong>Specialized Engines (14):</strong> {NOVA_X_3TIER_ENGINES.specialized14.join(' · ')}
          </div>
          <div style={{ fontSize: '0.72rem', color: 'var(--zk-text-secondary)' }}>
            <strong>Lazy Studio Engines (8):</strong> {NOVA_X_3TIER_ENGINES.studio8.join(' · ')}
          </div>
        </div>

        <div className="nova-panel-box">
          <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>
            7.1 12 Render Sistemi &amp; 9.2 Smart Compositor Optimizasyonları
          </h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 8 }}>
            {NOVA_X_RENDER_SYSTEMS_12.map((rs) => (
              <span key={rs} className="nova-mini-pill">{rs}</span>
            ))}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {NOVA_X_SMART_COMPOSITOR_FEATURES.map((sc) => (
              <span key={sc} className="zk-badge healthy" style={{ fontSize: '0.62rem' }}>✓ {sc}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   E. APPEARANCE CENTER X — 14 CONTROL SECTIONS, OVERRIDE LOCK, 15 SIGNATURES, TYPED SCHEMA, ROADMAP
   ============================================================================ */
export const NovaXControlCenterAndSignaturesPanel: React.FC<{ onNotify?: (m: string) => void }> = ({ onNotify }) => {
  const {
    config,
    compiled,
    updateBlurOverrideLayer,
    toggleSignatureTech,
    exportTypedSchemaV1Json
  } = useNovaVisualEngine();
  const x = config.x;
  const resolved = compiled.resolvedBlurOverride;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* 6.3 Interactive Override Priority System with Inheritance Lock */}
      <div className="nova-panel-box">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '0.92rem' }}>6.3 Override Priority System &amp; Inheritance Lock (Canlı Öncelik Çözücü)</h3>
            <span style={{ fontSize: '0.73rem', color: 'var(--zk-text-secondary)' }}>
              En spesifik kapsam kazanır; üst kapsamda kilit (🔒) açılırsa alt katmanların ezmesi engellenir
            </span>
          </div>
          <span id="nova-override-winner-badge" className="zk-badge info">
            Etkin Blur: {resolved.effectiveValuePx} px ({resolved.winningScope.toUpperCase()}
            {resolved.lockedByScope ? ` · 🔒 ${resolved.lockedByScope}` : ''})
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {x.blurOverrideCascade.map((layer) => {
            const isWinner = resolved.winningScope === layer.scope;
            return (
              <div key={layer.scope} className={`nova-override-row ${isWinner ? 'winner' : ''}`}>
                <strong>{layer.labelTr}</strong>
                <input
                  type="range"
                  min={0}
                  max={48}
                  value={layer.valuePx ?? resolved.effectiveValuePx}
                  onChange={(e) => updateBlurOverrideLayer(layer.scope, { valuePx: Number(e.target.value) })}
                />
                <span className="nova-mono-val">
                  {layer.valuePx === null ? 'Miras (Üst)' : `${layer.valuePx} px`}
                </span>
                <button
                  type="button"
                  className={`zk-btn sm ${layer.locked ? 'primary' : 'ghost'}`}
                  style={{ padding: '2px 6px', fontSize: '0.68rem' }}
                  onClick={() => updateBlurOverrideLayer(layer.scope, { locked: !layer.locked })}
                >
                  {layer.locked ? '🔒 Kilit' : '🔓 Açık'}
                </button>
                <button
                  type="button"
                  className="zk-btn ghost sm"
                  style={{ padding: '2px 6px', fontSize: '0.68rem' }}
                  disabled={layer.scope === 'global'}
                  onClick={() => updateBlurOverrideLayer(layer.scope, { valuePx: null, locked: false })}
                >
                  Üstten Al
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* 6.1 14 Control Center Sections & 11. 15 Nova Visual Signature Technologies */}
      <div className="nova-control-grid">
        <div className="nova-panel-box">
          <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>6.1 Nova Visual Control Center (14 Ayar Bölümü)</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
            {NOVA_X_CONTROL_SECTIONS_14.map((sec) => (
              <div key={sec.id} className="nova-subengine-chip">
                <strong>{sec.id}. {sec.name}</strong>
                <span>{sec.descTr}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="nova-panel-box">
          <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>
            11. 15 Nova Visual Signature Teknolojisi ({x.enabledSignatures.length}/15 Aktif)
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
            {NOVA_X_SIGNATURES_15.map((sig) => {
              const on = x.enabledSignatures.includes(sig.id);
              return (
                <label
                  key={sig.id}
                  className="nova-subengine-chip"
                  style={{ cursor: 'pointer', borderColor: on ? 'rgba(56,189,248,0.45)' : undefined }}
                >
                  <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'inherit' }}>
                    <strong>{sig.code}. {sig.name}</strong>
                    <input type="checkbox" checked={on} onChange={() => toggleSignatureTech(sig.id)} />
                  </span>
                  <span>{sig.descTr}</span>
                </label>
              );
            })}
          </div>
        </div>
      </div>

      {/* Section 12: Typed `nova.obsidian.optical.v1` Schema & Section 13: 11-Phase Roadmap */}
      <div className="nova-control-grid">
        <div className="nova-panel-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <h3 style={{ margin: 0, fontSize: '0.88rem' }}>
              12. Tipli Materyal Konfigürasyonu (14 Veri Modeli · `nova.*.v1`)
            </h3>
            <button
              type="button"
              className="zk-btn ghost sm"
              onClick={() => {
                if (typeof navigator !== 'undefined' && navigator.clipboard) {
                  navigator.clipboard.writeText(exportTypedSchemaV1Json()).catch(() => {});
                }
                onNotify?.('Tipli Nova X Materyal JSON şeması kopyalandı');
              }}
            >
              Şemayı Kopyala
            </button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 8 }}>
            {NOVA_X_DATA_MODELS_14.map((dm) => (
              <span key={dm} className="nova-mini-pill">{dm}</span>
            ))}
          </div>
          <pre className="nova-code-box" style={{ maxHeight: 220, overflow: 'auto', margin: 0 }}>
            {exportTypedSchemaV1Json()}
          </pre>
        </div>

        <div className="nova-panel-box">
          <h3 style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>13. 11 Fazlı Mühendislik Yol Haritası (Faz 0–10)</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {NOVA_X_ROADMAP_PHASES_11.map((ph) => (
              <div key={ph.phase} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.73rem', gap: 8 }}>
                <span>
                  <strong className="nova-mono-val">Faz {ph.phase}</strong> · <strong>{ph.name}</strong> —{' '}
                  <span style={{ color: 'var(--zk-text-secondary)' }}>{ph.outputTr}</span>
                </span>
                <span className="zk-badge healthy" style={{ fontSize: '0.58rem' }}>{ph.status}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
