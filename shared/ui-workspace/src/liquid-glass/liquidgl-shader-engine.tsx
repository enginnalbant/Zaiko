/**
 * ZAIKO × liquidGL v3.0.0 — Real-Time WebGPU / WebGL2 / WebGL1 Liquid Glass Shader Engine
 * Directly imports and integrates `third_party/liquidGL/package/liquidGL.js` (NaughtyDuk©, MIT)
 * with React lifecycle management, tint synchronization, chromatic aberration, bevel refraction,
 * fluid touch/cursor displacement, draggable lenses, and safe CSS/SVG fallback.
 */
import React, { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
// @ts-ignore — vendored ESM library from third_party/liquidGL/package/liquidGL.js
import liquidGL from '../../../../third_party/liquidGL/package/liquidGL.js';

export type LiquidGLEnginePreference = 'auto' | 'webgpu' | 'webgl2' | 'webgl';

export interface LiquidGLShaderSettings {
  enabled: boolean;
  engine: LiquidGLEnginePreference;
  refraction: number; // 0 .. 0.12
  aberration: number; // 0 .. 0.12 (chromatic RGB dispersion at bevel!)
  bevelDepth: number; // 0 .. 0.35
  bevelWidth: number; // 0 .. 0.45
  frost: number; // 0 .. 12 px
  specular: boolean;
  shadow: boolean;
  tilt: boolean;
  tiltFactor: number; // 0 .. 16 deg
  tiltEase: number; // 120 .. 800 ms
  reveal: 'fade' | 'none';
  interaction: 'fluid' | 'none';
  interactionStrength: number; // 0 .. 1
  interactionRadius: number; // 0.1 .. 0.8
  interactionViscosity: number; // 0.2 .. 0.95
  magnify: number; // 0.85 .. 1.35
  resolution: number; // 0.5 .. 2.0
  tint: string;
}

export interface LiquidGLHardwareInfo {
  webgpuSupported: boolean;
  webgl2Supported: boolean;
  webgl1Supported: boolean;
  svgRefractionSupported: boolean;
  recommendedBackend: string;
}

export const DEFAULT_LIQUIDGL_SETTINGS: LiquidGLShaderSettings = {
  enabled: true,
  engine: 'auto',
  refraction: 0.032,
  aberration: 0.022,
  bevelDepth: 0.12,
  bevelWidth: 0.2,
  frost: 1.4,
  specular: true,
  shadow: true,
  tilt: true,
  tiltFactor: 5.5,
  tiltEase: 360,
  reveal: 'fade',
  interaction: 'fluid',
  interactionStrength: 0.58,
  interactionRadius: 0.38,
  interactionViscosity: 0.68,
  magnify: 1.04,
  resolution: 0.85,
  tint: 'rgba(255, 255, 255, 0.02)'
};

function probeGpuCapabilities(): LiquidGLHardwareInfo {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return {
      webgpuSupported: false,
      webgl2Supported: false,
      webgl1Supported: false,
      svgRefractionSupported: false,
      recommendedBackend: 'SSR / CSS Fallback'
    };
  }
  const webgpuSupported = typeof (navigator as any).gpu !== 'undefined';
  let webgl2Supported = false;
  let webgl1Supported = false;
  try {
    const c = document.createElement('canvas');
    webgl2Supported = Boolean(c.getContext('webgl2'));
    webgl1Supported = Boolean(c.getContext('webgl') || c.getContext('experimental-webgl'));
  } catch {
    webgl2Supported = false;
    webgl1Supported = false;
  }
  const ua = navigator.userAgent || '';
  const svgRefractionSupported =
    /\b(?:Chrome|Chromium|Edg)\/\d+/.test(ua) &&
    !/Firefox/.test(ua) &&
    typeof CSS !== 'undefined' &&
    CSS.supports('backdrop-filter', 'url(#glass)');

  const recommendedBackend = webgpuSupported
    ? 'WebGPU (liquidGL v3)'
    : webgl2Supported
      ? 'WebGL2 (liquidGL v3)'
      : webgl1Supported
        ? 'WebGL1 (liquidGL v3)'
        : svgRefractionSupported
          ? 'Glasscn SVG feDisplacementMap'
          : 'CSS Backdrop Material';

  return { webgpuSupported, webgl2Supported, webgl1Supported, svgRefractionSupported, recommendedBackend };
}

interface LiquidGLContextValue {
  settings: LiquidGLShaderSettings;
  setSettings: React.Dispatch<React.SetStateAction<LiquidGLShaderSettings>>;
  hardware: LiquidGLHardwareInfo;
  activeLensCount: number;
  registerLensCount: (delta: number) => void;
}

const LiquidGLContext = createContext<LiquidGLContextValue | null>(null);

export const LiquidGLProvider: React.FC<{
  tint?: string;
  children: React.ReactNode;
}> = ({ tint, children }) => {
  const [settings, setSettings] = useState<LiquidGLShaderSettings>(() => ({
    ...DEFAULT_LIQUIDGL_SETTINGS,
    ...(tint ? { tint } : {})
  }));
  const [activeLensCount, setActiveLensCount] = useState(0);
  const hardware = useMemo(() => probeGpuCapabilities(), []);

  useEffect(() => {
    if (tint) {
      setSettings((prev) => (prev.tint === tint ? prev : { ...prev, tint }));
    }
  }, [tint]);

  const registerLensCount = useMemo(
    () => (delta: number) => setActiveLensCount((c) => Math.max(0, c + delta)),
    []
  );

  const value = useMemo(
    () => ({ settings, setSettings, hardware, activeLensCount, registerLensCount }),
    [settings, hardware, activeLensCount, registerLensCount]
  );

  return <LiquidGLContext.Provider value={value}>{children}</LiquidGLContext.Provider>;
};

export function useLiquidGL() {
  const ctx = useContext(LiquidGLContext);
  if (!ctx) {
    throw new Error('useLiquidGL must be used inside <LiquidGLProvider>');
  }
  return ctx;
}

export interface LiquidGLLensProps extends React.HTMLAttributes<HTMLDivElement> {
  /** CSS selector of the background scene to refract (defaults to `.zk-sim-stage` or `body`) */
  snapshotSelector?: string;
  /** Allow picking up & dragging the lens with pointer/touch (ideal for optical sandbox & floating pills) */
  draggable?: boolean;
  /** Override global refraction strength */
  refraction?: number;
  /** Override global chromatic aberration */
  aberration?: number;
  /** Override frost blur px */
  frost?: number;
  /** Override fluid interaction */
  interaction?: 'fluid' | 'none';
  /** Explicit zIndex for stacked lenses */
  zIndex?: number;
  /** Override 3D tilt (disable on interactive navigation docks so buttons stay rock-steady) */
  tilt?: boolean;
  /** Pass false to disable liquidGL content mirroring for pure glass-pane backdrop */
  mirrorContent?: boolean;
  /** Force enable/disable GPU shader for this specific lens */
  shaderEnabled?: boolean;
  /** Callback when liquidGL finishes compiling its first GPU frame */
  onShaderReady?: (backend: string) => void;
}

/**
 * Genuine `liquidGL` v3.0.0 WebGPU/WebGL refracting glass pane component.
 * Automatically mounts a real shader lens on the target DOM node, synchronizes tint/uniforms,
 * and cleans up GPU resources cleanly on unmount without leaking contexts.
 */
export const LiquidGLLens: React.FC<LiquidGLLensProps> = ({
  snapshotSelector = '#nova-wallpaper-z0',
  draggable = false,
  refraction,
  aberration,
  frost,
  interaction,
  zIndex,
  tilt,
  mirrorContent = false,
  shaderEnabled = true,
  onShaderReady,
  className = '',
  style,
  children,
  ...rest
}) => {
  const reactId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const domId = `zaiko-lgl-${reactId}`;
  const ctx = useContext(LiquidGLContext);
  const lensRef = useRef<any>(null);
  const [gpuActive, setGpuActive] = useState(false);

  const cfg = ctx?.settings || DEFAULT_LIQUIDGL_SETTINGS;
  const hw = ctx?.hardware;
  const canRunGpu =
    shaderEnabled &&
    cfg.enabled &&
    typeof window !== 'undefined' &&
    typeof liquidGL === 'function' &&
    Boolean(hw?.webgpuSupported || hw?.webgl2Supported || hw?.webgl1Supported);

  useEffect(() => {
    if (!canRunGpu) {
      setGpuActive(false);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      const targetEl = document.getElementById(domId);
      if (!targetEl) return;
      const snapEl = document.querySelector(snapshotSelector) ? snapshotSelector : '#nova-wallpaper-z0';

      try {
        const instance = liquidGL({
          engine: cfg.engine,
          snapshot: snapEl,
          target: `#${domId}`,
          resolution: cfg.resolution,
          zIndex,
          content: mirrorContent ? undefined : false,
          refraction: refraction ?? cfg.refraction,
          aberration: aberration ?? cfg.aberration,
          bevelDepth: cfg.bevelDepth,
          bevelWidth: cfg.bevelWidth,
          frost: frost ?? cfg.frost,
          shadow: cfg.shadow,
          specular: cfg.specular,
          reveal: cfg.reveal || 'fade',
          tilt: draggable ? false : (tilt ?? cfg.tilt),
          tiltFactor: cfg.tiltFactor,
          tiltEase: cfg.tiltEase || 360,
          draggable,
          interaction: interaction ?? cfg.interaction,
          interactionStrength: cfg.interactionStrength,
          interactionRadius: cfg.interactionRadius,
          interactionViscosity: cfg.interactionViscosity,
          magnify: cfg.magnify,
          tint: cfg.tint,
          on: {
            init: (inst: any) => {
              if (cancelled) return;
              setGpuActive(true);
              const backendObj = inst?.renderer?.backend;
              const rawName =
                typeof backendObj === 'string'
                  ? backendObj
                  : backendObj?.name || backendObj?.type || backendObj?.constructor?.name || '';
              const backendLabel = /webgpu/i.test(rawName)
                ? 'WebGPU (liquidGL v3)'
                : /webgl/i.test(rawName)
                  ? `${hw?.webgl2Supported ? 'WebGL2' : 'WebGL1'} (liquidGL v3)`
                  : hw?.recommendedBackend || 'liquidGL v3 GPU';
              onShaderReady?.(backendLabel);
            }
          }
        });
        lensRef.current = instance;
        ctx?.registerLensCount(1);
      } catch {
        // Safe graceful fallback to Glasscn SVG + CSS Liquid Glass
        setGpuActive(false);
      }
    }, 90);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (lensRef.current) {
        try {
          if (Array.isArray(lensRef.current)) {
            lensRef.current.forEach((l) => l?.destroy?.());
          } else {
            lensRef.current.destroy?.();
          }
        } catch {
          // ignore teardown errors
        }
        lensRef.current = null;
        ctx?.registerLensCount(-1);
      }
      setGpuActive(false);
    };
  }, [
    canRunGpu,
    domId,
    snapshotSelector,
    cfg.engine,
    cfg.refraction,
    cfg.aberration,
    cfg.bevelDepth,
    cfg.bevelWidth,
    cfg.frost,
    cfg.specular,
    cfg.shadow,
    cfg.tilt,
    cfg.tiltFactor,
    cfg.interaction,
    cfg.interactionStrength,
    cfg.interactionRadius,
    cfg.interactionViscosity,
    cfg.magnify,
    cfg.resolution,
    refraction,
    aberration,
    frost,
    interaction,
    draggable,
    tilt,
    mirrorContent,
    zIndex
  ]);

  // Live tint update without tearing down the WebGPU/WebGL pipeline
  useEffect(() => {
    if (!lensRef.current || !cfg.tint) return;
    try {
      if (Array.isArray(lensRef.current)) {
        lensRef.current.forEach((l) => l?.setTint?.(cfg.tint));
      } else {
        lensRef.current.setTint?.(cfg.tint);
      }
    } catch {
      // ignore
    }
  }, [cfg.tint]);

  return (
    <div
      id={domId}
      data-liquidgl-lens={gpuActive ? 'gpu' : 'css-fallback'}
      data-liquid-surface=""
      className={`glass-liquid glass-illuminate ${draggable ? 'zk-lgl-draggable' : ''} ${className}`}
      style={style}
      {...rest}
    >
      {children}
    </div>
  );
};
