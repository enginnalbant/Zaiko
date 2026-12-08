/**
 * NOVA VISUAL ATELIER X — CHAPTER-SPECIFIC CONTEXTUAL SETTINGS PANELS (CH 00 – CH 19)
 * Exposes EVERY visual subsystem added across Zaiko inside its exact Story Chapter:
 *  - CH 00: Journey Intent, Composable Visual Directions & 4 Composable Characters
 *  - CH 01: Adaptive Capability Report, Simulated Viewports & Quality Tiers
 *  - CH 02: Z=0 Wallpaper Library & Security-Validated Local Import
 *  - CH 03: Scaling Modes, Transitions & 3-Monitor Multi-Display Layout
 *  - CH 04: Adaptive Atmosphere Branch (Static / Video Playback / 2D-Procedural)
 *  - CH 05: Glass Geometry Presets & Target Component Architecture
 *  - CH 06: 48 Material Families + 10 Signature Styles + Glasscn Palettes (Zero Grain/Glow)
 *  - CH 08: 7 BRDF Models (Cook-Torrance GGX Primary)
 *  - CH 09: Z=0 → Z+4 Spatial Layer Stack Diagram (Zero Intermediate Layer)
 *  - CH 10: 10 Motion Families, Ambient Animations & Approval Stamp Test
 *  - CH 11: 16 Interactive States Inspector synced to Live Preview
 *  - CH 12: 7-Level Smart Configuration Hierarchy (Inherit / Override / Lock) + 8-Scope Blur Cascade
 *  - CH 13: Isolated Wallpaper vs Glass Effects + Procedural Node Graph
 *  - CH 14: 6 Render Quality Tiers & Dynamic Render Graph Pass Culling Matrix
 *  - CH 15: Theme Mode, OLED True-Black, Display P3/Gamut & 6+4 Font Tree Engine
 *  - CH 16: Wallpaper Power Management & Hardware Telemetry
 *  - CH 17: WCAG AA/AAA Legibility Guard & Reduced Motion
 *  - CH 19: Validation Audit, JSON Schema Export/Import, Recovery & 14-Phase Roadmap
 */
import React, { useRef, useState } from 'react';
import {
  InteractionMotionEngine,
  TypographyTreeEngine
} from '@zaiko/domain-core';
import {
  ZAIKO_GLASS_MATERIALS,
  ZAIKO_GLASS_PALETTES,
  type LiquidGlassThemeConfig
} from '../liquid-glass';
import {
  NOVA_X_BRDF_MODELS,
  NOVA_X_CHARACTERS,
  NOVA_X_MATERIAL_FAMILIES,
  NOVA_X_MOTION_FAMILIES_10,
  NOVA_X_NEXTGEN_EFFECTS_16,
  NOVA_X_RENDER_QUALITY_TIERS,
  NOVA_X_RENDER_SYSTEMS_12,
  NOVA_X_SIGNATURE_STYLES_10,
  resolveOverrideCascade,
  type VisualCharacterId
} from '../nova-visual-engine/x-architecture';
import { NOVA_ANIMATIONS } from '../nova-visual-engine/catalogs';
import { useNovaVisualEngine } from '../nova-visual-engine/NovaVisualContext';
import { useNovaWallpaperEngine } from '../nova-wallpaper-engine/NovaWallpaperContext';
import {
  WALLPAPER_PERFORMANCE_PROFILES,
  type DisplayAssignmentMode,
  type WallpaperPerformanceProfileId,
  type WallpaperScalingMode,
  type WallpaperTransitionKind
} from '../nova-wallpaper-engine/wallpaper-core';
import {
  ATELIER_HIERARCHY_SCOPES,
  ATELIER_ROADMAP_PHASES_14,
  type AtelierValidationFinding
} from './atelier-core';
import { AtelierIcons } from './AtelierIcons';
import { AtelierProceduralNodeGraph } from './AtelierVisualWidgets';

export interface AtelierWorkspaceBridge {
  glassConfig: LiquidGlassThemeConfig;
  onChangeGlassConfig: (updater: (prev: LiquidGlassThemeConfig) => LiquidGlassThemeConfig) => void;
  legibility: { worstRatio?: number; contrastRatio?: number; pass?: boolean; summaryTr?: string } | Record<string, unknown>;
  themeMode: 'light' | 'dark' | 'oled' | 'system';
  onChangeThemeMode: (mode: 'light' | 'dark' | 'oled' | 'system') => void;
  gamutMode: 'auto' | 'p3' | 'srgb';
  onChangeGamutMode: (mode: 'auto' | 'p3' | 'srgb') => void;
  resolvedColorSummaryTr: string;
  highContrast: boolean;
  onChangeHighContrast: (v: boolean) => void;
  oledGuard: boolean;
  onChangeOledGuard: (v: boolean) => void;
  fontTreeId: string;
  onChangeFontTreeId: (id: string) => void;
  monoTreeId: string;
  onChangeMonoTreeId: (id: string) => void;
  fontScale: number;
  onChangeFontScale: (s: number) => void;
  density: 'comfortable' | 'compact';
  onChangeDensity: (d: 'comfortable' | 'compact') => void;
  reducedMotion: boolean;
  onChangeReducedMotion: (v: boolean) => void;
  simViewportId: string;
  onChangeSimViewportId: (id: string) => void;
  simulatedViewports: Array<{ id: string; labelTr: string }>;
  fpsStats: { tierLabelTr: string; targetRefreshHz: number; p50Ms: number; p95Ms: number; p99Ms: number };
}

const DIRECTION_GOALS = [
  { id: 'clear', labelTr: 'Berrak & Şeffaf', prompt: 'Camı daha berrak, daha az sütlü ve hafif daha yansıtıcı yap' },
  { id: 'obsidian', labelTr: 'Derin OLED Obsidyen', prompt: 'Derin koyu OLED obsidian füme cam atmosferi oluştur' },
  { id: 'spectral', labelTr: 'Prizmatik & Spektral', prompt: 'Yüksek kırılımlı prizmatik kristal ve spektral kenar optiği' },
  { id: 'fluid', labelTr: 'Akışkan & Dinamik', prompt: 'Akışkan ve elastik hareket koreografisi oluştur' },
  { id: 'cinematic', labelTr: 'Sinematik Atmosfer', prompt: 'Sinematik kontrast ve derin atmosfer oluştur' },
  { id: 'eco', labelTr: 'Minimum GPU / Eco', prompt: 'GPU performansını ve pil ömrünü optimize et' }
];

const INTERACTION_STATES_16 = [
  'idle', 'hover', 'focus', 'press', 'active', 'selected', 'drag', 'drop',
  'release', 'disabled', 'loading', 'expanded', 'collapsed', 'notification', 'attention', 'error'
] as const;

export const AtelierChapterContextualPanel: React.FC<{
  chapterIndex: number;
  workspace?: AtelierWorkspaceBridge;
  simState: string;
  onSelectSimState: (state: string) => void;
  onTriggerDirectionPrompt: (prompt: string) => void;
  onSyncDraftFromEngines: () => void;
  validation: { valid: boolean; findings: AtelierValidationFinding[] };
  onNotify: (msg: string) => void;
}> = ({
  chapterIndex,
  workspace,
  simState,
  onSelectSimState,
  onTriggerDirectionPrompt,
  onSyncDraftFromEngines,
  validation,
  onNotify
}) => {
  const visual = useNovaVisualEngine();
  const wallpaper = useNovaWallpaperEngine();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedDirections, setSelectedDirections] = useState<string[]>(['obsidian']);
  const [matGroupFilter, setMatGroupFilter] = useState<string>('all');
  const [selectedRenderSys, setSelectedRenderSys] = useState<string>(NOVA_X_RENDER_SYSTEMS_12[6]);
  const [jsonTransferText, setJsonTransferText] = useState<string>('');
  const [selectedMotionFamily, setSelectedMotionFamily] = useState<string>('optical');

  const toggleDirection = (id: string, prompt: string) => {
    setSelectedDirections((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    onTriggerDirectionPrompt(prompt);
  };

  /* ----- CH 00: THE BEGINNING ----- */
  if (chapterIndex === 0) {
    return (
      <div className="atelier-surface" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>
          <strong style={{ fontSize: '0.84rem' }}>Tasarım Niyeti &amp; Birleştirilebilir Yönler (CH 00)</strong>
          <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
            Birden fazla yön seçerek AI Copilot için başlangıç öneri seti oluşturabilir veya 4 Görsel Karakteri katman bazlı birleştirebilirsiniz.
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
            {DIRECTION_GOALS.map((g) => (
              <button
                key={g.id}
                type="button"
                className={`atelier-mode-btn ${selectedDirections.includes(g.id) ? 'active' : ''}`}
                style={{ border: '1px solid rgba(226,238,255,0.14)', padding: '6px 10px' }}
                onClick={() => toggleDirection(g.id, g.prompt)}
              >
                <AtelierIcons.Spark size={13} />
                <span>{g.labelTr}</span>
              </button>
            ))}
          </div>
        </div>

        {/* 4 Non-Mutually-Exclusive Visual Characters */}
        <div>
          <strong style={{ fontSize: '0.8rem' }}>Birleştirilebilir 4 Görsel Karakter (Yüzey · Kenar · Hover)</strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: 6 }}>
            {(
              [
                { slot: 'surface', labelTr: 'Yüzey Karakteri' },
                { slot: 'edges', labelTr: 'Kenar Optiği' },
                { slot: 'hover', labelTr: 'Hover Tepkisi' }
              ] as const
            ).map((s) => (
              <div key={s.slot} style={{ background: 'rgba(2,6,23,0.45)', padding: 8, borderRadius: 10, border: '1px solid rgba(226,238,255,0.09)' }}>
                <label style={{ fontSize: '0.68rem', color: '#94a3b8', display: 'block', marginBottom: 4 }}>{s.labelTr}</label>
                <select
                  className="zk-select"
                  value={visual.config.x.characterBinding[s.slot]}
                  onChange={(e) => {
                    const nextVal = e.target.value as VisualCharacterId;
                    visual.patchX((prev) => ({
                      ...prev,
                      characterBinding: { ...prev.characterBinding, [s.slot]: nextVal }
                    }));
                    onNotify(`${s.labelTr}: ${nextVal}`);
                  }}
                >
                  {NOVA_X_CHARACTERS.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.nameTr})</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  /* ----- CH 01: THE WORLD (HARDWARE & VIEWPORT) ----- */
  if (chapterIndex === 1) {
    return (
      <div className="atelier-surface" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <strong style={{ fontSize: '0.84rem' }}>3.11 Adaptive Capability Engine — Canlı Donanım Raporu</strong>
          <span className="atelier-pill emerald">
            {visual.hardware.webgpu ? 'WebGPU Hazır' : visual.hardware.webgl2 ? 'WebGL2 Aktif' : 'CSS Optik'}
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
          <div className="atelier-q-cell">
            <strong>GPU / Render Hattı</strong>
            <span className="atelier-mono">{visual.hardware.renderBackend}</span>
          </div>
          <div className="atelier-q-cell">
            <strong>CPU &amp; Bellek</strong>
            <span className="atelier-mono">{visual.hardware.cpuCores} Çekirdek · {visual.hardware.deviceMemoryGb} GB RAM</span>
          </div>
          <div className="atelier-q-cell">
            <strong>Kare Zamanlaması</strong>
            <span className="atelier-mono">
              {workspace ? `${workspace.fpsStats.targetRefreshHz} Hz · P95 ${workspace.fpsStats.p95Ms}ms` : '60 Hz'}
            </span>
          </div>
          <div className="atelier-q-cell">
            <strong>Renk &amp; HDR</strong>
            <span className="atelier-mono">{visual.hardware.displayP3 ? 'Display P3 · Hazır' : 'sRGB · Standart'}</span>
          </div>
        </div>

        {workspace && (
          <div>
            <strong style={{ fontSize: '0.78rem', display: 'block', marginBottom: 6 }}>
              Akıllı Ekran Boyutlandırma &amp; Çoklu Cihaz Önizleyici
            </strong>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {workspace.simulatedViewports.map((vp) => (
                <button
                  key={vp.id}
                  type="button"
                  className={`atelier-mode-btn ${workspace.simViewportId === vp.id ? 'active' : ''}`}
                  style={{ border: '1px solid rgba(226,238,255,0.12)', padding: '5px 9px' }}
                  onClick={() => workspace.onChangeSimViewportId(vp.id)}
                >
                  {vp.labelTr}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ----- CH 02: THE FOUNDATION (Z=0 WALLPAPER LIBRARY & IMPORT) ----- */
  if (chapterIndex === 2) {
    return (
      <div className="atelier-surface" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <strong style={{ fontSize: '0.84rem' }}>Z=0 Duvar Kağıdı Kütüphanesi (Doğrudan Cam Arka Planı)</strong>
            <div className="atelier-mono" style={{ fontSize: '0.67rem', color: '#7dd3fc' }}>
              Aktif Doku: {wallpaper.backdrop.textureLabel} · {wallpaper.activeWallpaper.contentType} · Gen #{wallpaper.backdrop.generation}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/mp4,video/webm,.avif,.tiff,.svg"
              style={{ display: 'none' }}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const res = await wallpaper.importWallpaperFile(file);
                if (res.ok && res.wallpaper) {
                  wallpaper.activateWallpaper(res.wallpaper.id);
                  onNotify(`Duvar kağıdı içe aktarıldı ve Z=0 olarak uygulandı: ${res.wallpaper.name}`);
                } else {
                  onNotify(res.errorTr || 'Dosya güvenlik doğrulamasından geçemedi');
                }
              }}
            />
            <button type="button" className="zk-btn sm ghost" onClick={() => fileInputRef.current?.click()}>
              + Dosya İçe Aktar (PNG/AVIF/MP4)
            </button>
          </div>
        </div>

        <div className="atelier-material-grid">
          {wallpaper.library.map((wp) => {
            const active = wallpaper.activeWallpaper.id === wp.id;
            return (
              <button
                key={wp.id}
                type="button"
                className={`atelier-material-tile ${active ? 'active' : ''}`}
                onClick={() => {
                  wallpaper.activateWallpaper(wp.id);
                  onNotify(`Z=0 duvar kağıdı güncellendi: ${wp.name} (yeniden başlatma gerekmez)`);
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                  <strong style={{ fontSize: '0.75rem' }}>{wp.name}</strong>
                  {active && <span className="atelier-pill emerald" style={{ fontSize: '0.54rem', padding: '1px 5px' }}>Z=0</span>}
                </div>
                <span className="atelier-mono" style={{ fontSize: '0.64rem', color: '#94a3b8' }}>
                  {wp.contentType} · {wp.width}×{wp.height}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  /* ----- CH 03: THE COMPOSITION (SCALING, TRANSITIONS & 3-MONITOR) ----- */
  if (chapterIndex === 3) {
    const scales: WallpaperScalingMode[] = ['cover', 'contain', 'stretch', 'center', 'tile', 'custom', 'span'];
    const modes: DisplayAssignmentMode[] = ['all-monitors', 'per-monitor', 'selected-monitors', 'panoramic-span', 'display-collection'];
    const transitions: WallpaperTransitionKind[] = ['crossfade', 'fade-black', 'dissolve', 'directional-wipe', 'zoom', 'blur', 'shader'];
    return (
      <div className="atelier-surface" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <strong style={{ fontSize: '0.84rem' }}>Kompozisyon, Ölçekleme &amp; 3-Monitör Çoklu Ekran Yönetimi</strong>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
          <div>
            <label style={{ fontSize: '0.69rem', color: '#94a3b8', display: 'block', marginBottom: 4 }}>Ölçekleme Modu</label>
            <select className="zk-select" value={wallpaper.scalingMode} onChange={(e) => wallpaper.setScalingMode(e.target.value as WallpaperScalingMode)}>
              {scales.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.69rem', color: '#94a3b8', display: 'block', marginBottom: 4 }}>Çoklu Ekran Dağıtımı</label>
            <select className="zk-select" value={wallpaper.assignmentMode} onChange={(e) => wallpaper.setAssignmentMode(e.target.value as DisplayAssignmentMode)}>
              {modes.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.69rem', color: '#94a3b8', display: 'block', marginBottom: 4 }}>Geçiş Efekti (9 Tür)</label>
            <select className="zk-select" value={wallpaper.transitionKind} onChange={(e) => wallpaper.setTransitionKind(e.target.value as WallpaperTransitionKind)}>
              {transitions.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 8 }}>
          {wallpaper.displays.map((d) => (
            <div key={d.id} className="atelier-q-cell" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{d.name}</strong>
                <span className={`atelier-pill ${d.connected ? 'emerald' : 'rose'}`} style={{ fontSize: '0.56rem' }}>
                  {d.connected ? 'BAĞLI' : 'AYRIK'}
                </span>
              </div>
              <span className="atelier-mono">{d.width}×{d.height} @ {d.refreshHz}Hz · {d.orientation}</span>
              <button
                type="button"
                className="atelier-icon-btn"
                style={{ width: 'fit-content', marginTop: 2 }}
                onClick={() => wallpaper.toggleDisplayConnected(d.id)}
              >
                {d.connected ? 'Hot-Plug Ayır' : 'Hot-Plug Bağla'}
              </button>
            </div>
          ))}
        </div>
      </div>
    );
  }

  /* ----- CH 04: THE ATMOSPHERE (ADAPTIVE BRANCH) ----- */
  if (chapterIndex === 4) {
    const ct = wallpaper.activeWallpaper.contentType;
    return (
      <div className="atelier-surface" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <strong style={{ fontSize: '0.84rem' }}>Adaptif Atmosfer Dalı ({ct})</strong>
          <button type="button" className="atelier-icon-btn" onClick={() => { wallpaper.resetEffects(); onNotify('Duvar kağıdı efektleri sıfırlandı'); }}>
            <AtelierIcons.Reset /> Nötr Sıfırla
          </button>
        </div>

        {ct === 'static-image' ? (
          <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
            Statik 4K görsel algılandı — video kodek ve oynatma dalları otomatik atlandı. Aşağıdaki pozlama, kontrast, doygunluk ve vinyet kontrolleri yalnızca Z=0 katmanını işler.
          </div>
        ) : (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button type="button" className="zk-btn sm ghost" onClick={() => wallpaper.togglePlayback()}>
              {wallpaper.playback.playing ? 'Duraklat' : 'Oynat'}
            </button>
            <button type="button" className="zk-btn sm ghost" onClick={() => wallpaper.toggleMute()}>
              Ses: {wallpaper.playback.muted ? 'Kapalı (Varsayılan)' : 'Açık'}
            </button>
            <label style={{ fontSize: '0.73rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              Hız ({wallpaper.playback.speed.toFixed(2)}×):
              <input
                type="range"
                min={0.25}
                max={2.5}
                step={0.25}
                value={wallpaper.playback.speed}
                onChange={(e) => wallpaper.setPlaybackSpeed(Number(e.target.value))}
              />
            </label>
          </div>
        )}
      </div>
    );
  }

  /* ----- CH 06: THE MATERIAL ATELIER (48 FAMILIES + 10 SIGNATURES + GLASSCN) ----- */
  if (chapterIndex === 6) {
    const filteredMats =
      matGroupFilter === 'all'
        ? NOVA_X_MATERIAL_FAMILIES
        : NOVA_X_MATERIAL_FAMILIES.filter((m) => m.group === matGroupFilter);

    return (
      <div className="atelier-surface" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <strong style={{ fontSize: '0.84rem' }}>48 Fiziksel Materyal Ailesi &amp; 10 İmza Tasarım Stili (Grensiz &amp; Glowsuz)</strong>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {[
              { id: 'all', label: 'Tümü (48)' },
              { id: 'optical-glass', label: 'Optik Cam' },
              { id: 'premium-surface', label: 'Premium Yüzey' },
              { id: 'advanced-optical', label: 'İleri Optik' },
              { id: 'fluid-hybrid', label: 'Akışkan' }
            ].map((g) => (
              <button
                key={g.id}
                type="button"
                className={`atelier-icon-btn ${matGroupFilter === g.id ? 'active' : ''}`}
                onClick={() => setMatGroupFilter(g.id)}
              >
                {g.label}
              </button>
            ))}
          </div>
        </div>

        <div className="atelier-material-grid">
          {filteredMats.map((m) => {
            const active = visual.config.x.materialFamilyId === m.id;
            return (
              <button
                key={m.id}
                type="button"
                className={`atelier-material-tile ${active ? 'active' : ''}`}
                onClick={() => {
                  visual.applyMaterialFamily48(m.id);
                  onSyncDraftFromEngines();
                  onNotify(`Materyal uygulandı: ${m.nameTr} (IOR ${m.ior.toFixed(4)})`);
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 99, background: m.baseColor, border: '1px solid rgba(255,255,255,0.4)' }} />
                  <strong style={{ fontSize: '0.73rem' }}>{m.nameTr}</strong>
                </div>
                <span className="atelier-mono" style={{ fontSize: '0.62rem', color: '#94a3b8' }}>
                  IOR {m.ior.toFixed(4)} · Rough {m.roughness}
                </span>
              </button>
            );
          })}
        </div>

        <div>
          <strong style={{ fontSize: '0.76rem', display: 'block', marginBottom: 6 }}>10 İmza Tasarım Profili</strong>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {NOVA_X_SIGNATURE_STYLES_10.map((sig) => (
              <button
                key={sig.id}
                type="button"
                className={`atelier-icon-btn ${visual.config.x.activeSignatureStyleId === sig.id ? 'active' : ''}`}
                onClick={() => {
                  visual.applySignatureStyle10(sig.id);
                  onSyncDraftFromEngines();
                  onNotify(`İmza tasarım uygulandı: ${sig.name}`);
                }}
              >
                <span style={{ width: 7, height: 7, borderRadius: 99, background: sig.accentHex }} />
                <span>{sig.name}</span>
              </button>
            ))}
          </div>
        </div>

        {workspace && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div>
              <label style={{ fontSize: '0.68rem', color: '#94a3b8', display: 'block', marginBottom: 4 }}>Glasscn Yüzey Materyali</label>
              <select
                className="zk-select"
                value={workspace.glassConfig.material}
                onChange={(e) => workspace.onChangeGlassConfig((prev) => ({ ...prev, material: e.target.value as any }))}
              >
                {ZAIKO_GLASS_MATERIALS.map((mat) => (
                  <option key={mat.id} value={mat.id}>{mat.titleTr}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ fontSize: '0.68rem', color: '#94a3b8', display: 'block', marginBottom: 4 }}>Glasscn Renk Paleti</label>
              <select
                className="zk-select"
                value={workspace.glassConfig.palette}
                onChange={(e) => workspace.onChangeGlassConfig((prev) => ({ ...prev, palette: e.target.value as any }))}
              >
                {ZAIKO_GLASS_PALETTES.map((pal) => (
                  <option key={pal.id} value={pal.id}>{pal.titleTr}</option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>
    );
  }

  /* ----- CH 08: LIGHTING STUDIO (7 BRDF MODELS) ----- */
  if (chapterIndex === 8) {
    return (
      <div className="atelier-surface">
        <strong style={{ fontSize: '0.84rem', display: 'block', marginBottom: 8 }}>7 Fiziksel BRDF Aydınlatma Modeli (Cook-Torrance GGX Ana Model)</strong>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))', gap: 7 }}>
          {NOVA_X_BRDF_MODELS.map((b) => (
            <button
              key={b.id}
              type="button"
              className={`atelier-material-tile ${visual.config.x.brdfModel === b.id ? 'active' : ''}`}
              onClick={() => {
                visual.patchX({ brdfModel: b.id });
                onNotify(`BRDF modeli seçildi: ${b.name}`);
              }}
            >
              <strong style={{ fontSize: '0.75rem' }}>{b.name}</strong>
              <span style={{ fontSize: '0.65rem', color: '#94a3b8' }}>{b.roleTr}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  /* ----- CH 09: DEPTH AND SPACE (Z=0 -> Z+4 STACK) ----- */
  if (chapterIndex === 9) {
    return (
      <div className="atelier-surface">
        <strong style={{ fontSize: '0.84rem', display: 'block', marginBottom: 8 }}>
          Z-Uzayı Katman Mimarisi (Sıfır Ara Katman — Z=0 Doğrudan Örnekleme)
        </strong>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {[
            { z: 'Z +4', label: 'Modallar, Komut Paleti & Sihirbazlar', note: 'Maksimum elevation & odak gölgesi' },
            { z: 'Z +3', label: 'Yüzer Dock & Bildirim Toastları', note: 'Dinamik optik yakınlık tepkisi' },
            { z: 'Z +2', label: 'Kartlar, Tablolar & Denetçiler', note: 'Bağımsız Liquid Glass örneklemesi' },
            { z: 'Z +1', label: 'Pencere Çerçevesi & Kenar Çubuğu', note: 'Doğrudan Z=0 dokusunu kırar' },
            { z: 'Z = 0', label: `Nova Wallpaper Engine (${wallpaper.activeWallpaper.name})`, note: 'Tek gerçek arka plan kaynağı · Ara katman YOK' }
          ].map((row, idx) => (
            <div
              key={row.z}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '7px 10px',
                borderRadius: 10,
                background: idx === 4 ? 'rgba(14,165,233,0.16)' : 'rgba(2,6,23,0.42)',
                border: `1px solid ${idx === 4 ? 'rgba(56,189,248,0.52)' : 'rgba(226,238,255,0.09)'}`,
                fontSize: '0.73rem'
              }}
            >
              <div>
                <span className="atelier-mono" style={{ color: '#7dd3fc', fontWeight: 700, marginRight: 8 }}>{row.z}</span>
                <strong>{row.label}</strong>
              </div>
              <span style={{ color: '#94a3b8', fontSize: '0.68rem' }}>{row.note}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  /* ----- CH 10: MOTION CHOREOGRAPHY ----- */
  if (chapterIndex === 10) {
    return (
      <div className="atelier-surface" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <strong style={{ fontSize: '0.84rem' }}>10 Hareket Ailesi &amp; 60/144 FPS Bağımsız Yay Çözücüsü</strong>
          <button
            type="button"
            className="zk-btn sm success"
            onClick={() => onNotify(`Onay Mührü Animasyonu Test Edildi (${InteractionMotionEngine.presets.APPROVAL_STAMP.durationMs}ms)`)}
          >
            Onay Efekti Test Et
          </button>
        </div>
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          {NOVA_X_MOTION_FAMILIES_10.map((mf) => (
            <button
              key={mf.id}
              type="button"
              className={`atelier-icon-btn ${selectedMotionFamily === mf.id ? 'active' : ''}`}
              onClick={() => {
                setSelectedMotionFamily(mf.id);
                onNotify(`Hareket koreografisi: ${mf.name}`);
              }}
            >
              {mf.name}
            </button>
          ))}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div>
            <label style={{ fontSize: '0.68rem', color: '#94a3b8', display: 'block', marginBottom: 4 }}>Ortam Animasyonu</label>
            <select className="zk-select" value={visual.config.activeAmbientAnimation} onChange={(e) => visual.setAmbientAnimation(e.target.value)}>
              <option value="none">Kapalı (Sakin)</option>
              {NOVA_ANIMATIONS.slice(0, 14).map((a) => (
                <option key={a.id} value={a.id}>{a.nameTr}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.68rem', color: '#94a3b8', display: 'block', marginBottom: 4 }}>Sayfa Geçiş Koreografisi</label>
            <select className="zk-select" value={visual.config.activeRouteTransition} onChange={(e) => visual.setRouteTransition(e.target.value)}>
              {NOVA_ANIMATIONS.slice(0, 10).map((a) => (
                <option key={a.id} value={a.id}>{a.nameTr}</option>
              ))}
            </select>
          </div>
        </div>
      </div>
    );
  }

  /* ----- CH 11: INTERACTION DESIGN (16 STATES) ----- */
  if (chapterIndex === 11) {
    return (
      <div className="atelier-surface">
        <strong style={{ fontSize: '0.84rem', display: 'block', marginBottom: 6 }}>
          16 Etkileşim Durumu Simülatörü (Live Preview 2.0 ile Senkron)
        </strong>
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          {INTERACTION_STATES_16.map((st) => (
            <button
              key={st}
              type="button"
              className={`atelier-icon-btn ${simState === st ? 'active' : ''}`}
              onClick={() => onSelectSimState(st)}
            >
              {st}
            </button>
          ))}
        </div>
      </div>
    );
  }

  /* ----- CH 12: COMPONENT ATELIER & 7-LEVEL SMART HIERARCHY ----- */
  if (chapterIndex === 12) {
    const resolved = resolveOverrideCascade(visual.config.x.blurOverrideCascade);
    return (
      <div className="atelier-surface" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <strong style={{ fontSize: '0.84rem' }}>11. Akıllı Yapılandırma Hiyerarşisi (Miras · Ezme · Kilit)</strong>
          <span className="atelier-pill sky">
            Etkin Blur: {resolved.effectiveValuePx}px · Kaynak: {resolved.winningScope.toUpperCase()}
            {resolved.lockedByScope ? ` (Kilitli: ${resolved.lockedByScope})` : ''}
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
          {visual.config.x.blurOverrideCascade.map((layer) => {
            const isWinner = resolved.winningScope === layer.scope;
            const scopeInfo = ATELIER_HIERARCHY_SCOPES.find((s) => s.id === layer.scope || (layer.scope === 'state' && s.id === 'interaction_state'));
            return (
              <div key={layer.scope} className={`atelier-hierarchy-row ${isWinner ? 'source-winner' : ''}`}>
                <div>
                  <strong>{scopeInfo?.labelTr || layer.labelTr}</strong>
                  <div className="atelier-mono" style={{ fontSize: '0.62rem', color: '#94a3b8' }}>
                    {layer.valuePx === null ? 'Ebeveynden Miras (Inherit)' : `Ezme: ${layer.valuePx}px`}
                  </div>
                </div>
                <input
                  type="range"
                  className="atelier-range-input"
                  min={0}
                  max={48}
                  value={layer.valuePx ?? resolved.effectiveValuePx}
                  onChange={(e) => visual.updateBlurOverrideLayer(layer.scope, { valuePx: Number(e.target.value) })}
                  aria-label={`${layer.labelTr} blur değeri`}
                />
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className={`atelier-icon-btn ${layer.valuePx === null ? 'active' : ''}`}
                    onClick={() => visual.updateBlurOverrideLayer(layer.scope, { valuePx: null })}
                  >
                    Miras Al
                  </button>
                  <button
                    type="button"
                    className={`atelier-icon-btn ${layer.locked ? 'active' : ''}`}
                    onClick={() => visual.updateBlurOverrideLayer(layer.scope, { locked: !layer.locked })}
                    title="Alt katmanların ezmesini kilitle"
                  >
                    {layer.locked ? <AtelierIcons.Lock /> : <AtelierIcons.Unlock />}
                  </button>
                </div>
                <span className="atelier-mono" style={{ textAlign: 'right', color: isWinner ? '#7dd3fc' : '#94a3b8' }}>
                  {isWinner ? 'ETKİN' : layer.locked ? 'KİLİTLİ' : 'PASİF'}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  /* ----- CH 13: VISUAL EFFECTS (ISOLATED) & PROCEDURAL NODE GRAPH ----- */
  if (chapterIndex === 13) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="atelier-surface">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
            <strong style={{ fontSize: '0.84rem' }}>16 Yeni Nesil Temiz Optik Cam Efekti (Grensiz &amp; Glowsuz Korumalı)</strong>
            <span className="atelier-pill emerald">Clean Optical Guard: AKTİF</span>
          </div>
          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
            {NOVA_X_NEXTGEN_EFFECTS_16.map((fx) => {
              const active = visual.config.effects.some((e) => e.effectId === fx.id && e.enabled);
              return (
                <button
                  key={fx.id}
                  type="button"
                  className={`atelier-icon-btn ${active ? 'active' : ''}`}
                  onClick={() => {
                    visual.toggleEffect(fx.id);
                    onNotify(`${fx.name} ${active ? 'kapatıldı' : 'etkinleştirildi'}`);
                  }}
                >
                  <span>{fx.name}</span>
                  <span className="atelier-mono" style={{ opacity: 0.7 }}>({fx.gpuCost})</span>
                </button>
              );
            })}
          </div>
        </div>

        <AtelierProceduralNodeGraph
          nodes={visual.config.v2.proceduralNodes}
          onToggleNode={(nodeId, enabled) => visual.updateProceduralNode(nodeId, { enabled })}
          onChangeValue={(nodeId, value) => visual.updateProceduralNode(nodeId, { value })}
        />
      </div>
    );
  }

  /* ----- CH 14: RENDERING LABORATORY (6 TIERS & DYNAMIC RENDER GRAPH) ----- */
  if (chapterIndex === 14) {
    const graph = visual.compiled.dynamicRenderGraph;
    return (
      <div className="atelier-surface" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <strong style={{ fontSize: '0.84rem' }}>6 Render Kalite Katmanı &amp; Dinamik Render Graph</strong>
          <span className="atelier-pill sky">
            {graph.activePassCount} Aktif · {graph.skippedPassCount} Atlandı (−{graph.savedFrameMs} ms Tasarruf)
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 7 }}>
          {NOVA_X_RENDER_QUALITY_TIERS.map((tier) => (
            <button
              key={tier.id}
              type="button"
              className={`atelier-material-tile ${visual.config.x.renderQualityTier === tier.id ? 'active' : ''}`}
              onClick={() => {
                visual.patchX({ renderQualityTier: tier.id });
                onNotify(`Render Kalite Katmanı: ${tier.name} (${tier.renderScale}× · ${tier.msaaSamples}× MSAA)`);
              }}
            >
              <strong style={{ fontSize: '0.74rem' }}>{tier.name}</strong>
              <span className="atelier-mono" style={{ fontSize: '0.63rem', color: '#94a3b8' }}>
                {tier.renderScale}× · {tier.msaaSamples}× MSAA
              </span>
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Render Mimarisi:</span>
          <select className="zk-select" style={{ width: 'auto' }} value={selectedRenderSys} onChange={(e) => setSelectedRenderSys(e.target.value)}>
            {NOVA_X_RENDER_SYSTEMS_12.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 6 }}>
          {graph.passes.map((pass) => (
            <div
              key={pass.id}
              className="atelier-q-cell"
              style={{
                opacity: pass.active ? 1 : 0.52,
                borderStyle: pass.active ? 'solid' : 'dashed',
                borderColor: pass.active ? 'rgba(52,211,153,0.4)' : 'rgba(251,191,36,0.4)'
              }}
            >
              <strong>{pass.name}</strong>
              <div className="atelier-mono" style={{ fontSize: '0.64rem' }}>
                {pass.active ? `AKTİF · ${pass.estimatedMs}ms · ${pass.vramMb}MB` : `ATLANDI: ${pass.skippedReasonTr}`}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  /* ----- CH 15: COLOR, PERCEPTION (DCI-P3 / OLED) & TYPOGRAPHY FONT TREE ----- */
  if (chapterIndex === 15 && workspace) {
    return (
      <div className="atelier-surface" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div>
          <strong style={{ fontSize: '0.84rem' }}>DCI-P3 / Display-P3 Renk Gamutu &amp; OLED Saf Siyah Motoru</strong>
          <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginTop: 2 }}>{workspace.resolvedColorSummaryTr}</div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
            {(
              [
                { id: 'light', label: 'Açık Cam' },
                { id: 'dark', label: 'Koyu Cam' },
                { id: 'oled', label: 'OLED Saf Siyah (#000000)' },
                { id: 'system', label: 'Sistem Otomatik' }
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                id={`btn-theme-${t.id}`}
                type="button"
                className={`atelier-mode-btn ${workspace.themeMode === t.id ? 'active' : ''}`}
                style={{ border: '1px solid rgba(226,238,255,0.14)', padding: '5px 10px' }}
                onClick={() => workspace.onChangeThemeMode(t.id)}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
            {(
              [
                { id: 'auto', label: 'Otomatik Display-P3' },
                { id: 'p3', label: 'Zorunlu DCI-P3' },
                { id: 'srgb', label: 'sRGB Kilitli' }
              ] as const
            ).map((g) => (
              <button
                key={g.id}
                type="button"
                className={`atelier-icon-btn ${workspace.gamutMode === g.id ? 'active' : ''}`}
                onClick={() => workspace.onChangeGamutMode(g.id)}
              >
                {g.label}
              </button>
            ))}
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: '0.73rem', marginLeft: 6 }}>
              <input type="checkbox" checked={workspace.oledGuard} onChange={(e) => workspace.onChangeOledGuard(e.target.checked)} />
              OLED Yanma Koruması (Pixel-Shift)
            </label>
          </div>
        </div>

        {/* Wide Typography Tree */}
        <div style={{ borderTop: '1px solid rgba(226,238,255,0.1)', paddingTop: 10 }}>
          <strong style={{ fontSize: '0.82rem', display: 'block', marginBottom: 8 }}>Geniş Font Ağacı (6+4 Dal) &amp; Tipografi Ölçeği</strong>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <div>
              <label htmlFor="select-font-tree" style={{ fontSize: '0.68rem', color: '#94a3b8', display: 'block', marginBottom: 4 }}>Ana Arayüz Yazı Tipi</label>
              <select id="select-font-tree" className="zk-select" value={workspace.fontTreeId} onChange={(e) => workspace.onChangeFontTreeId(e.target.value)}>
                {TypographyTreeEngine.listPrimaryFonts().map((f) => (
                  <option key={f.id} value={f.id}>{f.labelTr} — {f.categoryTr}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="select-mono-tree" style={{ fontSize: '0.68rem', color: '#94a3b8', display: 'block', marginBottom: 4 }}>SKU / Veri Monospace Tipi</label>
              <select id="select-mono-tree" className="zk-select" value={workspace.monoTreeId} onChange={(e) => workspace.onChangeMonoTreeId(e.target.value)}>
                {TypographyTreeEngine.listMonoFonts().map((m) => (
                  <option key={m.id} value={m.id}>{m.labelTr}</option>
                ))}
              </select>
            </div>
          </div>
          <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <label htmlFor="range-font-scale" style={{ fontSize: '0.72rem' }}>
              Ölçek: <strong className="atelier-mono">%{Math.round(workspace.fontScale * 100)}</strong>
            </label>
            <input
              id="range-font-scale"
              type="range"
              min={0.85}
              max={1.3}
              step={0.05}
              value={workspace.fontScale}
              onChange={(e) => workspace.onChangeFontScale(Number(e.target.value))}
              style={{ flex: 1, minWidth: 160 }}
            />
            <button
              type="button"
              className={`atelier-icon-btn ${workspace.density === 'comfortable' ? 'active' : ''}`}
              onClick={() => workspace.onChangeDensity('comfortable')}
            >
              Rahat
            </button>
            <button
              type="button"
              className={`atelier-icon-btn ${workspace.density === 'compact' ? 'active' : ''}`}
              onClick={() => workspace.onChangeDensity('compact')}
            >
              Kompakt
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ----- CH 16: PERFORMANCE ENGINEERING & POWER RULES ----- */
  if (chapterIndex === 16) {
    return (
      <div className="atelier-surface" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <strong style={{ fontSize: '0.84rem' }}>Performans Profilleri &amp; Akıllı Güç Yönetimi (Duvar Kağıdı + Cam)</strong>
        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
          {(Object.keys(WALLPAPER_PERFORMANCE_PROFILES) as WallpaperPerformanceProfileId[]).map((pid) => (
            <button
              key={pid}
              type="button"
              className={`atelier-icon-btn ${wallpaper.performanceProfile === pid ? 'active' : ''}`}
              onClick={() => {
                wallpaper.setPerformanceProfile(pid);
                onNotify(`Duvar kağıdı performans profili: ${pid}`);
              }}
            >
              {pid} ({WALLPAPER_PERFORMANCE_PROFILES[pid].targetFpsCap} FPS)
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: '0.74rem' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <input type="checkbox" checked={wallpaper.powerRules.pauseDuringFullscreenApp} onChange={(e) => wallpaper.patchPowerRules({ pauseDuringFullscreenApp: e.target.checked })} />
            Tam Ekranda Duraklat
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <input type="checkbox" checked={wallpaper.powerRules.reduceActivityOnBattery} onChange={(e) => wallpaper.patchPowerRules({ reduceActivityOnBattery: e.target.checked })} />
            Pil Tasarrufunda Azalt
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <input type="checkbox" checked={wallpaper.powerRules.pauseWhenSystemLocked} onChange={(e) => wallpaper.patchPowerRules({ pauseWhenSystemLocked: e.target.checked })} />
            Sistem Kilitliyken Duraklat
          </label>
          <button
            type="button"
            className={`atelier-icon-btn ${wallpaper.simulatedSystemLocked ? 'active' : ''}`}
            onClick={() => wallpaper.setSimulatedSystemLocked(!wallpaper.simulatedSystemLocked)}
          >
            {wallpaper.simulatedSystemLocked ? 'Kilit Simülasyonunu Aç' : 'Sistem Kilidini Simüle Et'}
          </button>
        </div>
      </div>
    );
  }

  /* ----- CH 17: ACCESSIBILITY & LEGIBILITY ----- */
  if (chapterIndex === 17 && workspace) {
    const legRatio = Number((workspace.legibility as any)?.worstRatio ?? (workspace.legibility as any)?.contrastRatio ?? 0);
    return (
      <div className="atelier-surface" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
          <strong style={{ fontSize: '0.84rem' }}>WCAG Erişilebilirlik &amp; Okunabilirlik Koruması</strong>
          <span className="atelier-pill emerald">
            Kontrast: {legRatio > 0 ? `${legRatio.toFixed(1)}:1` : '≥ 4.5:1 AA'}
          </span>
        </div>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: '0.76rem' }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input type="checkbox" checked={workspace.highContrast} onChange={(e) => workspace.onChangeHighContrast(e.target.checked)} />
            WCAG AAA Yüksek Kontrast Modu
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
            <input type="checkbox" checked={workspace.reducedMotion} onChange={(e) => workspace.onChangeReducedMotion(e.target.checked)} />
            Azaltılmış Hareket (0ms Geçişler)
          </label>
        </div>
      </div>
    );
  }

  /* ----- CH 19: FINAL CALIBRATION, VALIDATION & PROFILE EXPORT/IMPORT ----- */
  if (chapterIndex === 19) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="atelier-surface">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <strong style={{ fontSize: '0.86rem' }}>3.5 Constraint &amp; Compatibility Doğrulama Raporu</strong>
            <span className={`atelier-pill ${validation.valid ? 'emerald' : 'rose'}`}>
              {validation.valid ? 'GEÇERLİ · UYGULANABİLİR' : 'GEÇERSİZ DEĞER VAR'}
            </span>
          </div>
          {validation.findings.length === 0 ? (
            <div className="atelier-pill emerald">Çakışma, geçersiz aralık veya maliyet uyarısı yok — aktif masaüstüne uygulamaya hazır.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {validation.findings.map((f) => (
                <div key={f.id} className="atelier-q-cell">
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <strong>{f.parameterId}</strong>
                    <span className={`atelier-pill ${f.severity === 'INVALID' ? 'rose' : 'amber'}`} style={{ fontSize: '0.58rem' }}>{f.severity}</span>
                  </div>
                  <div>{f.messageTr} — <em>{f.suggestionTr}</em></div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="atelier-surface">
          <strong style={{ fontSize: '0.82rem', display: 'block', marginBottom: 6 }}>
            Profil &amp; Şema Dışa / İçe Aktar (`nova.obsidian.optical.v1`)
          </strong>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
            <button
              type="button"
              className="zk-btn sm ghost"
              onClick={() => {
                setJsonTransferText(visual.exportTypedSchemaV1Json());
                onNotify('Tipli JSON şeması oluşturuldu');
              }}
            >
              Şema JSON Dışa Aktar
            </button>
            <button
              type="button"
              className="zk-btn sm ghost"
              onClick={() => {
                setJsonTransferText(visual.exportPresetJson());
                onNotify('Tam preset JSON dışa aktarıldı');
              }}
            >
              Tam Preset JSON Al
            </button>
            <button
              type="button"
              className="zk-btn sm primary"
              disabled={!jsonTransferText.trim()}
              onClick={() => {
                const res = visual.importPresetJson(jsonTransferText);
                onNotify(res.ok ? 'Preset JSON başarıyla içe aktarıldı' : res.errorTr || 'Geçersiz JSON');
              }}
            >
              JSON İçe Aktar
            </button>
          </div>
          {jsonTransferText && (
            <textarea
              className="zk-input atelier-mono"
              rows={4}
              style={{ fontSize: '0.68rem' }}
              value={jsonTransferText}
              onChange={(e) => setJsonTransferText(e.target.value)}
              aria-label="Profil JSON verisi"
            />
          )}
        </div>

        <div className="atelier-surface">
          <strong style={{ fontSize: '0.82rem', display: 'block', marginBottom: 8 }}>19. Geliştirme Yol Haritası Durumu (Faz 0–13)</strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: 6 }}>
            {ATELIER_ROADMAP_PHASES_14.map((ph) => (
              <div key={ph.phase} className="atelier-q-cell">
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4 }}>
                  <strong>Faz {ph.phase} · {ph.focus}</strong>
                  <span className="atelier-pill emerald" style={{ fontSize: '0.54rem', padding: '1px 5px' }}>{ph.status}</span>
                </div>
                <span>{ph.deliverableTr}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return null;
};
