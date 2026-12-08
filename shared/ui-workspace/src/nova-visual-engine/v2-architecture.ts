/**
 * NOVA VISUAL ENGINE 2.0 — CORE ARCHITECTURE, RENDER GRAPH, EFFECT STACK,
 * PROCEDURAL MATERIAL NODES, ANIMATION TIMELINE, 8-SCOPE HIERARCHY & COLOR MANAGEMENT
 *
 * Implements the 5 Product Pillars:
 *  1. Visual Runtime    (8 Core Engines + 15 Infrastructure Services + Dynamic Render Graph + Profiler + WGSL Sandbox)
 *  2. Material Studio   (5 Flagship Glass Families + 10 Optical Pillars + Physical Separation + Procedural Node Designer + 3D Spatial)
 *  3. Effect Studio     (Photoshop-Style Layered Effect Stack + 12 Blur + 8 Reflection + 11 Refraction + 10 Sub-Engines)
 *  4. Motion Studio     (4 Animation Systems: Material / UI / Physical / Light + Synchronized Multi-Track Composition Timeline)
 *  5. Appearance Center (Nova Obsidian Default Profile + 8-Scope Overrides + sRGB/Display-P3/Rec.2020/HDR10/ACES Color Management)
 */
import type { MaterialParameters } from './catalogs';

/* ============================================================================
   1. REAL LIQUID GLASS — 10 OPTICAL PILLARS & 5 FLAGSHIP MATERIAL FAMILIES
   ============================================================================ */
export interface OpticalPillarSpec {
  id: string;
  name: string;
  nameTr: string;
  descriptionTr: string;
}

export const NOVA_OPTICAL_PILLARS: OpticalPillarSpec[] = [
  { id: 'transparency', name: 'Transparency', nameTr: 'Şeffaflık', descriptionTr: 'Camın arkasındaki sahneyi kontrollü geçirgenlikle göstermek' },
  { id: 'refraction', name: 'Refraction', nameTr: 'Kırılım (IOR)', descriptionTr: 'Arkadaki görüntüyü Snell yasası ve kalınlığa göre bükmek' },
  { id: 'reflection', name: 'Reflection', nameTr: 'Yansıma', descriptionTr: 'Ortam haritası, SSR ve ışık kaynaklarını yüzeyde yansıtmak' },
  { id: 'fresnel', name: 'Fresnel', nameTr: 'Fresnel Kenar', descriptionTr: 'Görüş açısına göre güçlenen Schlick kenar yansıması' },
  { id: 'specular', name: 'Specular', nameTr: 'Parlak Vurgu', descriptionTr: 'Cam yüzeyindeki keskin/yumuşak ışık parlamaları' },
  { id: 'thickness', name: 'Thickness', nameTr: 'Fiziksel Kalınlık', descriptionTr: 'Pahlı kenar ve optik derinlikle gerçek cam kalınlığı hissi' },
  { id: 'roughness', name: 'Roughness', nameTr: 'Yüzey Pürüzlülüğü', descriptionTr: 'Mikro pürüzlülük ile mat-parlak geçiş kontrolü' },
  { id: 'dispersion', name: 'Dispersion', nameTr: 'Renk Ayrışması', descriptionTr: 'Işığın kenarlarda RGB spektrumuna ayrışması' },
  { id: 'depth', name: 'Depth', nameTr: 'Katman Derinliği', descriptionTr: 'Pencereler ve katmanlar arasında gerçekçi Z-uzayı mesafesi' },
  { id: 'surface-response', name: 'Surface Response', nameTr: 'Yüzey Tepkisi', descriptionTr: 'Fare, dokunma ve ivme hareketlerine anlık optik tepki' }
];

export interface FlagshipMaterialFamily {
  id: 'optical-crystal' | 'satin-diffusion' | 'obsidian-glass' | 'prismatic-glass' | 'fluid-glass';
  name: string;
  nameTr: string;
  mappedStyleId: string;
  classification: 'glass';
  taglineTr: string;
  traitsTr: string[];
  accentHex: string;
  recommendedBlur: BlurAlgorithmId;
  recommendedReflection: ReflectionTechId;
  materialPatch: Partial<MaterialParameters>;
  isDefaultProfile?: boolean;
}

export const NOVA_FLAGSHIP_GLASS_FAMILIES: FlagshipMaterialFamily[] = [
  {
    id: 'obsidian-glass',
    name: 'Nova Obsidian (Obsidian Glass)',
    nameTr: 'Nova Obsidian • Füme Optik Cam',
    mappedStyleId: 'smoked-glass',
    classification: 'glass',
    taglineTr: 'Varsayılan Premium Profil — Hibrit Cam, Dengeli, Koyu, İnce Hareket, OLED uyumlu',
    traitsTr: ['Smoked Optical Glass', 'Hafif Frosted Diffusion', 'Dual Kawase Blur', 'Fresnel & Selective Bloom', 'OLED Uyumlu'],
    accentHex: '#6366f1',
    recommendedBlur: 'dual-kawase',
    recommendedReflection: 'environment-mapping',
    materialPatch: {
      opacity: 68,
      transparency: 32,
      blurRadius: 20,
      ior: 1.48,
      dispersion: 18,
      roughness: 18,
      metalness: 4,
      thickness: 12,
      transmission: 72,
      tintHex: '#0b1020',
      tintAlpha: 44,
      saturation: 148
    },
    isDefaultProfile: true
  },
  {
    id: 'optical-crystal',
    name: 'Optical Crystal',
    nameTr: 'Optik Kristal (K9)',
    mappedStyleId: 'crystal-glass',
    classification: 'glass',
    taglineTr: 'Ana premium materyal — yüksek şeffaflık, hassas Fresnel ve keskin kenar kırılımı',
    traitsTr: ['Yüksek Şeffaflık', 'Hassas Schlick Fresnel', 'Hafif Kırılma & Kenar Yansıması', 'Keskin Temiz Görünüm'],
    accentHex: '#38bdf8',
    recommendedBlur: 'dual-kawase',
    recommendedReflection: 'fresnel-reflection',
    materialPatch: {
      opacity: 30,
      transparency: 70,
      blurRadius: 14,
      ior: 1.56,
      dispersion: 34,
      roughness: 4,
      metalness: 0,
      thickness: 16,
      transmission: 92,
      tintHex: '#e0f2fe',
      tintAlpha: 14,
      saturation: 165
    }
  },
  {
    id: 'satin-diffusion',
    name: 'Satin Diffusion',
    nameTr: 'Saten Difüzyon',
    mappedStyleId: 'satin-glass',
    classification: 'glass',
    taglineTr: 'Kontrollü bulanıklık, dağınık yansıma, yumuşak kenarlar ve maksimum metin okunabilirliği',
    traitsTr: ['Kontrollü Blur', 'Dağınık Yansıma', 'Yumuşak Kenarlar', 'Yüksek Okunabilirlik'],
    accentHex: '#94a3b8',
    recommendedBlur: 'multi-scale',
    recommendedReflection: 'probe-based',
    materialPatch: {
      opacity: 58,
      transparency: 42,
      blurRadius: 28,
      ior: 1.44,
      dispersion: 8,
      roughness: 38,
      metalness: 2,
      thickness: 10,
      transmission: 66,
      tintHex: '#1e293b',
      tintAlpha: 34,
      saturation: 132
    }
  },
  {
    id: 'prismatic-glass',
    name: 'Prismatic Glass',
    nameTr: 'Prizmatik Spektral Cam',
    mappedStyleId: 'prism-glass',
    classification: 'glass',
    taglineTr: 'Açısal renk değişimi, spektral yansıma ve özel vurgu yüzeyleri için ince renk kırılması',
    traitsTr: ['Açısal Renk Değişimi', 'Spektral Yansıma', 'İnce RGB Kırılması', 'Özel Vurgu Yüzeyleri'],
    accentHex: '#ec4899',
    recommendedBlur: 'bokeh',
    recommendedReflection: 'cube-mapping',
    materialPatch: {
      opacity: 36,
      transparency: 64,
      blurRadius: 18,
      ior: 1.82,
      dispersion: 86,
      roughness: 7,
      metalness: 6,
      thickness: 20,
      transmission: 88,
      tintHex: '#fdf2f8',
      tintAlpha: 18,
      saturation: 205
    }
  },
  {
    id: 'fluid-glass',
    name: 'Fluid Glass',
    nameTr: 'Akışkan Sıvı Cam',
    mappedStyleId: 'liquid-glass',
    classification: 'glass',
    taglineTr: 'Organik deformasyon, akışkan yüzeyler, dinamik ışık tepkisi ve animasyonlu materyal',
    traitsTr: ['Organik Deformasyon', 'Akışkan Yüzey', 'Dinamik Işık Tepkisi', 'Animasyonlu Materyal'],
    accentHex: '#22d3ee',
    recommendedBlur: 'dual-kawase',
    recommendedReflection: 'screen-space',
    materialPatch: {
      opacity: 38,
      transparency: 62,
      blurRadius: 22,
      ior: 1.52,
      dispersion: 44,
      roughness: 6,
      metalness: 0,
      thickness: 18,
      transmission: 90,
      tintHex: '#0c2438',
      tintAlpha: 22,
      saturation: 175
    }
  }
];

/* ============================================================================
   2. PREMIUM EFFECT ENGINES — BLUR (12), REFLECTION (8), REFRACTION (11), 10 SUB-ENGINES
   ============================================================================ */
export type BlurAlgorithmId =
  | 'gaussian'
  | 'dual-kawase'
  | 'kawase'
  | 'mipmap'
  | 'directional'
  | 'radial'
  | 'bokeh'
  | 'depth-aware'
  | 'anisotropic'
  | 'selective'
  | 'adaptive'
  | 'multi-scale';

export interface BlurAlgorithmSpec {
  id: BlurAlgorithmId;
  name: string;
  usageTr: string;
  gpuCost: number;
  passes: number;
}

export const NOVA_BLUR_ALGORITHMS: BlurAlgorithmSpec[] = [
  { id: 'dual-kawase', name: 'Dual Kawase Blur', usageTr: 'GPU dostu geniş ölçekli gerçek zamanlı cam bulanıklığı (Önerilen)', gpuCost: 4, passes: 4 },
  { id: 'gaussian', name: 'Gaussian Blur', usageTr: 'Genel amaçlı ayrılabilir 2-geçişli klasik bulanıklık', gpuCost: 6, passes: 2 },
  { id: 'kawase', name: 'Kawase Blur', usageTr: 'Çoklu geçişli hafif ışıltılı bulanıklık', gpuCost: 5, passes: 5 },
  { id: 'mipmap', name: 'Mipmap Blur', usageTr: 'Donanım mip zinciri ile çok seviyeli anlık bulanıklık', gpuCost: 2, passes: 1 },
  { id: 'directional', name: 'Directional Blur', usageTr: 'Hareket ve kaydırma yönüne hizalı yönlü bulanıklık', gpuCost: 6, passes: 2 },
  { id: 'radial', name: 'Radial Blur', usageTr: 'Odak merkezinden dışarı doğru yayılan optik bulanıklık', gpuCost: 7, passes: 2 },
  { id: 'bokeh', name: 'Bokeh Blur', usageTr: 'Diyafram ve lens kaynaklı dairesel parlama bulanıklığı', gpuCost: 11, passes: 3 },
  { id: 'depth-aware', name: 'Depth-aware Blur', usageTr: 'Z-derinliği haritasına göre kademeli alan derinliği bulanıklığı', gpuCost: 9, passes: 3 },
  { id: 'anisotropic', name: 'Anisotropic Blur', usageTr: 'Yüzey normali ve fırça yönüne göre değişen eksenel bulanıklık', gpuCost: 8, passes: 2 },
  { id: 'selective', name: 'Selective Blur', usageTr: 'Kenar koruyucu belirli bölgelere hedefli bulanıklık', gpuCost: 7, passes: 2 },
  { id: 'adaptive', name: 'Adaptive Blur', usageTr: 'Arka plan kontrastı ve metin yoğunluğuna göre dinamik bulanıklık', gpuCost: 5, passes: 2 },
  { id: 'multi-scale', name: 'Multi-scale Blur', usageTr: 'Farklı frekans katmanlarını harmanlayan saten bulanıklık', gpuCost: 7, passes: 4 }
];

export interface BlurAdvancedOptions {
  perCornerMask: boolean;
  independentBgBlur: boolean;
  foregroundIsolation: boolean;
  blurFalloff: number; // 0..100
  intensityMap: boolean;
  dynamicTransition: boolean;
  multiLayerComposition: boolean;
  qualityScaling: number; // 50..100 %
}

export const DEFAULT_BLUR_ADVANCED: BlurAdvancedOptions = {
  perCornerMask: true,
  independentBgBlur: true,
  foregroundIsolation: true,
  blurFalloff: 35,
  intensityMap: false,
  dynamicTransition: true,
  multiLayerComposition: true,
  qualityScaling: 85
};

export type ReflectionTechId =
  | 'environment-mapping'
  | 'cube-mapping'
  | 'screen-space'
  | 'planar'
  | 'ray-traced'
  | 'probe-based'
  | 'procedural'
  | 'fresnel-reflection';

export interface ReflectionTechSpec {
  id: ReflectionTechId;
  name: string;
  roleTr: string;
  gpuCost: number;
  optionalBackend?: boolean;
}

export const NOVA_REFLECTION_TECHNOLOGIES: ReflectionTechSpec[] = [
  { id: 'environment-mapping', name: 'Environment Mapping', roleTr: 'Ortamın ve HDR ışık kaynaklarının yansıtılması', gpuCost: 5 },
  { id: 'cube-mapping', name: 'Cube Mapping', roleTr: '360° çevresel küp haritası yansıması', gpuCost: 6 },
  { id: 'screen-space', name: 'Screen Space Reflection (SSR)', roleTr: 'Ekrandaki canlı pencere ve sahnenin yansıması', gpuCost: 10 },
  { id: 'planar', name: 'Planar Reflection', roleTr: 'Düzlemsel ayna benzeri yüksek doğruluklu yansıma', gpuCost: 9 },
  { id: 'ray-traced', name: 'Ray Traced Reflection', roleTr: 'İsteğe bağlı donanım hızlandırmalı ışın izlemeli yansıma', gpuCost: 15, optionalBackend: true },
  { id: 'probe-based', name: 'Probe-based Reflection', roleTr: 'Önceden hesaplanan yerel ortam probu yansıması', gpuCost: 4 },
  { id: 'procedural', name: 'Procedural Reflection', roleTr: 'Analitik shader ile düşük maliyetli ışık şeridi yansıması', gpuCost: 3 },
  { id: 'fresnel-reflection', name: 'Fresnel Reflection', roleTr: 'Görüş açısına bağlı kenar yoğunluklu fiziksel yansıma', gpuCost: 4 }
];

export interface ReflectionEngineConfig {
  technology: ReflectionTechId;
  directionDeg: number;
  intensity: number; // 0..100
  roughness: number; // 0..100
  distortion: number; // 0..100
  colorHex: string;
  resolutionScale: number; // 25..100 %
  updateFrequencyHz: number; // 15..120
  dynamicEnvCapture: boolean;
  localReflectionProbe: boolean;
  reflectionMask: 'full' | 'edges' | 'top-arc' | 'diagonal';
}

export const DEFAULT_REFLECTION_CONFIG: ReflectionEngineConfig = {
  technology: 'environment-mapping',
  directionDeg: 132,
  intensity: 55,
  roughness: 18,
  distortion: 14,
  colorHex: '#dbeafe',
  resolutionScale: 75,
  updateFrequencyHz: 60,
  dynamicEnvCapture: true,
  localReflectionProbe: true,
  reflectionMask: 'edges'
};

export interface RefractionCapabilitySpec {
  id: string;
  name: string;
  nameTr: string;
  defaultEnabled: boolean;
}

export const NOVA_REFRACTION_CAPABILITIES: RefractionCapabilitySpec[] = [
  { id: 'ssr-refraction', name: 'Screen-space refraction', nameTr: 'Ekran uzayı arka plan kırılımı', defaultEnabled: true },
  { id: 'depth-refraction', name: 'Depth-aware refraction', nameTr: 'Derinlik haritası duyarlı kırılım', defaultEnabled: true },
  { id: 'multi-layer-refraction', name: 'Multi-layer refraction', nameTr: 'Çok katmanlı bileşik kırılım', defaultEnabled: false },
  { id: 'chromatic-dispersion', name: 'Chromatic dispersion', nameTr: 'Kromatik RGB spektrum ayrışması', defaultEnabled: true },
  { id: 'ior-simulation', name: 'IOR simulation', nameTr: 'Fiziksel Snell kırılma indisi (1.0–2.42)', defaultEnabled: true },
  { id: 'thickness-distortion', name: 'Thickness-based distortion', nameTr: 'Cam kalınlığına bağlı optik bükülme', defaultEnabled: true },
  { id: 'normal-distortion', name: 'Normal-based distortion', nameTr: 'Yüzey normali tabanlı sapma', defaultEnabled: true },
  { id: 'curvature-refraction', name: 'Curvature-based refraction', nameTr: 'Dışbükey/içbükey eğrilik kırılımı', defaultEnabled: false },
  { id: 'edge-refraction', name: 'Edge refraction', nameTr: 'Pahlı kenar yoğunlaşmalı kırılım', defaultEnabled: true },
  { id: 'animated-refraction', name: 'Animated refraction', nameTr: 'Akışkan dalgalı dinamik kırılım', defaultEnabled: false },
  { id: 'caustic-approx', name: 'Caustic approximation', nameTr: 'Gerçek zamanlı yaklaşık kostik odaklanması', defaultEnabled: false }
];

export const NOVA_EFFECT_SUB_ENGINES = [
  { id: 'fresnel-engine', name: 'Fresnel Engine', featuresTr: 'Açısal yansıma, kenar tepkisi, Schlick F0' },
  { id: 'lighting-engine', name: 'Lighting Engine', featuresTr: 'HDR aydınlatma, alan ışıkları, rim lighting' },
  { id: 'shadow-engine', name: 'Shadow Engine', featuresTr: 'Temas gölgeleri, yumuşak gölge, ambient occlusion' },
  { id: 'bloom-engine', name: 'Bloom Engine', featuresTr: 'Seçici bloom, HDR parlaklık eşiği (threshold)' },
  { id: 'distortion-engine', name: 'Distortion Engine', featuresTr: 'Gürültü sapması, sıvı cam deformasyonu' },
  { id: 'caustics-engine', name: 'Caustics Engine', featuresTr: 'Işık odaklanma ve optik kırılma desenleri' },
  { id: 'dispersion-engine', name: 'Dispersion Engine', featuresTr: 'RGB ve spektral dalga boyu ayrışması' },
  { id: 'depth-engine', name: 'Depth Engine', featuresTr: 'Paralaks, derinlik haritası, katmanlı Z-uzayı' },
  { id: 'surface-engine', name: 'Surface Engine', featuresTr: 'Mikro pürüz, ince çizik, damlacık ve buzlanma' },
  { id: 'color-engine', name: 'Color Engine', featuresTr: 'Display P3, Rec. 2020, HDR10, ACES tone mapping' }
];

/* ============================================================================
   3. ADVANCED LIGHTING (10 MODELS) & ADVANCED SURFACE SYSTEM (12 MICRO-FEATURES)
   ============================================================================ */
export type LightingModelId =
  | 'ambient'
  | 'directional'
  | 'point'
  | 'spot'
  | 'area'
  | 'environment'
  | 'ibl'
  | 'hdr-environment'
  | 'local-probes'
  | 'dynamic-sources';

export const NOVA_LIGHTING_MODELS: Array<{ id: LightingModelId; name: string; descTr: string }> = [
  { id: 'ambient', name: 'Ambient Lighting', descTr: 'Dengeli çevresel dolgu aydınlatması' },
  { id: 'directional', name: 'Directional Lighting', descTr: 'Sonsuz uzaklıktan paralel yönlü ışık' },
  { id: 'point', name: 'Point Lighting', descTr: 'Noktasal küresel yayılımlı ışık kaynağı' },
  { id: 'spot', name: 'Spot Lighting', descTr: 'Koni açılı ve yumuşak düşüşlü spot ışık' },
  { id: 'area', name: 'Area Lighting', descTr: 'Yumuşak şerit/panel yansımaları üreten alan ışığı' },
  { id: 'environment', name: 'Environment Lighting', descTr: 'Duvar kağıdı ve arka plan renk örneklemeli ışık' },
  { id: 'ibl', name: 'Image-based Lighting (IBL)', descTr: 'Görüntü tabanlı fiziksel diffuse + specular aydınlatma' },
  { id: 'hdr-environment', name: 'HDR Environment Lighting', descTr: 'Geniş dinamik aralıklı (>1.0) stüdyo HDR ışık küresi' },
  { id: 'local-probes', name: 'Local Light Probes', descTr: 'Pencere çevresine özgü yerel ışık probları' },
  { id: 'dynamic-sources', name: 'Dynamic Light Sources', descTr: 'İmleç ve odakla gerçek zamanlı taşınan dinamik ışıklar' }
];

export interface AdvancedSurfaceMicroState {
  microRoughness: number; // 0..100 (default 6 - ultra subtle)
  surfaceImperfections: number; // 0..100 (default 3)
  microScratches: number; // 0..100 (default 0)
  fingerprints: number; // 0..100 (default 0)
  dustParticles: number; // 0..100 (default 2)
  condensation: number; // 0..100 (default 0)
  waterDroplets: number; // 0..100 (default 0)
  frostPatterns: number; // 0..100 (default 4)
  surfaceWaves: number; // 0..100 (default 6)
  normalMapping: number; // 0..100 (default 18)
  bumpMapping: number; // 0..100 (default 8)
  proceduralTexture: number; // 0..100 (default 10)
}

export const DEFAULT_MICRO_SURFACE: AdvancedSurfaceMicroState = {
  microRoughness: 0,
  surfaceImperfections: 0,
  microScratches: 0,
  fingerprints: 0,
  dustParticles: 0,
  condensation: 0,
  waterDroplets: 0,
  frostPatterns: 0,
  surfaceWaves: 0,
  normalMapping: 12,
  bumpMapping: 0,
  proceduralTexture: 0
};

export const NOVA_MICRO_SURFACE_ITEMS: Array<{
  key: keyof AdvancedSurfaceMicroState;
  name: string;
  descTr: string;
  recommendedMax: number;
}> = [
  { key: 'microRoughness', name: 'Micro Roughness', descTr: 'Mikroskobik pürüz', recommendedMax: 20 },
  { key: 'surfaceImperfections', name: 'Surface Imperfections', descTr: 'Küçük optik yüzey kusurları', recommendedMax: 15 },
  { key: 'microScratches', name: 'Micro Scratches', descTr: 'İnce kılcal çizikler', recommendedMax: 12 },
  { key: 'fingerprints', name: 'Fingerprints', descTr: 'Çok hafif dokunma izi', recommendedMax: 10 },
  { key: 'dustParticles', name: 'Dust Particles', descTr: 'Işıkta seçilen ince toz zerreleri', recommendedMax: 12 },
  { key: 'condensation', name: 'Condensation', descTr: 'Kenar buğulanması / yoğuşma', recommendedMax: 18 },
  { key: 'waterDroplets', name: 'Water Droplets', descTr: 'Kırılımlı mikro su damlacıkları', recommendedMax: 16 },
  { key: 'frostPatterns', name: 'Frost Patterns', descTr: 'Kristal buzlanma desenleri', recommendedMax: 24 },
  { key: 'surfaceWaves', name: 'Surface Waves', descTr: 'Akışkan yüzey dalgaları', recommendedMax: 25 },
  { key: 'normalMapping', name: 'Normal Mapping', descTr: 'Yüzey normali kabartı haritası', recommendedMax: 45 },
  { key: 'bumpMapping', name: 'Bump Mapping', descTr: 'Mikro yüzey deformasyonu', recommendedMax: 30 },
  { key: 'proceduralTexture', name: 'Procedural Texture', descTr: 'Algoritmik yüzey dokusu', recommendedMax: 35 }
];

/* ============================================================================
   4. FOUR ANIMATION SYSTEMS & SYNCHRONIZED ANIMATION COMPOSITION TIMELINE
   ============================================================================ */
export const NOVA_V2_ANIMATION_SYSTEMS = {
  material: {
    title: 'A. Material Animation',
    titleTr: 'Materyal Animasyonu (11)',
    descTr: 'Materyalin fiziksel optik parametreleri zaman içinde evrilir',
    items: [
      'Dynamic Opacity', 'Dynamic Refraction', 'Dynamic Reflection', 'Animated Roughness',
      'Animated Thickness', 'Dynamic Fresnel', 'Animated Dispersion', 'Surface Morphing',
      'Material Blending', 'Glass Dissolve', 'Glass Formation'
    ]
  },
  ui: {
    title: 'B. UI Motion',
    titleTr: 'Arayüz Hareketi (10)',
    descTr: 'Pencere, dock, widget ve bağlamsal menü koreografisi',
    items: [
      'Window Morphing', 'Dock Expansion', 'Magnetic Dock', 'Spatial Window Transition',
      'Floating Widgets', 'Elastic Window Drag', 'Smooth Resize', 'Dynamic Layer Transition',
      'Focus Transition', 'Contextual Menu Morphing'
    ]
  },
  physics: {
    title: 'C. Physical Motion',
    titleTr: 'Fizik Tabanlı Hareket (10)',
    descTr: 'Yay, atalet, çarpışma, yumuşak gövde ve akışkan simülasyonu',
    items: [
      'Spring Physics', 'Inertia', 'Momentum', 'Damping', 'Collision',
      'Elastic Deformation', 'Soft Body', 'Fluid Simulation', 'Magnetic Attraction', 'Gesture Physics'
    ]
  },
  light: {
    title: 'D. Light Motion',
    titleTr: 'Işık Animasyonu (8)',
    descTr: 'Işığın ve kostik yansımaların cam yüzeyi üzerinde hareketi',
    items: [
      'Moving Reflection', 'Dynamic Light Sweep', 'Animated Fresnel', 'Traveling Highlight',
      'Aurora Flow', 'Caustic Animation', 'Dynamic Specular', 'Reactive Lighting'
    ]
  }
};

export interface CompositionTimelineTrack {
  id: 'scale' | 'opacity' | 'blur' | 'fresnel' | 'springY' | 'depthZ';
  labelTr: string;
  system: 'UI' | 'Material' | 'Physics' | 'Light';
  startPct: number;
  endPct: number;
  from: number;
  to: number;
  unit: string;
  color: string;
}

export const WINDOW_OPEN_COMPOSITION_TRACKS: CompositionTimelineTrack[] = [
  { id: 'scale', labelTr: 'Pencere Ölçeği (Scale)', system: 'UI', startPct: 0, endPct: 75, from: 0.9, to: 1.0, unit: '×', color: '#38bdf8' },
  { id: 'opacity', labelTr: 'Cam Opaklığı (Opacity)', system: 'Material', startPct: 0, endPct: 55, from: 0, to: 100, unit: '%', color: '#818cf8' },
  { id: 'blur', labelTr: 'Dinamik Bulanıklık (Blur Settle)', system: 'Material', startPct: 10, endPct: 80, from: 36, to: 20, unit: 'px', color: '#a855f7' },
  { id: 'fresnel', labelTr: 'Kenar Fresnel & Işık Taraması', system: 'Light', startPct: 22, endPct: 92, from: 10, to: 85, unit: '%', color: '#f472b6' },
  { id: 'springY', labelTr: 'Harmonik Yay Oturması (Spring Y)', system: 'Physics', startPct: 0, endPct: 100, from: 26, to: 0, unit: 'px', color: '#34d399' },
  { id: 'depthZ', labelTr: 'Materyal Z-Derinlik Oturması', system: 'UI', startPct: 15, endPct: 95, from: -32, to: 0, unit: 'px', color: '#fbbf24' }
];

export interface EvaluatedTimelineFrame {
  progressPct: number;
  scale: number;
  opacity: number;
  blurPx: number;
  fresnelPct: number;
  springYPx: number;
  depthZPx: number;
}

/** Evaluates synchronized multi-track Animation Composition at progress [0..1] */
export function evaluateCompositionTimeline(progress01: number): EvaluatedTimelineFrame {
  const t = Math.max(0, Math.min(1, progress01));
  const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
  const dampedOvershoot = (x: number) => 1 - Math.exp(-5.5 * x) * Math.cos(10 * x);

  const sample = (track: CompositionTimelineTrack, spring = false) => {
    const start = track.startPct / 100;
    const end = track.endPct / 100;
    const local = Math.max(0, Math.min(1, (t - start) / Math.max(0.01, end - start)));
    const eased = spring ? dampedOvershoot(local) : easeOutCubic(local);
    return track.from + (track.to - track.from) * eased;
  };

  return {
    progressPct: Math.round(t * 100),
    scale: Number(sample(WINDOW_OPEN_COMPOSITION_TRACKS[0], true).toFixed(3)),
    opacity: Number((sample(WINDOW_OPEN_COMPOSITION_TRACKS[1]) / 100).toFixed(2)),
    blurPx: Number(sample(WINDOW_OPEN_COMPOSITION_TRACKS[2]).toFixed(1)),
    fresnelPct: Math.round(sample(WINDOW_OPEN_COMPOSITION_TRACKS[3])),
    springYPx: Number(sample(WINDOW_OPEN_COMPOSITION_TRACKS[4], true).toFixed(1)),
    depthZPx: Number(sample(WINDOW_OPEN_COMPOSITION_TRACKS[5]).toFixed(1))
  };
}

/* ============================================================================
   5. PHOTOSHOP-STYLE LAYERED EFFECT STACK EDITOR (Section 5.2)
   ============================================================================ */
export type EffectBlendMode = 'normal' | 'screen' | 'overlay' | 'soft-light' | 'add' | 'multiply';
export type EffectMaskMode = 'full' | 'edges' | 'radial' | 'top-highlight' | 'per-corner';

export interface NovaEffectStackLayer {
  id: string;
  effectId: string;
  label: string;
  detail: string;
  category: 'Material' | 'Blur' | 'Optical' | 'Lighting' | 'Light' | 'Surface';
  enabled: boolean;
  intensity: number; // 0..100
  blendMode: EffectBlendMode;
  opacity: number; // 0..100
  mask: EffectMaskMode;
  animationBinding: 'none' | 'hover' | 'focus' | 'scroll' | 'cursor-light' | 'time-loop';
  qualityLevel: 'eco' | 'balanced' | 'high' | 'ultra';
  gpuCost: number;
}

export const NOVA_OBSIDIAN_DEFAULT_STACK: NovaEffectStackLayer[] = [
  {
    id: 'layer_01',
    effectId: 'base-material',
    label: 'Base Material',
    detail: 'Smoked Optical Glass · Obsidian',
    category: 'Material',
    enabled: true,
    intensity: 74,
    blendMode: 'normal',
    opacity: 96,
    mask: 'full',
    animationBinding: 'none',
    qualityLevel: 'eco',
    gpuCost: 4
  },
  {
    id: 'layer_02',
    effectId: 'frosted-blur',
    label: 'Background Blur',
    detail: 'Dual Kawase · 20 px',
    category: 'Blur',
    enabled: true,
    intensity: 68,
    blendMode: 'normal',
    opacity: 100,
    mask: 'per-corner',
    animationBinding: 'focus',
    qualityLevel: 'eco',
    gpuCost: 5
  },
  {
    id: 'layer_03',
    effectId: 'refraction',
    label: 'Refraction',
    detail: 'IOR · 1.48 · Subtle Edge',
    category: 'Optical',
    enabled: true,
    intensity: 48,
    blendMode: 'normal',
    opacity: 85,
    mask: 'edges',
    animationBinding: 'cursor-light',
    qualityLevel: 'balanced',
    gpuCost: 8
  },
  {
    id: 'layer_04',
    effectId: 'fresnel',
    label: 'Fresnel',
    detail: 'Edge intensity · 0.35',
    category: 'Lighting',
    enabled: true,
    intensity: 54,
    blendMode: 'screen',
    opacity: 78,
    mask: 'edges',
    animationBinding: 'hover',
    qualityLevel: 'balanced',
    gpuCost: 5
  },
  {
    id: 'layer_05',
    effectId: 'environment-reflection',
    label: 'Reflection',
    detail: 'Environment · 0.55',
    category: 'Optical',
    enabled: true,
    intensity: 55,
    blendMode: 'soft-light',
    opacity: 72,
    mask: 'top-highlight',
    animationBinding: 'cursor-light',
    qualityLevel: 'balanced',
    gpuCost: 6
  },
  {
    id: 'layer_06',
    effectId: 'ggx-specular',
    label: 'GGX Specular',
    detail: 'Cook-Torrance GGX · Glow Kapalı',
    category: 'Lighting',
    enabled: true,
    intensity: 44,
    blendMode: 'screen',
    opacity: 68,
    mask: 'top-highlight',
    animationBinding: 'cursor-light',
    qualityLevel: 'balanced',
    gpuCost: 5
  },
  {
    id: 'layer_07',
    effectId: 'rim-lighting',
    label: 'Edge Highlight',
    detail: 'Soft white · 0.20',
    category: 'Surface',
    enabled: true,
    intensity: 42,
    blendMode: 'overlay',
    opacity: 82,
    mask: 'edges',
    animationBinding: 'hover',
    qualityLevel: 'eco',
    gpuCost: 4
  }
];

/* ============================================================================
   6. CONSOLIDATED 8 CORE ENGINES + 15 INFRASTRUCTURE SERVICES + DYNAMIC RENDER GRAPH
   ============================================================================ */
export interface ConsolidatedCoreEngineSpec {
  id: string;
  name: string;
  roleTr: string;
  submodules: string[];
  rustCratePath: string;
}

export const NOVA_V2_CORE_ENGINES: ConsolidatedCoreEngineSpec[] = [
  { id: 'graphics', name: 'Graphics Engine', roleTr: 'Render Graph, GPU soyutlama (wgpu/WebGPU/WebGL2), WGSL derleyici', submodules: ['Render Graph', 'GPU Backend', 'Shader Compiler', 'Frame Scheduler'], rustCratePath: 'crates/graphics/' },
  { id: 'material', name: 'Material Engine', roleTr: 'Cam & fiziksel materyaller (Metal, Seramik, Su), prosedürel node graf', submodules: ['Glass', 'Surface', 'Metal', 'Ceramic', 'Material Graph'], rustCratePath: 'crates/materials/' },
  { id: 'optical', name: 'Optical Engine', roleTr: '12 Blur algoritması, 8 Yansıma, 11 Kırılım, Fresnel ve Dispersiyon', submodules: ['Blur', 'Reflection', 'Refraction', 'Fresnel', 'Dispersion'], rustCratePath: 'crates/optics/' },
  { id: 'motion', name: 'Motion Engine', roleTr: '4 animasyon sistemi, çok kanallı zaman çizelgesi, yay fiziği, durum makinesi', submodules: ['Timeline', 'Spring', 'Physics', 'State Machine'], rustCratePath: 'crates/motion/' },
  { id: 'composition', name: 'Composition Engine', roleTr: 'Pencere/Dock/Widget katmanları, maskeleme ve Z-uzayı derinliği', submodules: ['Layer', 'Window', 'Mask', 'Depth', 'Clipping'], rustCratePath: 'crates/composition/' },
  { id: 'interaction', name: 'Interaction Engine', roleTr: 'İmleç ışık takibi, dokunuş dalgaları, jest fiziği ve odak yönetimi', submodules: ['Pointer', 'Gesture', 'Hover', 'Focus'], rustCratePath: 'crates/interaction/' },
  { id: 'appearance', name: 'Appearance Engine', roleTr: '8-kapsamlı tema, Display P3/HDR renk yönetimi ve sürüm presetleri', submodules: ['Theme', 'Color', 'Preset', 'Profile'], rustCratePath: 'crates/appearance/' },
  { id: 'adaptive', name: 'Adaptive Engine', roleTr: 'GPU bütçesi, kalite ölçekleme, güç ve termal optimizasyon', submodules: ['GPU Budget', 'Quality Scaling', 'Power', 'Thermal'], rustCratePath: 'crates/adaptive/' }
];

export const NOVA_V2_INFRASTRUCTURE_SERVICES: Array<{ name: string; roleTr: string }> = [
  { name: 'Event Bus', roleTr: 'Motorlar arası asenkron olay köprüsü' },
  { name: 'Render Graph Scheduler', roleTr: 'Bağımlılık çözümlü dinamik pass çizelgeleyici' },
  { name: 'Resource Manager', roleTr: 'GPU buffer, render target ve doku yaşam döngüsü' },
  { name: 'Asset Pipeline', roleTr: 'Materyal/HDR/normal harita yükleme hattı' },
  { name: 'Shader Cache', roleTr: 'Derlenmiş WGSL/GLSL varyant önbelleği' },
  { name: 'Texture Cache', roleTr: 'Ortak sahne yakalama ve blur doku havuzu' },
  { name: 'GPU Memory Manager', roleTr: 'VRAM kota takibi ve çöp toplama' },
  { name: 'Plugin Registry', roleTr: 'Harici efekt, materyal ve shader eklenti kaydı' },
  { name: 'Material Registry', roleTr: '61 görünüm stili ve 5 amiral cam ailesi kaydı' },
  { name: 'Configuration Manager', roleTr: '8-kapsamlı kalıcı ayar katmanı' },
  { name: 'Diagnostics Service', roleTr: 'Canlı render uyarısı ve shader doğrulama' },
  { name: 'Telemetry / Profiler', roleTr: 'Pass bazlı ms, VRAM ve FPS ölçümü' },
  { name: 'Version Manager', roleTr: 'Şema sürümü ve geri alma (Undo/Redo) geçmişi' },
  { name: 'Serialization System', roleTr: 'Serde / JSON preset aktarım doğrulayıcısı' },
  { name: 'Capability Detection', roleTr: 'WebGPU, Display P3, HDR ve donanım algılama' }
];

export interface DynamicRenderPassNode {
  id: string;
  order: number;
  name: string;
  stageTr: string;
  dependsOn: string[];
  active: boolean;
  skippedReasonTr?: string;
  sharedResource?: string;
  estimatedMs: number;
  vramMb: number;
}

export interface DynamicRenderGraphResult {
  passes: DynamicRenderPassNode[];
  activePassCount: number;
  skippedPassCount: number;
  totalFrameMs: number;
  savedFrameMs: number;
  estimatedVramMb: number;
  sharedSceneCaptureEnabled: boolean;
  dirtyRegionOptimization: boolean;
}

/**
 * Dynamic Dependency-Solved Render Graph (Section 6.3):
 * Automatically prunes unused passes (e.g., Reflection Pass skipped when Reflection layer is OFF)
 * and reuses shared Scene Capture + Regional Blur textures across panels.
 */
export function buildDynamicRenderGraph(opts: {
  blurAlgorithm: BlurAlgorithmId;
  blurRadiusPx: number;
  reflectionEnabled: boolean;
  reflectionTech: ReflectionTechId;
  refractionEnabled: boolean;
  fresnelEnabled: boolean;
  bloomEnabled: boolean;
  colorSpace: ColorSpaceStandardId;
  resolutionScale: number;
  dirtyRegionUpdates: boolean;
}): DynamicRenderGraphResult {
  const scaleFactor = Math.max(0.5, opts.resolutionScale);
  const blurSpec = NOVA_BLUR_ALGORITHMS.find((b) => b.id === opts.blurAlgorithm) || NOVA_BLUR_ALGORITHMS[0];
  const reflSpec = NOVA_REFLECTION_TECHNOLOGIES.find((r) => r.id === opts.reflectionTech) || NOVA_REFLECTION_TECHNOLOGIES[0];
  const needsDepthNormal = opts.refractionEnabled || opts.reflectionEnabled || opts.fresnelEnabled;

  const rawPasses: Array<Omit<DynamicRenderPassNode, 'order'>> = [
    {
      id: 'scene-inputs',
      name: 'Scene / Window Inputs',
      stageTr: 'Pencere, Dock ve UI Geometri Girişi',
      dependsOn: [],
      active: true,
      sharedResource: opts.dirtyRegionUpdates ? 'Dirty-Region Rect List' : 'Full Frame Bounds',
      estimatedMs: opts.dirtyRegionUpdates ? 0.18 : 0.35,
      vramMb: 4
    },
    {
      id: 'scene-capture',
      name: 'Shared Scene Capture',
      stageTr: 'Ortak Sahne Yakalama (Tek Geçiş)',
      dependsOn: ['scene-inputs'],
      active: true,
      sharedResource: 'Shared Scene RT (1x)',
      estimatedMs: Number((0.42 * scaleFactor).toFixed(2)),
      vramMb: Math.round(14 * scaleFactor)
    },
    {
      id: 'bg-sampling',
      name: 'Background Sampling',
      stageTr: 'Bölgesel Arka Plan Örnekleme',
      dependsOn: ['scene-capture'],
      active: true,
      sharedResource: 'Mip Pyramid Cache',
      estimatedMs: Number((0.24 * scaleFactor).toFixed(2)),
      vramMb: Math.round(8 * scaleFactor)
    },
    {
      id: 'blur-pass',
      name: `Blur Pass (${blurSpec.name})`,
      stageTr: `${blurSpec.passes} geçiş · ${opts.blurRadiusPx}px bölgesel blur`,
      dependsOn: ['bg-sampling'],
      active: opts.blurRadiusPx > 0,
      skippedReasonTr: opts.blurRadiusPx <= 0 ? 'Blur yarıçapı 0px — pass otomatik atlandı' : undefined,
      sharedResource: 'Shared Kawase Ping-Pong RT',
      estimatedMs: Number((0.18 * blurSpec.gpuCost * scaleFactor).toFixed(2)),
      vramMb: Math.round(12 * scaleFactor)
    },
    {
      id: 'depth-normal',
      name: 'Depth & Normal Pass',
      stageTr: 'Kalınlık, SDF Normal ve Z-Derinlik Haritası',
      dependsOn: ['scene-inputs'],
      active: needsDepthNormal,
      skippedReasonTr: !needsDepthNormal ? 'Optik/Yansıma/Fresnel kapalı — atlandı' : undefined,
      sharedResource: 'G-Buffer Normal+Depth',
      estimatedMs: Number((0.36 * scaleFactor).toFixed(2)),
      vramMb: Math.round(10 * scaleFactor)
    },
    {
      id: 'refraction-pass',
      name: 'Refraction Pass',
      stageTr: 'Snell IOR Kırılım & Kromatik Dispersiyon',
      dependsOn: ['blur-pass', 'depth-normal'],
      active: opts.refractionEnabled,
      skippedReasonTr: !opts.refractionEnabled ? 'Refraction katmanı kapalı — pass atlandı' : undefined,
      estimatedMs: Number((0.68 * scaleFactor).toFixed(2)),
      vramMb: Math.round(8 * scaleFactor)
    },
    {
      id: 'reflection-pass',
      name: `Reflection Pass (${reflSpec.name})`,
      stageTr: 'Ortam / SSR / Prob Yansıma Sentezi',
      dependsOn: ['depth-normal'],
      active: opts.reflectionEnabled,
      skippedReasonTr: !opts.reflectionEnabled ? 'Reflection katmanı kapalı — gereksiz pass atlandı' : undefined,
      sharedResource: 'Local Reflection Probe Cache',
      estimatedMs: Number((0.12 * reflSpec.gpuCost * scaleFactor).toFixed(2)),
      vramMb: Math.round(10 * scaleFactor)
    },
    {
      id: 'fresnel-specular',
      name: 'Fresnel & Specular',
      stageTr: 'Açısal Kenar Yansıması & Parlak Vurgu',
      dependsOn: ['depth-normal'],
      active: opts.fresnelEnabled,
      skippedReasonTr: !opts.fresnelEnabled ? 'Fresnel katmanı kapalı — pass atlandı' : undefined,
      estimatedMs: Number((0.32 * scaleFactor).toFixed(2)),
      vramMb: 4
    },
    {
      id: 'material-comp',
      name: 'Material Composition',
      stageTr: 'Fiziksel Cam / Yüzey / Mikro-Doku Birleştirme',
      dependsOn: ['blur-pass', 'refraction-pass', 'reflection-pass', 'fresnel-specular'],
      active: true,
      estimatedMs: Number((0.46 * scaleFactor).toFixed(2)),
      vramMb: 8
    },
    {
      id: 'bloom-grading',
      name: 'Bloom & Color Grading',
      stageTr: `Seçici HDR Bloom & ${opts.colorSpace} Tone Mapping`,
      dependsOn: ['material-comp'],
      active: opts.bloomEnabled,
      skippedReasonTr: !opts.bloomEnabled ? 'Selective Bloom kapalı — pass atlandı' : undefined,
      estimatedMs: Number((0.52 * scaleFactor).toFixed(2)),
      vramMb: 8
    },
    {
      id: 'final-compositor',
      name: 'Final Compositor',
      stageTr: 'Lineer Işık Kompozitörü & Kenar Pahları',
      dependsOn: ['material-comp', 'bloom-grading'],
      active: true,
      estimatedMs: 0.28,
      vramMb: 6
    },
    {
      id: 'display-output',
      name: 'Display Output',
      stageTr: `${opts.colorSpace} Ekran Profili & Gamma Çıkışı`,
      dependsOn: ['final-compositor'],
      active: true,
      estimatedMs: 0.14,
      vramMb: 4
    }
  ];

  const passes: DynamicRenderPassNode[] = rawPasses.map((p, idx) => ({ ...p, order: idx + 1 }));
  const totalFrameMs = Number(
    passes.filter((p) => p.active).reduce((s, p) => s + p.estimatedMs, 0).toFixed(2)
  );
  const savedFrameMs = Number(
    passes.filter((p) => !p.active).reduce((s, p) => s + p.estimatedMs, 0).toFixed(2)
  );
  const estimatedVramMb = passes.filter((p) => p.active).reduce((s, p) => s + p.vramMb, 0);

  return {
    passes,
    activePassCount: passes.filter((p) => p.active).length,
    skippedPassCount: passes.filter((p) => !p.active).length,
    totalFrameMs,
    savedFrameMs,
    estimatedVramMb,
    sharedSceneCaptureEnabled: true,
    dirtyRegionOptimization: opts.dirtyRegionUpdates
  };
}

/* ============================================================================
   7. PROCEDURAL MATERIAL NODE DESIGNER (Section 9)
   ============================================================================ */
export interface ProceduralMaterialNode {
  id: string;
  kind: 'base-glass' | 'noise-micro' | 'fresnel-ramp' | 'refraction-lens' | 'color-tint' | 'output';
  titleTr: string;
  enabled: boolean;
  paramLabel: string;
  value: number; // 0..100
  outputsTo: string[];
}

export const DEFAULT_PROCEDURAL_NODES: ProceduralMaterialNode[] = [
  { id: 'pn_base', kind: 'base-glass', titleTr: 'Base Optical Glass', enabled: true, paramLabel: 'Transparency', value: 34, outputsTo: ['pn_refract', 'pn_out'] },
  { id: 'pn_noise', kind: 'noise-micro', titleTr: 'Perlin Micro-Roughness', enabled: true, paramLabel: 'Roughness', value: 18, outputsTo: ['pn_fresnel', 'pn_out'] },
  { id: 'pn_refract', kind: 'refraction-lens', titleTr: 'Snell IOR Lens', enabled: true, paramLabel: 'IOR Scale', value: 48, outputsTo: ['pn_out'] },
  { id: 'pn_fresnel', kind: 'fresnel-ramp', titleTr: 'Schlick Fresnel Rim', enabled: true, paramLabel: 'Edge Boost', value: 56, outputsTo: ['pn_out'] },
  { id: 'pn_tint', kind: 'color-tint', titleTr: 'Obsidian Tint Ramp', enabled: true, paramLabel: 'Tint Alpha', value: 44, outputsTo: ['pn_out'] },
  { id: 'pn_out', kind: 'output', titleTr: 'Nova BSDF Output', enabled: true, paramLabel: 'Master Blend', value: 100, outputsTo: [] }
];

export function compileProceduralMaterialNodes(nodes: ProceduralMaterialNode[]): Partial<MaterialParameters> {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const base = byId.get('pn_base');
  const noise = byId.get('pn_noise');
  const refract = byId.get('pn_refract');
  const tint = byId.get('pn_tint');

  const transparency = base?.enabled ? base.value : 20;
  const roughness = noise?.enabled ? noise.value : 5;
  const ior = refract?.enabled ? Number((1.05 + (refract.value / 100) * 1.35).toFixed(2)) : 1.0;
  const dispersion = refract?.enabled ? Math.round(refract.value * 0.75) : 0;
  const tintAlpha = tint?.enabled ? tint.value : 12;

  return {
    transparency,
    opacity: Math.max(12, 100 - transparency),
    roughness,
    ior,
    dispersion,
    tintAlpha
  };
}

/* ============================================================================
   8. 8-SCOPE HIERARCHY OVERRIDES (Section 5.5) & COLOR MANAGEMENT (Section 8)
   ============================================================================ */
export type VisualScopeLevel =
  | 'global'
  | 'workspace'
  | 'application'
  | 'window'
  | 'component'
  | 'state'
  | 'device'
  | 'display';

export interface ScopeHierarchySpec {
  level: VisualScopeLevel;
  nameTr: string;
  exampleTr: string;
}

export const NOVA_8_SCOPES: ScopeHierarchySpec[] = [
  { level: 'global', nameTr: '1. Global', exampleTr: 'Genel Nova Obsidian Liquid Glass teması' },
  { level: 'workspace', nameTr: '2. Workspace', exampleTr: 'Depo, Finans veya Analitik çalışma alanı profili' },
  { level: 'application', nameTr: '3. Application', exampleTr: 'Zaiko ERP uygulamasına özgü kurumsal materyal' },
  { level: 'window', nameTr: '4. Window', exampleTr: 'Modal sihirbazlar ve pencereler için özel efekt' },
  { level: 'component', nameTr: '5. Component', exampleTr: 'Dock: Glossy · Pencere: Frosted · Bildirim: Crystal' },
  { level: 'state', nameTr: '6. State', exampleTr: 'Hover, Focus, Active ve Disabled optik tepkisi' },
  { level: 'device', nameTr: '7. Device', exampleTr: 'Windows GPU / Android OLED / Web donanım profili' },
  { level: 'display', nameTr: '8. Display', exampleTr: 'Display P3, Rec. 2020, HDR10 ve ekran kalibrasyonu' }
];

export interface ComponentScopeOverrides {
  dockStyleId: string; // Default: glossy-glass
  windowPanelStyleId: string; // Default: frosted-glass
  notificationStyleId: string; // Default: crystal-glass
  buttonStyleId: string; // Default: clear-glass
}

export const DEFAULT_COMPONENT_SCOPES: ComponentScopeOverrides = {
  dockStyleId: 'glossy-glass',
  windowPanelStyleId: 'frosted-glass',
  notificationStyleId: 'crystal-glass',
  buttonStyleId: 'clear-glass'
};

export type ColorSpaceStandardId =
  | 'srgb'
  | 'display-p3'
  | 'rec-2020'
  | 'linear-rgb'
  | 'scrgb'
  | 'hdr10-pq'
  | 'hlg'
  | 'aces-tonemap';

export interface ColorSpaceStandardSpec {
  id: ColorSpaceStandardId;
  name: string;
  gamutNoteTr: string;
  isHdr: boolean;
  transferFn: string;
}

export const NOVA_COLOR_STANDARDS: ColorSpaceStandardSpec[] = [
  { id: 'display-p3', name: 'Display P3', gamutNoteTr: 'DCI-P3’ten ayrıdır (D65 beyaz nokta, sRGB transfer) — modern OLED/Mac/iOS arayüz standardı', isHdr: false, transferFn: 'sRGB-Piecewise' },
  { id: 'srgb', name: 'sRGB', gamutNoteTr: 'Evrensel standart sRGB renk uzayı (maksimum uyumluluk)', isHdr: false, transferFn: 'Gamma 2.2' },
  { id: 'rec-2020', name: 'Rec. 2020', gamutNoteTr: 'Ultra geniş yayın ve HDR renk gamutu', isHdr: true, transferFn: 'BT.2020' },
  { id: 'linear-rgb', name: 'Linear RGB', gamutNoteTr: 'Lineer-ışık fiziksel kompozisyon ve doğru blur harmanlama uzayı', isHdr: false, transferFn: 'Linear 1.0' },
  { id: 'scrgb', name: 'scRGB', gamutNoteTr: 'Windows DWM / WCG genişletilmiş 16-bit kayan noktalı HDR uzayı', isHdr: true, transferFn: 'Extended Linear' },
  { id: 'hdr10-pq', name: 'HDR10 / PQ', gamutNoteTr: 'ST.2084 algısal niceleyici (OS + ekran HDR zinciri gerektirir)', isHdr: true, transferFn: 'PQ ST.2084' },
  { id: 'hlg', name: 'HLG', gamutNoteTr: 'Hybrid Log-Gamma SDR/HDR geriye dönük uyumlu eğri', isHdr: true, transferFn: 'ARIB STD-B67' },
  { id: 'aces-tonemap', name: 'ACES Tone Mapping', gamutNoteTr: 'Yüksek parlaklıklı bloom/specular vurgularında sinematik sıkıştırma', isHdr: true, transferFn: 'ACES Filmic' }
];

export interface ColorManagementConfig {
  standard: ColorSpaceStandardId;
  linearLightCompositing: boolean;
  hdrAwareBloom: boolean;
  gammaCorrection: number; // 1.8 .. 2.6 (default 2.2)
  dynamicContrastBoost: number; // 0..40 %
  perDisplayCalibration: boolean;
}

export const DEFAULT_COLOR_MANAGEMENT: ColorManagementConfig = {
  standard: 'display-p3',
  linearLightCompositing: true,
  hdrAwareBloom: true,
  gammaCorrection: 2.2,
  dynamicContrastBoost: 8,
  perDisplayCalibration: true
};

/* ============================================================================
   9. SANDBOXED WGSL SHADER VALIDATOR (Section 5.3 — Security & GPU Stability)
   ============================================================================ */
export interface WgslValidationResult {
  valid: boolean;
  errorsTr: string[];
  warningsTr: string[];
  estimatedInstructions: number;
  sandboxLimitMaxInstructions: number;
}

export function validateWgslShaderSandbox(source: string): WgslValidationResult {
  const errorsTr: string[] = [];
  const warningsTr: string[] = [];
  const maxInstructions = 400;
  const trimmed = source.trim();

  if (trimmed.length === 0) {
    errorsTr.push('Shader kaynak kodu boş olamaz.');
  }
  if (trimmed.length > 16000) {
    errorsTr.push('Sandbox sınırı aşıldı: Shader boyutu 16 KB üzerinde olamaz.');
  }
  if (!trimmed.includes('@fragment')) {
    errorsTr.push('Eksik giriş noktası: @fragment aşaması tanımlanmalıdır.');
  }
  if (/\bwhile\s*\(\s*true\s*\)/i.test(trimmed) || /\bloop\s*\{/.test(trimmed)) {
    errorsTr.push('GPU kararlılık kuralı: Sınırsız while(true) veya koşulsuz loop{} sandbox tarafından engellendi.');
  }
  if (/storage,\s*read_write/i.test(trimmed)) {
    errorsTr.push('Sandbox güvenlik kuralı: Kullanıcı shader’ları read_write storage buffer açamaz.');
  }

  const openBraces = (trimmed.match(/\{/g) || []).length;
  const closeBraces = (trimmed.match(/\}/g) || []).length;
  if (openBraces !== closeBraces) {
    errorsTr.push(`Parantez uyuşmazlığı: ${openBraces} açılan '{' karşısında ${closeBraces} kapanan '}' var.`);
  }

  const lines = trimmed.split('\n').filter((l) => l.trim().length > 0 && !l.trim().startsWith('//'));
  const estimatedInstructions = Math.min(999, lines.length * 4);
  if (estimatedInstructions > maxInstructions) {
    errorsTr.push(`Komut bütçesi aşıldı (${estimatedInstructions}/${maxInstructions}).`);
  } else if (estimatedInstructions > 260) {
    warningsTr.push('Orta-yüksek shader karmaşıklığı: Mobil/Eco profillerde hafif varyant önerilir.');
  }

  return {
    valid: errorsTr.length === 0,
    errorsTr,
    warningsTr,
    estimatedInstructions,
    sandboxLimitMaxInstructions: maxInstructions
  };
}
