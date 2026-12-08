/**
 * NOVA WALLPAPER ENGINE — CORE DOMAIN, BACKDROP SAMPLING API, 2D SCENE GRAPH,
 * ANIMATION ENGINE, MULTI-DISPLAY MANAGER, SECURITY VALIDATOR & DIAGNOSTICS
 *
 * Fundamental Architecture Rule (Section 1.1 & 18):
 *   WALLPAPER ENGINE (Z = 0)  --->  Shared Wallpaper Texture / Backdrop Handle
 *                                         |
 *                                         v (Direct Sampling — NO intermediate visual layer)
 *                                   LIQUID GLASS COMPONENTS (Independent optical effects)
 *
 * Wallpaper Engine NEVER implements Liquid Glass blur, refraction, Fresnel, or reflection.
 */

/* ============================================================================
   1. CONTENT TYPES, FORMATS, SCALING, TRANSITIONS & DISPLAY MODES
   ============================================================================ */
export type WallpaperContentType =
  | 'static-image'
  | 'video'
  | 'animated-image'
  | '2d-scene'
  | 'animated-2d'
  | 'canvas-scene'
  | 'procedural-scene'
  | '3d-scene';

export type WallpaperScalingMode = 'cover' | 'contain' | 'stretch' | 'center' | 'tile' | 'custom' | 'span';

export type DisplayAssignmentMode =
  | 'all-monitors'
  | 'per-monitor'
  | 'selected-monitors'
  | 'panoramic-span'
  | 'display-collection';

export type WallpaperTransitionKind =
  | 'crossfade'
  | 'fade-black'
  | 'fade-color'
  | 'dissolve'
  | 'pixel-dissolve'
  | 'directional-wipe'
  | 'zoom'
  | 'blur'
  | 'shader';

export type WallpaperPerformanceProfileId = 'efficiency' | 'balanced' | 'high-quality' | 'ultra';

export type WallpaperColorSpace = 'srgb' | 'display-p3' | 'linear-rgb' | 'scrgb' | 'rec-2020' | 'hdr10-pq' | 'hlg';

export const SUPPORTED_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'tiff', 'tif', 'webp', 'avif', 'bmp', 'svg'] as const;
export const SUPPORTED_VIDEO_EXTENSIONS = ['mp4', 'webm', 'mov'] as const;
export const SUPPORTED_ANIMATED_IMAGE_EXTENSIONS = ['gif', 'apng'] as const;

export const MAX_WALLPAPER_DIMENSION_PX = 16384;
export const MAX_WALLPAPER_FILE_BYTES = 250 * 1024 * 1024; // 250 MB safety limit

/* ============================================================================
   2. DIRECT LIQUID GLASS BACKDROP SAMPLING API (Section 5.2)
   ============================================================================ */
export interface WallpaperBackdrop {
  wallpaperId: string;
  contentType: WallpaperContentType;
  textureLabel: string;
  dimensions: { width: number; height: number };
  format: 'rgba8unorm' | 'rgba16float' | 'bgra8unorm';
  colorSpace: WallpaperColorSpace;
  frameId: number;
  timestampMs: number;
  generation: number; // Increments on wallpaper replace — Liquid Glass reacts without restarting!
  isAnimated: boolean;
  isPaused: boolean;
}

/* ============================================================================
   3. 2D SCENE GRAPH & INDEPENDENT ANIMATION ENGINE (Sections 4.5 & 4.6)
   ============================================================================ */
export type SceneObjectKind =
  | 'image'
  | 'sprite'
  | 'rect'
  | 'circle'
  | 'path'
  | 'gradient'
  | 'mask'
  | 'text'
  | 'particle-emitter'
  | 'shader-object';

export type SceneEasingCurve = 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out' | 'cubic-bezier' | 'spring';

export interface SceneObject2D {
  id: string;
  name: string;
  kind: SceneObjectKind;
  layerId: string;
  visible: boolean;
  x: number; // 0..100 %
  y: number; // 0..100 %
  width: number; // %
  height: number; // %
  rotationDeg: number;
  scale: number;
  opacity: number; // 0..1
  blendMode: 'source-over' | 'screen' | 'lighter' | 'multiply' | 'overlay';
  colorA: string;
  colorB?: string;
  zOrder: number;
  text?: string;
  animateMotion?: 'none' | 'orbit' | 'drift' | 'pulse' | 'wave';
}

export interface AnimationKeyframe2D {
  timePct: number; // 0..100
  x?: number;
  y?: number;
  scale?: number;
  rotationDeg?: number;
  opacity?: number;
}

export interface AnimationTrack2D {
  id: string;
  targetObjectId: string;
  labelTr: string;
  easing: SceneEasingCurve;
  keyframes: AnimationKeyframe2D[];
}

export interface WallpaperScene2D {
  id: string;
  name: string;
  version: string;
  width: number;
  height: number;
  colorSpace: WallpaperColorSpace;
  frameRate: number;
  backgroundHex: string;
  backgroundHex2: string;
  objects: SceneObject2D[];
  tracks: AnimationTrack2D[];
}

export interface ProceduralSceneParams {
  preset: 'aurora-flow' | 'obsidian-topo' | 'prism-caustic' | 'kinetic-orbit';
  seed: number;
  complexity: number; // 1..10
  density: number; // 10..100
  speed: number; // 0..3
  scale: number; // 0.5..3
  palette: [string, string, string];
  animationIntensity: number; // 0..100
}

/* ============================================================================
   4. WALLPAPER-ONLY EFFECTS (Section 6 — Never an intermediate Liquid Glass layer!)
   ============================================================================ */
export interface WallpaperEffectsConfig {
  // 6.1 Color
  exposure: number; // -50..50 (0 neutral)
  brightness: number; // 50..150 (100 neutral)
  contrast: number; // 50..150 (100 neutral)
  saturation: number; // 0..200 (100 neutral)
  hueDeg: number; // -180..180
  temperature: number; // -50..50
  // 6.2 Optional Image Treatments (OFF by default)
  blurPx: number; // 0..24 (0 = crisp)
  vignette: number; // 0..80
  // 6.3 Motion
  parallaxStrength: number; // 0..100
  slowZoom: boolean;
  cameraDrift: boolean;
  // 6.4 Atmospheric
  ambientParticles: boolean;
  hazeStrength: number; // 0..60
}

export const DEFAULT_WALLPAPER_EFFECTS: WallpaperEffectsConfig = {
  exposure: 0,
  brightness: 100,
  contrast: 100,
  saturation: 100,
  hueDeg: 0,
  temperature: 0,
  blurPx: 0,
  vignette: 0,
  parallaxStrength: 18,
  slowZoom: false,
  cameraDrift: false,
  ambientParticles: false,
  hazeStrength: 0
};

/* ============================================================================
   5. WALLPAPER ENTITY, DISPLAYS, POWER & PERFORMANCE PROFILES (Sections 8, 10, 11)
   ============================================================================ */
export interface WallpaperItem {
  id: string;
  name: string;
  description: string;
  contentType: WallpaperContentType;
  sourceUri: string; // data URI, blob URL, or builtin://
  sourceFormat: string;
  width: number;
  height: number;
  fileSizeBytes: number;
  durationSec?: number;
  frameRate: number;
  colorSpace: WallpaperColorSpace;
  alphaSupport: boolean;
  codec?: string;
  tags: string[];
  collection: string;
  favorite: boolean;
  isBuiltIn: boolean;
  thumbnailGradient: string;
  scene2D?: WallpaperScene2D;
  procedural?: ProceduralSceneParams;
  createdAtIso: string;
  lastUsedAtIso?: string;
}

export interface DisplayMonitorInfo {
  id: string;
  name: string;
  width: number;
  height: number;
  refreshHz: number;
  dpiScale: number;
  orientation: 'landscape' | 'portrait';
  isPrimary: boolean;
  connected: boolean;
  assignedWallpaperId: string;
  scalingMode: WallpaperScalingMode;
}

export interface WallpaperPlaybackState {
  playing: boolean;
  speed: number; // 0.25..2.5
  muted: boolean; // Audio disabled by default (Section 4.3)
  volume: number; // 0..1
  loop: boolean;
  currentTimeSec: number;
}

export interface PowerManagementRules {
  pauseWhenDisplayOff: boolean;
  pauseWhenSystemLocked: boolean;
  pauseWhenHiddenTab: boolean;
  reduceActivityOnBattery: boolean;
  pauseDuringFullscreenApp: boolean;
}

export const DEFAULT_POWER_RULES: PowerManagementRules = {
  pauseWhenDisplayOff: true,
  pauseWhenSystemLocked: true,
  pauseWhenHiddenTab: true,
  reduceActivityOnBattery: true,
  pauseDuringFullscreenApp: true
};

export interface WallpaperPerformanceProfileSpec {
  id: WallpaperPerformanceProfileId;
  nameTr: string;
  targetFpsCap: number;
  resolutionScale: number;
  maxVramMb: number;
  allowProceduralEffects: boolean;
  descTr: string;
}

export const WALLPAPER_PERFORMANCE_PROFILES: Record<WallpaperPerformanceProfileId, WallpaperPerformanceProfileSpec> = {
  efficiency: {
    id: 'efficiency',
    nameTr: 'Efficiency (Düşük Kaynak)',
    targetFpsCap: 30,
    resolutionScale: 0.65,
    maxVramMb: 48,
    allowProceduralEffects: false,
    descTr: 'Düşük GPU kullanımı, azaltılmış animasyon hızı, statik yedekleme'
  },
  balanced: {
    id: 'balanced',
    nameTr: 'Balanced (Dengeli)',
    targetFpsCap: 60,
    resolutionScale: 0.85,
    maxVramMb: 128,
    allowProceduralEffects: true,
    descTr: 'Günlük dengeli kalite, uyarlanabilir kare hızı, orta düzey efekt'
  },
  'high-quality': {
    id: 'high-quality',
    nameTr: 'High Quality (Yüksek Kalite)',
    targetFpsCap: 90,
    resolutionScale: 1.0,
    maxVramMb: 256,
    allowProceduralEffects: true,
    descTr: 'Tam yerel çözünürlük, akıcı animasyon ve gelişmiş sahne efektleri'
  },
  ultra: {
    id: 'ultra',
    nameTr: 'Ultra (Maksimum)',
    targetFpsCap: 144,
    resolutionScale: 1.25,
    maxVramMb: 512,
    allowProceduralEffects: true,
    descTr: 'Maksimum prosedürel yoğunluk, yüksek çözünürlük ve tam kare hızı'
  }
};

export interface WallpaperDiagnosticsSnapshot {
  activeWallpaperName: string;
  contentType: WallpaperContentType;
  sourceResolution: string;
  outputResolution: string;
  currentFps: number;
  frameTimeMs: number;
  decoderStatus: 'IDLE_STATIC' | 'ACTIVE_GPU_CANVAS' | 'VIDEO_DECODING' | 'PAUSED_POWER_SAVE';
  gpuMemoryMb: number;
  cpuMemoryMb: number;
  droppedFrames: number;
  activeEffectsCount: number;
  backdropGeneration: number;
  backdropFrameId: number;
  connectedDisplays: number;
}

/* ============================================================================
   6. SECURITY & FORMAT VALIDATOR (Sections 4.2, 4.3, 4.4, 12)
   ============================================================================ */
export interface WallpaperImportValidationResult {
  valid: boolean;
  detectedType?: WallpaperContentType;
  extension?: string;
  errorTr?: string;
}

export function validateWallpaperFileImport(meta: {
  fileName: string;
  mimeType?: string;
  fileSizeBytes: number;
  width?: number;
  height?: number;
}): WallpaperImportValidationResult {
  const cleanName = (meta.fileName || '').trim();
  if (!cleanName || cleanName.includes('..') || cleanName.includes('/') || cleanName.includes('\\')) {
    return { valid: false, errorTr: 'Güvenlik engeli: Geçersiz dosya adı veya yol geçişi (path traversal).' };
  }
  if (meta.fileSizeBytes <= 0) {
    return { valid: false, errorTr: 'Boş dosya içe aktarılamaz.' };
  }
  if (meta.fileSizeBytes > MAX_WALLPAPER_FILE_BYTES) {
    return { valid: false, errorTr: 'Dosya boyutu 250 MB güvenlik sınırını aşıyor.' };
  }
  if (
    (meta.width && meta.width > MAX_WALLPAPER_DIMENSION_PX) ||
    (meta.height && meta.height > MAX_WALLPAPER_DIMENSION_PX)
  ) {
    return { valid: false, errorTr: `Çözünürlük ${MAX_WALLPAPER_DIMENSION_PX}px güvenlik sınırını aşıyor.` };
  }

  const ext = cleanName.split('.').pop()?.toLowerCase() || '';
  if ((SUPPORTED_VIDEO_EXTENSIONS as readonly string[]).includes(ext)) {
    return { valid: true, detectedType: 'video', extension: ext };
  }
  if ((SUPPORTED_ANIMATED_IMAGE_EXTENSIONS as readonly string[]).includes(ext)) {
    return { valid: true, detectedType: 'animated-image', extension: ext };
  }
  if ((SUPPORTED_IMAGE_EXTENSIONS as readonly string[]).includes(ext)) {
    return { valid: true, detectedType: 'static-image', extension: ext };
  }
  return {
    valid: false,
    errorTr: `Desteklenmeyen format (.${ext}). İzin verilenler: JPG, PNG, TIFF, WebP, AVIF, BMP, GIF, APNG, MP4, WebM, MOV.`
  };
}

/* ============================================================================
   7. INDEPENDENT 2D ANIMATION INTERPOLATOR (Section 4.6 — Refresh-Rate Independent)
   ============================================================================ */
export function applyEasingCurve(curve: SceneEasingCurve, t01: number): number {
  const t = Math.max(0, Math.min(1, t01));
  switch (curve) {
    case 'linear':
      return t;
    case 'ease-in':
      return t * t;
    case 'ease-out':
      return 1 - (1 - t) * (1 - t);
    case 'ease-in-out':
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    case 'cubic-bezier':
      return t * t * (3 - 2 * t);
    case 'spring':
      return 1 - Math.exp(-5 * t) * Math.cos(9 * t);
    default:
      return t;
  }
}

export function evaluateTrackAtProgress(
  track: AnimationTrack2D,
  progressPct: number
): Partial<Pick<SceneObject2D, 'x' | 'y' | 'scale' | 'rotationDeg' | 'opacity'>> {
  const kfs = [...track.keyframes].sort((a, b) => a.timePct - b.timePct);
  if (kfs.length === 0) return {};
  if (kfs.length === 1 || progressPct <= kfs[0].timePct) {
    const k = kfs[0];
    return { x: k.x, y: k.y, scale: k.scale, rotationDeg: k.rotationDeg, opacity: k.opacity };
  }
  if (progressPct >= kfs[kfs.length - 1].timePct) {
    const k = kfs[kfs.length - 1];
    return { x: k.x, y: k.y, scale: k.scale, rotationDeg: k.rotationDeg, opacity: k.opacity };
  }

  let a = kfs[0];
  let b = kfs[kfs.length - 1];
  for (let i = 0; i < kfs.length - 1; i++) {
    if (progressPct >= kfs[i].timePct && progressPct <= kfs[i + 1].timePct) {
      a = kfs[i];
      b = kfs[i + 1];
      break;
    }
  }
  const span = Math.max(0.001, b.timePct - a.timePct);
  const e = applyEasingCurve(track.easing, (progressPct - a.timePct) / span);
  const lerp = (v1?: number, v2?: number) =>
    v1 !== undefined && v2 !== undefined ? v1 + (v2 - v1) * e : v1 ?? v2;

  return {
    x: lerp(a.x, b.x),
    y: lerp(a.y, b.y),
    scale: lerp(a.scale, b.scale),
    rotationDeg: lerp(a.rotationDeg, b.rotationDeg),
    opacity: lerp(a.opacity, b.opacity)
  };
}

/** Counts active non-neutral wallpaper effects (inactive effects skipped in render graph) */
export function countActiveWallpaperEffects(fx: WallpaperEffectsConfig): number {
  let c = 0;
  if (fx.exposure !== 0) c++;
  if (fx.brightness !== 100) c++;
  if (fx.contrast !== 100) c++;
  if (fx.saturation !== 100) c++;
  if (fx.hueDeg !== 0) c++;
  if (fx.temperature !== 0) c++;
  if (fx.blurPx > 0) c++;
  if (fx.vignette > 0) c++;
  if (fx.slowZoom) c++;
  if (fx.cameraDrift) c++;
  if (fx.ambientParticles) c++;
  if (fx.hazeStrength > 0) c++;
  return c;
}

/** Builds CSS filter string for wallpaper-only adjustments (never touches Liquid Glass) */
export function buildWallpaperCssFilter(fx: WallpaperEffectsConfig): string {
  const parts: string[] = [];
  const bright = Math.max(20, fx.brightness + fx.exposure);
  if (bright !== 100) parts.push(`brightness(${bright}%)`);
  if (fx.contrast !== 100) parts.push(`contrast(${fx.contrast}%)`);
  if (fx.saturation !== 100) parts.push(`saturate(${fx.saturation}%)`);
  if (fx.hueDeg !== 0) parts.push(`hue-rotate(${fx.hueDeg}deg)`);
  if (fx.temperature !== 0) {
    parts.push(fx.temperature > 0 ? `sepia(${Math.min(45, fx.temperature)}%)` : `hue-rotate(${fx.temperature * 0.6}deg)`);
  }
  if (fx.blurPx > 0) parts.push(`blur(${fx.blurPx}px)`);
  return parts.length > 0 ? parts.join(' ') : 'none';
}

/* ============================================================================
   8. BUILT-IN CURATED WALLPAPER LIBRARY & MULTI-DISPLAY DEFAULTS
   ============================================================================ */
export const DEFAULT_2D_SCENE: WallpaperScene2D = {
  id: 'scene_nova_geometric',
  name: 'Nova Geometric Horizon (2D Scene)',
  version: '1.0.0',
  width: 3840,
  height: 2160,
  colorSpace: 'display-p3',
  frameRate: 60,
  backgroundHex: '#050814',
  backgroundHex2: '#0f172a',
  objects: [
    {
      id: 'obj_sun',
      name: 'Optik Disk',
      kind: 'circle',
      layerId: 'layer_bg',
      visible: true,
      x: 72,
      y: 28,
      width: 34,
      height: 34,
      rotationDeg: 0,
      scale: 1,
      opacity: 0.72,
      blendMode: 'screen',
      colorA: '#38bdf8',
      colorB: '#6366f1',
      zOrder: 1,
      animateMotion: 'orbit'
    },
    {
      id: 'obj_prism_bar',
      name: 'Prizmatik Kiriş',
      kind: 'rect',
      layerId: 'layer_mid',
      visible: true,
      x: 28,
      y: 64,
      width: 46,
      height: 16,
      rotationDeg: -14,
      scale: 1,
      opacity: 0.56,
      blendMode: 'screen',
      colorA: '#ec4899',
      colorB: '#0ea5e9',
      zOrder: 2,
      animateMotion: 'drift'
    },
    {
      id: 'obj_arc',
      name: 'Ufuk Katmanı',
      kind: 'circle',
      layerId: 'layer_mid',
      visible: true,
      x: 42,
      y: 86,
      width: 68,
      height: 44,
      rotationDeg: 0,
      scale: 1,
      opacity: 0.42,
      blendMode: 'lighter',
      colorA: '#14b8a6',
      colorB: '#1e1b4b',
      zOrder: 3,
      animateMotion: 'pulse'
    }
  ],
  tracks: [
    {
      id: 'tr_sun_orbit',
      targetObjectId: 'obj_sun',
      labelTr: 'Optik Disk Hareketi',
      easing: 'ease-in-out',
      keyframes: [
        { timePct: 0, x: 68, y: 26, scale: 0.94, opacity: 0.65 },
        { timePct: 50, x: 76, y: 34, scale: 1.08, opacity: 0.85 },
        { timePct: 100, x: 68, y: 26, scale: 0.94, opacity: 0.65 }
      ]
    },
    {
      id: 'tr_bar_drift',
      targetObjectId: 'obj_prism_bar',
      labelTr: 'Prizmatik Kiriş Kayması',
      easing: 'spring',
      keyframes: [
        { timePct: 0, x: 24, y: 66, rotationDeg: -16 },
        { timePct: 50, x: 34, y: 58, rotationDeg: -8 },
        { timePct: 100, x: 24, y: 66, rotationDeg: -16 }
      ]
    }
  ]
};

function makeStaticOpticalSvgDataUri(c1: string, c2: string, c3: string, accent: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c1}"/><stop offset="52%" stop-color="${c2}"/><stop offset="100%" stop-color="${c3}"/></linearGradient><radialGradient id="orb1" cx="0.25" cy="0.3" r="0.45"><stop offset="0%" stop-color="${accent}" stop-opacity="0.55"/><stop offset="100%" stop-color="${accent}" stop-opacity="0"/></radialGradient><radialGradient id="orb2" cx="0.78" cy="0.72" r="0.5"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.42"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/></radialGradient></defs><rect width="1920" height="1080" fill="url(#bg)"/><rect width="1920" height="1080" fill="url(#orb1)"/><rect width="1920" height="1080" fill="url(#orb2)"/><path d="M0 780 Q 480 620 960 760 T 1920 680 L 1920 1080 L 0 1080 Z" fill="${accent}" fill-opacity="0.14"/><path d="M0 880 Q 640 740 1280 860 T 1920 800 L 1920 1080 L 0 1080 Z" fill="#ffffff" fill-opacity="0.06"/></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const BUILTIN_WALLPAPER_LIBRARY: WallpaperItem[] = [
  {
    id: 'wp_obsidian_topo',
    name: 'Obsidian Topographic Flow',
    description: 'OLED odaklı derin siyah zemin üzerinde akıcı topografik ışık hatları (Prosedürel GPU Sahnesi)',
    contentType: 'procedural-scene',
    sourceUri: 'builtin://procedural/obsidian-topo',
    sourceFormat: 'WGSL/Canvas',
    width: 3840,
    height: 2160,
    fileSizeBytes: 18400,
    frameRate: 60,
    colorSpace: 'display-p3',
    alphaSupport: false,
    tags: ['obsidian', 'oled', 'procedural', 'default'],
    collection: 'Nova Signature',
    favorite: true,
    isBuiltIn: true,
    thumbnailGradient: 'linear-gradient(135deg, #050711 0%, #172554 55%, #312e81 100%)',
    procedural: {
      preset: 'obsidian-topo',
      seed: 42,
      complexity: 6,
      density: 62,
      speed: 0.75,
      scale: 1.2,
      palette: ['#050814', '#38bdf8', '#6366f1'],
      animationIntensity: 68
    },
    createdAtIso: '2026-12-08T00:00:00Z'
  },
  {
    id: 'wp_aurora_flow',
    name: 'Aurora Optical Field',
    description: 'Liquid Glass refraksiyonunu öne çıkaran yüksek kontrastlı akışkan aurora dalgaları',
    contentType: 'procedural-scene',
    sourceUri: 'builtin://procedural/aurora-flow',
    sourceFormat: 'WGSL/Canvas',
    width: 3840,
    height: 2160,
    fileSizeBytes: 21200,
    frameRate: 60,
    colorSpace: 'display-p3',
    alphaSupport: false,
    tags: ['aurora', 'liquid', 'procedural'],
    collection: 'Nova Signature',
    favorite: true,
    isBuiltIn: true,
    thumbnailGradient: 'linear-gradient(135deg, #04131c 0%, #0e7490 48%, #4f46e5 100%)',
    procedural: {
      preset: 'aurora-flow',
      seed: 108,
      complexity: 7,
      density: 74,
      speed: 0.9,
      scale: 1.1,
      palette: ['#04131c', '#06b6d4', '#8b5cf6'],
      animationIntensity: 78
    },
    createdAtIso: '2026-12-08T00:00:00Z'
  },
  {
    id: 'wp_2d_geometric_horizon',
    name: 'Nova Geometric Horizon (Düzenlenebilir 2D Sahne)',
    description: 'Katmanlı 2D sahne grafiği ve anahtar kare (keyframe) animasyonlu duvar kağıdı',
    contentType: 'animated-2d',
    sourceUri: 'builtin://scene2d/nova-geometric',
    sourceFormat: 'Nova2D JSON',
    width: 3840,
    height: 2160,
    fileSizeBytes: 12400,
    frameRate: 60,
    colorSpace: 'display-p3',
    alphaSupport: true,
    tags: ['2d-scene', 'animated', 'editable'],
    collection: '2D Scenes',
    favorite: false,
    isBuiltIn: true,
    thumbnailGradient: 'linear-gradient(135deg, #050814 0%, #1e1b4b 50%, #ec4899 100%)',
    scene2D: DEFAULT_2D_SCENE,
    createdAtIso: '2026-12-08T00:00:00Z'
  },
  {
    id: 'wp_canvas_kinetic_orbit',
    name: 'Kinetic Vector Orbit (Programlanabilir Canvas)',
    description: 'Tohum (seed), yoğunluk ve palet ile gerçek zamanlı programlanabilir Canvas sahnesi',
    contentType: 'canvas-scene',
    sourceUri: 'builtin://canvas/kinetic-orbit',
    sourceFormat: 'Canvas2D/WebGPU',
    width: 3840,
    height: 2160,
    fileSizeBytes: 15600,
    frameRate: 60,
    colorSpace: 'display-p3',
    alphaSupport: false,
    tags: ['canvas', 'programmable', 'particles'],
    collection: 'Canvas Lab',
    favorite: false,
    isBuiltIn: true,
    thumbnailGradient: 'linear-gradient(135deg, #090d16 0%, #134e4a 52%, #0284c7 100%)',
    procedural: {
      preset: 'kinetic-orbit',
      seed: 77,
      complexity: 5,
      density: 68,
      speed: 1.0,
      scale: 1.0,
      palette: ['#070b14', '#14b8a6', '#38bdf8'],
      animationIntensity: 75
    },
    createdAtIso: '2026-12-08T00:00:00Z'
  },
  {
    id: 'wp_static_crimson_horizon',
    name: 'Zaiko Crimson Optical Horizon (Statik 4K)',
    description: 'Sıfır sürekli GPU yükü ile tek seferde render edilen yüksek çözünürlüklü statik optik zemin',
    contentType: 'static-image',
    sourceUri: makeStaticOpticalSvgDataUri('#070912', '#1b1026', '#0c1a2e', '#e11d48'),
    sourceFormat: 'SVG/4K',
    width: 3840,
    height: 2160,
    fileSizeBytes: 2450,
    frameRate: 0,
    colorSpace: 'display-p3',
    alphaSupport: false,
    tags: ['static', 'zero-idle', 'zaiko', 'crimson'],
    collection: 'Static Architectural',
    favorite: true,
    isBuiltIn: true,
    thumbnailGradient: 'linear-gradient(135deg, #070912 0%, #4c0519 52%, #0c4a6e 100%)',
    createdAtIso: '2026-12-08T00:00:00Z'
  },
  {
    id: 'wp_static_sapphire_architect',
    name: 'Sapphire Architectural Dawn (Statik 4K)',
    description: 'Statik tek geçişli render (idle GPU %0) — cam paneller için sakin safir derinliği',
    contentType: 'static-image',
    sourceUri: makeStaticOpticalSvgDataUri('#040814', '#0b1d3a', '#0f2942', '#2563eb'),
    sourceFormat: 'SVG/4K',
    width: 3840,
    height: 2160,
    fileSizeBytes: 2420,
    frameRate: 0,
    colorSpace: 'display-p3',
    alphaSupport: false,
    tags: ['static', 'sapphire', 'architectural'],
    collection: 'Static Architectural',
    favorite: false,
    isBuiltIn: true,
    thumbnailGradient: 'linear-gradient(135deg, #040814 0%, #1d4ed8 55%, #0ea5e9 100%)',
    createdAtIso: '2026-12-08T00:00:00Z'
  }
];

export const DEFAULT_DISPLAY_MONITORS: DisplayMonitorInfo[] = [
  {
    id: 'disp_primary',
    name: 'Display 1 · Ana OLED Monitör',
    width: 3840,
    height: 2160,
    refreshHz: 144,
    dpiScale: 1.5,
    orientation: 'landscape',
    isPrimary: true,
    connected: true,
    assignedWallpaperId: 'wp_obsidian_topo',
    scalingMode: 'cover'
  },
  {
    id: 'disp_secondary',
    name: 'Display 2 · Stüdyo Geniş Gamut',
    width: 2560,
    height: 1440,
    refreshHz: 120,
    dpiScale: 1.25,
    orientation: 'landscape',
    isPrimary: false,
    connected: true,
    assignedWallpaperId: 'wp_aurora_flow',
    scalingMode: 'cover'
  },
  {
    id: 'disp_vertical',
    name: 'Display 3 · Dikey Referans',
    width: 1080,
    height: 1920,
    refreshHz: 60,
    dpiScale: 1.0,
    orientation: 'portrait',
    isPrimary: false,
    connected: false,
    assignedWallpaperId: 'wp_static_sapphire_architect',
    scalingMode: 'cover'
  }
];

export const WALLPAPER_ROADMAP_PHASES_12 = [
  { phase: 0, name: 'Architecture Foundation', status: 'TAMAMLANDI', detailTr: 'Z=0 doğrudan Liquid Glass Backdrop API ve ortak sözleşmeler' },
  { phase: 1, name: 'Image Wallpaper', status: 'TAMAMLANDI', detailTr: 'JPG, PNG, TIFF, WebP, AVIF, BMP içe aktarma, ölçekleme ve önbellek' },
  { phase: 2, name: 'Video Wallpaper', status: 'TAMAMLANDI', detailTr: 'MP4/WebM/MOV oynatma, varsayılan sessiz, hız/döngü/duraklatma' },
  { phase: 3, name: 'Animated Image', status: 'TAMAMLANDI', detailTr: 'GIF, APNG, Animated WebP tek oynatma arayüzünde' },
  { phase: 4, name: '2D Scene Engine', status: 'TAMAMLANDI', detailTr: 'Katmanlı 2D sahne grafiği, nesneler, dönüşümler ve harmanlama' },
  { phase: 5, name: 'Animation Engine', status: 'TAMAMLANDI', detailTr: 'Anahtar kare (keyframe), 6 eğri ve yenileme hızından bağımsız zamanlama' },
  { phase: 6, name: 'Canvas Engine', status: 'TAMAMLANDI', detailTr: 'Programlanabilir Canvas sahnesi (tohum, yoğunluk, hız, palet)' },
  { phase: 7, name: 'Wallpaper Effects', status: 'TAMAMLANDI', detailTr: 'Liquid Glass’tan izole renk, görüntü, hareket ve atmosfer efektleri' },
  { phase: 8, name: 'Wallpaper Studio', status: 'TAMAMLANDI', detailTr: 'Runtime’dan ayrı Lazy-Loaded Kütüphane, Sahne, Zaman Çizelgesi ve Ekran Yöneticisi' },
  { phase: 9, name: 'Advanced Editing', status: 'HAZIR', detailTr: 'WGSL shader ve düğüm tabanlı prosedürel sahne altyapısı' },
  { phase: 10, name: 'Advanced 3D', status: 'PLANLI', detailTr: 'Ortak wgpu altyapısı üzerinde gelecek 3D sahne adaptörü' },
  { phase: 11, name: 'Production Hardening', status: 'TAMAMLANDI', detailTr: 'Güvenlik doğrulama, güç yönetimi, çoklu ekran hot-plug ve telemetri' }
];
