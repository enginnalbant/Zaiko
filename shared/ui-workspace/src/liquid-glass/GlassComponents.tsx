/**
 * ZAIKO LIQUID GLASS COMPONENT SUITE
 * Combines `third_party/glasscn` (Aurora, Activity Rings, Gauge, Switch, Dock, SegmentedControl, Theme Studio)
 * + `third_party/glasscn-components` (GlassIcon circular refracting chip, LiquidGlass variants)
 * + `third_party/liquidGL` (Live WebGPU/WebGL refracting floating dock & interactive shader sandbox).
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  ZAIKO_GLASS_MATERIALS,
  ZAIKO_GLASS_MOTIONS,
  ZAIKO_GLASS_PALETTES,
  ZAIKO_GLASS_SHAPES,
  type GlassDensityKey,
  type GlassMaterialKey,
  type GlassMotionKey,
  type GlassPaletteKey,
  type GlassShapeKey,
  type GlassTextureKey,
  type LegibilityReport,
  type LiquidGlassThemeConfig,
  type OpticalRefractionMode
} from './glasscn-theme-engine';
import { useFluidTilt } from './glasscn-optics-engine';
import { LiquidGLLens, useLiquidGL, type LiquidGLEnginePreference } from './liquidgl-shader-engine';

/* ============================================================================
   1. LIVING AURORA AMBIENT GROUND (Ported from glasscn/aurora.tsx)
   ============================================================================ */
export const GlassAurora: React.FC<{ animate?: boolean }> = ({ animate = true }) => {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !animate) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onScroll = () => {
      if (timer === undefined) el.setAttribute('data-scrolling', '');
      clearTimeout(timer);
      timer = setTimeout(() => {
        timer = undefined;
        el.removeAttribute('data-scrolling');
      }, 150);
    };
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener('scroll', onScroll, { capture: true });
      el.removeAttribute('data-scrolling');
    };
  }, [animate]);

  return (
    <div ref={ref} className="zk-aurora-layer zk-aurora-backdrop-target" aria-hidden="true" data-slot="aurora">
      <div className="zk-aurora-blob zk-aurora-blob-1" />
      <div className="zk-aurora-blob zk-aurora-blob-2" />
      <div className="zk-aurora-blob zk-aurora-blob-3" />
    </div>
  );
};

/* ============================================================================
   2. LIQUID GLASS SURFACE PRIMITIVE (5 Treatments)
   ============================================================================ */
export type GlassSurfaceVariant = 'regular' | 'strong' | 'subtle' | 'liquid' | 'liquid-clear' | 'prominent';

export const LiquidGlassSurface: React.FC<
  React.HTMLAttributes<HTMLDivElement> & {
    variant?: GlassSurfaceVariant;
    opticalMode?: OpticalRefractionMode;
    interactive?: boolean;
    tilt?: boolean;
  }
> = ({
  variant = 'liquid',
  opticalMode,
  interactive = false,
  tilt = false,
  className = '',
  children,
  onMouseMove,
  onMouseLeave,
  ...rest
}) => {
  const tiltHook = useFluidTilt(tilt, 4.2);
  const variantClass =
    variant === 'regular'
      ? 'glass'
      : variant === 'strong'
        ? 'glass-strong'
        : variant === 'subtle'
          ? 'glass-subtle'
          : variant === 'liquid-clear'
            ? 'glass-liquid-clear'
            : variant === 'prominent'
              ? 'glass-prominent'
              : 'glass-liquid';

  const isOptical = variant === 'liquid' || variant === 'liquid-clear' || variant === 'prominent';

  return (
    <div
      ref={tiltHook.ref}
      data-liquid-surface={isOptical ? '' : undefined}
      data-optical-mode={opticalMode}
      className={`${variantClass} glass-illuminate ${interactive ? 'glass-press-liquid' : ''} ${tilt ? 'zk-fluid-tilt' : ''} ${className}`}
      onMouseMove={(e) => {
        if (tilt) tiltHook.onMouseMove(e);
        onMouseMove?.(e);
      }}
      onMouseLeave={(e) => {
        if (tilt) tiltHook.onMouseLeave();
        onMouseLeave?.(e);
      }}
      {...rest}
    >
      {children}
    </div>
  );
};

/* ============================================================================
   3. GLASS BUTTON & CIRCULAR REFRACTING GLASS ICON CHIP
   ============================================================================ */
export const GlassButton: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'liquid' | 'prominent' | 'ghost' | 'success';
    size?: 'sm' | 'md';
  }
> = ({ variant = 'liquid', size = 'md', className = '', children, ...rest }) => {
  const cls =
    variant === 'prominent'
      ? 'zk-btn primary glass-prominent glass-press'
      : variant === 'success'
        ? 'zk-btn success glass-illuminate glass-press'
        : variant === 'ghost'
          ? 'zk-btn ghost glass-illuminate glass-press'
          : 'zk-btn glass-illuminate glass-press';
  return (
    <button
      type="button"
      data-liquid-surface={variant === 'prominent' ? '' : undefined}
      className={`${cls} ${size === 'sm' ? 'sm' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};

export const GlassIconButton: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    active?: boolean;
  }
> = ({ active = false, className = '', style, children, ...rest }) => (
  <button
    type="button"
    data-liquid-surface=""
    className={`zk-glass-icon-chip glass-illuminate ${active ? 'glass-prominent' : ''} ${className}`}
    style={style}
    {...rest}
  >
    {children}
  </button>
);

/* ============================================================================
   4. LIQUID GLASS SWITCH & SEGMENTED CONTROL
   ============================================================================ */
export const GlassSwitch: React.FC<{
  checked: boolean;
  onCheckedChange: (next: boolean) => void;
  label?: string;
  id?: string;
}> = ({ checked, onCheckedChange, label, id }) => (
  <label
    htmlFor={id}
    style={{ display: 'inline-flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: '0.84rem' }}
  >
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      data-slot="switch"
      data-state={checked ? 'checked' : 'unchecked'}
      className="zk-glass-switch"
      onClick={() => onCheckedChange(!checked)}
    >
      <span className="zk-glass-switch-thumb glass-knob-lens" data-slot="switch-thumb" />
    </button>
    {label && <span>{label}</span>}
  </label>
);

export function GlassSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel
}: {
  options: Array<{ id: T; label: string }>;
  value: T;
  onChange: (val: T) => void;
  ariaLabel?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      data-slot="segmented-control"
      className="glass-subtle"
      style={{
        display: 'inline-flex',
        padding: 4,
        borderRadius: 9999,
        gap: 4,
        flexWrap: 'wrap'
      }}
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            role="tab"
            type="button"
            aria-selected={active}
            className={`zk-chip ${active ? 'active' : ''}`}
            style={{ border: 'none', minHeight: 30, padding: '4px 12px' }}
            onClick={() => onChange(opt.id)}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

/* ============================================================================
   5. GLASSCN ACTIVITY RINGS & LUMINOUS GAUGE (Ported from glasscn)
   ============================================================================ */
export interface ActivityRingDatum {
  label: string;
  valuePct: number;
  color: string;
}

export const GlassActivityRings: React.FC<{
  rings: ActivityRingDatum[];
  size?: number;
  centerLabel?: string;
  centerSub?: string;
}> = ({ rings, size = 148, centerLabel, centerSub }) => {
  const cx = size / 2;
  const cy = size / 2;
  const strokeWidth = 10;
  const gap = 5;

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
      <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-label="Aktivite Halkaları">
          {rings.map((ring, idx) => {
            const r = cx - strokeWidth / 2 - idx * (strokeWidth + gap) - 4;
            const circ = 2 * Math.PI * r;
            const clamped = Math.max(2, Math.min(100, ring.valuePct));
            const dashOffset = circ * (1 - clamped / 100);
            return (
              <g key={ring.label}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="none"
                  stroke={ring.color}
                  strokeOpacity={0.18}
                  strokeWidth={strokeWidth}
                />
                <circle
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill="none"
                  stroke={ring.color}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={circ}
                  strokeDashoffset={dashOffset}
                  transform={`rotate(-90 ${cx} ${cy})`}
                  style={{
                    filter: `drop-shadow(0 0 6px ${ring.color})`,
                    transition: 'stroke-dashoffset 680ms cubic-bezier(0.22, 1.15, 0.36, 1)'
                  }}
                />
              </g>
            );
          })}
        </svg>
        {centerLabel && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              pointerEvents: 'none'
            }}
          >
            <strong className="zk-num" style={{ fontSize: '1.15rem', lineHeight: 1.1 }}>
              {centerLabel}
            </strong>
            {centerSub && (
              <span style={{ fontSize: '0.67rem', color: 'var(--glass-label-secondary)' }}>{centerSub}</span>
            )}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
        {rings.map((ring) => (
          <div key={ring.label} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.78rem' }}>
            <span
              style={{
                width: 9,
                height: 9,
                borderRadius: 999,
                background: ring.color,
                boxShadow: `0 0 8px ${ring.color}`
              }}
            />
            <span style={{ color: 'var(--glass-label-secondary)' }}>{ring.label}</span>
            <strong className="zk-num" style={{ marginLeft: 'auto' }}>
              %{Math.round(ring.valuePct)}
            </strong>
          </div>
        ))}
      </div>
    </div>
  );
};

/* ============================================================================
   6. FLOATING LIQUID GLASS DOCK (Powered by liquidGL v3 + Glasscn)
   ============================================================================ */
export interface DockItemSpec {
  id: string;
  labelTr: string;
  icon: React.FC<{ size?: number }>;
  badge?: number;
}

export const GlassFloatingDock: React.FC<{
  items: DockItemSpec[];
  activeId: string;
  onSelect: (id: string) => void;
  onQuickCommand?: () => void;
  onToggleScheme?: () => void;
  scheme: 'light' | 'dark';
}> = ({ items, activeId, onSelect, onQuickCommand, onToggleScheme, scheme }) => {
  return (
    <div className="zk-floating-dock-wrap" role="navigation" aria-label="Liquid Glass Hızlı Dock">
      <div className="zk-dock glass-liquid" data-liquid-surface="">
        <LiquidGLLens
          className="zk-dock-lgl-backdrop"
          refraction={0.022}
          aberration={0.014}
          frost={2.8}
          interaction="none"
          tilt={false}
          mirrorContent={false}
          zIndex={46}
          aria-hidden="true"
        />
        <div className="zk-dock-items">
          {items.map((item) => {
            const Icon = item.icon;
            const active = item.id === activeId;
            return (
              <button
                key={item.id}
                type="button"
                className={`zk-dock-item glass-illuminate ${active ? 'active' : ''}`}
                onClick={() => onSelect(item.id)}
                title={item.labelTr}
              >
                <Icon size={17} />
                <span>{item.labelTr}</span>
                {item.badge && item.badge > 0 ? (
                  <span
                    style={{
                      padding: '0 6px',
                      borderRadius: 999,
                      fontSize: '0.67rem',
                      fontWeight: 700,
                      background: active ? 'rgba(255,255,255,0.28)' : 'var(--primary)',
                      color: '#fff'
                    }}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}

          {(onQuickCommand || onToggleScheme) && <div className="zk-dock-divider" />}

          {onToggleScheme && (
            <button
              type="button"
              className="zk-dock-item glass-illuminate"
              onClick={onToggleScheme}
              title={scheme === 'dark' ? 'Açık Cam Temasına Geç' : 'Koyu Cam Temasına Geç'}
              aria-label="Tema Değiştir"
            >
              <span>{scheme === 'dark' ? 'Gündüz' : 'Gece'}</span>
            </button>
          )}

          {onQuickCommand && (
            <button
              type="button"
              className="zk-dock-item glass-illuminate"
              onClick={onQuickCommand}
              title="Hızlı Komut Paleti (Ctrl+K)"
            >
              <span className="zk-mono">⌘K</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   7. INTERACTIVE GLASSCN + liquidGL LIVE STUDIO PANEL
   ============================================================================ */
export const LiquidGlassStudioPanel: React.FC<{
  config: LiquidGlassThemeConfig;
  onChange: React.Dispatch<React.SetStateAction<LiquidGlassThemeConfig>>;
  legibility: LegibilityReport;
  onNotify: (msg: string) => void;
}> = ({ config, onChange, legibility, onNotify }) => {
  const { settings: lgl, setSettings: setLgl, hardware, activeLensCount } = useLiquidGL();
  const [sandboxBackend, setSandboxBackend] = useState<string>(hardware.recommendedBackend);

  const patch = (partial: Partial<LiquidGlassThemeConfig>) =>
    onChange((prev) => ({ ...prev, ...partial }));

  const legibilityBadge = (ratio: number) =>
    ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'AA Büyük' : 'Düşük';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Live Interactive liquidGL WebGPU/WebGL Optical Refraction Sandbox */}
      <LiquidGlassSurface variant="regular" className="zk-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
          <div>
            <h2 style={{ fontSize: '1.08rem' }}>liquidGL v3.0.0 WebGPU / WebGL Gerçek Zamanlı Kırılım Motoru</h2>
            <div style={{ fontSize: '0.8rem', color: 'var(--glass-label-secondary)', marginTop: 2 }}>
              Aşağıdaki sıvı cam merceği sürükleyin veya imleci üzerinde gezdirerek akışkan yer değiştirme, kromatik sapma ve eğimli kenar kırılımını canlı test edin.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className="zk-badge info">Motor: {sandboxBackend}</span>
            <span className="zk-badge success">Aktif Mercek: {activeLensCount}</span>
            <span className="zk-badge neutral">
              WebGPU: {hardware.webgpuSupported ? 'Var' : 'Yok'} • WebGL2: {hardware.webgl2Supported ? 'Var' : 'Yok'} • SVG Optik: {hardware.svgRefractionSupported ? 'Var' : 'Fallback'}
            </span>
          </div>
        </div>

        <div className="zk-studio-sandbox" id="zaiko-lgl-sandbox-stage">
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 14,
              padding: 20,
              opacity: 0.9,
              pointerEvents: 'none'
            }}
          >
            <div style={{ borderRadius: 16, padding: 16, background: 'rgba(255,255,255,0.14)', border: '1px solid rgba(255,255,255,0.22)' }}>
              <div className="zk-mono" style={{ fontSize: '0.72rem', opacity: 0.85 }}>SKU-86900010</div>
              <div style={{ fontWeight: 800, fontSize: '1.4rem', marginTop: 4 }}>在庫 ZAIKO</div>
              <div style={{ fontSize: '0.78rem', opacity: 0.9 }}>Gerçek Zamanlı Işık Kırılımı</div>
            </div>
            <div style={{ borderRadius: 16, padding: 16, background: 'rgba(0,0,0,0.26)', border: '1px solid rgba(255,255,255,0.18)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <GlassActivityRings
                size={96}
                rings={[
                  { label: 'Stok', valuePct: 86, color: 'var(--primary)' },
                  { label: 'FPS', valuePct: 98, color: 'var(--zk-success)' }
                ]}
                centerLabel="120Hz"
              />
            </div>
            <div style={{ borderRadius: 16, padding: 16, background: 'linear-gradient(135deg, rgba(255,255,255,0.2), rgba(255,255,255,0.04))', border: '1px solid rgba(255,255,255,0.24)' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 700 }}>OKLCH OPTİK P3</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800, marginTop: 6 }}>Snell n = 1.5</div>
              <div style={{ fontSize: '0.74rem', opacity: 0.85 }}>Kromatik Dispersiyon Aktif</div>
            </div>
          </div>

          <LiquidGLLens
            snapshotSelector="#zaiko-lgl-sandbox-stage"
            draggable
            zIndex={12}
            onShaderReady={(b) => setSandboxBackend(b)}
            style={{
              width: 'min(100%, 340px)',
              padding: '18px 22px',
              borderRadius: 26,
              textAlign: 'center',
              zIndex: 12
            }}
          >
            <div style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', opacity: 0.82 }}>
              SÜRÜKLENEBİLİR LIQUIDGL MERCEĞİ
            </div>
            <div style={{ fontSize: '1.18rem', fontWeight: 800, marginTop: 4 }}>
              Zaiko Sıvı Cam Merceği
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--glass-label-secondary)', marginTop: 4 }}>
              Kırılım: {(lgl.refraction * 100).toFixed(1)}% • Kromatik: {(lgl.aberration * 100).toFixed(1)}% • Büyütme: {lgl.magnify.toFixed(2)}×
            </div>
          </LiquidGLLens>
        </div>

        <div className="zk-two-col" style={{ marginTop: 14 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
              <GlassSwitch
                id="sw-lgl-enabled"
                checked={lgl.enabled}
                onCheckedChange={(v) => setLgl((p) => ({ ...p, enabled: v }))}
                label="liquidGL WebGPU/WebGL Shader Etkin"
              />
              <GlassSwitch
                id="sw-lgl-fluid"
                checked={lgl.interaction === 'fluid'}
                onCheckedChange={(v) => setLgl((p) => ({ ...p, interaction: v ? 'fluid' : 'none' }))}
                label="Akışkan İmleç Fiziği (Fluid)"
              />
              <GlassSwitch
                id="sw-lgl-tilt"
                checked={lgl.tilt}
                onCheckedChange={(v) => setLgl((p) => ({ ...p, tilt: v }))}
                label="3B Eğim (Tilt)"
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700 }}>Shader Arka Ucu:</span>
              <GlassSegmentedControl<LiquidGLEnginePreference>
                ariaLabel="liquidGL Shader Motoru"
                value={lgl.engine}
                onChange={(engine) => setLgl((p) => ({ ...p, engine }))}
                options={[
                  { id: 'auto', label: 'Otomatik' },
                  { id: 'webgpu', label: 'WebGPU' },
                  { id: 'webgl2', label: 'WebGL2' },
                  { id: 'webgl', label: 'WebGL1' }
                ]}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: 10 }}>
            <label style={{ fontSize: '0.76rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Kırılım Gücü: {(lgl.refraction * 100).toFixed(1)}%</span>
              <input type="range" min="0" max="0.08" step="0.002" value={lgl.refraction} onChange={(e) => setLgl((p) => ({ ...p, refraction: Number(e.target.value) }))} />
            </label>
            <label style={{ fontSize: '0.76rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Kromatik Sapma: {(lgl.aberration * 100).toFixed(1)}%</span>
              <input type="range" min="0" max="0.08" step="0.002" value={lgl.aberration} onChange={(e) => setLgl((p) => ({ ...p, aberration: Number(e.target.value) }))} />
            </label>
            <label style={{ fontSize: '0.76rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Kenar Eğimi (Bevel): {(lgl.bevelDepth * 100).toFixed(0)}%</span>
              <input type="range" min="0.02" max="0.28" step="0.01" value={lgl.bevelDepth} onChange={(e) => setLgl((p) => ({ ...p, bevelDepth: Number(e.target.value) }))} />
            </label>
            <label style={{ fontSize: '0.76rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Mercek Büyütme: {lgl.magnify.toFixed(2)}×</span>
              <input type="range" min="0.92" max="1.24" step="0.01" value={lgl.magnify} onChange={(e) => setLgl((p) => ({ ...p, magnify: Number(e.target.value) }))} />
            </label>
          </div>
        </div>
      </LiquidGlassSurface>

      {/* Glasscn 109-Primitive Palette, Material, Shape, Motion & Clarity Studio */}
      <div className="zk-two-col">
        <LiquidGlassSurface variant="regular" className="zk-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
            <h2 style={{ fontSize: '1rem' }}>Glasscn Renk Paletleri (14 Küratörlü OKLCH Palet)</h2>
            <GlassSegmentedControl<'light' | 'dark'>
              ariaLabel="Renk Şeması"
              value={config.scheme}
              onChange={(scheme) => patch({ scheme })}
              options={[
                { id: 'dark', label: 'Koyu Cam' },
                { id: 'light', label: 'Açık Cam' }
              ]}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(136px, 1fr))', gap: 8 }}>
            {ZAIKO_GLASS_PALETTES.map((pal) => {
              const active = config.palette === pal.id && config.customHue == null;
              return (
                <button
                  key={pal.id}
                  id={`btn-glass-palette-${pal.id}`}
                  type="button"
                  className={`zk-palette-swatch ${active ? 'active' : ''}`}
                  onClick={() => {
                    patch({ palette: pal.id as GlassPaletteKey, customHue: null });
                    onNotify(`Glasscn paleti uygulandı: ${pal.titleTr}`);
                  }}
                >
                  <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                    <span style={{ width: 16, height: 16, borderRadius: 999, background: pal.swatchPrimary, border: '1px solid rgba(255,255,255,0.4)' }} />
                    {pal.swatchAurora.map((a, idx) => (
                      <span key={idx} style={{ width: 10, height: 10, borderRadius: 999, background: a }} />
                    ))}
                  </div>
                  <strong style={{ fontSize: '0.78rem' }}>{pal.titleTr}</strong>
                </button>
              );
            })}
          </div>

          <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <label style={{ fontSize: '0.78rem', flex: '1 1 200px', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Özel OKLCH Ton Üretici (Hue Harmony): {config.customHue != null ? `${config.customHue}°` : 'Kapalı'}</span>
              <input
                type="range"
                min="0"
                max="359"
                step="3"
                value={config.customHue ?? 18}
                onChange={(e) => patch({ customHue: Number(e.target.value) })}
              />
            </label>
            <GlassSwitch
              id="sw-oled-true-black"
              checked={config.oledTrueBlack}
              onCheckedChange={(oledTrueBlack) => patch({ oledTrueBlack, scheme: oledTrueBlack ? 'dark' : config.scheme })}
              label="OLED Saf Siyah (#000)"
            />
          </div>
        </LiquidGlassSurface>

        <LiquidGlassSurface variant="regular" className="zk-card">
          <h2 style={{ fontSize: '1rem', marginBottom: 10 }}>7 Cam Malzemesi, Optik Geometri & iOS 26 Berraklık</h2>

          <div style={{ fontSize: '0.76rem', fontWeight: 700, marginBottom: 6 }}>Fiziksel Cam Malzemesi</div>
          <div className="zk-chip-row" style={{ marginBottom: 12 }}>
            {ZAIKO_GLASS_MATERIALS.map((mat) => (
              <button
                key={mat.id}
                id={`btn-glass-mat-${mat.id}`}
                type="button"
                className={`zk-chip ${config.material === mat.id ? 'active' : ''}`}
                title={mat.descriptionTr}
                onClick={() => patch({ material: mat.id as GlassMaterialKey })}
              >
                {mat.titleTr}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
            <div>
              <div style={{ fontSize: '0.74rem', fontWeight: 700, marginBottom: 4 }}>Köşe Formu</div>
              <GlassSegmentedControl<GlassShapeKey>
                ariaLabel="Cam Köşe Formu"
                value={config.shape}
                onChange={(shape) => patch({ shape })}
                options={ZAIKO_GLASS_SHAPES.map((s) => ({ id: s.id, label: s.titleTr }))}
              />
            </div>
            <div>
              <div style={{ fontSize: '0.74rem', fontWeight: 700, marginBottom: 4 }}>Hareket Fiziği</div>
              <GlassSegmentedControl<GlassMotionKey>
                ariaLabel="Cam Hareket Fiziği"
                value={config.motion}
                onChange={(motion) => patch({ motion })}
                options={ZAIKO_GLASS_MOTIONS.map((m) => ({ id: m.id, label: m.titleTr }))}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
            <label style={{ fontSize: '0.76rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Berraklık (Clarity): {Math.round(config.clarity * 100)}%</span>
              <input type="range" min="0" max="1" step="0.02" value={config.clarity} onChange={(e) => patch({ clarity: Number(e.target.value) })} />
            </label>
            <label style={{ fontSize: '0.76rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Bulanıklık (Blur): {config.blurPx}px</span>
              <input type="range" min="0" max="60" step="2" value={config.blurPx} onChange={(e) => patch({ blurPx: Number(e.target.value) })} />
            </label>
            <label style={{ fontSize: '0.76rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>SVG Mercek Kırılımı: {config.refractionPx}px</span>
              <input type="range" min="0" max="24" step="1" value={config.refractionPx} onChange={(e) => patch({ refractionPx: Number(e.target.value) })} />
            </label>
            <label style={{ fontSize: '0.76rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Kenar Parlaması (Specular): %{config.specularPct}</span>
              <input type="range" min="0" max="100" step="2" value={config.specularPct} onChange={(e) => patch({ specularPct: Number(e.target.value) })} />
            </label>
            <label style={{ fontSize: '0.76rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Aurora Yoğunluğu: %{config.auroraOpacityPct}</span>
              <input type="range" min="0" max="100" step="2" value={config.auroraOpacityPct} onChange={(e) => patch({ auroraOpacityPct: Number(e.target.value) })} />
            </label>
            <label style={{ fontSize: '0.76rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Optik Lens Algoritması</span>
              <select
                className="zk-select"
                style={{ minHeight: 32, padding: '4px 8px', fontSize: '0.78rem' }}
                value={config.opticalMode}
                onChange={(e) => patch({ opticalMode: e.target.value as OpticalRefractionMode })}
              >
                <option value="snell">Glasscn Snell Yasası (n=1.5)</option>
                <option value="squircle">Glasscn-Components Squircle</option>
              </select>
            </label>
          </div>

          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 12, alignItems: 'center' }}>
            <label style={{ fontSize: '0.76rem', display: 'flex', alignItems: 'center', gap: 6 }}>
              Doku (Grain):
              <select
                className="zk-select"
                style={{ width: 'auto', minHeight: 30, padding: '2px 8px', fontSize: '0.76rem' }}
                value={config.texture}
                onChange={(e) => patch({ texture: e.target.value as GlassTextureKey })}
              >
                <option value="none">Yok</option>
                <option value="fine">İnce Kristal</option>
                <option value="coarse">Orta Kumlu</option>
                <option value="heavy">Yoğun Buzlu</option>
              </select>
            </label>
            <label style={{ fontSize: '0.76rem', display: 'flex', alignItems: 'center', gap: 6 }}>
              Yoğunluk:
              <select
                className="zk-select"
                style={{ width: 'auto', minHeight: 30, padding: '2px 8px', fontSize: '0.76rem' }}
                value={config.density}
                onChange={(e) => patch({ density: e.target.value as GlassDensityKey })}
              >
                <option value="compact">Kompakt (0.85×)</option>
                <option value="default">Standart (1.0×)</option>
                <option value="comfortable">Ferah (1.15×)</option>
              </select>
            </label>
            <GlassSwitch
              id="sw-reduce-transp"
              checked={config.reduceTransparency}
              onCheckedChange={(reduceTransparency) => patch({ reduceTransparency })}
              label="Saydamlığı Azalt"
            />
          </div>
        </LiquidGlassSurface>
      </div>

      {/* Live WCAG OKLCH Legibility Contrast Matrix from Glasscn */}
      <LiquidGlassSurface variant="subtle" className="zk-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <strong style={{ fontSize: '0.88rem' }}>Canlı WCAG OKLCH Okunabilirlik & Kontrast Denetçisi (Glasscn Legibility Engine)</strong>
            <div style={{ fontSize: '0.75rem', color: 'var(--glass-label-secondary)' }}>
              Her cam katmanının Aurora zeminindeki en düşük kontrast oranı gerçek zamanlı olarak hesaplanır.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {(['liquid', 'default', 'strong', 'subtle'] as const).map((tier) => {
              const val = legibility.text[tier];
              return (
                <span key={tier} className={`zk-badge ${val >= 4.5 ? 'healthy' : 'warning'}`}>
                  {tier.toUpperCase()}: {val.toFixed(1)}:1 ({legibilityBadge(val)})
                </span>
              );
            })}
            <span className={`zk-badge ${legibility.prominentLabel >= 4.5 ? 'healthy' : 'warning'}`}>
              Vurgu Buton: {legibility.prominentLabel.toFixed(1)}:1
            </span>
          </div>
        </div>
      </LiquidGlassSurface>
    </div>
  );
};
