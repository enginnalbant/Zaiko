/**
 * NOVA VISUAL ENGINE — L3 MATERIAL CORE, L4 EFFECTS CORE & L5 MOTION CORE CATALOGS
 * Complete structured taxonomy:
 *  - 61 Visual Styles (18 Glass + 16 Physical/Material + 15 Geometric/Surface + 12 Light/Atmosphere)
 *  - 94 Composable Visual Effects across 6 independent categories
 *  - 68 Animation Styles & 11 Timing Curves across 6 motion categories
 *
 * Note: Style/effect names represent NovaOS/Zaiko's internal visual-engineering taxonomy.
 */

export type VisualStyleCategory = 'glass' | 'physical' | 'geometric' | 'atmosphere';
export type EffectCategory = 'optical' | 'light' | 'surface' | 'depth' | 'color' | 'interactive';
export type AnimationCategory = 'ui' | 'liquid' | 'physics' | 'light' | 'state';
export type TimingCurveId =
  | 'linear'
  | 'ease-in'
  | 'ease-out'
  | 'ease-in-out'
  | 'cubic-bezier'
  | 'spring'
  | 'damped-spring'
  | 'elastic'
  | 'back'
  | 'bounce'
  | 'custom';

export type RenderPathCapability = 'WebGPU' | 'WebGL2' | 'SVG' | 'CSS' | 'Canvas2D';

export interface MaterialParameters {
  opacity: number; // 0..100 %
  transparency: number; // 0..100 %
  blurRadius: number; // 0..64 px
  ior: number; // 1.00 .. 2.42 (Air=1.0, Water=1.33, Glass=1.52, Diamond=2.42)
  dispersion: number; // 0..100 %
  roughness: number; // 0..100 %
  metalness: number; // 0..100 %
  thickness: number; // 1..40 px
  transmission: number; // 0..100 %
  tintHex: string;
  tintAlpha: number; // 0..100 %
  saturation: number; // 50..280 %
}

export interface EdgeParameters {
  borderWidth: number; // 0..4 px
  borderOpacity: number; // 0..100 %
  borderColor: string;
  cornerRadius: number; // 0..40 px
  perCornerRadius: [number, number, number, number] | null;
  bevelDepth: number; // 0..100 %
  bevelAngle: number; // 0..360 deg
  edgeHighlight: number; // 0..100 %
  edgeReflection: number; // 0..100 %
  edgeGlow: number; // 0..100 %
  innerBorder: boolean;
  outerBorder: boolean;
  adaptiveBorder: boolean;
}

export interface LightingParameters {
  lightDirection: number; // 0..360 deg
  lightIntensity: number; // 0..150 %
  lightColor: string;
  lightTemperature: number; // 2700..10000 K
  reflectionIntensity: number; // 0..100 %
  reflectionBlur: number; // 0..32 px
  specularStrength: number; // 0..100 %
  highlightPosition: [number, number]; // 0..100 %, 0..100 %
  environmentMap: 'studio' | 'aurora' | 'horizon' | 'obsidian' | 'arctic' | 'sunset';
  ambientLight: number; // 0..100 %
  fresnelStrength: number; // 0..100 %
  bloomThreshold: number; // 0..100 %
}

export interface DepthParameters {
  zIndexBase: number;
  elevation: number; // 0..48 px
  layerSeparation: number; // 0..32 px
  shadowDistance: number; // 0..40 px
  shadowSpread: number; // -12..24 px
  shadowBlur: number; // 0..80 px
  parallaxStrength: number; // 0..100 %
  depthSensitivity: number; // 0..100 %
  perspective: number; // 500..2200 px
  cameraDistance: number; // 400..1800 px
  focusDistance: number; // 0..100 %
}

export interface AnimationParameters {
  animationSpeed: number; // 0.25 .. 2.5 x
  motionIntensity: number; // 0..150 %
  springStiffness: number; // 80..500
  dampingRatio: number; // 0.2..1.4
  mass: number; // 0.5..3.0
  inertia: number; // 0..100 %
  hoverSensitivity: number; // 0..100 %
  cursorTracking: boolean;
  touchSensitivity: number; // 0..100 %
  transitionDurationMs: number; // 80..900 ms
  transitionCurve: TimingCurveId;
  customBezier: [number, number, number, number];
  animationBlend: number; // 0..100 %
  motionDirection: 'up' | 'down' | 'left' | 'right' | 'radial';
  staggerMs: number;
  delayMs: number;
  repeat: number; // 0 = once, -1 = loop
  reverse: boolean;
  interruptible: boolean;
  transitionChaining: boolean;
  reducedMotion: boolean;
}

export interface SmartAdaptiveParameters {
  adaptiveOpacity: boolean;
  adaptiveBlur: boolean;
  dynamicContrast: boolean;
  wallpaperAwareness: boolean;
  ambientLightAwareness: boolean;
  contextualMaterial: boolean;
  focusAwareRendering: boolean;
  performanceAwareQuality: boolean;
  powerAwareEffects: boolean;
  accessibilityAdaptation: boolean;
}

export type SurfacePatternKind =
  | 'none'
  | 'frost-grain'
  | 'satin-sheen'
  | 'opal-milk'
  | 'pearl-luster'
  | 'iridescent'
  | 'holographic'
  | 'dichroic'
  | 'brushed-metal'
  | 'liquid-chrome'
  | 'anodized'
  | 'titanium'
  | 'carbon-fiber'
  | 'ceramic'
  | 'polymer'
  | 'rubber'
  | 'diamond-facet'
  | 'ice-crystal'
  | 'water-caustic'
  | 'gel-soft'
  | 'bubble-lens'
  | 'faceted'
  | 'folded'
  | 'fractured'
  | 'neon-edge'
  | 'prism-split'
  | 'volumetric';

export type GeometryClipKind =
  | 'rounded'
  | 'sharp'
  | 'beveled'
  | 'chamfered'
  | 'convex'
  | 'concave'
  | 'organic'
  | 'sculpted'
  | 'inflated'
  | 'folded'
  | 'fractured'
  | 'faceted'
  | 'layered';

export interface VisualStyleDefinition {
  id: string;
  name: string;
  nameTr: string;
  category: VisualStyleCategory;
  characterTr: string;
  pattern: SurfacePatternKind;
  geometry: GeometryClipKind;
  recommendedEffects: string[];
  material: Partial<MaterialParameters>;
  edge?: Partial<EdgeParameters>;
  lighting?: Partial<LightingParameters>;
  depth?: Partial<DepthParameters>;
  swatchGradient: string;
}

export interface VisualEffectDefinition {
  id: string;
  name: string;
  nameTr: string;
  category: EffectCategory;
  descriptionTr: string;
  gpuCost: number; // 1..15 units toward profile budget
  minQuality: 'eco' | 'balanced' | 'high' | 'ultra';
  renderPaths: RenderPathCapability[];
  defaultIntensity: number; // 0..100
  cssClass?: string;
}

export interface AnimationDefinition {
  id: string;
  name: string;
  nameTr: string;
  category: AnimationCategory;
  usageTr: string;
  cssClass: string;
  defaultDurationMs: number;
  physicsDriven?: boolean;
}

export interface StateChoreographyEntry {
  stateId: string;
  labelTr: string;
  animationName: string;
  animationId: string;
  durationMs: number;
  curve: TimingCurveId;
}

/* ============================================================================
   1. VISUAL STYLES CATALOG — 61 COMPLETE STYLES ACROSS 4 CATEGORIES
   ============================================================================ */
export const VISUAL_STYLE_CATEGORIES: Array<{ id: VisualStyleCategory; titleTr: string; subtitleTr: string }> = [
  { id: 'glass', titleTr: 'A. Cam Tabanlı Stiller', subtitleTr: '18 optik, buzlu, kristal ve prizmatik cam materyali' },
  { id: 'physical', titleTr: 'B. Fiziksel Materyaller', subtitleTr: '16 metal, seramik, karbon, elmas, buz, su ve polimer yüzeyi' },
  { id: 'geometric', titleTr: 'C. Geometrik & Yüzey Stilleri', subtitleTr: '15 eğimli, kesik köşeli, dışbükey, fasetli ve heykel form' },
  { id: 'atmosphere', titleTr: 'D. Işık & Atmosfer Stilleri', subtitleTr: '12 neon, aurora, prizma, kostik ve hacimsel ışık karakteri' }
];

export const NOVA_VISUAL_STYLES: VisualStyleDefinition[] = [
  // ---- A. GLASS-BASED STYLES (18) ----
  {
    id: 'frosted-glass',
    name: 'Frosted Glass',
    nameTr: 'Buzlu Cam',
    category: 'glass',
    characterTr: 'Buzlu, yumuşak bulanık ve dengeli ışık dağılımlı cam',
    pattern: 'frost-grain',
    geometry: 'rounded',
    recommendedEffects: ['gaussian-blur', 'fresnel', 'specular-highlight', 'soft-shadow', 'cursor-spotlight'],
    material: { opacity: 48, transparency: 52, blurRadius: 28, ior: 1.5, dispersion: 12, roughness: 36, metalness: 0, thickness: 12, transmission: 74, saturation: 180 },
    edge: { borderWidth: 1, borderOpacity: 24, cornerRadius: 22, bevelDepth: 35, edgeHighlight: 56 },
    lighting: { specularStrength: 58, fresnelStrength: 54 },
    swatchGradient: 'linear-gradient(135deg, rgba(255,255,255,0.42), rgba(148,163,184,0.22))'
  },
  {
    id: 'clear-glass',
    name: 'Clear Glass',
    nameTr: 'Berrak Cam',
    category: 'glass',
    characterTr: 'Yüksek ışık geçirgenlikli, ultra berrak ve şeffaf cam',
    pattern: 'none',
    geometry: 'rounded',
    recommendedEffects: ['refraction', 'fresnel', 'rim-lighting', 'reflection', 'contact-shadow'],
    material: { opacity: 16, transparency: 84, blurRadius: 6, ior: 1.52, dispersion: 18, roughness: 4, metalness: 0, thickness: 16, transmission: 94, saturation: 150 },
    edge: { borderWidth: 1, borderOpacity: 36, cornerRadius: 24, bevelDepth: 55, edgeHighlight: 78 },
    lighting: { specularStrength: 82, fresnelStrength: 74 },
    swatchGradient: 'linear-gradient(135deg, rgba(255,255,255,0.28), rgba(56,189,248,0.12))'
  },
  {
    id: 'crystal-glass',
    name: 'Crystal Glass',
    nameTr: 'Kristal Cam',
    category: 'glass',
    characterTr: 'Keskin kenar yansımalı, yüksek kırılma indisli kristal cam',
    pattern: 'diamond-facet',
    geometry: 'beveled',
    recommendedEffects: ['refraction', 'dispersion', 'chromatic-aberration', 'rim-lighting', 'hdr-highlight'],
    material: { opacity: 32, transparency: 68, blurRadius: 12, ior: 1.78, dispersion: 52, roughness: 6, metalness: 6, thickness: 20, transmission: 88, saturation: 210 },
    edge: { borderWidth: 1.5, borderOpacity: 52, cornerRadius: 18, bevelDepth: 72, edgeHighlight: 92, edgeReflection: 84 },
    lighting: { specularStrength: 94, fresnelStrength: 88 },
    swatchGradient: 'linear-gradient(135deg, #e0f2fe, #38bdf8 48%, #ffffff)'
  },
  {
    id: 'smoked-glass',
    name: 'Smoked Glass',
    nameTr: 'Füme Cam',
    category: 'glass',
    characterTr: 'Koyu füme tonlu, yüksek okunabilirlikli mimari cam',
    pattern: 'none',
    geometry: 'rounded',
    recommendedEffects: ['surface-blur', 'inner-shadow', 'rim-lighting', 'ambient-occlusion'],
    material: { opacity: 72, transparency: 28, blurRadius: 30, ior: 1.52, dispersion: 8, roughness: 24, metalness: 8, thickness: 14, transmission: 42, tintHex: '#0b0f18', tintAlpha: 68, saturation: 130 },
    edge: { borderWidth: 1, borderOpacity: 20, cornerRadius: 20, bevelDepth: 28, edgeHighlight: 38 },
    lighting: { specularStrength: 44, fresnelStrength: 48 },
    swatchGradient: 'linear-gradient(135deg, #1e293b, #090d16)'
  },
  {
    id: 'satin-glass',
    name: 'Satin Glass',
    nameTr: 'Saten Cam',
    category: 'glass',
    characterTr: 'İpeksi saten doku, yumuşak difüz ışık ve zarif parlaklık',
    pattern: 'satin-sheen',
    geometry: 'rounded',
    recommendedEffects: ['dual-kawase-blur', 'soft-light-diffusion', 'microfacet-roughness', 'soft-shadow'],
    material: { opacity: 58, transparency: 42, blurRadius: 34, ior: 1.48, dispersion: 6, roughness: 48, metalness: 4, thickness: 10, transmission: 64, saturation: 155 },
    edge: { borderWidth: 1, borderOpacity: 28, cornerRadius: 24, edgeHighlight: 52 },
    lighting: { specularStrength: 46, reflectionBlur: 18 },
    swatchGradient: 'linear-gradient(135deg, rgba(241,245,249,0.55), rgba(203,213,225,0.28))'
  },
  {
    id: 'matte-glass',
    name: 'Matte Glass',
    nameTr: 'Mat Cam',
    category: 'glass',
    characterTr: 'Yüksek pürüzlülük, düşük yansıma ve ultra hafif GPU maliyeti',
    pattern: 'none',
    geometry: 'rounded',
    recommendedEffects: ['noise', 'contact-shadow', 'ambient-occlusion'],
    material: { opacity: 86, transparency: 14, blurRadius: 10, ior: 1.44, dispersion: 0, roughness: 82, metalness: 0, thickness: 8, transmission: 24, saturation: 112 },
    edge: { borderWidth: 1, borderOpacity: 18, cornerRadius: 18, edgeHighlight: 18 },
    lighting: { specularStrength: 16, fresnelStrength: 18 },
    swatchGradient: 'linear-gradient(135deg, #475569, #334155)'
  },
  {
    id: 'glossy-glass',
    name: 'Glossy Glass',
    nameTr: 'Parlak Cam',
    category: 'glass',
    characterTr: 'Cilalı parlak üst katman ve keskin speküler yansıma bandı',
    pattern: 'none',
    geometry: 'rounded',
    recommendedEffects: ['specular-highlight', 'reflection', 'light-sweep', 'fresnel'],
    material: { opacity: 38, transparency: 62, blurRadius: 18, ior: 1.56, dispersion: 16, roughness: 8, metalness: 6, thickness: 16, transmission: 82, saturation: 215 },
    edge: { borderWidth: 1.2, borderOpacity: 44, cornerRadius: 24, bevelDepth: 48, edgeHighlight: 88 },
    lighting: { specularStrength: 92, reflectionIntensity: 78, fresnelStrength: 72 },
    swatchGradient: 'linear-gradient(135deg, rgba(255,255,255,0.68), rgba(255,255,255,0.12) 48%, rgba(14,165,233,0.32))'
  },
  {
    id: 'polished-glass',
    name: 'Polished Glass',
    nameTr: 'Cilalı Optik Cam',
    category: 'glass',
    characterTr: 'Ayna pürüzsüzlüğünde yoğun cilalı yüksek hassasiyetli cam',
    pattern: 'none',
    geometry: 'rounded',
    recommendedEffects: ['environment-reflection', 'specular-highlight', 'refraction', 'hdr-highlight'],
    material: { opacity: 30, transparency: 70, blurRadius: 14, ior: 1.6, dispersion: 22, roughness: 2, metalness: 10, thickness: 18, transmission: 86, saturation: 225 },
    edge: { borderWidth: 1.2, borderOpacity: 48, cornerRadius: 22, bevelDepth: 56, edgeHighlight: 94 },
    lighting: { specularStrength: 96, reflectionIntensity: 88, reflectionBlur: 2 },
    swatchGradient: 'linear-gradient(145deg, #f8fafc, #94a3b8 45%, #0f172a)'
  },
  {
    id: 'tinted-glass',
    name: 'Tinted Glass',
    nameTr: 'Renk Tonlu Cam',
    category: 'glass',
    characterTr: 'Zengin renk pigmentiyle boyanmış transparan mimari cam',
    pattern: 'none',
    geometry: 'rounded',
    recommendedEffects: ['color-tint', 'refraction', 'soft-shadow', 'rim-lighting'],
    material: { opacity: 46, transparency: 54, blurRadius: 20, ior: 1.52, dispersion: 14, roughness: 16, metalness: 0, thickness: 14, transmission: 72, tintHex: '#9f1239', tintAlpha: 38, saturation: 210 },
    edge: { borderWidth: 1, borderOpacity: 32, cornerRadius: 22, edgeHighlight: 64 },
    swatchGradient: 'linear-gradient(135deg, rgba(225,29,72,0.58), rgba(136,19,55,0.38))'
  },
  {
    id: 'gradient-glass',
    name: 'Gradient Glass',
    nameTr: 'Renk Geçişli Cam',
    category: 'glass',
    characterTr: 'Çok tonlu renk geçişi taşıyan akışkan gradyan cam',
    pattern: 'iridescent',
    geometry: 'rounded',
    recommendedEffects: ['gradient-mapping', 'surface-blur', 'light-sweep', 'bloom'],
    material: { opacity: 44, transparency: 56, blurRadius: 24, ior: 1.5, dispersion: 24, roughness: 18, metalness: 4, thickness: 14, transmission: 76, saturation: 230 },
    edge: { borderWidth: 1, borderOpacity: 36, cornerRadius: 24, edgeHighlight: 72 },
    swatchGradient: 'linear-gradient(135deg, #f43f5e, #0ea5e9 55%, #10b981)'
  },
  {
    id: 'opal-glass',
    name: 'Opal Glass',
    nameTr: 'Opal Sütlü Cam',
    category: 'glass',
    characterTr: 'Yarı opak sütlü doku ve alt-yüzey ışık saçılımı (SSS)',
    pattern: 'opal-milk',
    geometry: 'rounded',
    recommendedEffects: ['subsurface-scattering', 'soft-light-diffusion', 'inner-glow', 'gaussian-blur'],
    material: { opacity: 74, transparency: 26, blurRadius: 36, ior: 1.46, dispersion: 10, roughness: 42, metalness: 0, thickness: 22, transmission: 48, tintHex: '#f8fafc', tintAlpha: 45, saturation: 135 },
    edge: { borderWidth: 1, borderOpacity: 40, cornerRadius: 24, edgeHighlight: 62 },
    swatchGradient: 'linear-gradient(135deg, #f8fafc, #e2e8f0 60%, #fde68a)'
  },
  {
    id: 'pearl-glass',
    name: 'Pearl Glass',
    nameTr: 'Sedefli Cam',
    category: 'glass',
    characterTr: 'İnce sedef parlaklığı ve sıcak-soğuk mikro yansıma geçişi',
    pattern: 'pearl-luster',
    geometry: 'rounded',
    recommendedEffects: ['iridescence', 'subsurface-scattering', 'specular-highlight', 'soft-light-diffusion'],
    material: { opacity: 62, transparency: 38, blurRadius: 26, ior: 1.54, dispersion: 34, roughness: 22, metalness: 18, thickness: 16, transmission: 62, saturation: 175 },
    edge: { borderWidth: 1, borderOpacity: 46, cornerRadius: 24, edgeHighlight: 78 },
    swatchGradient: 'linear-gradient(135deg, #fef3c7, #e0f2fe 50%, #fbcfe8)'
  },
  {
    id: 'iridescent-glass',
    name: 'Iridescent Glass',
    nameTr: 'Yanardöner Cam',
    category: 'glass',
    characterTr: 'Bakış ve ışık açısına göre renk değiştiren ince film girişimi',
    pattern: 'iridescent',
    geometry: 'rounded',
    recommendedEffects: ['iridescence', 'fresnel', 'chromatic-aberration', 'spectral-highlight', 'cursor-reflection'],
    material: { opacity: 38, transparency: 62, blurRadius: 20, ior: 1.62, dispersion: 66, roughness: 12, metalness: 24, thickness: 18, transmission: 78, saturation: 245 },
    edge: { borderWidth: 1.4, borderOpacity: 58, cornerRadius: 22, edgeHighlight: 86, edgeGlow: 42 },
    swatchGradient: 'linear-gradient(135deg, #06b6d4, #ec4899 50%, #f59e0b)'
  },
  {
    id: 'holographic-glass',
    name: 'Holographic Glass',
    nameTr: 'Holografik Cam',
    category: 'glass',
    characterTr: 'Prizmatik gökkuşağı kırınımlı holografik folyo yüzeyi',
    pattern: 'holographic',
    geometry: 'rounded',
    recommendedEffects: ['rainbow-dispersion', 'iridescence', 'light-sweep', 'prism-split', 'cursor-spotlight'],
    material: { opacity: 40, transparency: 60, blurRadius: 18, ior: 1.7, dispersion: 82, roughness: 10, metalness: 38, thickness: 16, transmission: 74, saturation: 260 },
    edge: { borderWidth: 1.5, borderOpacity: 62, cornerRadius: 22, edgeHighlight: 92, edgeGlow: 55 },
    swatchGradient: 'linear-gradient(135deg, #22d3ee, #f472b6 36%, #facc15 70%, #34d399)'
  },
  {
    id: 'dichroic-glass',
    name: 'Dichroic Glass',
    nameTr: 'Dikroik Cam',
    category: 'glass',
    characterTr: 'Geçen ve yansıyan ışıkta iki zıt renk üreten optik filtre camı',
    pattern: 'dichroic',
    geometry: 'beveled',
    recommendedEffects: ['polarization', 'prism-split', 'fresnel', 'refraction', 'dynamic-reflection'],
    material: { opacity: 36, transparency: 64, blurRadius: 14, ior: 1.66, dispersion: 74, roughness: 8, metalness: 20, thickness: 18, transmission: 82, saturation: 240 },
    edge: { borderWidth: 1.5, borderOpacity: 56, cornerRadius: 20, bevelDepth: 62, edgeGlow: 48 },
    swatchGradient: 'linear-gradient(135deg, #f97316, #06b6d4)'
  },
  {
    id: 'ceramic-glass',
    name: 'Ceramic Glass',
    nameTr: 'Seramik Cam',
    category: 'glass',
    characterTr: 'Yarı mat pürüzsüz seramik sırlı yüksek yoğunluklu cam',
    pattern: 'ceramic',
    geometry: 'rounded',
    recommendedEffects: ['subsurface-scattering', 'soft-shadow', 'microfacet-roughness'],
    material: { opacity: 78, transparency: 22, blurRadius: 24, ior: 1.54, dispersion: 4, roughness: 34, metalness: 6, thickness: 16, transmission: 34, saturation: 125 },
    edge: { borderWidth: 1, borderOpacity: 30, cornerRadius: 20, edgeHighlight: 48 },
    swatchGradient: 'linear-gradient(135deg, #e2e8f0, #94a3b8)'
  },
  {
    id: 'liquid-glass',
    name: 'Liquid Glass',
    nameTr: 'Sıvı Cam (Liquid Glass)',
    category: 'glass',
    characterTr: 'Akışkan kenar kırılımı, Snell mercek bükülmesi ve yay fiziği',
    pattern: 'none',
    geometry: 'convex',
    recommendedEffects: ['refraction', 'lensing', 'chromatic-aberration', 'fresnel', 'rim-lighting', 'cursor-spotlight', 'click-compression'],
    material: { opacity: 42, transparency: 58, blurRadius: 20, ior: 1.52, dispersion: 32, roughness: 8, metalness: 0, thickness: 22, transmission: 88, saturation: 195 },
    edge: { borderWidth: 1.2, borderOpacity: 36, cornerRadius: 26, bevelDepth: 64, edgeHighlight: 84, edgeReflection: 76 },
    lighting: { specularStrength: 86, fresnelStrength: 82 },
    swatchGradient: 'linear-gradient(135deg, rgba(225,70,88,0.62), rgba(56,189,248,0.42), rgba(255,255,255,0.45))'
  },
  {
    id: 'optical-glass',
    name: 'Optical Glass',
    nameTr: 'Optik Mercek Camı',
    category: 'glass',
    characterTr: 'Hassas büyüteç, derinlik kırılımı ve minimal bulanıklık odaklı',
    pattern: 'none',
    geometry: 'convex',
    recommendedEffects: ['depth-refraction', 'magnification', 'lensing', 'chromatic-aberration', 'interactive-lens'],
    material: { opacity: 22, transparency: 78, blurRadius: 4, ior: 1.72, dispersion: 48, roughness: 2, metalness: 0, thickness: 28, transmission: 96, saturation: 170 },
    edge: { borderWidth: 1.2, borderOpacity: 44, cornerRadius: 28, bevelDepth: 78, edgeHighlight: 88 },
    lighting: { specularStrength: 90, fresnelStrength: 86 },
    swatchGradient: 'linear-gradient(135deg, rgba(255,255,255,0.45), rgba(14,165,233,0.28))'
  },

  // ---- B. PHYSICAL & MATERIAL STYLES (16) ----
  {
    id: 'metallic-glass',
    name: 'Metallic Glass',
    nameTr: 'Metalik Cam',
    category: 'physical',
    characterTr: 'Yarı saydam cam derinliği ile metalik yansımanın hibrit birleşimi',
    pattern: 'brushed-metal',
    geometry: 'beveled',
    recommendedEffects: ['environment-reflection', 'fresnel', 'rim-lighting', 'specular-highlight'],
    material: { opacity: 64, transparency: 36, blurRadius: 22, ior: 1.85, dispersion: 14, roughness: 24, metalness: 68, thickness: 14, transmission: 44, saturation: 145 },
    edge: { borderWidth: 1.4, borderOpacity: 48, cornerRadius: 18, bevelDepth: 48, edgeHighlight: 82 },
    swatchGradient: 'linear-gradient(135deg, #cbd5e1, #475569 50%, #0f172a)'
  },
  {
    id: 'liquid-chrome',
    name: 'Liquid Chrome',
    nameTr: 'Akışkan Krom',
    category: 'physical',
    characterTr: 'Ayna parlaklığında akışkan sıvı metal yansıması',
    pattern: 'liquid-chrome',
    geometry: 'organic',
    recommendedEffects: ['environment-reflection', 'dynamic-reflection', 'hdr-highlight', 'liquid-displacement'],
    material: { opacity: 82, transparency: 18, blurRadius: 8, ior: 2.1, dispersion: 22, roughness: 4, metalness: 98, thickness: 16, transmission: 18, saturation: 120 },
    edge: { borderWidth: 1.5, borderOpacity: 72, cornerRadius: 26, edgeHighlight: 98, edgeReflection: 96 },
    lighting: { specularStrength: 100, reflectionIntensity: 98, fresnelStrength: 92 },
    swatchGradient: 'linear-gradient(135deg, #ffffff, #94a3b8 32%, #1e293b 62%, #f1f5f9)'
  },
  {
    id: 'brushed-metal',
    name: 'Brushed Metal',
    nameTr: 'Fırçalanmış Metal',
    category: 'physical',
    characterTr: 'Yatay mikro fırça çizgili anizotropik alüminyum yüzeyi',
    pattern: 'brushed-metal',
    geometry: 'sharp',
    recommendedEffects: ['micro-scratches', 'microfacet-roughness', 'directional-shadow', 'rim-lighting'],
    material: { opacity: 88, transparency: 12, blurRadius: 12, ior: 1.9, dispersion: 0, roughness: 36, metalness: 88, thickness: 10, transmission: 10, saturation: 105 },
    edge: { borderWidth: 1, borderOpacity: 44, cornerRadius: 12, edgeHighlight: 72 },
    swatchGradient: 'repeating-linear-gradient(90deg, #64748b 0px, #94a3b8 2px, #475569 4px)'
  },
  {
    id: 'anodized-metal',
    name: 'Anodized Metal',
    nameTr: 'Eloksallı Metal',
    category: 'physical',
    characterTr: 'İnce renkli oksit kaplamalı mat-metalik endüstriyel yüzey',
    pattern: 'anodized',
    geometry: 'chamfered',
    recommendedEffects: ['microfacet-roughness', 'edge-glow', 'contact-shadow'],
    material: { opacity: 86, transparency: 14, blurRadius: 14, ior: 1.75, dispersion: 4, roughness: 42, metalness: 76, thickness: 10, transmission: 12, tintHex: '#1e3a5f', tintAlpha: 55, saturation: 140 },
    edge: { borderWidth: 1, borderOpacity: 36, cornerRadius: 14, edgeHighlight: 60 },
    swatchGradient: 'linear-gradient(135deg, #334155, #1e3a5f 55%, #0f172a)'
  },
  {
    id: 'titanium',
    name: 'Titanium',
    nameTr: 'Titanyum Yüzey',
    category: 'physical',
    characterTr: 'Sıcak gri havacılık sınıfı saten titanyum gövde',
    pattern: 'titanium',
    geometry: 'beveled',
    recommendedEffects: ['microfacet-roughness', 'specular-highlight', 'ambient-occlusion', 'rim-lighting'],
    material: { opacity: 88, transparency: 12, blurRadius: 14, ior: 1.95, dispersion: 0, roughness: 32, metalness: 84, thickness: 12, transmission: 10, tintHex: '#6b6a65', tintAlpha: 45, saturation: 100 },
    edge: { borderWidth: 1.2, borderOpacity: 46, cornerRadius: 18, bevelDepth: 42, edgeHighlight: 70 },
    swatchGradient: 'linear-gradient(135deg, #a8a29e, #57534e 55%, #292524)'
  },
  {
    id: 'ceramic',
    name: 'Ceramic',
    nameTr: 'Seramik',
    category: 'physical',
    characterTr: 'Sırlı, tok, pürüzsüz ve derin gölgeli teknik seramik',
    pattern: 'ceramic',
    geometry: 'rounded',
    recommendedEffects: ['soft-shadow', 'specular-highlight', 'subsurface-scattering'],
    material: { opacity: 92, transparency: 8, blurRadius: 12, ior: 1.56, dispersion: 0, roughness: 18, metalness: 4, thickness: 14, transmission: 10, saturation: 115 },
    edge: { borderWidth: 1, borderOpacity: 34, cornerRadius: 22, edgeHighlight: 64 },
    swatchGradient: 'linear-gradient(135deg, #f1f5f9, #cbd5e1)'
  },
  {
    id: 'porcelain',
    name: 'Porcelain',
    nameTr: 'Porselen',
    category: 'physical',
    characterTr: 'İnce ışık geçirgen sıcak porselen cila yüzeyi',
    pattern: 'opal-milk',
    geometry: 'rounded',
    recommendedEffects: ['subsurface-scattering', 'soft-light-diffusion', 'contact-shadow'],
    material: { opacity: 90, transparency: 10, blurRadius: 16, ior: 1.52, dispersion: 4, roughness: 14, metalness: 0, thickness: 12, transmission: 18, tintHex: '#faf8f5', tintAlpha: 72, saturation: 110 },
    edge: { borderWidth: 1, borderOpacity: 40, cornerRadius: 24, edgeHighlight: 72 },
    swatchGradient: 'linear-gradient(135deg, #ffffff, #f5f5f4 60%, #e7e5e4)'
  },
  {
    id: 'carbon-fiber',
    name: 'Carbon Fiber',
    nameTr: 'Karbon Fiber',
    category: 'physical',
    characterTr: 'Çapraz dokumalı karbon örgü ve vernikli şeffaf üst katman',
    pattern: 'carbon-fiber',
    geometry: 'chamfered',
    recommendedEffects: ['bump-mapping', 'specular-highlight', 'rim-lighting', 'hard-shadow'],
    material: { opacity: 92, transparency: 8, blurRadius: 8, ior: 1.62, dispersion: 0, roughness: 28, metalness: 42, thickness: 10, transmission: 8, tintHex: '#0f1218', tintAlpha: 82, saturation: 110 },
    edge: { borderWidth: 1.2, borderOpacity: 30, cornerRadius: 14, bevelDepth: 36, edgeHighlight: 62 },
    swatchGradient: 'repeating-linear-gradient(45deg, #18181b 0 4px, #27272a 4px 8px)'
  },
  {
    id: 'soft-polymer',
    name: 'Soft Polymer',
    nameTr: 'Yumuşak Polimer',
    category: 'physical',
    characterTr: 'Esnek, dokunmatik ve yumuşak ışık emilimli polimer gövde',
    pattern: 'polymer',
    geometry: 'inflated',
    recommendedEffects: ['subsurface-scattering', 'click-compression', 'soft-shadow'],
    material: { opacity: 84, transparency: 16, blurRadius: 20, ior: 1.46, dispersion: 0, roughness: 54, metalness: 0, thickness: 18, transmission: 22, saturation: 135 },
    edge: { borderWidth: 1, borderOpacity: 22, cornerRadius: 28, edgeHighlight: 42 },
    swatchGradient: 'linear-gradient(135deg, #64748b, #334155)'
  },
  {
    id: 'rubberized',
    name: 'Rubberized',
    nameTr: 'Kauçuk Dokulu',
    category: 'physical',
    characterTr: 'Kaymaz mikro tanecikli, mat ve darbe emici kauçuk yüzey',
    pattern: 'rubber',
    geometry: 'rounded',
    recommendedEffects: ['noise', 'film-grain', 'contact-shadow', 'inner-shadow'],
    material: { opacity: 94, transparency: 6, blurRadius: 4, ior: 1.42, dispersion: 0, roughness: 88, metalness: 0, thickness: 12, transmission: 4, tintHex: '#18181b', tintAlpha: 86, saturation: 95 },
    edge: { borderWidth: 1, borderOpacity: 16, cornerRadius: 18, edgeHighlight: 14 },
    swatchGradient: 'linear-gradient(135deg, #27272a, #09090b)'
  },
  {
    id: 'acrylic',
    name: 'Acrylic',
    nameTr: 'Akrilik (Fluent)',
    category: 'physical',
    characterTr: 'Mikro gürültü dokulu, derin bulanıklıklı masaüstü akrilik panel',
    pattern: 'frost-grain',
    geometry: 'rounded',
    recommendedEffects: ['gaussian-blur', 'noise', 'ambient-color-sampling', 'soft-shadow'],
    material: { opacity: 56, transparency: 44, blurRadius: 38, ior: 1.49, dispersion: 6, roughness: 26, metalness: 0, thickness: 10, transmission: 66, saturation: 170 },
    edge: { borderWidth: 1, borderOpacity: 24, cornerRadius: 16, edgeHighlight: 46 },
    swatchGradient: 'linear-gradient(135deg, rgba(255,255,255,0.34), rgba(148,163,184,0.18))'
  },
  {
    id: 'diamond',
    name: 'Diamond',
    nameTr: 'Elmas Kırılımı',
    category: 'physical',
    characterTr: 'IOR 2.42 ultra yüksek kırılma ve ateşli prizmatik dispersiyon',
    pattern: 'diamond-facet',
    geometry: 'faceted',
    recommendedEffects: ['refraction', 'dispersion', 'prism-split', 'caustics', 'hdr-highlight', 'internal-reflection'],
    material: { opacity: 28, transparency: 72, blurRadius: 8, ior: 2.42, dispersion: 92, roughness: 2, metalness: 14, thickness: 26, transmission: 92, saturation: 250 },
    edge: { borderWidth: 1.6, borderOpacity: 74, cornerRadius: 14, bevelDepth: 88, edgeHighlight: 100, edgeGlow: 62 },
    lighting: { specularStrength: 100, fresnelStrength: 98, bloomThreshold: 38 },
    swatchGradient: 'linear-gradient(135deg, #ffffff, #bae6fd 35%, #f472b6 70%, #ffffff)'
  },
  {
    id: 'ice',
    name: 'Ice',
    nameTr: 'Buz Yüzeyi',
    category: 'physical',
    characterTr: 'Kristal don desenli, soğuk mavi kırılımlı yarı saydam buz',
    pattern: 'ice-crystal',
    geometry: 'fractured',
    recommendedEffects: ['frost', 'ice-crystals', 'refraction', 'subsurface-scattering', 'inner-glow'],
    material: { opacity: 52, transparency: 48, blurRadius: 24, ior: 1.31, dispersion: 28, roughness: 34, metalness: 0, thickness: 24, transmission: 76, tintHex: '#bae6fd', tintAlpha: 32, saturation: 165 },
    edge: { borderWidth: 1.2, borderOpacity: 54, cornerRadius: 16, edgeHighlight: 86 },
    swatchGradient: 'linear-gradient(135deg, #e0f2fe, #7dd3fc 52%, #0284c7)'
  },
  {
    id: 'water',
    name: 'Water',
    nameTr: 'Su Yüzeyi',
    category: 'physical',
    characterTr: 'Dalgalanan yüzey gerilimi, kostik ışıklar ve IOR 1.33 kırılım',
    pattern: 'water-caustic',
    geometry: 'organic',
    recommendedEffects: ['refraction', 'caustics', 'ripple', 'surface-waves', 'water-droplets', 'liquid-displacement'],
    material: { opacity: 24, transparency: 76, blurRadius: 6, ior: 1.33, dispersion: 24, roughness: 4, metalness: 0, thickness: 26, transmission: 94, tintHex: '#38bdf8', tintAlpha: 20, saturation: 185 },
    edge: { borderWidth: 1, borderOpacity: 42, cornerRadius: 30, bevelDepth: 60, edgeHighlight: 88 },
    swatchGradient: 'linear-gradient(135deg, #38bdf8, #0284c7 60%, #0ea5e9)'
  },
  {
    id: 'gel',
    name: 'Gel',
    nameTr: 'Jel Materyali',
    category: 'physical',
    characterTr: 'Yumuşak hacimli, esnek alt-yüzey ışıklı şeffaf jel',
    pattern: 'gel-soft',
    geometry: 'inflated',
    recommendedEffects: ['subsurface-scattering', 'lensing', 'click-compression', 'inner-glow'],
    material: { opacity: 44, transparency: 56, blurRadius: 18, ior: 1.42, dispersion: 16, roughness: 16, metalness: 0, thickness: 30, transmission: 82, tintHex: '#10b981', tintAlpha: 28, saturation: 205 },
    edge: { borderWidth: 1, borderOpacity: 36, cornerRadius: 32, bevelDepth: 72, edgeHighlight: 76 },
    swatchGradient: 'linear-gradient(135deg, #34d399, #059669)'
  },
  {
    id: 'silicone',
    name: 'Silicone',
    nameTr: 'Silikon Yüzey',
    category: 'physical',
    characterTr: 'Kadifemsi yarı saydam yumuşak silikon dokusu',
    pattern: 'polymer',
    geometry: 'rounded',
    recommendedEffects: ['subsurface-scattering', 'soft-light-diffusion', 'click-compression'],
    material: { opacity: 76, transparency: 24, blurRadius: 26, ior: 1.41, dispersion: 4, roughness: 62, metalness: 0, thickness: 18, transmission: 34, saturation: 130 },
    edge: { borderWidth: 1, borderOpacity: 24, cornerRadius: 24, edgeHighlight: 36 },
    swatchGradient: 'linear-gradient(135deg, #94a3b8, #475569)'
  },

  // ---- C. GEOMETRIC & SURFACE STYLES (15) ----
  {
    id: 'beveled-glass',
    name: 'Beveled',
    nameTr: 'Eğimli Kenar (Beveled)',
    category: 'geometric',
    characterTr: '45° pahlı optik cam kenarları ve çift speküler kırılım çizgisi',
    pattern: 'none',
    geometry: 'beveled',
    recommendedEffects: ['refraction', 'rim-lighting', 'specular-highlight', 'directional-shadow'],
    material: { opacity: 44, transparency: 56, blurRadius: 20, ior: 1.56, dispersion: 28, roughness: 12, metalness: 4, thickness: 20, transmission: 80, saturation: 185 },
    edge: { borderWidth: 2, borderOpacity: 48, cornerRadius: 18, bevelDepth: 80, bevelAngle: 45, edgeHighlight: 90 },
    swatchGradient: 'linear-gradient(135deg, rgba(255,255,255,0.55), rgba(30,41,59,0.5))'
  },
  {
    id: 'chamfered-glass',
    name: 'Chamfered',
    nameTr: 'Kesik Köşe (Chamfered)',
    category: 'geometric',
    characterTr: 'Mimari sekizgen kesik köşeli endüstriyel cam panel',
    pattern: 'none',
    geometry: 'chamfered',
    recommendedEffects: ['edge-glow', 'rim-lighting', 'hard-shadow'],
    material: { opacity: 50, transparency: 50, blurRadius: 20, ior: 1.54, dispersion: 16, roughness: 16, metalness: 12, thickness: 14, transmission: 72, saturation: 170 },
    edge: { borderWidth: 1.5, borderOpacity: 44, cornerRadius: 6, bevelDepth: 65, edgeHighlight: 76 },
    swatchGradient: 'linear-gradient(135deg, #38bdf8, #1e293b)'
  },
  {
    id: 'rounded-glass',
    name: 'Rounded Glass',
    nameTr: 'Yuvarlatılmış Cam',
    category: 'geometric',
    characterTr: 'Sürekli eğrilikli cömert yuvarlatılmış kapsül cam',
    pattern: 'none',
    geometry: 'rounded',
    recommendedEffects: ['gaussian-blur', 'soft-shadow', 'fresnel'],
    material: { opacity: 46, transparency: 54, blurRadius: 24, ior: 1.5, dispersion: 14, roughness: 16, metalness: 0, thickness: 14, transmission: 78, saturation: 180 },
    edge: { borderWidth: 1, borderOpacity: 28, cornerRadius: 32, edgeHighlight: 64 },
    swatchGradient: 'linear-gradient(135deg, #f43f5e, #fb7185)'
  },
  {
    id: 'sharp-edge-glass',
    name: 'Sharp Edge',
    nameTr: 'Keskin Kenar',
    category: 'geometric',
    characterTr: 'Ultra hassas 2px mikro köşeli teknik laboratuvar camı',
    pattern: 'none',
    geometry: 'sharp',
    recommendedEffects: ['refraction', 'contact-shadow', 'rim-lighting'],
    material: { opacity: 52, transparency: 48, blurRadius: 18, ior: 1.52, dispersion: 10, roughness: 14, metalness: 8, thickness: 10, transmission: 74, saturation: 160 },
    edge: { borderWidth: 1, borderOpacity: 42, cornerRadius: 4, edgeHighlight: 72 },
    swatchGradient: 'linear-gradient(135deg, #64748b, #0f172a)'
  },
  {
    id: 'bubble-glass',
    name: 'Bubble Glass',
    nameTr: 'Kabarcıklı Cam',
    category: 'geometric',
    characterTr: 'İçinde mikro hava kabarcıkları ve ışık boncukları taşıyan cam',
    pattern: 'bubble-lens',
    geometry: 'inflated',
    recommendedEffects: ['lensing', 'iridescence', 'specular-highlight', 'water-droplets'],
    material: { opacity: 32, transparency: 68, blurRadius: 14, ior: 1.48, dispersion: 42, roughness: 8, metalness: 0, thickness: 28, transmission: 88, saturation: 210 },
    edge: { borderWidth: 1.2, borderOpacity: 48, cornerRadius: 34, bevelDepth: 74, edgeHighlight: 92 },
    swatchGradient: 'radial-gradient(circle at 30% 30%, #ffffff, #38bdf8 55%, #ec4899)'
  },
  {
    id: 'convex-glass',
    name: 'Convex Glass',
    nameTr: 'Dışbükey Mercek',
    category: 'geometric',
    characterTr: 'Merkeze doğru şişkin dışbükey büyüteç cam formu',
    pattern: 'none',
    geometry: 'convex',
    recommendedEffects: ['magnification', 'lensing', 'refraction', 'specular-highlight'],
    material: { opacity: 36, transparency: 64, blurRadius: 14, ior: 1.62, dispersion: 30, roughness: 6, metalness: 0, thickness: 30, transmission: 90, saturation: 190 },
    edge: { borderWidth: 1.2, borderOpacity: 44, cornerRadius: 28, bevelDepth: 82, edgeHighlight: 88 },
    swatchGradient: 'radial-gradient(circle at 35% 25%, rgba(255,255,255,0.65), rgba(56,189,248,0.28))'
  },
  {
    id: 'concave-glass',
    name: 'Concave Glass',
    nameTr: 'İçbükey Cam',
    category: 'geometric',
    characterTr: 'İçe doğru oyulmuş, derin iç gölgeli içbükey cam yüzeyi',
    pattern: 'none',
    geometry: 'concave',
    recommendedEffects: ['inner-shadow', 'depth-refraction', 'ambient-occlusion', 'refraction'],
    material: { opacity: 48, transparency: 52, blurRadius: 22, ior: 1.54, dispersion: 22, roughness: 14, metalness: 0, thickness: 22, transmission: 78, saturation: 170 },
    edge: { borderWidth: 1.2, borderOpacity: 32, cornerRadius: 24, bevelDepth: 68, innerBorder: true },
    swatchGradient: 'radial-gradient(circle at 65% 70%, rgba(255,255,255,0.38), rgba(15,23,42,0.75))'
  },
  {
    id: 'faceted-glass',
    name: 'Faceted Glass',
    nameTr: 'Çok Yüzeyli Kristal',
    category: 'geometric',
    characterTr: 'Kesme taş benzeri çoklu faset yansıma düzlemleri',
    pattern: 'faceted',
    geometry: 'faceted',
    recommendedEffects: ['prism-split', 'dispersion', 'specular-highlight', 'internal-reflection'],
    material: { opacity: 38, transparency: 62, blurRadius: 12, ior: 1.88, dispersion: 64, roughness: 6, metalness: 12, thickness: 22, transmission: 84, saturation: 220 },
    edge: { borderWidth: 1.5, borderOpacity: 58, cornerRadius: 12, bevelDepth: 86, edgeHighlight: 94 },
    swatchGradient: 'conic-gradient(from 45deg, #38bdf8, #f8fafc, #6366f1, #38bdf8)'
  },
  {
    id: 'organic-glass',
    name: 'Organic Glass',
    nameTr: 'Organik Cam',
    category: 'geometric',
    characterTr: 'Asimetrik akışkan organik köşeli doğal cam silueti',
    pattern: 'water-caustic',
    geometry: 'organic',
    recommendedEffects: ['liquid-displacement', 'fresnel', 'soft-light-diffusion', 'floating-elevation'],
    material: { opacity: 40, transparency: 60, blurRadius: 22, ior: 1.48, dispersion: 26, roughness: 12, metalness: 0, thickness: 24, transmission: 84, saturation: 195 },
    edge: { borderWidth: 1, borderOpacity: 36, cornerRadius: 30, perCornerRadius: [30, 18, 34, 20] },
    swatchGradient: 'linear-gradient(135deg, #10b981, #0ea5e9)'
  },
  {
    id: 'sculpted-glass',
    name: 'Sculpted Glass',
    nameTr: 'Heykelsi Cam',
    category: 'geometric',
    characterTr: 'Derin oyma gölgeli ve yüksek kabartmalı heykelsi cam',
    pattern: 'satin-sheen',
    geometry: 'sculpted',
    recommendedEffects: ['directional-shadow', 'ambient-occlusion', 'bevel-refraction', 'rim-lighting'],
    material: { opacity: 54, transparency: 46, blurRadius: 24, ior: 1.58, dispersion: 20, roughness: 20, metalness: 6, thickness: 28, transmission: 72, saturation: 175 },
    edge: { borderWidth: 1.6, borderOpacity: 44, cornerRadius: 26, bevelDepth: 84, edgeHighlight: 86 },
    depth: { elevation: 26, shadowBlur: 44 },
    swatchGradient: 'linear-gradient(135deg, #e2e8f0, #475569)'
  },
  {
    id: 'layered-glass',
    name: 'Layered Glass',
    nameTr: 'Çok Katmanlı Cam',
    category: 'geometric',
    characterTr: 'Üst üste binmiş Z-derinlikli çift lamine cam katmanları',
    pattern: 'none',
    geometry: 'layered',
    recommendedEffects: ['multi-layer-separation', 'layer-shadow', 'parallax-depth', 'z-depth'],
    material: { opacity: 42, transparency: 58, blurRadius: 22, ior: 1.54, dispersion: 18, roughness: 14, metalness: 0, thickness: 20, transmission: 80, saturation: 185 },
    edge: { borderWidth: 1, borderOpacity: 34, cornerRadius: 22, innerBorder: true, outerBorder: true },
    depth: { elevation: 20, layerSeparation: 14, parallaxStrength: 62 },
    swatchGradient: 'linear-gradient(135deg, rgba(255,255,255,0.42), rgba(14,165,233,0.28))'
  },
  {
    id: 'floating-glass',
    name: 'Floating Glass',
    nameTr: 'Havada Asılı Cam',
    category: 'geometric',
    characterTr: 'Yüksek boşluk gölgeli ve havada süzülen uzamsal cam paneller',
    pattern: 'none',
    geometry: 'rounded',
    recommendedEffects: ['floating-elevation', 'soft-shadow', 'parallax-depth', 'fresnel'],
    material: { opacity: 40, transparency: 60, blurRadius: 26, ior: 1.5, dispersion: 16, roughness: 14, metalness: 0, thickness: 16, transmission: 82, saturation: 190 },
    depth: { elevation: 32, shadowDistance: 24, shadowBlur: 56, parallaxStrength: 54 },
    swatchGradient: 'linear-gradient(135deg, rgba(255,255,255,0.44), rgba(225,70,88,0.28))'
  },
  {
    id: 'inflated-glass',
    name: 'Inflated Glass',
    nameTr: 'Hacimli Şişkin Cam',
    category: 'geometric',
    characterTr: 'Yastık benzeri dolgun 3B hacimli ve parlak iç tepe ışıklı cam',
    pattern: 'gel-soft',
    geometry: 'inflated',
    recommendedEffects: ['lensing', 'inner-glow', 'specular-highlight', 'click-compression'],
    material: { opacity: 44, transparency: 56, blurRadius: 18, ior: 1.58, dispersion: 24, roughness: 10, metalness: 0, thickness: 36, transmission: 84, saturation: 200 },
    edge: { borderWidth: 1.4, borderOpacity: 44, cornerRadius: 34, bevelDepth: 90, edgeHighlight: 92 },
    swatchGradient: 'radial-gradient(circle at 30% 25%, #ffffff, #f43f5e 65%)'
  },
  {
    id: 'folded-glass',
    name: 'Folded Glass',
    nameTr: 'Katlanmış Cam',
    category: 'geometric',
    characterTr: 'Diyagonal kırılma hattı boyunca ışık açısı değişen katlı cam',
    pattern: 'folded',
    geometry: 'folded',
    recommendedEffects: ['reflection', 'directional-shadow', 'fresnel', 'refraction'],
    material: { opacity: 46, transparency: 54, blurRadius: 20, ior: 1.55, dispersion: 22, roughness: 14, metalness: 8, thickness: 16, transmission: 78, saturation: 180 },
    edge: { borderWidth: 1.2, borderOpacity: 38, cornerRadius: 16, bevelDepth: 55 },
    swatchGradient: 'linear-gradient(125deg, rgba(255,255,255,0.45) 49%, rgba(15,23,42,0.55) 51%)'
  },
  {
    id: 'fractured-glass',
    name: 'Fractured Glass',
    nameTr: 'Kırık Kristal Cam',
    category: 'geometric',
    characterTr: 'Keskin geometrik kırılma düzlemli yüksek kontrastlı kristal cam',
    pattern: 'fractured',
    geometry: 'fractured',
    recommendedEffects: ['distortion', 'prism-split', 'internal-reflection', 'chromatic-aberration'],
    material: { opacity: 42, transparency: 58, blurRadius: 14, ior: 1.76, dispersion: 58, roughness: 12, metalness: 10, thickness: 20, transmission: 82, saturation: 210 },
    edge: { borderWidth: 1.4, borderOpacity: 54, cornerRadius: 10, bevelDepth: 74 },
    swatchGradient: 'linear-gradient(135deg, #e2e8f0 20%, #38bdf8 50%, #0f172a 85%)'
  },

  // ---- D. LIGHT & ATMOSPHERE STYLES (12) ----
  {
    id: 'ambient-glass',
    name: 'Ambient Glass',
    nameTr: 'Ortam Işıklı Cam',
    category: 'atmosphere',
    characterTr: 'Arka plan ortam rengini yumuşakça emen uyumlu atmosfer camı',
    pattern: 'none',
    geometry: 'rounded',
    recommendedEffects: ['ambient-color-sampling', 'adaptive-wallpaper-tint', 'soft-light-diffusion', 'gaussian-blur'],
    material: { opacity: 46, transparency: 54, blurRadius: 30, ior: 1.48, dispersion: 10, roughness: 24, metalness: 0, thickness: 14, transmission: 78, saturation: 205 },
    lighting: { ambientLight: 84, reflectionIntensity: 52 },
    swatchGradient: 'linear-gradient(135deg, #38bdf8, #34d399)'
  },
  {
    id: 'neon-glass',
    name: 'Neon Glass',
    nameTr: 'Neon Işıklı Cam',
    category: 'atmosphere',
    characterTr: 'Yüksek enerjili neon kenar parıltısı ve koyu cam kontrastı',
    pattern: 'neon-edge',
    geometry: 'rounded',
    recommendedEffects: ['edge-glow', 'outer-glow', 'bloom', 'hdr-highlight', 'hover-glow'],
    material: { opacity: 56, transparency: 44, blurRadius: 24, ior: 1.54, dispersion: 26, roughness: 12, metalness: 8, thickness: 14, transmission: 66, saturation: 240 },
    edge: { borderWidth: 1.6, borderOpacity: 78, cornerRadius: 20, edgeGlow: 92, edgeHighlight: 90 },
    lighting: { bloomThreshold: 32, lightIntensity: 130 },
    swatchGradient: 'linear-gradient(135deg, #f43f5e, #06b6d4)'
  },
  {
    id: 'edge-lit-glass',
    name: 'Edge-lit Glass',
    nameTr: 'Kenar Aydınlatmalı',
    category: 'atmosphere',
    characterTr: 'İnce fiber optik kenar ışığıyla vurgulanan keskin cam levha',
    pattern: 'neon-edge',
    geometry: 'beveled',
    recommendedEffects: ['rim-lighting', 'edge-glow', 'fresnel', 'cursor-spotlight'],
    material: { opacity: 44, transparency: 56, blurRadius: 22, ior: 1.56, dispersion: 18, roughness: 14, metalness: 4, thickness: 16, transmission: 80, saturation: 190 },
    edge: { borderWidth: 1.8, borderOpacity: 82, cornerRadius: 20, edgeHighlight: 96, edgeGlow: 74 },
    swatchGradient: 'linear-gradient(135deg, #fbbf24, #f43f5e)'
  },
  {
    id: 'backlit-glass',
    name: 'Backlit Glass',
    nameTr: 'Arkadan Aydınlatmalı',
    category: 'atmosphere',
    characterTr: 'Panel arkasından yayılan yumuşak hale ve derinlik parıltısı',
    pattern: 'opal-milk',
    geometry: 'rounded',
    recommendedEffects: ['backlight', 'outer-glow', 'subsurface-scattering', 'soft-shadow'],
    material: { opacity: 58, transparency: 42, blurRadius: 28, ior: 1.5, dispersion: 12, roughness: 28, metalness: 0, thickness: 16, transmission: 72, saturation: 195 },
    edge: { borderWidth: 1, borderOpacity: 36, cornerRadius: 22, edgeGlow: 64 },
    depth: { elevation: 22, shadowBlur: 48 },
    swatchGradient: 'radial-gradient(circle, #f59e0b, #1e293b 78%)'
  },
  {
    id: 'soft-glow-glass',
    name: 'Soft Glow Glass',
    nameTr: 'Yumuşak Parıltılı',
    category: 'atmosphere',
    characterTr: 'Göz yormayan difüz iç-dış ışıltılı huzurlu cam yüzeyi',
    pattern: 'satin-sheen',
    geometry: 'rounded',
    recommendedEffects: ['glow', 'inner-glow', 'soft-light-diffusion', 'bloom'],
    material: { opacity: 50, transparency: 50, blurRadius: 32, ior: 1.48, dispersion: 10, roughness: 30, metalness: 0, thickness: 16, transmission: 74, saturation: 185 },
    lighting: { bloomThreshold: 55, lightIntensity: 112 },
    swatchGradient: 'linear-gradient(135deg, #fde68a, #f9a8d4)'
  },
  {
    id: 'aurora-glass',
    name: 'Aurora Glass',
    nameTr: 'Aurora Camı',
    category: 'atmosphere',
    characterTr: 'Kuzey ışıkları spektrumuyla beslenen canlı atmosfer camı',
    pattern: 'iridescent',
    geometry: 'rounded',
    recommendedEffects: ['ambient-color-sampling', 'iridescence', 'bloom', 'light-scattering'],
    material: { opacity: 40, transparency: 60, blurRadius: 30, ior: 1.52, dispersion: 36, roughness: 16, metalness: 4, thickness: 16, transmission: 82, saturation: 235 },
    lighting: { environmentMap: 'aurora', ambientLight: 88 },
    swatchGradient: 'linear-gradient(135deg, #10b981, #06b6d4 50%, #e11d48)'
  },
  {
    id: 'prism-glass',
    name: 'Prism Glass',
    nameTr: 'Prizma Camı',
    category: 'atmosphere',
    characterTr: 'Kenarlarda spektral prizma renk ayrışması oluşturan optik cam',
    pattern: 'prism-split',
    geometry: 'beveled',
    recommendedEffects: ['prism-split', 'dispersion', 'chromatic-aberration', 'refraction', 'rainbow-dispersion'],
    material: { opacity: 32, transparency: 68, blurRadius: 12, ior: 1.78, dispersion: 88, roughness: 6, metalness: 4, thickness: 24, transmission: 90, saturation: 245 },
    edge: { borderWidth: 1.6, borderOpacity: 60, cornerRadius: 20, bevelDepth: 82, edgeHighlight: 94 },
    swatchGradient: 'linear-gradient(135deg, #ef4444, #f59e0b, #10b981, #3b82f6)'
  },
  {
    id: 'spectral-glass',
    name: 'Spectral Glass',
    nameTr: 'Spektral Işık Camı',
    category: 'atmosphere',
    characterTr: 'Yüksek doygunluklu spektral parlama ve ışık çizgileri',
    pattern: 'holographic',
    geometry: 'rounded',
    recommendedEffects: ['spectral-highlight', 'light-streak', 'anamorphic-flare', 'chromatic-aberration'],
    material: { opacity: 36, transparency: 64, blurRadius: 18, ior: 1.68, dispersion: 78, roughness: 10, metalness: 16, thickness: 18, transmission: 84, saturation: 255 },
    swatchGradient: 'linear-gradient(135deg, #38bdf8, #f43f5e 52%, #fbbf24)'
  },
  {
    id: 'caustic-glass',
    name: 'Caustic Glass',
    nameTr: 'Kostik Işık Camı',
    category: 'atmosphere',
    characterTr: 'Cam içinden odaklanan dalgalı kostik ışık desenleri',
    pattern: 'water-caustic',
    geometry: 'convex',
    recommendedEffects: ['caustics', 'refraction', 'light-scattering', 'surface-waves'],
    material: { opacity: 34, transparency: 66, blurRadius: 14, ior: 1.58, dispersion: 40, roughness: 8, metalness: 0, thickness: 26, transmission: 88, saturation: 210 },
    swatchGradient: 'radial-gradient(circle at 25% 25%, #fef08a, #38bdf8 55%, #0f172a)'
  },
  {
    id: 'volumetric-glass',
    name: 'Volumetric Glass',
    nameTr: 'Hacimsel Işık Camı',
    category: 'atmosphere',
    characterTr: 'Derin ışık huzmeleri ve hacimsel derinlik sisli cam',
    pattern: 'volumetric',
    geometry: 'layered',
    recommendedEffects: ['volumetric-lighting', 'god-rays', 'volumetric-depth', 'light-scattering'],
    material: { opacity: 48, transparency: 52, blurRadius: 34, ior: 1.5, dispersion: 22, roughness: 24, metalness: 0, thickness: 28, transmission: 76, saturation: 195 },
    depth: { elevation: 26, parallaxStrength: 68 },
    swatchGradient: 'linear-gradient(155deg, rgba(251,191,36,0.45), rgba(14,165,233,0.35), rgba(15,23,42,0.8))'
  },
  {
    id: 'shadow-glass',
    name: 'Shadow Glass',
    nameTr: 'Gölge Odaklı Cam',
    category: 'atmosphere',
    characterTr: 'Dramatik temas gölgeleri ve mimari derinlik hiyerarşisi',
    pattern: 'none',
    geometry: 'layered',
    recommendedEffects: ['ambient-occlusion', 'contact-shadow', 'directional-shadow', 'layer-shadow', 'inner-shadow'],
    material: { opacity: 64, transparency: 36, blurRadius: 24, ior: 1.5, dispersion: 6, roughness: 26, metalness: 4, thickness: 14, transmission: 56, saturation: 140 },
    depth: { elevation: 30, shadowDistance: 26, shadowBlur: 64, shadowSpread: 4 },
    swatchGradient: 'linear-gradient(135deg, #334155, #020617)'
  },
  {
    id: 'light-reactive-glass',
    name: 'Light-reactive Glass',
    nameTr: 'Işığa Duyarlı Cam',
    category: 'atmosphere',
    characterTr: 'İmleç ve ortam ışığı konumuna göre anlık parlayan akıllı cam',
    pattern: 'none',
    geometry: 'convex',
    recommendedEffects: ['cursor-spotlight', 'cursor-reflection', 'proximity-glow', 'active-state-refraction', 'dynamic-reflection'],
    material: { opacity: 40, transparency: 60, blurRadius: 20, ior: 1.56, dispersion: 30, roughness: 10, metalness: 8, thickness: 20, transmission: 84, saturation: 205 },
    lighting: { specularStrength: 92, fresnelStrength: 86 },
    swatchGradient: 'radial-gradient(circle at 40% 30%, #ffffff, #e11d48 52%, #0f172a)'
  }
];

/* ============================================================================
   2. COMPOSABLE VISUAL EFFECTS CATALOG — 94 INDEPENDENT EFFECTS (6 CATEGORIES)
   ============================================================================ */
export const EFFECT_CATEGORIES: Array<{ id: EffectCategory; titleTr: string; countLabel: string }> = [
  { id: 'optical', titleTr: 'A. Optik Efektler', countLabel: '15 Efekt' },
  { id: 'light', titleTr: 'B. Işık Efektleri', countLabel: '19 Efekt' },
  { id: 'surface', titleTr: 'C. Yüzey Efektleri', countLabel: '20 Efekt' },
  { id: 'depth', titleTr: 'D. Derinlik & Gölge', countLabel: '14 Efekt' },
  { id: 'color', titleTr: 'E. Renk Efektleri', countLabel: '13 Efekt' },
  { id: 'interactive', titleTr: 'F. Etkileşimsel Efektler', countLabel: '13 Efekt' }
];

const mkFx = (
  id: string,
  name: string,
  nameTr: string,
  category: EffectCategory,
  descriptionTr: string,
  gpuCost: number,
  minQuality: 'eco' | 'balanced' | 'high' | 'ultra',
  renderPaths: RenderPathCapability[],
  defaultIntensity = 65
): VisualEffectDefinition => ({
  id,
  name,
  nameTr,
  category,
  descriptionTr,
  gpuCost,
  minQuality,
  renderPaths,
  defaultIntensity,
  cssClass: `nova-fx-${id}`
});

export const NOVA_VISUAL_EFFECTS: VisualEffectDefinition[] = [
  // A. Optical (15)
  mkFx('refraction', 'Refraction', 'Işık Kırılması', 'optical', 'Snell yasası (IOR) ile arka plan ışık kırılımı', 8, 'balanced', ['WebGPU', 'WebGL2', 'SVG'], 72),
  mkFx('dispersion', 'Dispersion', 'Dalga Boyu Ayrışması', 'optical', 'Renklerin dalga boyuna göre optik ayrışması', 9, 'high', ['WebGPU', 'WebGL2'], 55),
  mkFx('chromatic-aberration', 'Chromatic Aberration', 'Kromatik Sapma', 'optical', 'Kenarlarda RGB kanal kayması', 7, 'balanced', ['WebGPU', 'WebGL2', 'CSS'], 50),
  mkFx('distortion', 'Distortion', 'Optik Bozulma', 'optical', 'Arka planın mercek yüzeyine göre bükülmesi', 7, 'balanced', ['WebGPU', 'WebGL2', 'SVG'], 48),
  mkFx('displacement', 'Displacement', 'Yüzey Haritası Kayması', 'optical', 'RG normal haritasına göre piksel kaydırma', 8, 'high', ['WebGPU', 'WebGL2', 'SVG'], 60),
  mkFx('magnification', 'Magnification', 'Büyüteç Etkisi', 'optical', 'Mercek altındaki içeriği optik büyütme', 6, 'balanced', ['WebGPU', 'WebGL2'], 45),
  mkFx('lensing', 'Lensing', 'Mercek Bükülmesi', 'optical', 'Dışbükey squircle mercek profili', 8, 'balanced', ['WebGPU', 'WebGL2', 'SVG'], 68),
  mkFx('fresnel', 'Fresnel', 'Fresnel Kenar Yansıması', 'optical', 'Bakış açısına bağlı Schlick kenar yansıması', 5, 'eco', ['WebGPU', 'WebGL2', 'CSS'], 75),
  mkFx('reflection', 'Reflection', 'Yüzey Yansıması', 'optical', 'Cam üst yüzeyinde speküler yansıma', 6, 'balanced', ['WebGPU', 'WebGL2', 'CSS'], 62),
  mkFx('environment-reflection', 'Environment Reflection', 'Çevresel Yansıma', 'optical', 'Ortam haritasından küresel yansıma örneklemesi', 10, 'high', ['WebGPU', 'WebGL2'], 64),
  mkFx('internal-reflection', 'Internal Reflection', 'İç Yansıma', 'optical', 'Kalın cam içinde çoklu iç yüzey yansıması', 11, 'ultra', ['WebGPU', 'WebGL2'], 54),
  mkFx('caustics', 'Caustics', 'Kostik Desenler', 'optical', 'Işık odaklanma ve kırılım örüntüleri', 12, 'high', ['WebGPU', 'WebGL2', 'CSS'], 58),
  mkFx('polarization', 'Polarization', 'Polarizasyon', 'optical', 'Açıya duyarlı polarize ışık süzmesi', 6, 'high', ['WebGPU', 'WebGL2', 'CSS'], 50),
  mkFx('prism-split', 'Prism Split', 'Prizma Renk Ayrışması', 'optical', 'Kenar boyunca gökkuşağı prizma kırılımı', 9, 'high', ['WebGPU', 'WebGL2', 'CSS'], 60),
  mkFx('depth-refraction', 'Depth Refraction', 'Derinliğe Bağlı Kırılım', 'optical', 'Z-katman mesafesine göre değişen kırılım gücü', 10, 'ultra', ['WebGPU', 'WebGL2'], 66),

  // B. Light (19)
  mkFx('bloom', 'Bloom', 'Bloom Parlaması', 'light', 'Parlak eşik üstü alanlarda yumuşak ışık taşması', 8, 'balanced', ['WebGPU', 'WebGL2', 'CSS'], 52),
  mkFx('glow', 'Glow', 'Genel Parıltı', 'light', 'Yüzey çevresinde yumuşak ışık halesi', 4, 'eco', ['CSS', 'WebGL2'], 55),
  mkFx('inner-glow', 'Inner Glow', 'İç Parıltı', 'light', 'Cam çeperinin iç kısmında aydınlanma', 4, 'eco', ['CSS'], 58),
  mkFx('outer-glow', 'Outer Glow', 'Dış Parıltı', 'light', 'Panel çevresine yayılan dış ışık halesi', 5, 'balanced', ['CSS', 'WebGL2'], 54),
  mkFx('edge-glow', 'Edge Glow', 'Kenar Işıltısı', 'light', 'İnce kenar çizgisi boyunca yoğun parıltı', 5, 'balanced', ['CSS', 'WebGL2'], 68),
  mkFx('rim-lighting', 'Rim Lighting', 'Kenar Aydınlatması', 'light', 'İki taraflı konik ışık kenarı', 4, 'eco', ['CSS', 'WebGPU', 'WebGL2'], 76),
  mkFx('specular-highlight', 'Specular Highlight', 'Speküler Parlama', 'light', 'Işık kaynağı yönünde keskin yüzey parlaması', 4, 'eco', ['CSS', 'WebGPU', 'WebGL2'], 72),
  mkFx('light-sweep', 'Light Sweep', 'Işık Süpürmesi', 'light', 'Yüzey boyunca akan diyagonal ışık şeridi', 5, 'balanced', ['CSS', 'WebGL2'], 60),
  mkFx('light-streak', 'Light Streak', 'Işık Çizgisi', 'light', 'Yatay sinematik ışık çizgisi', 6, 'high', ['CSS', 'WebGL2'], 52),
  mkFx('god-rays', 'God Rays', 'Işık Huzmeleri', 'light', 'Üst köşeden süzülen hacimsel ışık demetleri', 11, 'ultra', ['WebGPU', 'WebGL2', 'CSS'], 48),
  mkFx('volumetric-lighting', 'Volumetric Lighting', 'Hacimsel Aydınlatma', 'light', 'Katmanlar arası 3B ışık derinliği', 11, 'ultra', ['WebGPU', 'WebGL2', 'CSS'], 54),
  mkFx('soft-light-diffusion', 'Soft Light Diffusion', 'Yumuşak Işık Difüzyonu', 'light', 'Sert parlamaları yumuşatan difüzör katmanı', 4, 'eco', ['CSS'], 64),
  mkFx('backlight', 'Backlight', 'Arka Aydınlatma', 'light', 'Panel arkasından sızan ortam ışığı', 6, 'balanced', ['CSS', 'WebGL2'], 60),
  mkFx('dynamic-reflection', 'Dynamic Reflection', 'Dinamik Yansıma', 'light', 'Hareket ve açıya göre güncellenen yansıma', 8, 'high', ['WebGPU', 'WebGL2', 'CSS'], 64),
  mkFx('light-scattering', 'Light Scattering', 'Işık Saçılımı', 'light', 'Cam içi mikro partikül ışık dağılımı', 8, 'high', ['WebGPU', 'WebGL2'], 55),
  mkFx('subsurface-scattering', 'Subsurface Scattering', 'Alt-Yüzey Saçılımı (SSS)', 'light', 'Opal, porselen ve jel içi yumuşak ışık geçişi', 9, 'high', ['WebGPU', 'WebGL2', 'CSS'], 62),
  mkFx('anamorphic-flare', 'Anamorphic Flare', 'Anamorfik Mercek Parlaması', 'light', 'Yatay mavi-kırmızı sinematik mercek çizgisi', 8, 'ultra', ['WebGPU', 'WebGL2', 'CSS'], 46),
  mkFx('lens-flare', 'Lens Flare', 'Mercek Yansıma Halkası', 'light', 'Optik eksen boyunca parıltı halkaları', 7, 'ultra', ['WebGPU', 'WebGL2', 'CSS'], 42),
  mkFx('hdr-highlight', 'HDR Highlight', 'HDR Yüksek Parlaklık', 'light', 'DCI-P3 geniş gamut üst parlaklık vurgusu', 6, 'high', ['WebGPU', 'CSS'], 68),

  // C. Surface (20)
  mkFx('surface-blur', 'Surface Blur', 'Yüzey Bulanıklığı', 'surface', 'Temel arka plan cam bulanıklığı', 4, 'eco', ['CSS', 'WebGL2'], 70),
  mkFx('gaussian-blur', 'Gaussian Blur', 'Gauss Bulanıklığı', 'surface', 'Yüksek kaliteli dengeli Gauss difüzyonu', 6, 'eco', ['CSS', 'WebGL2'], 74),
  mkFx('dual-kawase-blur', 'Dual Kawase Blur', 'Çift Kawase Bulanıklık', 'surface', 'Çok geçişli GPU performanslı pürüzsüz bulanıklık', 7, 'balanced', ['WebGPU', 'WebGL2'], 72),
  mkFx('directional-blur', 'Directional Blur', 'Yönlü Bulanıklık', 'surface', 'Hareket yönünde doğrusal bulanıklık', 7, 'high', ['WebGPU', 'WebGL2', 'SVG'], 48),
  mkFx('motion-blur', 'Motion Blur', 'Hareket Bulanıklığı', 'surface', 'Hızlı pencere ve rota geçişlerinde akış izi', 8, 'high', ['WebGPU', 'WebGL2', 'CSS'], 44),
  mkFx('noise', 'Noise', 'Mikro Gürültü', 'surface', 'İnce fraktal cam dokusu', 3, 'eco', ['CSS', 'SVG'], 42),
  mkFx('film-grain', 'Film Grain', 'Sinematik Film Greni', 'surface', 'Organik analog gren katmanı', 4, 'balanced', ['CSS', 'SVG'], 38),
  mkFx('micro-scratches', 'Micro Scratches', 'Mikro Çizikler', 'surface', 'Fırçalanmış metal ve camda mikro yüzey izleri', 5, 'high', ['CSS', 'WebGL2'], 36),
  mkFx('fingerprint', 'Fingerprint', 'Parmak İzi Yağ Tabakası', 'surface', 'Gerçekçi hafif dokunuş yansıma farkı', 5, 'ultra', ['WebGL2', 'CSS'], 26),
  mkFx('water-droplets', 'Water Droplets', 'Su Damlacıkları', 'surface', 'Cam üzerinde ışık kıran damlacık lensleri', 9, 'high', ['WebGPU', 'WebGL2', 'CSS'], 50),
  mkFx('condensation', 'Condensation', 'Buğu Yoğuşması', 'surface', 'Kenarlarda yoğunlaşan nemli cam buğusu', 7, 'high', ['WebGL2', 'CSS'], 48),
  mkFx('frost', 'Frost', 'Kırağı Buzlanması', 'surface', 'Soğuk kristal buzlanma katmanı', 6, 'balanced', ['CSS', 'WebGL2'], 58),
  mkFx('ice-crystals', 'Ice Crystals', 'Buz Kristalleri', 'surface', 'Köşelerde kristalleşen geometrik buz dokusu', 8, 'high', ['WebGL2', 'CSS'], 54),
  mkFx('ripple', 'Ripple', 'Yüzey Dalgalanması', 'surface', 'Dairesel sıvı dalga yayılımı', 8, 'balanced', ['WebGPU', 'WebGL2', 'CSS'], 56),
  mkFx('liquid-displacement', 'Liquid Displacement', 'Sıvı Yer Değiştirme', 'surface', 'Akışkan sinüzoidal yüzey deformasyonu', 10, 'high', ['WebGPU', 'WebGL2'], 62),
  mkFx('surface-waves', 'Surface Waves', 'Yüzey Dalgaları', 'surface', 'Sürekli akan yumuşak dalga hareketi', 9, 'high', ['WebGPU', 'WebGL2', 'CSS'], 54),
  mkFx('bump-mapping', 'Bump Mapping', 'Kabartma Haritası', 'surface', 'Mikro yükseklik dokusuyla ışık kırılımı', 7, 'high', ['WebGPU', 'WebGL2', 'CSS'], 52),
  mkFx('normal-mapping', 'Normal Mapping', 'Normal Haritalama', 'surface', '3B yüzey normalleriyle gerçekçi parlama', 9, 'high', ['WebGPU', 'WebGL2'], 64),
  mkFx('parallax', 'Parallax', 'Yüzey Paralaksı', 'surface', 'İmleç hareketiyle katman kayması', 5, 'balanced', ['CSS', 'WebGL2'], 58),
  mkFx('microfacet-roughness', 'Microfacet Roughness', 'Mikro Yüzey Pürüzlülüğü', 'surface', 'PBR GGX pürüzlülük dağılımı', 7, 'balanced', ['WebGPU', 'WebGL2', 'CSS'], 56),

  // D. Depth & Shadow (14)
  mkFx('ambient-occlusion', 'Ambient Occlusion', 'Ortam Tıkanması (AO)', 'depth', 'Köşe ve birleşimlerde gerçekçi temas kararması', 6, 'balanced', ['CSS', 'WebGPU', 'WebGL2'], 62),
  mkFx('contact-shadow', 'Contact Shadow', 'Temas Gölgesi', 'depth', 'Yüzeyin hemen altında keskin yakın gölge', 3, 'eco', ['CSS'], 68),
  mkFx('soft-shadow', 'Soft Shadow', 'Yumuşak Gölge', 'depth', 'Geniş yayılımlı difüz yükseklik gölgesi', 3, 'eco', ['CSS'], 72),
  mkFx('hard-shadow', 'Hard Shadow', 'Keskin Gölge', 'depth', 'Doğrudan ışık altında net kenarlı gölge', 3, 'eco', ['CSS'], 56),
  mkFx('directional-shadow', 'Directional Shadow', 'Yönlü Gölge', 'depth', 'Işık yönü açısına bağlı dinamik gölge', 5, 'balanced', ['CSS', 'WebGL2'], 66),
  mkFx('layer-shadow', 'Layer Shadow', 'Katman Gölgesi', 'depth', 'Üst üste binen paneller arası derinlik gölgesi', 5, 'balanced', ['CSS'], 64),
  mkFx('inner-shadow', 'Inner Shadow', 'İç Gölge', 'depth', 'İçbükey veya oyuk panellerde iç derinlik', 3, 'eco', ['CSS'], 54),
  mkFx('depth-of-field', 'Depth of Field', 'Alan Derinliği (DoF)', 'depth', 'Odak dışı arka katmanlarda optik bokeh', 10, 'ultra', ['WebGPU', 'WebGL2', 'CSS'], 50),
  mkFx('z-depth', 'Z-Depth', 'Z-Uzayı Derinliği', 'depth', '3B perspektif ekseninde katman ayrışması', 5, 'balanced', ['CSS', 'WebGL2'], 60),
  mkFx('parallax-depth', 'Parallax Depth', 'Paralaks Derinliği', 'depth', 'İmleçle derinlik ekseninde çok katmanlı kayma', 6, 'balanced', ['CSS'], 56),
  mkFx('volumetric-depth', 'Volumetric Depth', 'Hacimsel Derinlik', 'depth', 'Z-mesafesine göre yoğunlaşan atmosfer derinliği', 9, 'ultra', ['WebGPU', 'WebGL2', 'CSS'], 52),
  mkFx('occlusion-mask', 'Occlusion Mask', 'Örtme Maskesi', 'depth', 'Görünmeyen arka yüzey kırılımını maskeleme', 6, 'high', ['WebGPU', 'WebGL2'], 70),
  mkFx('floating-elevation', 'Floating Elevation', 'Havada Süzülme Yüksekliği', 'depth', 'Yüksek yüzer panel gölgesi ve yükselme', 4, 'eco', ['CSS'], 68),
  mkFx('multi-layer-separation', 'Multi-layer Separation', 'Çok Katmanlı Ayrışma', 'depth', 'İçerik, cam ve arka plan katman ayrımı', 5, 'balanced', ['CSS'], 66),

  // E. Color (13)
  mkFx('color-grading', 'Color Grading', 'Renk Derecelendirme', 'color', 'Sinematik kontrast ve ton eğrisi', 4, 'balanced', ['CSS', 'WebGL2'], 50),
  mkFx('hue-shift', 'Hue Shift', 'Ton Kaydırma (Hue)', 'color', 'Arka plan renk açısını dinamik kaydırma', 4, 'balanced', ['CSS', 'WebGL2'], 35),
  mkFx('saturation-control', 'Saturation Control', 'Doygunluk Kontrolü', 'color', 'Cam altındaki renk canlılığı güçlendirmesi', 3, 'eco', ['CSS', 'WebGL2'], 78),
  mkFx('color-tint', 'Color Tint', 'Cam Renk Tonu', 'color', 'Seçili renk pigmentiyle optik boyama', 3, 'eco', ['CSS', 'WebGPU', 'WebGL2'], 48),
  mkFx('gradient-mapping', 'Gradient Mapping', 'Gradyan Haritalama', 'color', 'Çok noktalı ton geçişi kaplaması', 5, 'balanced', ['CSS', 'WebGL2'], 54),
  mkFx('duotone', 'Duotone', 'Çift Ton (Duotone)', 'color', 'İki ana renk ekseninde stilize cam filtresi', 5, 'high', ['CSS', 'WebGL2'], 42),
  mkFx('tritone', 'Tritone', 'Üçlü Ton (Tritone)', 'color', 'Gölge-orta-parlama üçlü renk haritası', 6, 'high', ['WebGL2', 'CSS'], 45),
  mkFx('color-bleeding', 'Color Bleeding', 'Renk Sızması', 'color', 'Komşu parlak öğelerden cam kenarına renk sızması', 7, 'high', ['WebGPU', 'WebGL2', 'CSS'], 56),
  mkFx('iridescence', 'Iridescence', 'İnce Film Yanardönerliği', 'color', 'Açıya bağlı gökkuşağı girişim renkleri', 7, 'balanced', ['WebGPU', 'WebGL2', 'CSS'], 66),
  mkFx('rainbow-dispersion', 'Rainbow Dispersion', 'Gökkuşağı Dispersiyonu', 'color', 'Yüksek enerjili spektral renk ayrımı', 8, 'high', ['WebGPU', 'WebGL2', 'CSS'], 60),
  mkFx('spectral-highlight', 'Spectral Highlight', 'Spektral Parlama', 'color', 'Parlama noktalarında prizmatik renk halesi', 7, 'high', ['WebGPU', 'WebGL2', 'CSS'], 58),
  mkFx('adaptive-wallpaper-tint', 'Adaptive Wallpaper Tint', 'Uyumlu Duvar Kâğıdı Tonu', 'color', 'Aurora zemin rengini cam tonuna otomatik harmanlar', 4, 'eco', ['CSS'], 70),
  mkFx('ambient-color-sampling', 'Ambient Color Sampling', 'Ortam Rengi Örnekleme', 'color', 'Çevre piksellerden canlı renk örneği çıkarır', 7, 'balanced', ['WebGPU', 'WebGL2', 'CSS'], 66),

  // F. Interactive (13)
  mkFx('cursor-spotlight', 'Cursor Spotlight', 'İmleç Spot Işığı', 'interactive', 'Fare konumunu takip eden radyal ışık', 4, 'eco', ['CSS', 'WebGL2'], 74),
  mkFx('cursor-reflection', 'Cursor Reflection', 'İmleç Yansıması', 'interactive', 'İmleç açısına göre dönen speküler kenar', 5, 'balanced', ['CSS', 'WebGL2'], 70),
  mkFx('hover-glow', 'Hover Glow', 'Üzerine Gelince Parlama', 'interactive', 'Hover anında yumuşak enerji yükselişi', 3, 'eco', ['CSS'], 68),
  mkFx('hover-distortion', 'Hover Distortion', 'Üzerine Gelince Kırılım', 'interactive', 'Hover anında dinamik kırılım artışı', 7, 'high', ['WebGPU', 'WebGL2', 'SVG'], 56),
  mkFx('magnetic-surface', 'Magnetic Surface', 'Manyetik Yüzey', 'interactive', 'İmlece doğru hafif çekim ve 3B eğim', 4, 'balanced', ['CSS'], 60),
  mkFx('touch-ripple', 'Touch Ripple', 'Dokunuş Dalgası', 'interactive', 'Tıklama/dokunma noktasından yayılan sıvı dalga', 5, 'eco', ['CSS', 'Canvas2D'], 76),
  mkFx('liquid-trail', 'Liquid Trail', 'Sıvı İmleç İzi', 'interactive', 'Hızlı hareketlerde akışkan parlama kuyruğu', 8, 'high', ['WebGPU', 'WebGL2', 'Canvas2D'], 52),
  mkFx('proximity-glow', 'Proximity Glow', 'Yakınlık Parıltısı', 'interactive', 'İmleç yaklaştıkça kenar ışığının uyanması', 5, 'balanced', ['CSS'], 64),
  mkFx('focus-highlight', 'Focus Highlight', 'Odak Vurgusu', 'interactive', 'Klavye ve aktif pencere için çift halkalı odak ışığı', 2, 'eco', ['CSS'], 80),
  mkFx('active-state-refraction', 'Active State Refraction', 'Aktif Durum Kırılımı', 'interactive', 'Basılı tutulurken mercek kırılımının artması', 6, 'balanced', ['WebGPU', 'WebGL2', 'SVG'], 68),
  mkFx('click-compression', 'Click Compression', 'Tıklama Sıkışması', 'interactive', 'Yay fizikli elastik basış sıkışması', 2, 'eco', ['CSS'], 75),
  mkFx('surface-response', 'Surface Response', 'Yüzey Tepkisi', 'interactive', 'Yükseklik ve parlaklık koordineli etkileşim tepkisi', 4, 'eco', ['CSS'], 72),
  mkFx('interactive-lens', 'Interactive Lens', 'Etkileşimli Mercek', 'interactive', 'Sürüklenebilir ve büyütmeli canlı liquidGL merceği', 10, 'high', ['WebGPU', 'WebGL2'], 74)
];

/* ============================================================================
   3. ANIMATION & PHYSICS CATALOG — 68 ANIMATIONS + 11 TIMING CURVES
   ============================================================================ */
export const ANIMATION_CATEGORIES: Array<{ id: AnimationCategory; titleTr: string }> = [
  { id: 'ui', titleTr: 'A. Temel UI Animasyonları (12)' },
  { id: 'liquid', titleTr: 'B. Liquid Animasyonları (17)' },
  { id: 'physics', titleTr: 'C. Fizik Tabanlı Animasyonlar (15)' },
  { id: 'light', titleTr: 'D. Işık Animasyonları (12)' },
  { id: 'state', titleTr: 'E. Durum & Pencere Geçişleri (12)' }
];

const mkAnim = (
  id: string,
  name: string,
  nameTr: string,
  category: AnimationCategory,
  usageTr: string,
  defaultDurationMs = 360,
  physicsDriven = false
): AnimationDefinition => ({
  id,
  name,
  nameTr,
  category,
  usageTr,
  cssClass: `nova-anim-${id}`,
  defaultDurationMs,
  physicsDriven
});

export const NOVA_ANIMATIONS: AnimationDefinition[] = [
  // A. Base UI (12)
  mkAnim('fade', 'Fade', 'Opaklık Geçişi', 'ui', 'Yumuşak görünürlük geçişi', 240),
  mkAnim('slide', 'Slide', 'Kayarak Hareket', 'ui', 'Yönlü kayma girişi ve çıkışı', 280),
  mkAnim('scale', 'Scale', 'Boyut Değişimi', 'ui', 'Ölçeklenerek açılma', 260),
  mkAnim('zoom', 'Zoom', 'Yakınlaşma / Uzaklaşma', 'ui', 'Odaklı derinlik yakınlaşması', 300),
  mkAnim('rotate', 'Rotate', 'Döndürme', 'ui', 'Açısal eksen dönüşü', 320),
  mkAnim('flip', 'Flip', '3B Çevirme', 'ui', 'Perspektif ekseninde kart çevirme', 420),
  mkAnim('expand', 'Expand', 'Genişleme', 'ui', 'Merkezden dışa açılma', 300),
  mkAnim('collapse', 'Collapse', 'Daralma', 'ui', 'Kompakt kapanış geçişi', 240),
  mkAnim('morph', 'Morph', 'Şekil Değiştirme', 'ui', 'Tetikleyiciden panele kesintisiz dönüşüm', 380),
  mkAnim('reveal', 'Reveal', 'Ortaya Çıkma', 'ui', 'Işıkla birlikte kademeli beliriş', 320),
  mkAnim('mask-reveal', 'Mask Reveal', 'Maske Üzerinden Açılma', 'ui', 'Kırpma maskesiyle akıcı sahne açılışı', 380),
  mkAnim('blur-transition', 'Blur Transition', 'Bulanıklıktan Netliğe', 'ui', 'Optik odaklanma geçişi', 340),

  // B. Liquid (17)
  mkAnim('liquid-morphing', 'Liquid Morphing', 'Sıvı Şekil Değişimi', 'liquid', 'Akışkan sınır ve köşe dönüşümü', 520, true),
  mkAnim('liquid-ripple', 'Liquid Ripple', 'Sıvı Dalga Halkası', 'liquid', 'Dairesel yüzey dalgası', 620, true),
  mkAnim('liquid-flow', 'Liquid Flow', 'Akışkan Yüzey Hareketi', 'liquid', 'Sürekli sıvı akış dokusu', 2400),
  mkAnim('floating', 'Floating', 'Havada Süzülme', 'liquid', 'Hafif yerçekimsiz süzülme', 3200),
  mkAnim('surface-wave', 'Surface Wave', 'Yüzey Dalgası', 'liquid', 'Sinüzoidal cam dalgalanması', 2200),
  mkAnim('viscous-motion', 'Viscous Motion', 'Viskoz Akış', 'liquid', 'Yoğun akışkan sürtünmeli hareket', 580, true),
  mkAnim('fluid-displacement', 'Fluid Displacement', 'Akışkan Yer Değiştirme', 'liquid', 'İmleçle yüzey yer değiştirme', 480, true),
  mkAnim('blob-fusion', 'Blob Fusion', 'Damla Birleşmesi', 'liquid', 'İki sıvı yüzeyin kaynaşması', 540, true),
  mkAnim('blob-separation', 'Blob Separation', 'Damla Ayrışması', 'liquid', 'Sıvı gerilimle ayrılma', 520, true),
  mkAnim('gooey-transition', 'Gooey Transition', 'Akışkan Yapışkan Geçiş', 'liquid', 'Metaball eşik geçişi', 460, true),
  mkAnim('elastic-morph', 'Elastic Morph', 'Elastik Dönüşüm', 'liquid', 'Esneyerek şekil alma', 480, true),
  mkAnim('liquid-stretch', 'Liquid Stretch', 'Sıvı Esneme', 'liquid', 'Çekme yönünde elastik uzama', 380, true),
  mkAnim('fluid-trail', 'Fluid Trail', 'Akışkan İz', 'liquid', 'Hareket arkasında ışık kuyruğu', 420),
  mkAnim('surface-tension', 'Surface Tension', 'Yüzey Gerilimi', 'liquid', 'Kenar esneme ve geri toplanma', 440, true),
  mkAnim('glass-melting', 'Glass Melting', 'Cam Erimesi', 'liquid', 'Yüksek blur ile sıvı çözülme', 540),
  mkAnim('glass-formation', 'Glass Formation', 'Cam Kristalleşmesi', 'liquid', 'Sıfırdan optik netliğe kristalleşme', 460),
  mkAnim('liquid-reflection-shift', 'Liquid Reflection Shift', 'Yansıma Kayması', 'liquid', 'Akışkan parlama bandı hareketi', 1800),

  // C. Physics (15)
  mkAnim('spring-motion', 'Spring Motion', 'Yay Hareketi', 'physics', 'Harmonik yay çözücülü doğal hareket', 420, true),
  mkAnim('elastic-motion', 'Elastic Motion', 'Elastik Hareket', 'physics', 'Yüksek geri sekme enerjili etkileşim', 520, true),
  mkAnim('inertia', 'Inertia', 'Eylemsizlik', 'physics', 'Bırakma sonrası doğal süzülme', 480, true),
  mkAnim('momentum', 'Momentum', 'Momentum', 'physics', 'Hıza orantılı hareket taşıma', 440, true),
  mkAnim('damping', 'Damping', 'Sönümleme', 'physics', 'Kontrollü enerji sönümleme', 380, true),
  mkAnim('bounce', 'Bounce', 'Zıplama', 'physics', 'Sınır çarpmasında yumuşak sekme', 480, true),
  mkAnim('collision', 'Collision', 'Çarpışma', 'physics', 'Panel ve kenar çarpışma tepkisi', 340, true),
  mkAnim('magnetic-attraction', 'Magnetic Attraction', 'Manyetik Çekim', 'physics', 'İmlece doğru manyetik yaklaşma', 280, true),
  mkAnim('magnetic-repulsion', 'Magnetic Repulsion', 'Manyetik İtme', 'physics', 'Komşu öğeleri nazikçe itme', 300, true),
  mkAnim('drag-physics', 'Drag Physics', 'Sürükleme Fiziği', 'physics', 'Ağırlık ve gecikmeli takip hissi', 320, true),
  mkAnim('snap-physics', 'Snap Physics', 'Mıknatıslı Yerleşme', 'physics', 'Izgara ve kenarlara yaylı oturma', 340, true),
  mkAnim('soft-body-deformation', 'Soft Body Deformation', 'Yumuşak Gövde Esnemesi', 'physics', 'Basınç altında hacim korumalı esneme', 420, true),
  mkAnim('cloth-like-motion', 'Cloth-like Motion', 'Kumaş Salınımı', 'physics', 'Yumuşak dalga taşıyan esnek yüzey', 620, true),
  mkAnim('rigid-body-motion', 'Rigid Body Motion', 'Katı Cisim Fiziği', 'physics', 'Keskin kütleli mekanik hareket', 280, true),
  mkAnim('fluid-simulation', 'Fluid Simulation', 'Akışkan Simülasyonu', 'physics', 'Viskoz Navier-Stokes benzeri imleç tepkisi', 640, true),

  // D. Light (12)
  mkAnim('moving-highlight', 'Moving Highlight', 'Gezinen Parlama', 'light', 'Yüzey üstünde dolaşan ışık noktası', 2800),
  mkAnim('traveling-reflection', 'Traveling Reflection', 'Gezinen Yansıma', 'light', 'Cam boyunca kayan yansıma şeridi', 2600),
  mkAnim('animated-fresnel', 'Animated Fresnel', 'Hareketli Fresnel', 'light', 'Çevre boyunca dönen ışık halkası', 3400),
  mkAnim('dynamic-refraction', 'Dynamic Refraction', 'Dinamik Kırılım', 'light', 'Zamanla değişen mercek kırılımı', 2400),
  mkAnim('light-sweep-anim', 'Light Sweep', 'Işık Süpürme', 'light', 'Tek seferlik veya döngüsel cam parlaması', 1800),
  mkAnim('pulsating-glow', 'Pulsating Glow', 'Nabız Parıltısı', 'light', 'Canlı durum göstergesi parıltısı', 2200),
  mkAnim('breathing-light', 'Breathing Light', 'Nefes Alan Işık', 'light', 'Sakin ritmik ışık nefesi', 3800),
  mkAnim('aurora-movement', 'Aurora Movement', 'Aurora Akışı', 'light', 'Arka plan kutup ışıkları süzülmesi', 24000),
  mkAnim('animated-caustics', 'Animated Caustics', 'Hareketli Kostikler', 'light', 'Dalgalanan su/cam ışık odakları', 3600),
  mkAnim('spectral-shift', 'Spectral Shift', 'Spektral Kayma', 'light', 'Holografik renk açısı dönüşümü', 4200),
  mkAnim('dynamic-env-reflection', 'Dynamic Environment Reflection', 'Dinamik Ortam Yansıması', 'light', 'Ortam ışığı değişimine anlık uyum', 2600),
  mkAnim('reactive-edge-lighting', 'Reactive Edge Lighting', 'Tepkisel Kenar Işığı', 'light', 'Etkileşime tepki veren kenar ışığı', 320),

  // E. State & Transition (12)
  mkAnim('window-open', 'Window Open', 'Pencere Açılışı', 'state', 'Materialize / Expand', 320, true),
  mkAnim('window-close', 'Window Close', 'Pencere Kapanışı', 'state', 'Dissolve / Collapse', 240),
  mkAnim('window-minimize', 'Window Minimize', 'Simge Durumu', 'state', 'Dock Morph', 340, true),
  mkAnim('window-maximize', 'Window Maximize', 'Tam Ekran', 'state', 'Expand + Depth Transition', 360, true),
  mkAnim('window-focus', 'Window Focus', 'Pencere Odağı', 'state', 'Edge Glow', 220),
  mkAnim('window-drag', 'Window Drag', 'Pencere Sürükleme', 'state', 'Elastic Follow', 280, true),
  mkAnim('dock-hover', 'Dock Hover', 'Dock Üzerinde', 'state', 'Scale + Reflection', 240, true),
  mkAnim('notification-slide', 'Notification', 'Bildirim Girişi', 'state', 'Slide + Blur', 320, true),
  mkAnim('context-menu-morph', 'Context Menu', 'Bağlam Menüsü', 'state', 'Morph + Reveal', 240, true),
  mkAnim('desktop-switch', 'Desktop Switch', 'Çalışma Alanı Geçişi', 'state', 'Spatial Transition', 360, true),
  mkAnim('app-launch', 'App Launch', 'Uygulama Açılışı', 'state', 'Material Formation', 420, true),
  mkAnim('app-exit', 'App Exit', 'Uygulama Çıkışı', 'state', 'Liquid Dissolve', 300)
];

export const STATE_CHOREOGRAPHY_TABLE: StateChoreographyEntry[] = [
  { stateId: 'window-open', labelTr: 'Pencere Açılışı', animationName: 'Materialize / Expand', animationId: 'window-open', durationMs: 320, curve: 'spring' },
  { stateId: 'window-close', labelTr: 'Pencere Kapanışı', animationName: 'Dissolve / Collapse', animationId: 'window-close', durationMs: 220, curve: 'ease-in' },
  { stateId: 'window-minimize', labelTr: 'Simge Durumu', animationName: 'Dock Morph', animationId: 'window-minimize', durationMs: 340, curve: 'damped-spring' },
  { stateId: 'window-maximize', labelTr: 'Tam Ekran', animationName: 'Expand + Depth Transition', animationId: 'window-maximize', durationMs: 360, curve: 'spring' },
  { stateId: 'window-focus', labelTr: 'Pencere Odağı', animationName: 'Edge Glow', animationId: 'window-focus', durationMs: 220, curve: 'ease-out' },
  { stateId: 'window-drag', labelTr: 'Pencere Sürükleme', animationName: 'Elastic Follow', animationId: 'window-drag', durationMs: 260, curve: 'elastic' },
  { stateId: 'dock-hover', labelTr: 'Dock Üzerinde', animationName: 'Scale + Reflection', animationId: 'dock-hover', durationMs: 240, curve: 'spring' },
  { stateId: 'notification', labelTr: 'Bildirim', animationName: 'Slide + Blur', animationId: 'notification-slide', durationMs: 320, curve: 'damped-spring' },
  { stateId: 'context-menu', labelTr: 'Bağlam Menüsü', animationName: 'Morph + Reveal', animationId: 'context-menu-morph', durationMs: 220, curve: 'ease-out' },
  { stateId: 'desktop-switch', labelTr: 'Ekran Geçişi', animationName: 'Spatial Transition', animationId: 'desktop-switch', durationMs: 340, curve: 'damped-spring' },
  { stateId: 'app-launch', labelTr: 'Uygulama Açılışı', animationName: 'Material Formation', animationId: 'app-launch', durationMs: 420, curve: 'spring' },
  { stateId: 'app-exit', labelTr: 'Uygulama Çıkışı', animationName: 'Liquid Dissolve', animationId: 'app-exit', durationMs: 280, curve: 'ease-in-out' }
];

export const TIMING_CURVES: Array<{ id: TimingCurveId; labelTr: string; cssEasing: string }> = [
  { id: 'linear', labelTr: 'Linear', cssEasing: 'linear' },
  { id: 'ease-in', labelTr: 'Ease In', cssEasing: 'cubic-bezier(0.42, 0, 1, 1)' },
  { id: 'ease-out', labelTr: 'Ease Out', cssEasing: 'cubic-bezier(0, 0, 0.2, 1)' },
  { id: 'ease-in-out', labelTr: 'Ease In Out', cssEasing: 'cubic-bezier(0.4, 0, 0.2, 1)' },
  { id: 'cubic-bezier', labelTr: 'Cubic Bezier', cssEasing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  { id: 'spring', labelTr: 'Spring', cssEasing: 'cubic-bezier(0.22, 1.24, 0.36, 1)' },
  { id: 'damped-spring', labelTr: 'Damped Spring', cssEasing: 'cubic-bezier(0.2, 1.12, 0.32, 1)' },
  { id: 'elastic', labelTr: 'Elastic', cssEasing: 'cubic-bezier(0.18, 1.38, 0.3, 1)' },
  { id: 'back', labelTr: 'Back', cssEasing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' },
  { id: 'bounce', labelTr: 'Bounce', cssEasing: 'cubic-bezier(0.28, 1.42, 0.42, 0.96)' },
  { id: 'custom', labelTr: 'Özel Eğri (Custom)', cssEasing: 'cubic-bezier(0.25, 1.1, 0.35, 1)' }
];

export const DEFAULT_MATERIAL_PARAMS: MaterialParameters = {
  opacity: 44,
  transparency: 56,
  blurRadius: 24,
  ior: 1.52,
  dispersion: 28,
  roughness: 16,
  metalness: 0,
  thickness: 18,
  transmission: 84,
  tintHex: '#121826',
  tintAlpha: 22,
  saturation: 188
};

export const DEFAULT_EDGE_PARAMS: EdgeParameters = {
  borderWidth: 1.2,
  borderOpacity: 32,
  borderColor: '#ffffff',
  cornerRadius: 22,
  perCornerRadius: null,
  bevelDepth: 56,
  bevelAngle: 45,
  edgeHighlight: 76,
  edgeReflection: 68,
  edgeGlow: 28,
  innerBorder: true,
  outerBorder: false,
  adaptiveBorder: true
};

export const DEFAULT_LIGHTING_PARAMS: LightingParameters = {
  lightDirection: 315,
  lightIntensity: 100,
  lightColor: '#ffffff',
  lightTemperature: 6200,
  reflectionIntensity: 68,
  reflectionBlur: 8,
  specularStrength: 76,
  highlightPosition: [26, 18],
  environmentMap: 'aurora',
  ambientLight: 68,
  fresnelStrength: 74,
  bloomThreshold: 62
};

export const DEFAULT_DEPTH_PARAMS: DepthParameters = {
  zIndexBase: 10,
  elevation: 18,
  layerSeparation: 12,
  shadowDistance: 14,
  shadowSpread: 0,
  shadowBlur: 36,
  parallaxStrength: 42,
  depthSensitivity: 55,
  perspective: 1100,
  cameraDistance: 900,
  focusDistance: 50
};

export const DEFAULT_ANIMATION_PARAMS: AnimationParameters = {
  animationSpeed: 1.0,
  motionIntensity: 100,
  springStiffness: 240,
  dampingRatio: 0.72,
  mass: 1.0,
  inertia: 65,
  hoverSensitivity: 72,
  cursorTracking: true,
  touchSensitivity: 80,
  transitionDurationMs: 260,
  transitionCurve: 'spring',
  customBezier: [0.22, 1.18, 0.36, 1],
  animationBlend: 75,
  motionDirection: 'up',
  staggerMs: 36,
  delayMs: 0,
  repeat: 0,
  reverse: false,
  interruptible: true,
  transitionChaining: true,
  reducedMotion: false
};

export const DEFAULT_ADAPTIVE_PARAMS: SmartAdaptiveParameters = {
  adaptiveOpacity: true,
  adaptiveBlur: true,
  dynamicContrast: true,
  wallpaperAwareness: true,
  ambientLightAwareness: false,
  contextualMaterial: true,
  focusAwareRendering: true,
  performanceAwareQuality: true,
  powerAwareEffects: false,
  accessibilityAdaptation: true
};
