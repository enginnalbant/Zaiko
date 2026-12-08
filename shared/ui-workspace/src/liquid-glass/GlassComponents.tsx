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
   7. GLASSCN PREMIUM COMPONENT PRIMITIVES (Pure Transparent Liquid Glass)
   Cluster, Toolbar, Morph, Kbd, ProgressRing, CategoryBar, StatTile
   ============================================================================ */
export const GlassCluster: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className = '', children, ...rest }) => (
  <div className={`zk-glass-cluster glass-illuminate ${className}`} data-liquid-surface="" {...rest}>
    {children}
  </div>
);

export const GlassToolbar: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({ className = '', children, ...rest }) => (
  <div className={`zk-glass-toolbar glass-illuminate ${className}`} data-liquid-surface="" {...rest}>
    {children}
  </div>
);

export const GlassKbd: React.FC<React.HTMLAttributes<HTMLElement>> = ({ className = '', children, ...rest }) => (
  <kbd className={`zk-glass-kbd ${className}`} {...rest}>
    {children}
  </kbd>
);

export const GlassMorph: React.FC<{
  expanded: boolean;
  collapsedLabel: React.ReactNode;
  children: React.ReactNode;
  onToggle: () => void;
}> = ({ expanded, collapsedLabel, children, onToggle }) => (
  <LiquidGlassSurface
    variant="liquid"
    interactive
    style={{
      borderRadius: expanded ? 20 : 9999,
      padding: expanded ? 14 : '6px 14px',
      transition: 'all 260ms var(--glass-ease)'
    }}
  >
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
      <div style={{ fontSize: '0.78rem', fontWeight: 700 }}>{collapsedLabel}</div>
      <button type="button" className="zk-btn ghost sm" onClick={onToggle}>
        {expanded ? 'Daralt' : 'Genişlet'}
      </button>
    </div>
    {expanded && <div style={{ marginTop: 10 }}>{children}</div>}
  </LiquidGlassSurface>
);

export const GlassProgressRing: React.FC<{
  valuePct: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
}> = ({ valuePct, size = 54, strokeWidth = 5, label }) => {
  const r = (size - strokeWidth) / 2;
  const circ = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, valuePct));
  const offset = circ * (1 - clamped / 100);
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-label={label || `${clamped}%`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth={strokeWidth} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--primary, #38bdf8)"
          strokeWidth={strokeWidth}
          strokeDasharray={circ}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
        <text x="50%" y="54%" textAnchor="middle" fill="var(--glass-label, #f8fafc)" fontSize="11" fontWeight="800" className="zk-mono">
          {Math.round(clamped)}%
        </text>
      </svg>
      {label && <span style={{ fontSize: '0.75rem', fontWeight: 600 }}>{label}</span>}
    </div>
  );
};

export const GlassCategoryBar: React.FC<{
  segments: Array<{ label: string; valuePct: number; color: string }>;
}> = ({ segments }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
    <div className="zk-glass-category-bar">
      {segments.map((s) => (
        <div key={s.label} style={{ width: `${s.valuePct}%`, background: s.color }} title={`${s.label}: %${s.valuePct}`} />
      ))}
    </div>
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: '0.68rem', color: 'var(--glass-label-secondary)' }}>
      {segments.map((s) => (
        <span key={s.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <span style={{ width: 7, height: 7, borderRadius: 99, background: s.color }} />
          {s.label} %{s.valuePct}
        </span>
      ))}
    </div>
  </div>
);

export const GlassStatTile: React.FC<{
  label: string;
  value: string;
  sub?: string;
}> = ({ label, value, sub }) => (
  <LiquidGlassSurface variant="liquid" className="zk-kpi-card" style={{ padding: '12px 14px' }}>
    <div className="zk-kpi-label">{label}</div>
    <div className="zk-kpi-value" style={{ fontSize: '1.25rem' }}>{value}</div>
    {sub && <div className="zk-kpi-sub">{sub}</div>}
  </LiquidGlassSurface>
);

/* ============================================================================
   8. INTERACTIVE GLASSCN + liquidGL COMPLETE ENGINE & COMPONENT STUDIO PANEL
   ============================================================================ */
export const LiquidGlassStudioPanel: React.FC<{
  config: LiquidGlassThemeConfig;
  onChange: React.Dispatch<React.SetStateAction<LiquidGlassThemeConfig>>;
  legibility: LegibilityReport;
  onNotify: (msg: string) => void;
}> = ({ config, onChange, legibility, onNotify }) => {
  const { settings: lgl, setSettings: setLgl, hardware, activeLensCount } = useLiquidGL();
  const [sandboxBackend, setSandboxBackend] = useState<string>(hardware.recommendedBackend);
  const [morphOpen, setMorphOpen] = useState(false);

  const patch = (partial: Partial<LiquidGlassThemeConfig>) =>
    onChange((prev) => ({ ...prev, ...partial, texture: 'none' }));

  const legibilityBadge = (ratio: number) =>
    ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : ratio >= 3 ? 'AA Büyük' : 'Düşük';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Live Interactive liquidGL v3.0.0 WebGPU/WebGL Direct Z=0 Refraction Sandbox */}
      <LiquidGlassSurface variant="liquid" className="zk-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
          <div>
            <h2 style={{ fontSize: '1.06rem' }}>liquidGL v3.0.0 WebGPU / WebGL2 Doğrudan Z=0 Kırılım Motoru</h2>
            <div style={{ fontSize: '0.78rem', color: 'var(--glass-label-secondary)', marginTop: 2 }}>
              Saf şeffaf mercek doğrudan arka plandaki Z=0 duvar kağıdını kırar — sürükleyerek akışkan yer değiştirme, kromatik sapma ve eğimli kenar kırılımını test edin.
            </div>
          </div>
          <GlassCluster>
            <span className="zk-badge info">Motor: {sandboxBackend}</span>
            <span className="zk-badge success">Mercek: {activeLensCount}</span>
            <span className="zk-badge neutral">
              WebGPU: {hardware.webgpuSupported ? 'Var' : 'Yok'} · WebGL2: {hardware.webgl2Supported ? 'Var' : 'Yok'} · SVG: {hardware.svgRefractionSupported ? 'Var' : 'Fallback'}
            </span>
          </GlassCluster>
        </div>

        <div className="zk-studio-sandbox" id="zaiko-lgl-sandbox-stage">
          <LiquidGLLens
            snapshotSelector="#nova-wallpaper-z0"
            draggable
            zIndex={12}
            onShaderReady={(b) => setSandboxBackend(b)}
            style={{
              width: 'min(100%, 380px)',
              padding: '20px 24px',
              borderRadius: 28,
              textAlign: 'center',
              zIndex: 12
            }}
          >
            <div style={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', opacity: 0.85 }}>
              SAF LIQUIDGL MERCEĞİ · SÜRÜKLENEBİLİR · Z=0 DOĞRUDAN
            </div>
            <div style={{ fontSize: '1.2rem', fontWeight: 800, marginTop: 4 }}>
              Zaiko Pure Liquid Glass Lens
            </div>
            <div className="zk-mono" style={{ fontSize: '0.74rem', color: 'var(--glass-label-secondary)', marginTop: 5 }}>
              Kırılım {(lgl.refraction * 100).toFixed(1)}% · Kromatik {(lgl.aberration * 100).toFixed(1)}% · Büyütme {lgl.magnify.toFixed(2)}× · Frost {lgl.frost.toFixed(1)}px
            </div>
          </LiquidGLLens>
        </div>

        {/* ALL liquidGL v3.0.0 Engine Toggles & Parameters */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 14 }}>
          <GlassToolbar>
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', alignItems: 'center' }}>
              <GlassSwitch id="sw-lgl-enabled" checked={lgl.enabled} onCheckedChange={(v) => setLgl((p) => ({ ...p, enabled: v }))} label="liquidGL Shader" />
              <GlassSwitch id="sw-lgl-fluid" checked={lgl.interaction === 'fluid'} onCheckedChange={(v) => setLgl((p) => ({ ...p, interaction: v ? 'fluid' : 'none' }))} label="Akışkan İmleç (Fluid)" />
              <GlassSwitch id="sw-lgl-tilt" checked={lgl.tilt} onCheckedChange={(v) => setLgl((p) => ({ ...p, tilt: v }))} label="3B Eğim (Tilt)" />
              <GlassSwitch id="sw-lgl-spec" checked={lgl.specular} onCheckedChange={(v) => setLgl((p) => ({ ...p, specular: v }))} label="Specular Kenar" />
              <GlassSwitch id="sw-lgl-shadow" checked={lgl.shadow} onCheckedChange={(v) => setLgl((p) => ({ ...p, shadow: v }))} label="Optik Gölge" />
            </div>

            <GlassSegmentedControl<LiquidGLEnginePreference>
              ariaLabel="liquidGL Shader Arka Ucu"
              value={lgl.engine}
              onChange={(engine) => setLgl((p) => ({ ...p, engine }))}
              options={[
                { id: 'auto', label: 'Otomatik' },
                { id: 'webgpu', label: 'WebGPU' },
                { id: 'webgl2', label: 'WebGL2' },
                { id: 'webgl', label: 'WebGL1' }
              ]}
            />
          </GlassToolbar>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: 10 }}>
            <label style={{ fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Kırılım Gücü: {(lgl.refraction * 100).toFixed(1)}%</span>
              <input type="range" min="0" max="0.10" step="0.002" value={lgl.refraction} onChange={(e) => setLgl((p) => ({ ...p, refraction: Number(e.target.value) }))} />
            </label>
            <label style={{ fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Kromatik Sapma: {(lgl.aberration * 100).toFixed(1)}%</span>
              <input type="range" min="0" max="0.10" step="0.002" value={lgl.aberration} onChange={(e) => setLgl((p) => ({ ...p, aberration: Number(e.target.value) }))} />
            </label>
            <label style={{ fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Pah Derinliği (Bevel Depth): {(lgl.bevelDepth * 100).toFixed(0)}%</span>
              <input type="range" min="0.02" max="0.32" step="0.01" value={lgl.bevelDepth} onChange={(e) => setLgl((p) => ({ ...p, bevelDepth: Number(e.target.value) }))} />
            </label>
            <label style={{ fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Pah Genişliği (Bevel Width): {(lgl.bevelWidth * 100).toFixed(0)}%</span>
              <input type="range" min="0.04" max="0.42" step="0.01" value={lgl.bevelWidth} onChange={(e) => setLgl((p) => ({ ...p, bevelWidth: Number(e.target.value) }))} />
            </label>
            <label style={{ fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>liquidGL Frost: {lgl.frost.toFixed(1)}px</span>
              <input type="range" min="0" max="10" step="0.2" value={lgl.frost} onChange={(e) => setLgl((p) => ({ ...p, frost: Number(e.target.value) }))} />
            </label>
            <label style={{ fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Mercek Büyütme (Magnify): {lgl.magnify.toFixed(2)}×</span>
              <input type="range" min="0.90" max="1.30" step="0.01" value={lgl.magnify} onChange={(e) => setLgl((p) => ({ ...p, magnify: Number(e.target.value) }))} />
            </label>
            <label style={{ fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>3B Eğim Açısı (Tilt): {lgl.tiltFactor.toFixed(1)}°</span>
              <input type="range" min="0" max="14" step="0.5" value={lgl.tiltFactor} onChange={(e) => setLgl((p) => ({ ...p, tiltFactor: Number(e.target.value) }))} />
            </label>
            <label style={{ fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Akışkan Güç (Fluid Strength): {(lgl.interactionStrength * 100).toFixed(0)}%</span>
              <input type="range" min="0" max="1" step="0.05" value={lgl.interactionStrength} onChange={(e) => setLgl((p) => ({ ...p, interactionStrength: Number(e.target.value) }))} />
            </label>
            <label style={{ fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Akışkan Yarıçap (Radius): {(lgl.interactionRadius * 100).toFixed(0)}%</span>
              <input type="range" min="0.1" max="0.8" step="0.04" value={lgl.interactionRadius} onChange={(e) => setLgl((p) => ({ ...p, interactionRadius: Number(e.target.value) }))} />
            </label>
            <label style={{ fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Akışkan Viskozite: {(lgl.interactionViscosity * 100).toFixed(0)}%</span>
              <input type="range" min="0.2" max="0.95" step="0.05" value={lgl.interactionViscosity} onChange={(e) => setLgl((p) => ({ ...p, interactionViscosity: Number(e.target.value) }))} />
            </label>
            <label style={{ fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Shader Çözünürlük: {lgl.resolution.toFixed(2)}×</span>
              <input type="range" min="0.5" max="1.5" step="0.05" value={lgl.resolution} onChange={(e) => setLgl((p) => ({ ...p, resolution: Number(e.target.value) }))} />
            </label>
          </div>
        </div>
      </LiquidGlassSurface>

      {/* Glasscn 109-Primitive Palette, OKLCH Hue Harmony, Material, Shape, Motion & Clarity Studio */}
      <div className="zk-two-col">
        <LiquidGlassSurface variant="liquid" className="zk-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
            <h2 style={{ fontSize: '0.98rem' }}>Glasscn 109-Primitif OKLCH Palet &amp; Hue Harmony</h2>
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

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(132px, 1fr))', gap: 8 }}>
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
                    <span style={{ width: 15, height: 15, borderRadius: 999, background: pal.swatchPrimary, border: '1px solid rgba(255,255,255,0.4)' }} />
                    {pal.swatchAurora.map((a, idx) => (
                      <span key={idx} style={{ width: 9, height: 9, borderRadius: 999, background: a }} />
                    ))}
                  </div>
                  <strong style={{ fontSize: '0.76rem' }}>{pal.titleTr}</strong>
                </button>
              );
            })}
          </div>

          <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <label style={{ fontSize: '0.76rem', flex: '1 1 180px', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Özel OKLCH Hue: {config.customHue != null ? `${config.customHue}°` : 'Kapalı'}</span>
              <input
                type="range"
                min="0"
                max="359"
                step="3"
                value={config.customHue ?? 18}
                onChange={(e) => patch({ customHue: Number(e.target.value) })}
              />
            </label>
            <GlassSegmentedControl<'analogous' | 'complementary' | 'split' | 'triadic'>
              ariaLabel="OKLCH Renk Uyumu"
              value={config.hueHarmony || 'split'}
              onChange={(hueHarmony) => patch({ hueHarmony, customHue: config.customHue ?? 18 })}
              options={[
                { id: 'analogous', label: 'Analog' },
                { id: 'complementary', label: 'Tamamlayıcı' },
                { id: 'split', label: 'Split' },
                { id: 'triadic', label: 'Triadic' }
              ]}
            />
            <GlassSwitch
              id="sw-oled-true-black"
              checked={config.oledTrueBlack}
              onCheckedChange={(oledTrueBlack) => patch({ oledTrueBlack, scheme: oledTrueBlack ? 'dark' : config.scheme })}
              label="OLED Saf Siyah"
            />
          </div>
        </LiquidGlassSurface>

        <LiquidGlassSurface variant="liquid" className="zk-card">
          <h2 style={{ fontSize: '0.98rem', marginBottom: 10 }}>Glasscn Optik Malzeme, Geometri &amp; Snell/Squircle Motoru</h2>

          <div style={{ fontSize: '0.74rem', fontWeight: 700, marginBottom: 6 }}>7 Glasscn Cam Profili (Grensiz Saf Cam)</div>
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
              <div style={{ fontSize: '0.72rem', fontWeight: 700, marginBottom: 4 }}>Köşe Formu</div>
              <GlassSegmentedControl<GlassShapeKey>
                ariaLabel="Cam Köşe Formu"
                value={config.shape}
                onChange={(shape) => patch({ shape })}
                options={ZAIKO_GLASS_SHAPES.map((s) => ({ id: s.id, label: s.titleTr }))}
              />
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, marginBottom: 4 }}>Hareket Fiziği</div>
              <GlassSegmentedControl<GlassMotionKey>
                ariaLabel="Cam Hareket Fiziği"
                value={config.motion}
                onChange={(motion) => patch({ motion })}
                options={ZAIKO_GLASS_MOTIONS.map((m) => ({ id: m.id, label: m.titleTr }))}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: 10 }}>
            <label style={{ fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Berraklık (Clarity): {Math.round(config.clarity * 100)}%</span>
              <input type="range" min="0" max="1" step="0.02" value={config.clarity} onChange={(e) => patch({ clarity: Number(e.target.value) })} />
            </label>
            <label style={{ fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Bulanıklık (Blur): {config.blurPx}px</span>
              <input type="range" min="0" max="60" step="2" value={config.blurPx} onChange={(e) => patch({ blurPx: Number(e.target.value) })} />
            </label>
            <label style={{ fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>SVG Mercek Kırılımı: {config.refractionPx}px</span>
              <input type="range" min="0" max="24" step="1" value={config.refractionPx} onChange={(e) => patch({ refractionPx: Number(e.target.value) })} />
            </label>
            <label style={{ fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Kenar Parlaması (Specular): %{config.specularPct}</span>
              <input type="range" min="0" max="100" step="2" value={config.specularPct} onChange={(e) => patch({ specularPct: Number(e.target.value) })} />
            </label>
            <label style={{ fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Optik Lens Algoritması</span>
              <select
                className="zk-select"
                style={{ minHeight: 32, padding: '4px 8px', fontSize: '0.76rem' }}
                value={config.opticalMode}
                onChange={(e) => patch({ opticalMode: e.target.value as OpticalRefractionMode })}
              >
                <option value="snell">Glasscn Snell Yasası (n=1.5)</option>
                <option value="squircle">Glasscn-Components Squircle</option>
              </select>
            </label>
            <label style={{ fontSize: '0.74rem', display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span>Yoğunluk (Density)</span>
              <select
                className="zk-select"
                style={{ minHeight: 32, padding: '4px 8px', fontSize: '0.76rem' }}
                value={config.density}
                onChange={(e) => patch({ density: e.target.value as GlassDensityKey })}
              >
                <option value="compact">Kompakt (0.85×)</option>
                <option value="default">Standart (1.0×)</option>
                <option value="comfortable">Ferah (1.15×)</option>
              </select>
            </label>
          </div>

          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 12, alignItems: 'center' }}>
            <GlassSwitch
              id="sw-reduce-transp"
              checked={config.reduceTransparency}
              onCheckedChange={(reduceTransparency) => patch({ reduceTransparency })}
              label="Saydamlığı Azalt (Erişilebilirlik)"
            />
            <span className="zk-badge healthy">Doku / Gren: KAPALI (Saf Cam)</span>
          </div>
        </LiquidGlassSurface>
      </div>

      {/* Live Glasscn Component Showcase (Morph, ProgressRing, CategoryBar, StatTile, Kbd) + WCAG Legibility */}
      <GlassMorph
        expanded={morphOpen}
        onToggle={() => setMorphOpen((v) => !v)}
        collapsedLabel="Glasscn + liquidGL Saf Cam Bileşen Vitrini (Cluster · Morph · Rings · CategoryBar · Kbd · WCAG)"
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
          <GlassStatTile label="Aktif Optik Motor" value={config.opticalMode === 'snell' ? 'Snell n=1.5' : 'Squircle'} sub="Glasscn SVG feDisplacementMap" />
          <GlassStatTile label="liquidGL Shader" value={sandboxBackend} sub="Doğrudan Z=0 Duvar Kağıdı Kırılımı" />
          <LiquidGlassSurface variant="liquid" className="zk-card" style={{ padding: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <GlassProgressRing valuePct={94} label="Optik Sadakat" />
            <div style={{ display: 'flex', gap: 4 }}>
              <GlassKbd>⌘</GlassKbd>
              <GlassKbd>K</GlassKbd>
            </div>
          </LiquidGlassSurface>
        </div>
        <div style={{ marginTop: 10 }}>
          <GlassCategoryBar
            segments={[
              { label: 'Z=0 Wallpaper', valuePct: 40, color: '#38bdf8' },
              { label: 'Glasscn Optics', valuePct: 35, color: '#818cf8' },
              { label: 'liquidGL GPU', valuePct: 25, color: '#34d399' }
            ]}
          />
        </div>
      </GlassMorph>

      {/* Live WCAG OKLCH Legibility Contrast Matrix from Glasscn */}
      <LiquidGlassSurface variant="subtle" className="zk-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <strong style={{ fontSize: '0.86rem' }}>Canlı WCAG OKLCH Okunabilirlik Denetçisi (Glasscn Legibility Engine)</strong>
            <div style={{ fontSize: '0.74rem', color: 'var(--glass-label-secondary)' }}>
              Her saf cam katmanının kontrast oranı gerçek zamanlı olarak hesaplanır.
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
