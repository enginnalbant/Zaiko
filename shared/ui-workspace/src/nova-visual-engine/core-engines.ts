/**
 * NOVA VISUAL ENGINE — MODULAR L0–L9 VISUAL EXPERIENCE PLATFORM
 *
 * Layered Dependency Architecture (strict bottom-up):
 *  L0: Platform Core        — Hardware & OS capability probe
 *  L1: Graphics Core        — WebGPU / WebGL2 / SVG / CSS Render Backend Abstraction + Shader Engine
 *  L2: Resource Core        — Shader Cache, Lens Texture Cache, GPU Memory Budget
 *  L3: Material Core        — 61 Visual Styles & Material Parameter Resolver
 *  L4: Effects Core         — 94 Independent Composable Effects + GPU Budget Gate
 *  L5: Motion Core          — 68 Animations, Damped Spring Physics Solver & 11 Curves
 *  L6: Composition Core     — Layer Stack, Elevation, Z-Depth & Per-Route/Window Profiles
 *  L7: Experience Core      — Theme & Palette Synchronization, Contextual Material
 *  L8: Customization Core   — Undo/Redo, Versioned Presets, Import/Export JSON, Plugin SDK
 *  L9: Intelligence Core    — Adaptive Opacity/Blur/Contrast/Quality/Power Optimization
 */
import {
  DEFAULT_ADAPTIVE_PARAMS,
  DEFAULT_ANIMATION_PARAMS,
  DEFAULT_DEPTH_PARAMS,
  DEFAULT_EDGE_PARAMS,
  DEFAULT_LIGHTING_PARAMS,
  DEFAULT_MATERIAL_PARAMS,
  NOVA_ANIMATIONS,
  NOVA_VISUAL_EFFECTS,
  NOVA_VISUAL_STYLES,
  TIMING_CURVES,
  type AnimationParameters,
  type DepthParameters,
  type EdgeParameters,
  type EffectCategory,
  type LightingParameters,
  type MaterialParameters,
  type RenderPathCapability,
  type SmartAdaptiveParameters,
  type VisualStyleDefinition
} from './catalogs';
import { NOVA_WGSL_OPTICAL_MATERIAL_SHADER, type NovaShaderUniforms } from './shaders';
import {
  DEFAULT_BLUR_ADVANCED,
  DEFAULT_COLOR_MANAGEMENT,
  DEFAULT_COMPONENT_SCOPES,
  DEFAULT_MICRO_SURFACE,
  DEFAULT_PROCEDURAL_NODES,
  DEFAULT_REFLECTION_CONFIG,
  NOVA_FLAGSHIP_GLASS_FAMILIES,
  NOVA_OBSIDIAN_DEFAULT_STACK,
  NOVA_REFRACTION_CAPABILITIES,
  buildDynamicRenderGraph,
  type AdvancedSurfaceMicroState,
  type BlurAlgorithmId,
  type BlurAdvancedOptions,
  type ColorManagementConfig,
  type ComponentScopeOverrides,
  type DynamicRenderGraphResult,
  type LightingModelId,
  type NovaEffectStackLayer,
  type ProceduralMaterialNode,
  type ReflectionEngineConfig
} from './v2-architecture';

import {
  DEFAULT_BLUR_OVERRIDE_CASCADE,
  DEFAULT_CHARACTER_BINDING,
  DEFAULT_MOTION_13_PARAMS,
  DEFAULT_PER_PASS_QUALITY,
  NOVA_X_SIGNATURES_15,
  buildTypedMaterialSchemaV1,
  resolveOverrideCascade,
  type BlurOverrideLayer,
  type BrdfModelId,
  type ComposableCharacterBinding,
  type MotionEngine13Params,
  type NovaXTypedMaterialSchema,
  type PerPassQualityConfig,
  type RenderQualityTierId
} from './x-architecture';

export interface NovaXExtensionState {
  characterBinding: ComposableCharacterBinding;
  materialFamilyId: string;
  brdfModel: BrdfModelId;
  renderQualityTier: RenderQualityTierId;
  perPassQuality: PerPassQualityConfig;
  motion13: MotionEngine13Params;
  blurOverrideCascade: BlurOverrideLayer[];
  activeSignatureStyleId: string;
  activeComboId: string;
  enabledSignatures: string[];
  /** User mandate: No grain (gren) and no artificial glow halos on glass styles */
  cleanGlassNoGrainNoGlow: boolean;
  iorPrecisionDecimals: 2 | 3 | 4;
}

export function createDefaultNovaXState(): NovaXExtensionState {
  return {
    characterBinding: { ...DEFAULT_CHARACTER_BINDING },
    materialFamilyId: 'obsidian-glass',
    brdfModel: 'cook-torrance-ggx',
    renderQualityTier: 'realtime-balanced',
    perPassQuality: { ...DEFAULT_PER_PASS_QUALITY },
    motion13: { ...DEFAULT_MOTION_13_PARAMS },
    blurOverrideCascade: DEFAULT_BLUR_OVERRIDE_CASCADE.map((l) => ({ ...l })),
    activeSignatureStyleId: 'obsidian-noir',
    activeComboId: 'obsidian-reflection',
    enabledSignatures: NOVA_X_SIGNATURES_15.filter((s) => s.defaultEnabled).map((s) => s.id),
    cleanGlassNoGrainNoGlow: true,
    iorPrecisionDecimals: 4
  };
}

export interface NovaV2ExtensionState {
  flagshipFamilyId: 'optical-crystal' | 'satin-diffusion' | 'obsidian-glass' | 'prismatic-glass' | 'fluid-glass' | 'custom';
  blurAlgorithm: BlurAlgorithmId;
  blurAdvanced: BlurAdvancedOptions;
  reflection: ReflectionEngineConfig;
  enabledRefractionIds: string[];
  lightingModel: LightingModelId;
  microSurface: AdvancedSurfaceMicroState;
  effectStack: NovaEffectStackLayer[];
  componentScopes: ComponentScopeOverrides;
  colorManagement: ColorManagementConfig;
  spatial3D: boolean;
  proceduralNodes: ProceduralMaterialNode[];
  dirtyRegionUpdates: boolean;
  customWgslSource: string;
}

export function createDefaultNovaV2State(): NovaV2ExtensionState {
  return {
    flagshipFamilyId: 'obsidian-glass',
    blurAlgorithm: 'dual-kawase',
    blurAdvanced: { ...DEFAULT_BLUR_ADVANCED },
    reflection: { ...DEFAULT_REFLECTION_CONFIG },
    enabledRefractionIds: NOVA_REFRACTION_CAPABILITIES.filter((r) => r.defaultEnabled).map((r) => r.id),
    lightingModel: 'ibl',
    microSurface: { ...DEFAULT_MICRO_SURFACE },
    effectStack: NOVA_OBSIDIAN_DEFAULT_STACK.map((l) => ({ ...l })),
    componentScopes: { ...DEFAULT_COMPONENT_SCOPES },
    colorManagement: { ...DEFAULT_COLOR_MANAGEMENT },
    spatial3D: false,
    proceduralNodes: DEFAULT_PROCEDURAL_NODES.map((n) => ({ ...n })),
    dirtyRegionUpdates: true,
    customWgslSource: NOVA_WGSL_OPTICAL_MATERIAL_SHADER
  };
}

/* ============================================================================
   L0–L9 LAYER REGISTRY & ENGINE CATALOG (26 MODULAR SUB-ENGINES)
   ============================================================================ */
export interface NovaArchitectureLayer {
  level: string;
  name: string;
  responsibilityTr: string;
  engines: string[];
}

export const NOVA_ARCHITECTURE_LAYERS: NovaArchitectureLayer[] = [
  { level: 'L0', name: 'Platform Core', responsibilityTr: 'Donanım, GPU, CPU, bellek, OLED ve işletim sistemi erişimi', engines: ['Platform HAL', 'Capability Registry'] },
  { level: 'L1', name: 'Graphics Core', responsibilityTr: 'WebGPU (WGSL), WebGL2 (GLSL), SVG ve CSS render yolu soyutlaması', engines: ['Rendering Engine', 'Shader Engine', 'Render Graph'] },
  { level: 'L2', name: 'Resource Core', responsibilityTr: 'Shader önbelleği, optik doku önbelleği ve GPU bellek bütçesi', engines: ['Memory Engine', 'Cache Engine', 'Resource Registry'] },
  { level: 'L3', name: 'Material Core', responsibilityTr: '61 görünüm stili, fiziksel PBR parametreleri ve yüzey dokuları', engines: ['Material Engine', 'Glass Engine'] },
  { level: 'L4', name: 'Effects Core', responsibilityTr: '94 bağımsız birleştirilebilir optik, ışık, yüzey, derinlik, renk ve etkileşim efekti', engines: ['Optical Engine', 'Lighting Engine', 'Reflection Engine', 'Refraction Engine', 'Blur Engine', 'Distortion Engine', 'Shadow Engine'] },
  { level: 'L5', name: 'Motion Core', responsibilityTr: '68 animasyon, yay/atalet fizik çözücüsü ve 11 zamanlama eğrisi', engines: ['Animation Engine', 'Motion Engine', 'Physics Engine'] },
  { level: 'L6', name: 'Composition Core', responsibilityTr: 'Pencere, dock, widget katman ayrımı, Z-uzayı ve odak önceliği', engines: ['Composition Engine', 'Depth Engine', 'Interaction Engine', 'Gesture Engine'] },
  { level: 'L7', name: 'Experience Core', responsibilityTr: 'Merkezi tema/palet, bağlamsal materyal ve rota bazlı profiller', engines: ['Visual Core Engine', 'Theme Engine', 'Preset Engine'] },
  { level: 'L8', name: 'Customization Core', responsibilityTr: 'Preset/Effect/Shader/Light editörleri, A/B karşılaştırma, Undo/Redo, JSON, Plugin SDK', engines: ['Customization Engine', 'Plugin Registry'] },
  { level: 'L9', name: 'Intelligence Core', responsibilityTr: 'Adaptif opaklık/bulanıklık/kontrast, FPS bütçesi ve erişilebilirlik uyumu', engines: ['Adaptive Engine', 'Accessibility Engine', 'Performance Engine', 'Diagnostics Engine'] }
];

/* ============================================================================
   QUALITY PROFILES (Eco / Balanced / High / Ultra) WITH EXPLICIT BUDGETS
   ============================================================================ */
export type NovaQualityProfileId = 'eco' | 'balanced' | 'high' | 'ultra';

export interface NovaQualityProfile {
  id: NovaQualityProfileId;
  titleTr: string;
  descriptionTr: string;
  targetFps: number;
  resolutionScale: number;
  maxEffectBudget: number;
  maxGpuMemoryMb: number;
  shaderVariant: 'css-lightweight' | 'hybrid-svg-webgl' | 'webgl2-optical' | 'webgpu-ultra-multilayer';
  enabledCategories: EffectCategory[];
  maxBlurPx: number;
  allowLiquidGLShader: boolean;
  allowDirtyRegionOptimization: boolean;
  allowOcclusionCulling: boolean;
}

export const NOVA_QUALITY_PROFILES: Record<NovaQualityProfileId, NovaQualityProfile> = {
  eco: {
    id: 'eco',
    titleTr: 'Eco (Minimum GPU)',
    descriptionTr: 'Temel blur, sade temas gölgesi ve düşük güç tüketimli hafif efektler',
    targetFps: 60,
    resolutionScale: 0.5,
    maxEffectBudget: 24,
    maxGpuMemoryMb: 32,
    shaderVariant: 'css-lightweight',
    enabledCategories: ['surface', 'depth', 'color', 'interactive'],
    maxBlurPx: 14,
    allowLiquidGLShader: false,
    allowDirtyRegionOptimization: true,
    allowOcclusionCulling: true
  },
  balanced: {
    id: 'balanced',
    titleTr: 'Balanced (Günlük)',
    descriptionTr: 'Orta seviye ışık kırılımı, dengeli blur, Fresnel kenar ve akıcı yay fiziği',
    targetFps: 90,
    resolutionScale: 0.75,
    maxEffectBudget: 56,
    maxGpuMemoryMb: 96,
    shaderVariant: 'hybrid-svg-webgl',
    enabledCategories: ['optical', 'light', 'surface', 'depth', 'color', 'interactive'],
    maxBlurPx: 28,
    allowLiquidGLShader: true,
    allowDirtyRegionOptimization: true,
    allowOcclusionCulling: true
  },
  high: {
    id: 'high',
    titleTr: 'High (Yüksek Kalite)',
    descriptionTr: 'Gelişmiş WebGL2/WGSL shader, çevresel yansıma, dispersiyon ve kostik efektler',
    targetFps: 120,
    resolutionScale: 1.0,
    maxEffectBudget: 110,
    maxGpuMemoryMb: 192,
    shaderVariant: 'webgl2-optical',
    enabledCategories: ['optical', 'light', 'surface', 'depth', 'color', 'interactive'],
    maxBlurPx: 44,
    allowLiquidGLShader: true,
    allowDirtyRegionOptimization: true,
    allowOcclusionCulling: true
  },
  ultra: {
    id: 'ultra',
    titleTr: 'Ultra (Maksimum Optik)',
    descriptionTr: 'Çok katmanlı optik kırılım, hacimsel ışık, HDR parlamalar ve tam çözünürlüklü render',
    targetFps: 144,
    resolutionScale: 1.5,
    maxEffectBudget: 220,
    maxGpuMemoryMb: 384,
    shaderVariant: 'webgpu-ultra-multilayer',
    enabledCategories: ['optical', 'light', 'surface', 'depth', 'color', 'interactive'],
    maxBlurPx: 64,
    allowLiquidGLShader: true,
    allowDirtyRegionOptimization: false,
    allowOcclusionCulling: true
  }
};

/* ============================================================================
   EVENT BUS, PLUGIN SDK REGISTRY & RESOURCE CACHE (Engine Communication)
   ============================================================================ */
export type NovaEventTopic =
  | 'style:changed'
  | 'effect:toggled'
  | 'effect:intensity'
  | 'params:updated'
  | 'quality:changed'
  | 'preset:imported'
  | 'history:undo'
  | 'history:redo'
  | 'interaction:ripple'
  | 'interaction:focus'
  | 'diagnostics:tick';

export interface NovaEventPayload {
  topic: NovaEventTopic;
  sourceEngine: string;
  timestampMs: number;
  detail?: Record<string, unknown>;
}

export class NovaEventBus {
  private listeners = new Map<string, Set<(ev: NovaEventPayload) => void>>();
  public recentEvents: NovaEventPayload[] = [];

  emit(topic: NovaEventTopic, sourceEngine: string, detail?: Record<string, unknown>) {
    const payload: NovaEventPayload = { topic, sourceEngine, timestampMs: Date.now(), detail };
    this.recentEvents = [payload, ...this.recentEvents].slice(0, 32);
    this.listeners.get(topic)?.forEach((fn) => fn(payload));
    this.listeners.get('*')?.forEach((fn) => fn(payload));
  }

  on(topic: NovaEventTopic | '*', fn: (ev: NovaEventPayload) => void): () => void {
    if (!this.listeners.has(topic)) this.listeners.set(topic, new Set());
    this.listeners.get(topic)!.add(fn);
    return () => this.listeners.get(topic)?.delete(fn);
  }
}

export interface NovaPluginManifest {
  id: string;
  name: string;
  version: string;
  author: string;
  kind: 'material' | 'effect' | 'shader' | 'animation';
  descriptionTr: string;
  enabled: boolean;
}

export class NovaPluginRegistry {
  private plugins = new Map<string, NovaPluginManifest>();

  constructor() {
    this.register({
      id: 'nova.core.liquidgl',
      name: 'liquidGL v3 Optical Bridge',
      version: '3.0.0',
      author: 'NaughtyDuk × NovaOS',
      kind: 'shader',
      descriptionTr: 'WebGPU/WebGL2 gerçek zamanlı arka plan kırılım ve kromatik dispersiyon köprüsü',
      enabled: true
    });
    this.register({
      id: 'nova.core.glasscn',
      name: 'Glasscn 109-Primitive OKLCH Engine',
      version: '2.4.0',
      author: 'Glasscn × NovaOS',
      kind: 'material',
      descriptionTr: 'OKLCH renk uyumu, Snell n=1.5 optik harita ve WCAG okunabilirlik doğrulayıcısı',
      enabled: true
    });
    this.register({
      id: 'nova.fx.caustics-wgsl',
      name: 'Nova Caustics & Iridescence WGSL Pack',
      version: '1.0.0',
      author: 'Nova Visual Core',
      kind: 'effect',
      descriptionTr: 'Prosedürel kostik ışık odakları, ince film yanardönerliği ve elmas faset shader paketi',
      enabled: true
    });
    this.register({
      id: 'nova.motion.harmonic-spring',
      name: 'Harmonic Spring & Magnetic Physics',
      version: '1.0.0',
      author: 'Nova Motion Core',
      kind: 'animation',
      descriptionTr: 'Sönümlü harmonik yay çözücüsü, manyetik yüzey çekimi ve dokunuş dalga motoru',
      enabled: true
    });
  }

  register(plugin: NovaPluginManifest) {
    this.plugins.set(plugin.id, plugin);
  }

  toggle(id: string) {
    const p = this.plugins.get(id);
    if (p) this.plugins.set(id, { ...p, enabled: !p.enabled });
  }

  list(): NovaPluginManifest[] {
    return Array.from(this.plugins.values());
  }
}

export interface NovaEffectStackItem {
  effectId: string;
  enabled: boolean;
  intensity: number; // 0..100
  layerTarget: 'surface' | 'edge' | 'backdrop' | 'overlay';
}

export interface NovaVisualConfig {
  version: string;
  presetName: string;
  styleId: string;
  qualityProfile: NovaQualityProfileId;
  effects: NovaEffectStackItem[];
  material: MaterialParameters;
  edge: EdgeParameters;
  lighting: LightingParameters;
  depth: DepthParameters;
  animation: AnimationParameters;
  adaptive: SmartAdaptiveParameters;
  activeAmbientAnimation: string; // e.g. 'none' | 'floating' | 'breathing-light' | 'light-sweep-anim' | 'animated-caustics' | 'spectral-shift'
  activeRouteTransition: string; // e.g. 'desktop-switch' | 'blur-transition' | 'liquid-morphing' | 'scale' | 'fade'
  perRouteStyles: Record<string, string>; // routeId -> styleId override
  v2: NovaV2ExtensionState;
  x: NovaXExtensionState;
}

export interface NovaVersionedPreset {
  id: string;
  name: string;
  version: string;
  createdAtIso: string;
  author: string;
  config: NovaVisualConfig;
}

export interface NovaHardwareCapabilities {
  renderBackend: RenderPathCapability;
  webgpu: boolean;
  webgl2: boolean;
  svgBackdrop: boolean;
  displayP3: boolean;
  deviceMemoryGb: number;
  cpuCores: number;
  recommendedProfile: NovaQualityProfileId;
}

export function probeNovaHardware(): NovaHardwareCapabilities {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      renderBackend: 'CSS',
      webgpu: false,
      webgl2: false,
      svgBackdrop: false,
      displayP3: false,
      deviceMemoryGb: 8,
      cpuCores: 8,
      recommendedProfile: 'balanced'
    };
  }
  const webgpu = typeof (navigator as any).gpu !== 'undefined';
  let webgl2 = false;
  try {
    const c = document.createElement('canvas');
    webgl2 = Boolean(c.getContext('webgl2'));
  } catch {
    webgl2 = false;
  }
  const ua = navigator.userAgent || '';
  const svgBackdrop =
    /\b(?:Chrome|Chromium|Edg)\/\d+/.test(ua) &&
    !/Firefox/.test(ua) &&
    typeof CSS !== 'undefined' &&
    CSS.supports('backdrop-filter', 'url(#glass)');
  const displayP3 = window.matchMedia?.('(color-gamut: p3)')?.matches ?? false;
  const deviceMemoryGb = (navigator as any).deviceMemory || 8;
  const cpuCores = navigator.hardwareConcurrency || 8;

  const renderBackend: RenderPathCapability = webgpu ? 'WebGPU' : webgl2 ? 'WebGL2' : svgBackdrop ? 'SVG' : 'CSS';
  const recommendedProfile: NovaQualityProfileId =
    webgpu && deviceMemoryGb >= 8 && cpuCores >= 8
      ? 'high'
      : webgl2 && deviceMemoryGb >= 4
        ? 'balanced'
        : 'eco';

  return { renderBackend, webgpu, webgl2, svgBackdrop, displayP3, deviceMemoryGb, cpuCores, recommendedProfile };
}

/** Pure damped harmonic oscillator spring curve generator -> CSS linear() */
export function solveSpringLinearEasing(stiffness: number, dampingRatio: number, mass: number): string {
  const w0 = Math.sqrt(Math.max(10, stiffness) / Math.max(0.2, mass));
  const zeta = Math.max(0.12, dampingRatio);
  const at = (t: number) => {
    if (zeta < 1) {
      const wd = w0 * Math.sqrt(1 - zeta * zeta);
      return 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + ((zeta * w0) / wd) * Math.sin(wd * t));
    }
    return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
  };
  let settle = 0.4;
  for (let t = 0.05; t < 4; t += 0.01) {
    if (Math.abs(at(t) - 1) > 0.004) settle = t;
  }
  const points = 24;
  const vals = Array.from({ length: points + 1 }, (_, i) =>
    i === points ? 1 : Math.round(at((i / points) * settle) * 1000) / 1000
  );
  return `linear(${vals.join(', ')})`;
}

export function getStyleById(styleId: string): VisualStyleDefinition {
  return NOVA_VISUAL_STYLES.find((s) => s.id === styleId) || NOVA_VISUAL_STYLES[0];
}

export function createConfigFromStyle(
  styleId: string,
  prev?: Partial<NovaVisualConfig>
): NovaVisualConfig {
  const style = getStyleById(styleId);
  const effectMap = new Map(NOVA_VISUAL_EFFECTS.map((e) => [e.id, e]));
  const effects: NovaEffectStackItem[] = style.recommendedEffects
    .filter((id) => effectMap.has(id))
    .map((id) => {
      const def = effectMap.get(id)!;
      return {
        effectId: id,
        enabled: true,
        intensity: def.defaultIntensity,
        layerTarget:
          def.category === 'optical'
            ? 'backdrop'
            : def.category === 'light' || def.category === 'interactive'
              ? 'overlay'
              : def.category === 'depth'
                ? 'edge'
                : 'surface'
      };
    });

  return {
    version: '2.0.0',
    presetName: style.nameTr,
    styleId: style.id,
    qualityProfile: prev?.qualityProfile || 'balanced',
    effects,
    material: { ...DEFAULT_MATERIAL_PARAMS, ...(style.material || {}) },
    edge: { ...DEFAULT_EDGE_PARAMS, ...(style.edge || {}) },
    lighting: { ...DEFAULT_LIGHTING_PARAMS, ...(style.lighting || {}) },
    depth: { ...DEFAULT_DEPTH_PARAMS, ...(style.depth || {}) },
    animation: { ...DEFAULT_ANIMATION_PARAMS, ...(prev?.animation || {}) },
    adaptive: { ...DEFAULT_ADAPTIVE_PARAMS, ...(prev?.adaptive || {}) },
    activeAmbientAnimation: prev?.activeAmbientAnimation || 'none',
    activeRouteTransition: prev?.activeRouteTransition || 'desktop-switch',
    perRouteStyles: { ...(prev?.perRouteStyles || {}) },
    v2: prev?.v2 ? { ...createDefaultNovaV2State(), ...prev.v2 } : createDefaultNovaV2State(),
    x: prev?.x ? { ...createDefaultNovaXState(), ...prev.x } : createDefaultNovaXState()
  };
}

/** Section 11 Default Premium Profile: Nova Obsidian (Hybrid Smoked Optical Glass · Zero Grain / Zero Glow) */
export function createNovaObsidianDefaultConfig(): NovaVisualConfig {
  const obsidian = NOVA_FLAGSHIP_GLASS_FAMILIES.find((f) => f.id === 'obsidian-glass')!;
  const base = createConfigFromStyle(obsidian.mappedStyleId, { qualityProfile: 'balanced' });
  return {
    ...base,
    presetName: 'Nova Obsidian (Default)',
    material: { ...base.material, ...obsidian.materialPatch },
    edge: { ...base.edge, bevelDepth: 26, borderWidth: 1, edgeHighlight: 42, edgeGlow: 0 },
    lighting: { ...base.lighting, specularStrength: 46, fresnelStrength: 58, environmentMap: 'studio' },
    animation: { ...base.animation, transitionCurve: 'damped-spring', transitionDurationMs: 240, springStiffness: 260, dampingRatio: 0.78 },
    activeAmbientAnimation: 'none',
    v2: createDefaultNovaV2State(),
    x: createDefaultNovaXState()
  };
}

export function createDefaultNovaConfig(): NovaVisualConfig {
  return createNovaObsidianDefaultConfig();
}

export interface CompiledNovaOutput {
  style: VisualStyleDefinition;
  profile: NovaQualityProfile;
  cssVariables: Record<string, string>;
  rootAttributes: Record<string, string>;
  activeEffects: Array<NovaEffectStackItem & { gpuCost: number; activeUnderBudget: boolean; nameTr: string; category: EffectCategory }>;
  usedEffectBudget: number;
  budgetUtilizationPct: number;
  shaderUniforms: Omit<NovaShaderUniforms, 'time' | 'resolution' | 'pointer'>;
  renderGraphNodes: Array<{ id: string; layer: string; label: string; active: boolean; costMs: number }>;
  dynamicRenderGraph: DynamicRenderGraphResult;
  typedSchemaV1: NovaXTypedMaterialSchema;
  resolvedBlurOverride: ReturnType<typeof resolveOverrideCascade>;
}

function hexToRgb01(hex: string): [number, number, number] {
  const clean = (hex || '#121826').replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.padEnd(6, '0');
  const num = parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(num)) return [0.08, 0.11, 0.18];
  return [((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255];
}

function kelvinToTint(kelvin: number): string {
  if (kelvin <= 3800) return '#ffd2a1';
  if (kelvin <= 5200) return '#fff1dc';
  if (kelvin <= 6800) return '#ffffff';
  if (kelvin <= 8200) return '#dceeff';
  return '#b8dcff';
}

function patternToModeNumber(pattern: VisualStyleDefinition['pattern']): number {
  if (pattern === 'brushed-metal' || pattern === 'liquid-chrome' || pattern === 'anodized' || pattern === 'titanium') return 1;
  if (pattern === 'carbon-fiber') return 2;
  if (pattern === 'iridescent' || pattern === 'holographic' || pattern === 'dichroic' || pattern === 'prism-split') return 3;
  if (pattern === 'water-caustic' || pattern === 'bubble-lens') return 4;
  if (pattern === 'diamond-facet' || pattern === 'faceted' || pattern === 'fractured' || pattern === 'ice-crystal') return 5;
  return 0;
}

/**
 * Deterministic L3–L9 Compiler:
 * Transforms NovaVisualConfig + active route into live CSS custom properties,
 * root dataset attributes, GPU effect budget enforcement, WebGL2/WGSL shader uniforms,
 * and Render Graph diagnostics.
 */
export function compileNovaVisualState(
  config: NovaVisualConfig,
  activeRouteId?: string,
  accentHex = '#E14658'
): CompiledNovaOutput {
  const effectiveStyleId =
    activeRouteId && config.adaptive.contextualMaterial && config.perRouteStyles[activeRouteId]
      ? config.perRouteStyles[activeRouteId]
      : config.styleId;

  const style = getStyleById(effectiveStyleId);
  const profile = NOVA_QUALITY_PROFILES[config.qualityProfile] || NOVA_QUALITY_PROFILES.balanced;
  const effectById = new Map(NOVA_VISUAL_EFFECTS.map((e) => [e.id, e]));

  // Effect Budget Enforcement (L9 Intelligence Core + L4 Effects Core)
  const powerScale = config.adaptive.powerAwareEffects ? 0.65 : 1.0;
  const effectiveBudgetCap = Math.round(profile.maxEffectBudget * powerScale);
  let usedBudget = 0;

  const activeEffects = config.effects.map((item) => {
    const def = effectById.get(item.effectId);
    const cost = def?.gpuCost ?? 4;
    const cat = def?.category ?? 'surface';
    const catAllowed = profile.enabledCategories.includes(cat);
    const fitsBudget = usedBudget + cost <= effectiveBudgetCap;
    const activeUnderBudget = item.enabled && catAllowed && (!config.adaptive.performanceAwareQuality || fitsBudget);
    if (activeUnderBudget) usedBudget += cost;
    return {
      ...item,
      gpuCost: cost,
      activeUnderBudget,
      nameTr: def?.nameTr || item.effectId,
      category: cat
    };
  });

  const hasFx = (id: string) => activeEffects.some((e) => e.effectId === id && e.activeUnderBudget);
  const fxVal = (id: string) => {
    const f = activeEffects.find((e) => e.effectId === id && e.activeUnderBudget);
    return f ? f.intensity / 100 : 0;
  };

  // Resolve adaptive opacity & blur
  const effectiveBlurPx = Math.min(
    profile.maxBlurPx,
    Math.round(config.material.blurRadius * (config.adaptive.powerAwareEffects ? 0.65 : 1))
  );
  const effectiveOpacity = config.adaptive.dynamicContrast
    ? Math.max(config.material.opacity, 22)
    : config.material.opacity;

  // Resolve timing curve
  let resolvedEasing = TIMING_CURVES.find((c) => c.id === config.animation.transitionCurve)?.cssEasing || 'cubic-bezier(0.22, 1.18, 0.36, 1)';
  if (config.animation.transitionCurve === 'spring' || config.animation.transitionCurve === 'damped-spring') {
    resolvedEasing = solveSpringLinearEasing(
      config.animation.springStiffness,
      config.animation.dampingRatio,
      config.animation.mass
    );
  } else if (config.animation.transitionCurve === 'custom') {
    const [x1, y1, x2, y2] = config.animation.customBezier;
    resolvedEasing = `cubic-bezier(${x1}, ${y1}, ${x2}, ${y2})`;
  }

  const effectiveDurMs = config.animation.reducedMotion
    ? 0
    : Math.max(40, Math.round(config.animation.transitionDurationMs / Math.max(0.25, config.animation.animationSpeed)));

  const cornerCss = config.edge.perCornerRadius
    ? config.edge.perCornerRadius.map((v) => `${v}px`).join(' ')
    : `${config.edge.cornerRadius}px`;

  const lightRad = (config.lighting.lightDirection * Math.PI) / 180;
  const shadowX = Math.round(-Math.cos(lightRad) * config.depth.shadowDistance * 0.5);
  const shadowY = Math.round(Math.max(4, Math.sin(lightRad) * config.depth.shadowDistance * 0.5 + config.depth.elevation * 0.55));
  const glowIntensity = Math.max(config.edge.edgeGlow / 100, fxVal('edge-glow'), fxVal('outer-glow'), fxVal('bloom'));
  const chromaticPx = (config.material.dispersion / 100) * 2.2 * Math.max(0.3, fxVal('chromatic-aberration') + fxVal('prism-split'));

  const cssVariables: Record<string, string> = {
    // Nova Material & Optical Variables
    '--nova-opacity': `${effectiveOpacity}%`,
    '--nova-blur': `${effectiveBlurPx}px`,
    '--nova-ior': String(config.material.ior.toFixed(2)),
    '--nova-dispersion': `${config.material.dispersion}%`,
    '--nova-roughness': `${config.material.roughness}%`,
    '--nova-metalness': `${config.material.metalness}%`,
    '--nova-thickness': `${config.material.thickness}px`,
    '--nova-transmission': `${config.material.transmission}%`,
    '--nova-saturation': `${config.material.saturation}%`,
    '--nova-tint-color': config.material.tintHex,
    '--nova-tint-alpha': `${config.material.tintAlpha}%`,

    // Edge & Geometry Variables
    '--nova-border-width': `${config.edge.borderWidth}px`,
    '--nova-border-opacity': `${config.edge.borderOpacity}%`,
    '--nova-border-color': config.edge.borderColor,
    '--nova-radius': cornerCss,
    '--nova-bevel-depth': `${config.edge.bevelDepth}%`,
    '--nova-bevel-angle': `${config.edge.bevelAngle}deg`,
    '--nova-edge-highlight': `${config.edge.edgeHighlight}%`,
    '--nova-edge-glow': `${Math.round(glowIntensity * 100)}%`,

    // Lighting & Depth Variables
    '--nova-light-dir': `${config.lighting.lightDirection}deg`,
    '--nova-light-intensity': `${config.lighting.lightIntensity}%`,
    '--nova-light-color': config.lighting.lightColor,
    '--nova-light-temp-tint': kelvinToTint(config.lighting.lightTemperature),
    '--nova-specular': `${config.lighting.specularStrength}%`,
    '--nova-fresnel': `${config.lighting.fresnelStrength}%`,
    '--nova-reflection': `${config.lighting.reflectionIntensity}%`,
    '--nova-elevation': `${config.depth.elevation}px`,
    '--nova-layer-sep': `${config.depth.layerSeparation}px`,
    '--nova-shadow-x': `${shadowX}px`,
    '--nova-shadow-y': `${shadowY}px`,
    '--nova-shadow-blur': `${config.depth.shadowBlur}px`,
    '--nova-shadow-spread': `${config.depth.shadowSpread}px`,
    '--nova-perspective': `${config.depth.perspective}px`,
    '--nova-chromatic-px': `${chromaticPx.toFixed(2)}px`,
    '--nova-hue-shift': `${Math.round(fxVal('hue-shift') * 65)}deg`,

    // Animation & Physics Variables
    '--nova-duration': `${effectiveDurMs}ms`,
    '--nova-ease': resolvedEasing,
    '--nova-anim-speed': String(config.animation.animationSpeed),
    '--nova-motion-intensity': String((config.animation.motionIntensity / 100).toFixed(2)),
    '--nova-stagger': `${config.animation.staggerMs}ms`,

    // Bridge seamlessly into Glasscn & Zaiko tokens so EVERY screen reacts live!
    '--glass-opacity': `${effectiveOpacity}%`,
    '--glass-liquid-opacity': `${Math.max(12, Math.min(92, effectiveOpacity + 4))}%`,
    '--glass-blur': `${effectiveBlurPx}px`,
    '--glass-liquid-blur': `${Math.max(2, Math.round(effectiveBlurPx * 0.78))}px`,
    '--glass-saturate': `${config.material.saturation}%`,
    '--glass-liquid-saturate': `${Math.min(280, Math.round(config.material.saturation * 1.05))}%`,
    '--glass-border-width': `${config.edge.borderWidth}px`,
    '--glass-specular': `${config.lighting.specularStrength}%`,
    '--glass-refraction': `${hasFx('refraction') || hasFx('lensing') || hasFx('depth-refraction') ? Math.round((config.material.ior - 1) * 24) : 0}px`,
    '--glass-radius-surface': `${config.edge.cornerRadius}px`,
    '--glass-radius-control': `${Math.max(4, Math.round(config.edge.cornerRadius * 0.58))}px`,
    '--glass-shadow-y': `${shadowY}px`,
    '--glass-shadow-blur': `${config.depth.shadowBlur}px`,
    '--glass-duration': `${effectiveDurMs}ms`,
    '--glass-ease': resolvedEasing,
    '--glass-glow': `${Math.round(glowIntensity * 44)}%`
  };

  const v2 = config.v2 || createDefaultNovaV2State();
  const x = config.x || createDefaultNovaXState();
  const cleanGlass = x.cleanGlassNoGrainNoGlow !== false;

  const stackLayerOn = (catOrId: string) =>
    v2.effectStack.some((l) => l.enabled && (l.effectId === catOrId || l.label.toLowerCase().includes(catOrId)));

  const reflectionPassActive = stackLayerOn('reflection') || hasFx('environment-reflection');
  const refractionPassActive = stackLayerOn('refraction') || hasFx('refraction') || hasFx('lensing');
  const fresnelPassActive = stackLayerOn('fresnel') || hasFx('fresnel') || hasFx('rim-lighting');
  // User mandate: NO glow/bloom on glass styles when cleanGlassNoGrainNoGlow is active!
  const bloomPassActive = cleanGlass ? false : stackLayerOn('bloom') || hasFx('bloom') || hasFx('outer-glow');

  if (cleanGlass) {
    cssVariables['--glass-glow'] = '0%';
    cssVariables['--nova-edge-glow'] = '0%';
    cssVariables['--nova-bloom'] = '0';
  }

  const resolvedBlurOverride = resolveOverrideCascade(x.blurOverrideCascade);

  const dynamicRenderGraph = buildDynamicRenderGraph({
    blurAlgorithm: v2.blurAlgorithm,
    blurRadiusPx: effectiveBlurPx,
    reflectionEnabled: reflectionPassActive,
    reflectionTech: v2.reflection.technology,
    refractionEnabled: refractionPassActive,
    fresnelEnabled: fresnelPassActive,
    bloomEnabled: bloomPassActive,
    colorSpace: v2.colorManagement.standard,
    resolutionScale: profile.resolutionScale,
    dirtyRegionUpdates: v2.dirtyRegionUpdates
  });

  // Zero grain on glass styles when cleanGlassNoGrainNoGlow is enabled
  const microSurfaceEnergy = cleanGlass
    ? 0
    : Math.min(
        1,
        (v2.microSurface.microRoughness +
          v2.microSurface.surfaceImperfections +
          v2.microSurface.microScratches +
          v2.microSurface.frostPatterns +
          v2.microSurface.surfaceWaves +
          v2.microSurface.proceduralTexture) /
          180
      );

  const rootAttributes: Record<string, string> = {
    'data-nova-style': style.id,
    'data-nova-family': v2.flagshipFamilyId,
    'data-nova-material-family': x.materialFamilyId,
    'data-nova-char-surface': x.characterBinding.surface,
    'data-nova-char-edge': x.characterBinding.edges,
    'data-nova-char-hover': x.characterBinding.hover,
    'data-nova-brdf': x.brdfModel,
    'data-nova-render-tier': x.renderQualityTier,
    'data-nova-clean-glass': String(cleanGlass),
    'data-nova-category': style.category,
    'data-nova-pattern': cleanGlass && style.pattern === 'frost-grain' ? 'satin-sheen' : style.pattern,
    'data-nova-geometry': style.geometry,
    'data-nova-quality': profile.id,
    'data-nova-blur-algo': v2.blurAlgorithm,
    'data-nova-color-space': v2.colorManagement.standard,
    'data-nova-dock-style': v2.componentScopes.dockStyleId,
    'data-nova-card-style': v2.componentScopes.windowPanelStyleId,
    'data-nova-toast-style': v2.componentScopes.notificationStyleId,
    'data-nova-ambient-anim': config.animation.reducedMotion ? 'none' : config.activeAmbientAnimation,
    'data-nova-route-anim': config.animation.reducedMotion ? 'none' : config.activeRouteTransition,
    'data-nova-fx-iridescence': String(hasFx('iridescence') || hasFx('rainbow-dispersion') || hasFx('prism-split')),
    'data-nova-fx-bloom': String(bloomPassActive),
    'data-nova-fx-sweep': String(hasFx('light-sweep') || hasFx('light-streak') || hasFx('anamorphic-flare')),
    'data-nova-fx-caustics': String(hasFx('caustics') || hasFx('surface-waves') || hasFx('ripple')),
    'data-nova-fx-noise': 'false',
    'data-nova-fx-droplets': String(!cleanGlass && (hasFx('water-droplets') || hasFx('condensation') || hasFx('ice-crystals') || v2.microSurface.waterDroplets > 10)),
    'data-nova-fx-chromatic': String(hasFx('chromatic-aberration') || hasFx('prism-split')),
    'data-nova-fx-magnetic': String(hasFx('magnetic-surface') || hasFx('hover-distortion')),
    'data-nova-fx-ripple': String(hasFx('touch-ripple')),
    'data-nova-fx-inner-shadow': String(hasFx('inner-shadow') || hasFx('ambient-occlusion')),
    'data-nova-fx-layered': String(hasFx('multi-layer-separation') || style.geometry === 'layered')
  };

  const shaderUniforms: Omit<NovaShaderUniforms, 'time' | 'resolution' | 'pointer'> = {
    ior: refractionPassActive ? config.material.ior : 1.0,
    dispersion: Math.min(1, (config.material.dispersion / 100) * (hasFx('dispersion') || hasFx('chromatic-aberration') || hasFx('prism-split') ? 1.2 : 0.65)),
    roughness: config.material.roughness / 100,
    metalness: config.material.metalness / 100,
    fresnel: fresnelPassActive ? (config.lighting.fresnelStrength / 100) * 1.15 : 0.15,
    specular: reflectionPassActive ? config.lighting.specularStrength / 100 : 0.2,
    caustics: Math.max(fxVal('caustics'), style.pattern === 'water-caustic' ? 0.7 : 0),
    iridescence: Math.max(
      fxVal('iridescence'),
      fxVal('rainbow-dispersion'),
      fxVal('prism-split'),
      style.pattern === 'iridescent' || style.pattern === 'holographic' || style.pattern === 'dichroic' ? 0.85 : 0
    ),
    bevelDepth: config.edge.bevelDepth / 100,
    lightAngleRad: lightRad,
    bloom: cleanGlass ? 0 : bloomPassActive ? glowIntensity : 0,
    tintRgb: hexToRgb01(config.material.tintHex),
    tintAlpha: config.material.tintAlpha / 100,
    accentRgb: hexToRgb01(accentHex),
    patternMode: patternToModeNumber(style.pattern),
    spatial3D: v2.spatial3D,
    microSurface: microSurfaceEnergy
  };

  const renderGraphNodes = dynamicRenderGraph.passes.map((p) => ({
    id: p.id,
    layer: `#${String(p.order).padStart(2, '0')}`,
    label: p.active ? `${p.name} — ${p.stageTr}` : `${p.name} (ATLANDI: ${p.skippedReasonTr})`,
    active: p.active,
    costMs: p.estimatedMs
  }));

  const typedSchemaV1 = buildTypedMaterialSchemaV1({
    id: `nova.${x.materialFamilyId.replace(/-/g, '.')}.v1`,
    name: config.presetName || style.nameTr,
    baseColor: config.material.tintHex,
    opacityPct: config.material.opacity,
    transmissionPct: config.material.transmission,
    thicknessPx: config.material.thickness,
    ior: config.material.ior,
    roughnessPct: config.material.roughness,
    metalnessPct: config.material.metalness,
    dispersionPct: config.material.dispersion,
    brdf: x.brdfModel,
    fresnelPct: config.lighting.fresnelStrength,
    reflectionPct: v2.reflection.intensity,
    renderTier: x.renderQualityTier
  });

  return {
    style,
    profile,
    cssVariables,
    rootAttributes,
    activeEffects,
    usedEffectBudget: usedBudget,
    budgetUtilizationPct: Math.min(100, Math.round((usedBudget / Math.max(1, effectiveBudgetCap)) * 100)),
    shaderUniforms,
    renderGraphNodes,
    dynamicRenderGraph,
    typedSchemaV1,
    resolvedBlurOverride
  };
}

/** Validate and parse imported JSON preset safely (L8 Customization Core) */
export function parseNovaPresetJson(rawJson: string): { ok: true; config: NovaVisualConfig } | { ok: false; errorTr: string } {
  try {
    const parsed = JSON.parse(rawJson);
    const candidate = parsed?.config || parsed;
    if (!candidate || typeof candidate !== 'object' || typeof candidate.styleId !== 'string') {
      return { ok: false, errorTr: 'Geçersiz Nova Visual Preset JSON formatı (styleId eksik).' };
    }
    if (!NOVA_VISUAL_STYLES.some((s) => s.id === candidate.styleId)) {
      return { ok: false, errorTr: `Bilinmeyen görünüm stili: ${candidate.styleId}` };
    }
    const base = createConfigFromStyle(candidate.styleId);
    const merged: NovaVisualConfig = {
      ...base,
      ...candidate,
      material: { ...base.material, ...(candidate.material || {}) },
      edge: { ...base.edge, ...(candidate.edge || {}) },
      lighting: { ...base.lighting, ...(candidate.lighting || {}) },
      depth: { ...base.depth, ...(candidate.depth || {}) },
      animation: { ...base.animation, ...(candidate.animation || {}) },
      adaptive: { ...base.adaptive, ...(candidate.adaptive || {}) },
      effects: Array.isArray(candidate.effects) ? candidate.effects : base.effects,
      v2: { ...base.v2, ...(candidate.v2 || {}) },
      x: { ...base.x, ...(candidate.x || {}) }
    };
    return { ok: true, config: merged };
  } catch {
    return { ok: false, errorTr: 'JSON ayrıştırılamadı. Sözdizimini kontrol edin.' };
  }
}

export function getCatalogSummaryStats() {
  return {
    visualStylesCount: NOVA_VISUAL_STYLES.length,
    visualEffectsCount: NOVA_VISUAL_EFFECTS.length,
    animationsCount: NOVA_ANIMATIONS.length,
    timingCurvesCount: TIMING_CURVES.length,
    qualityProfilesCount: Object.keys(NOVA_QUALITY_PROFILES).length,
    architectureLayersCount: NOVA_ARCHITECTURE_LAYERS.length
  };
}
