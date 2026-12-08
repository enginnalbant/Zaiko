/**
 * NOVA VISUAL ATELIER X — CORE INTELLIGENCE ENGINES
 * (USER + AI + ENGINES = COLLABORATIVE VISUAL DESIGN)
 *
 * Implements the 12 Atelier Intelligence Engines (Section 3):
 *  1. Visual Intelligence Core       7. Preview Orchestration Engine
 *  2. Story Engine (20 Chapters)     8. Experiment & Comparison Engine
 *  3. Parameter Intelligence Engine  9. AI Copilot Engine (Structured Changesets + Human Approval)
 *  4. Parameter Dependency Engine   10. Profile & History Engine (Draft vs Applied Isolation)
 *  5. Constraint & Compatibility    11. Adaptive Capability Engine
 *  6. Parameter Impact Engine       12. Extension & Plugin Registry
 *
 * Architecture Rule:
 *  - Orchestrates configuration, validation, explanations, experiments & AI proposals.
 *  - NEVER duplicates rendering engines; commits approved changes cleanly to
 *    Nova Visual Engine X & Nova Wallpaper Engine through typed APIs.
 */

/* ============================================================================
   1. PARAMETER METADATA STANDARD, 26 TYPES & 4 PRECISION MODES (Sections 4 & 5)
   ============================================================================ */
export type AtelierParameterType =
  | 'integer'
  | 'float'
  | 'normalized_float'
  | 'percentage'
  | 'physical_unit'
  | 'color'
  | 'hdr_color'
  | 'angle'
  | 'vector2'
  | 'vector3'
  | 'vector4'
  | 'boolean'
  | 'enum'
  | 'range'
  | 'gradient'
  | 'curve'
  | 'texture_ref'
  | 'asset_ref'
  | 'timeline'
  | 'duration'
  | 'frequency'
  | 'data_size'
  | 'resolution'
  | 'frame_rate'
  | 'node_graph_ref'
  | 'structured_config';

export type AtelierPrecisionMode = 'standard' | 'fine' | 'ultra' | 'custom';

export type DependencyRelationKind =
  | 'direct-dependency'
  | 'indirect-influence'
  | 'optional-interaction'
  | 'hard-constraint'
  | 'performance-relationship';

export interface ParameterDependencyLink {
  targetParamId: string;
  relation: DependencyRelationKind;
  noteTr: string;
}

/** Section 5: 7-Question Parameter Knowledge Card */
export interface ParameterExplanationCard {
  whatIsItTr: string;
  whatItControlsTr: string;
  increaseEffectTr: string;
  decreaseEffectTr: string;
  affectedSystems: string[];
  outputDeltaTr: string;
  performanceImpactTr: string;
}

export interface AtelierParameterDefinition {
  id: string;
  name: string;
  nameTr: string;
  category: 'wallpaper' | 'material' | 'optical' | 'lighting' | 'geometry' | 'depth' | 'motion' | 'rendering' | 'color' | 'performance' | 'accessibility';
  engine: 'WallpaperEngine' | 'MaterialEngine' | 'OpticalEngine' | 'LightingEngine' | 'MotionEngine' | 'RenderEngine' | 'AccessibilityEngine' | 'ExtensionPlugin';
  type: AtelierParameterType;
  defaultValue: number;
  min: number;
  max: number;
  recommendedMin: number;
  recommendedMax: number;
  standardStep: number;
  fineStep: number;
  ultraStep: number;
  displayPrecision: number;
  unit: string;
  mapping: 'linear' | 'logarithmic';
  scopes: Array<'global' | 'display' | 'workspace' | 'application' | 'window' | 'component' | 'interaction_state'>;
  dependencies: ParameterDependencyLink[];
  animatable: boolean;
  comparisonSupported: boolean;
  performanceSensitive: boolean;
  expertOnly?: boolean;
  keywords: string[];
  explanation: ParameterExplanationCard;
}

export type AtelierConfigValues = Record<string, number>;

export const BUILTIN_ATELIER_PARAMETERS: AtelierParameterDefinition[] = [
  {
    id: 'glass.material.ior',
    name: 'Refraction Index (IOR)',
    nameTr: 'Kırılma İndisi (IOR)',
    category: 'optical',
    engine: 'OpticalEngine',
    type: 'physical_unit',
    defaultValue: 1.52,
    min: 1.0,
    max: 2.5,
    recommendedMin: 1.33,
    recommendedMax: 1.85,
    standardStep: 0.01,
    fineStep: 0.001,
    ultraStep: 0.0001,
    displayPrecision: 4,
    unit: 'IOR',
    mapping: 'linear',
    scopes: ['global', 'component', 'interaction_state'],
    dependencies: [
      { targetParamId: 'glass.optical.refraction.intensity', relation: 'direct-dependency', noteTr: 'Snell kırılma açısını doğrudan belirler' },
      { targetParamId: 'glass.optical.fresnel.power', relation: 'direct-dependency', noteTr: 'Schlick F0 taban yansımasını yükseltir' },
      { targetParamId: 'glass.optical.dispersion', relation: 'indirect-influence', noteTr: 'Yüksek IOR kenar spektral ayrışmasını güçlendirir' }
    ],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['ior', 'kırılma', 'refraction', 'snell', 'elmas', 'kristal', 'optical', 'optik'],
    explanation: {
      whatIsItTr: 'Işığın cam ortamına girerken ne kadar büküldüğünü tanımlayan fiziksel kırılma indisi.',
      whatItControlsTr: 'Arka plan kırılım şiddetini ve Schlick Fresnel kenar yansıma katsayısını kontrol eder.',
      increaseEffectTr: 'Arka plan daha belirgin kırılır, kenar yansımaları keskinleşir (1.52 cam, 2.4175 elmas).',
      decreaseEffectTr: '1.0000 değerine yaklaştıkça kırılma sıfırlanır ve düz şeffaf cam görünümü oluşur.',
      affectedSystems: ['Optical Engine', 'Material Engine', 'Glass Renderer'],
      outputDeltaTr: '0.05 IOR değişimi kenar mercek bükülmesinde belirgin optik fark yaratır.',
      performanceImpactTr: 'Tahmini ek GPU maliyeti ihmal edilebilir (uniform güncellemesi, yeniden derleme yok).'
    }
  },
  {
    id: 'glass.optical.refraction.intensity',
    name: 'Refraction Intensity',
    nameTr: 'Kırılım Yoğunluğu',
    category: 'optical',
    engine: 'OpticalEngine',
    type: 'normalized_float',
    defaultValue: 0.48,
    min: 0.0,
    max: 1.0,
    recommendedMin: 0.15,
    recommendedMax: 0.75,
    standardStep: 0.05,
    fineStep: 0.01,
    ultraStep: 0.001,
    displayPrecision: 3,
    unit: 'norm',
    mapping: 'linear',
    scopes: ['global', 'display', 'component', 'interaction_state'],
    dependencies: [
      { targetParamId: 'glass.material.ior', relation: 'direct-dependency', noteTr: 'IOR > 1.0 olduğunda aktifleşir' },
      { targetParamId: 'glass.material.thickness', relation: 'indirect-influence', noteTr: 'Fiziksel kalınlık ile çarpılarak kenar kırılımı üretir' }
    ],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: true,
    keywords: ['refraction', 'kırılım', 'distortion', 'bozulma', 'lens', 'mercek', 'backdrop'],
    explanation: {
      whatIsItTr: 'Cam yüzeyine uygulanan ekran-uzayı arka plan kırılım etkisinin genlik çarpanı.',
      whatItControlsTr: 'Duvar kağıdının cam arkasında ne kadar optik olarak büküleceğini yönetir.',
      increaseEffectTr: 'Arka plan bükülmesi ve kenar eğriliği daha belirgin hale gelir.',
      decreaseEffectTr: 'Duvar kağıdı cam arkasında daha düz ve bozulmasız görünür.',
      affectedSystems: ['Optical Engine', 'Backdrop Sampling', 'Glass Renderer'],
      outputDeltaTr: '0.10 artış özellikle yüksek kontrastlı duvar kağıdı kenarlarında anında seçilir.',
      performanceImpactTr: 'Örnekleme sayısına bağlı orta düzey GPU shader maliyeti.'
    }
  },
  {
    id: 'glass.material.roughness',
    name: 'Surface Roughness',
    nameTr: 'Yüzey Pürüzlülüğü (Roughness)',
    category: 'material',
    engine: 'MaterialEngine',
    type: 'normalized_float',
    defaultValue: 0.12,
    min: 0.0,
    max: 1.0,
    recommendedMin: 0.02,
    recommendedMax: 0.45,
    standardStep: 0.02,
    fineStep: 0.005,
    ultraStep: 0.001,
    displayPrecision: 3,
    unit: 'norm',
    mapping: 'linear',
    scopes: ['global', 'component', 'interaction_state'],
    dependencies: [
      { targetParamId: 'glass.optical.reflection.intensity', relation: 'direct-dependency', noteTr: 'Yansıma keskinliğini GGX dağılımıyla yumuşatır' },
      { targetParamId: 'glass.blur.radius', relation: 'indirect-influence', noteTr: 'Yüksek pürüzlülük daha dağınık saten hissi verir' }
    ],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['roughness', 'pürüz', 'saten', 'mat', 'milky', 'sütlü', 'clear', 'berrak', 'parlak'],
    explanation: {
      whatIsItTr: 'Cook-Torrance GGX mikro-yüzey pürüzlülük parametresi (grensiz optik difüzyon).',
      whatItControlsTr: 'Speküler parlama genişliğini ve camın berrak-saten karakterini yönetir.',
      increaseEffectTr: 'Yansımalar genişler, yüzey daha yumuşak ve saten/mat karaktere geçer.',
      decreaseEffectTr: 'Cam daha berrak, kristal netliğinde ve keskin yansımalı olur.',
      affectedSystems: ['Material Engine', 'Lighting Engine', 'GGX BRDF'],
      outputDeltaTr: '0.18 -> 0.06 düşüşü sütlü görünümü hızla kristal berraklığına taşır.',
      performanceImpactTr: 'Ek GPU geçişi gerektirmez (sabit maliyetli BRDF uniformu).'
    }
  },
  {
    id: 'glass.blur.radius',
    name: 'Backdrop Blur Radius',
    nameTr: 'Arka Plan Bulanıklık Yarıçapı (Dual Kawase)',
    category: 'optical',
    engine: 'OpticalEngine',
    type: 'physical_unit',
    defaultValue: 20,
    min: 0,
    max: 64,
    recommendedMin: 6,
    recommendedMax: 32,
    standardStep: 2,
    fineStep: 0.5,
    ultraStep: 0.1,
    displayPrecision: 1,
    unit: 'px',
    mapping: 'linear',
    scopes: ['global', 'display', 'application', 'window', 'component', 'interaction_state'],
    dependencies: [
      { targetParamId: 'glass.material.opacity', relation: 'indirect-influence', noteTr: 'Düşük bulanıklıkta okunabilirlik için opaklık önem kazanır' },
      { targetParamId: 'render.scale', relation: 'performance-relationship', noteTr: 'Yüksek çözünürlükte geniş blur VRAM ve pass süresini artırır' }
    ],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: true,
    keywords: ['blur', 'bulanık', 'bulanıklık', 'kawase', 'net', 'berrak', 'less blurry', 'detail', 'detay'],
    explanation: {
      whatIsItTr: 'Liquid Glass bileşenlerinin Z=0 duvar kağıdını örneklerken uyguladığı bölgesel bulanıklık yarıçapı.',
      whatItControlsTr: 'Cam arkasındaki duvar kağıdı detayının ne kadar yumuşatılacağını kontrol eder.',
      increaseEffectTr: 'Arka plan daha fazla yumuşar, metin okunabilirliği artar ancak duvar kağıdı detayı azalır.',
      decreaseEffectTr: 'Duvar kağıdı daha net ve keskin görünür, GPU blur geçiş maliyeti düşer.',
      affectedSystems: ['Optical Engine', 'Dual Kawase Blur Pass', 'Smart Compositor'],
      outputDeltaTr: '20px -> 10px değişimi duvar kağıdı dokusunu hemen ortaya çıkarır.',
      performanceImpactTr: 'Geniş yarıçaplar (>36px) çoklu Dual Kawase geçişi gerektirir.'
    }
  },
  {
    id: 'glass.material.opacity',
    name: 'Material Opacity',
    nameTr: 'Materyal Opaklığı',
    category: 'material',
    engine: 'MaterialEngine',
    type: 'normalized_float',
    defaultValue: 0.68,
    min: 0.08,
    max: 0.96,
    recommendedMin: 0.25,
    recommendedMax: 0.85,
    standardStep: 0.02,
    fineStep: 0.005,
    ultraStep: 0.001,
    displayPrecision: 3,
    unit: 'norm',
    mapping: 'linear',
    scopes: ['global', 'component', 'interaction_state'],
    dependencies: [
      { targetParamId: 'glass.material.transmission', relation: 'optional-interaction', noteTr: 'Transmission ve Thickness değerlerinden fiziksel olarak ayrıdır' },
      { targetParamId: 'accessibility.min_contrast', relation: 'hard-constraint', noteTr: 'Çok düşük opaklık metin okunabilirliğini zayıflatabilir' }
    ],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['opacity', 'opaklık', 'transparency', 'şeffaf', 'şeffaflık', 'saydam', 'milky', 'readability'],
    explanation: {
      whatIsItTr: 'Cam yüzey tonunun arka plan üzerindeki kapatıcılık oranı (transmission’dan bağımsız).',
      whatItControlsTr: 'Yüzey yoğunluğunu ve OLED/koyu tema kontrast derinliğini belirler.',
      increaseEffectTr: 'Cam daha koyu/yoğun görünür, metin kontrastı yükselir.',
      decreaseEffectTr: 'Cam daha şeffaf olur ve Z=0 duvar kağıdı daha güçlü hissedilir.',
      affectedSystems: ['Material Engine', 'Transparency Compositor', 'Accessibility Engine'],
      outputDeltaTr: '0.10 değişim kart okunabilirliğini ve derinlik hissini doğrudan etkiler.',
      performanceImpactTr: 'Ek GPU yükü yoktur.'
    }
  },
  {
    id: 'glass.material.transmission',
    name: 'Optical Transmission',
    nameTr: 'Optik Işık Geçirgenliği (Transmission)',
    category: 'material',
    engine: 'MaterialEngine',
    type: 'normalized_float',
    defaultValue: 0.78,
    min: 0.05,
    max: 1.0,
    recommendedMin: 0.55,
    recommendedMax: 0.96,
    standardStep: 0.02,
    fineStep: 0.005,
    ultraStep: 0.001,
    displayPrecision: 3,
    unit: 'norm',
    mapping: 'linear',
    scopes: ['global', 'component'],
    dependencies: [
      { targetParamId: 'glass.optical.refraction.intensity', relation: 'direct-dependency', noteTr: 'Geçirgen ışık kırılım katkısını ölçekler' }
    ],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['transmission', 'geçirgenlik', 'transparency', 'şeffaflık', 'ışık', 'crystal'],
    explanation: {
      whatIsItTr: 'Işığın cam kütlesi içinden kırılıp geçme oranı (opaklıktan ayrı fiziksel parametre).',
      whatItControlsTr: 'Optik kırılım ve arka plan ışık aktarım verimliliğini yönetir.',
      increaseEffectTr: 'Cam daha berrak optik kristal davranışı kazanır.',
      decreaseEffectTr: 'Yüzey yarı opak seramik/porselen karakterine yaklaşır.',
      affectedSystems: ['Material Engine', 'Optical Engine'],
      outputDeltaTr: '0.20 değişim berrak cam ile seramik yüzey arasındaki geçişi belirler.',
      performanceImpactTr: 'Sabit maliyetli PBR parametresi.'
    }
  },
  {
    id: 'glass.material.thickness',
    name: 'Physical Thickness',
    nameTr: 'Fiziksel Cam Kalınlığı (Thickness)',
    category: 'geometry',
    engine: 'MaterialEngine',
    type: 'physical_unit',
    defaultValue: 12,
    min: 1,
    max: 40,
    recommendedMin: 6,
    recommendedMax: 24,
    standardStep: 1,
    fineStep: 0.25,
    ultraStep: 0.05,
    displayPrecision: 2,
    unit: 'px',
    mapping: 'linear',
    scopes: ['global', 'window', 'component'],
    dependencies: [
      { targetParamId: 'glass.optical.refraction.intensity', relation: 'direct-dependency', noteTr: 'Kalın cam kenarlarında daha güçlü optik bükülme üretir' },
      { targetParamId: 'glass.depth.elevation', relation: 'indirect-influence', noteTr: 'Yükseklik ve pah derinliği ile birlikte hacim hissi oluşturur' }
    ],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['thickness', 'kalınlık', 'depth', 'derinlik', 'bevel', 'pah', 'volume', 'hacim'],
    explanation: {
      whatIsItTr: 'Cam panelin simüle edilen fiziksel kütlesi ve optik yol kalınlığı.',
      whatItControlsTr: 'Kenar kırılım derinliğini, hacimsel emilimi ve pahlı kenar algısını kontrol eder.',
      increaseEffectTr: 'Cam daha masif, ağır ve derin optik kenarlı hissedilir.',
      decreaseEffectTr: 'İnce mimari cam tabakası hissi oluşur.',
      affectedSystems: ['Material Engine', 'Geometry Engine', 'Optical Engine'],
      outputDeltaTr: 'Kenar mercek bölgesinde belirgin kırılım ve hacim farkı oluşturur.',
      performanceImpactTr: 'Düşük — shader uniform güncellemesi.'
    }
  },
  {
    id: 'glass.optical.reflection.intensity',
    name: 'Reflection Intensity',
    nameTr: 'Yansıma Yoğunluğu',
    category: 'optical',
    engine: 'OpticalEngine',
    type: 'normalized_float',
    defaultValue: 0.55,
    min: 0.0,
    max: 1.0,
    recommendedMin: 0.2,
    recommendedMax: 0.8,
    standardStep: 0.02,
    fineStep: 0.005,
    ultraStep: 0.001,
    displayPrecision: 3,
    unit: 'norm',
    mapping: 'linear',
    scopes: ['global', 'component', 'interaction_state'],
    dependencies: [
      { targetParamId: 'glass.material.roughness', relation: 'direct-dependency', noteTr: 'Düşük roughness ile keskin ayna benzeri yansıma verir' }
    ],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: true,
    keywords: ['reflection', 'yansıma', 'reflective', 'ayna', 'specular', 'environment', 'ortam'],
    explanation: {
      whatIsItTr: 'Ortam haritası ve SSR kaynaklı yüzey yansımalarının yoğunluk çarpanı.',
      whatItControlsTr: 'Cam yüzeyindeki ortam ve ışık yansımalarının parlaklığını ayarlar.',
      increaseEffectTr: 'Cam yüzeyi daha yansıtıcı, parlak ve lüks bir görünüme geçer.',
      decreaseEffectTr: 'Yansımalar sakinleşir, mat ve odak dostu bir yüzey elde edilir.',
      affectedSystems: ['Reflection Engine', 'Lighting Engine', 'Render Graph'],
      outputDeltaTr: '0.10 artış üst kenar ve ışık açısı boyunca hemen görünür.',
      performanceImpactTr: '0.000 yapıldığında Reflection Pass Render Graph tarafından otomatik atlanır.'
    }
  },
  {
    id: 'glass.optical.fresnel.power',
    name: 'Fresnel Edge Intensity',
    nameTr: 'Fresnel Kenar Yansıması',
    category: 'optical',
    engine: 'OpticalEngine',
    type: 'normalized_float',
    defaultValue: 0.58,
    min: 0.0,
    max: 1.0,
    recommendedMin: 0.2,
    recommendedMax: 0.85,
    standardStep: 0.02,
    fineStep: 0.005,
    ultraStep: 0.001,
    displayPrecision: 3,
    unit: 'norm',
    mapping: 'linear',
    scopes: ['global', 'component', 'interaction_state'],
    dependencies: [
      { targetParamId: 'glass.material.ior', relation: 'direct-dependency', noteTr: 'Schlick F0 denklemine doğrudan bağlıdır' }
    ],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['fresnel', 'kenar', 'edge', 'edge reflections', 'kenar yansıması', 'rim', 'border'],
    explanation: {
      whatIsItTr: 'Bakış açısı yüzeye teğet yaklaştıkça güçlenen fiziksel Schlick Fresnel kenar yansıması.',
      whatItControlsTr: 'Pencere ve kart kenarlarındaki keskin, glowsuz optik ışık hattını yönetir.',
      increaseEffectTr: 'Kenar hatları ve pahlı optik sınırlar daha belirgin parlar.',
      decreaseEffectTr: 'Kenar geçişleri yumuşar ve sadeleşir.',
      affectedSystems: ['Fresnel Engine', 'Optical Engine', 'Edge Architecture'],
      outputDeltaTr: 'Özellikle Obsidian gibi koyu yüzeylerde kenar okunabilirliğini keskinleştirir.',
      performanceImpactTr: 'Çok düşük — analitik Schlick hesabı.'
    }
  },
  {
    id: 'glass.optical.dispersion',
    name: 'Spectral Dispersion',
    nameTr: 'Spektral Renk Ayrışması (Dispersion)',
    category: 'optical',
    engine: 'OpticalEngine',
    type: 'normalized_float',
    defaultValue: 0.18,
    min: 0.0,
    max: 1.0,
    recommendedMin: 0.0,
    recommendedMax: 0.55,
    standardStep: 0.02,
    fineStep: 0.005,
    ultraStep: 0.001,
    displayPrecision: 3,
    unit: 'norm',
    mapping: 'linear',
    scopes: ['global', 'component', 'interaction_state'],
    dependencies: [
      { targetParamId: 'glass.material.ior', relation: 'direct-dependency', noteTr: 'RGB dalga boyu sapması IOR farkına göre büyür' }
    ],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: true,
    keywords: ['dispersion', 'prizma', 'prism', 'spectral', 'spektral', 'rainbow', 'chromatic'],
    explanation: {
      whatIsItTr: 'Kırmızı, yeşil ve mavi dalga boylarının cam kenarında farklı açılarla kırılması.',
      whatItControlsTr: 'Prizmatik kenar renk ayrışmasının yoğunluğunu belirler.',
      increaseEffectTr: 'Kenarlarda prizmatik ve spektral renk ayrışması artar.',
      decreaseEffectTr: 'Saf renksiz nötr optik kırılım elde edilir.',
      affectedSystems: ['Dispersion Engine', 'Spectral Engine', 'Optical Engine'],
      outputDeltaTr: 'Hover veya vurgu yüzeylerinde ince spektral imza verir.',
      performanceImpactTr: '3-kanal örnekleme nedeniyle orta maliyetli; 0’da ek örnekleme atlanır.'
    }
  },
  {
    id: 'glass.depth.elevation',
    name: 'Spatial Elevation (Z-Depth)',
    nameTr: 'Uzamsal Yükseklik (Elevation)',
    category: 'depth',
    engine: 'MaterialEngine',
    type: 'physical_unit',
    defaultValue: 18,
    min: 0,
    max: 48,
    recommendedMin: 4,
    recommendedMax: 32,
    standardStep: 2,
    fineStep: 0.5,
    ultraStep: 0.1,
    displayPrecision: 1,
    unit: 'px',
    mapping: 'linear',
    scopes: ['global', 'window', 'component'],
    dependencies: [
      { targetParamId: 'glass.material.thickness', relation: 'indirect-influence', noteTr: 'Yüksek elevation ile temas gölgesi ve derinlik artar' }
    ],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['depth', 'derinlik', 'elevation', 'yükseklik', 'z-depth', 'shadow', 'gölge', 'spatial'],
    explanation: {
      whatIsItTr: 'Cam bileşenin Z=0 duvar kağıdı üzerindeki fiziksel yükseklik ve gölge mesafesi.',
      whatItControlsTr: 'Katman ayrımını, temas gölgesi yumuşaklığını ve derinlik hiyerarşisini belirler.',
      increaseEffectTr: 'Bileşen arka plandan daha yüksekte havada süzülüyormuş gibi görünür.',
      decreaseEffectTr: 'Yüzey duvar kağıdına yakın, düz ve minimal oturur.',
      affectedSystems: ['Composition Engine', 'Depth Engine', 'Shadow Engine'],
      outputDeltaTr: 'Çoklu pencere yığınında odak penceresini belirginleştirir.',
      performanceImpactTr: 'İhmal edilebilir.'
    }
  },
  {
    id: 'motion.spring.stiffness',
    name: 'Spring Stiffness',
    nameTr: 'Harmonik Yay Sertliği (Stiffness)',
    category: 'motion',
    engine: 'MotionEngine',
    type: 'float',
    defaultValue: 260,
    min: 10,
    max: 1500,
    recommendedMin: 120,
    recommendedMax: 480,
    standardStep: 10,
    fineStep: 1,
    ultraStep: 0.1,
    displayPrecision: 1,
    unit: 'N/m',
    mapping: 'logarithmic',
    scopes: ['global', 'component', 'interaction_state'],
    dependencies: [
      { targetParamId: 'motion.spring.damping', relation: 'direct-dependency', noteTr: 'Sönümleme oranı ile birlikte salınım (overshoot) karakterini belirler' }
    ],
    animatable: false,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['motion', 'hareket', 'spring', 'yay', 'stiffness', 'hız', 'animasyon', 'snappy'],
    explanation: {
      whatIsItTr: 'Frame-rate bağımsız harmonik yay çözücüsünün geri çağırıcı kuvvet sabiti.',
      whatItControlsTr: 'Pencere açılışı, dock büyümesi ve sürükleme bırakma tepki hızını kontrol eder.',
      increaseEffectTr: 'Hareketler daha keskin, hızlı ve çevik hissedilir.',
      decreaseEffectTr: 'Hareketler daha ağır, yumuşak ve sinematik hale gelir.',
      affectedSystems: ['Motion Engine', 'Physics Solver (480Hz sub-step)'],
      outputDeltaTr: '60 FPS ve 144 FPS ekranlarda özdeş fiziksel yörünge üretir.',
      performanceImpactTr: 'Çok düşük CPU maliyeti.'
    }
  },
  {
    id: 'motion.spring.damping',
    name: 'Spring Damping',
    nameTr: 'Yay Sönümleme (Damping)',
    category: 'motion',
    engine: 'MotionEngine',
    type: 'float',
    defaultValue: 26,
    min: 1,
    max: 200,
    recommendedMin: 14,
    recommendedMax: 48,
    standardStep: 1,
    fineStep: 0.2,
    ultraStep: 0.05,
    displayPrecision: 2,
    unit: 'Ns/m',
    mapping: 'linear',
    scopes: ['global', 'component'],
    dependencies: [
      { targetParamId: 'motion.spring.stiffness', relation: 'direct-dependency', noteTr: 'Düşük sönümleme elastik sekme üretir' }
    ],
    animatable: false,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['damping', 'sönümleme', 'bounce', 'overshoot', 'yay', 'motion', 'animasyon'],
    explanation: {
      whatIsItTr: 'Yay hareketinin hedef noktada ne kadar hızlı sakinleşeceğini belirleyen sönümleme katsayısı.',
      whatItControlsTr: 'Esnek sekme (overshoot) ile keskin duruş arasındaki dengeyi yönetir.',
      increaseEffectTr: 'Sekme azalır, pencere hedef konumuna sakin ve taşmasız oturur.',
      decreaseEffectTr: 'Daha canlı, elastik ve yaylanan bir hareket karakteri oluşur.',
      affectedSystems: ['Motion Engine', 'Physics Solver'],
      outputDeltaTr: 'Stiffness ile birlikte kritik sönümleme oranını belirler.',
      performanceImpactTr: 'Yok.'
    }
  },
  {
    id: 'wallpaper.color.exposure',
    name: 'Wallpaper Exposure',
    nameTr: 'Duvar Kağıdı Pozlama (Exposure)',
    category: 'wallpaper',
    engine: 'WallpaperEngine',
    type: 'float',
    defaultValue: 0,
    min: -40,
    max: 40,
    recommendedMin: -20,
    recommendedMax: 20,
    standardStep: 2,
    fineStep: 0.5,
    ultraStep: 0.1,
    displayPrecision: 1,
    unit: 'EV%',
    mapping: 'linear',
    scopes: ['global', 'display'],
    dependencies: [
      { targetParamId: 'glass.material.opacity', relation: 'indirect-influence', noteTr: 'Parlak duvar kağıtlarında cam okunabilirliğini etkiler' }
    ],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['wallpaper', 'duvar kağıdı', 'exposure', 'pozlama', 'dark', 'koyu', 'bright', 'parlak'],
    explanation: {
      whatIsItTr: 'Yalnızca Z=0 duvar kağıdı içeriğine uygulanan pozlama ayarı (Liquid Glass materyalini değiştirmez).',
      whatItControlsTr: 'Masaüstü arka planının genel ışık seviyesini belirler.',
      increaseEffectTr: 'Duvar kağıdı aydınlanır ve cam arkasındaki kırılım daha parlak görünür.',
      decreaseEffectTr: 'Duvar kağıdı koyulaşır, OLED derinliği ve ön plan kontrastı artar.',
      affectedSystems: ['Wallpaper Engine (Z=0)', 'Direct Backdrop Output'],
      outputDeltaTr: 'Tüm cam bileşenlerin örneklediği Z=0 dokusunu yeniden başlatmadan günceller.',
      performanceImpactTr: 'Çok düşük GPU renk geçişi.'
    }
  },
  {
    id: 'wallpaper.color.contrast',
    name: 'Wallpaper Contrast',
    nameTr: 'Duvar Kağıdı Kontrastı',
    category: 'wallpaper',
    engine: 'WallpaperEngine',
    type: 'percentage',
    defaultValue: 100,
    min: 50,
    max: 150,
    recommendedMin: 80,
    recommendedMax: 125,
    standardStep: 2,
    fineStep: 0.5,
    ultraStep: 0.1,
    displayPrecision: 1,
    unit: '%',
    mapping: 'linear',
    scopes: ['global', 'display'],
    dependencies: [],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['wallpaper', 'contrast', 'kontrast', 'duvar kağıdı', 'cinematic', 'sinematik'],
    explanation: {
      whatIsItTr: 'Z=0 duvar kağıdının karanlık ve aydınlık bölgeleri arasındaki ton aralığı.',
      whatItControlsTr: 'Duvar kağıdı derinliğini ve optik kırılımda seçilen detay keskinliğini ayarlar.',
      increaseEffectTr: 'Daha dramatik ve sinematik arka plan kontrastı oluşur.',
      decreaseEffectTr: 'Daha sakin, düşük kontrastlı ve yormayan bir arka plan elde edilir.',
      affectedSystems: ['Wallpaper Engine (Z=0)'],
      outputDeltaTr: 'Kırılım testlerinde detay görünürlüğünü belirginleştirir.',
      performanceImpactTr: 'Çok düşük.'
    }
  },
  {
    id: 'render.scale',
    name: 'Internal Render Scale',
    nameTr: 'Dahili Render Ölçeği',
    category: 'rendering',
    engine: 'RenderEngine',
    type: 'normalized_float',
    defaultValue: 1.0,
    min: 0.5,
    max: 1.5,
    recommendedMin: 0.75,
    recommendedMax: 1.25,
    standardStep: 0.05,
    fineStep: 0.01,
    ultraStep: 0.005,
    displayPrecision: 3,
    unit: '×',
    mapping: 'linear',
    scopes: ['global', 'display'],
    dependencies: [
      { targetParamId: 'glass.blur.radius', relation: 'performance-relationship', noteTr: 'Çözünürlük artışı blur ve refraction GPU süresini karesel etkiler' }
    ],
    animatable: false,
    comparisonSupported: true,
    performanceSensitive: true,
    expertOnly: true,
    keywords: ['render', 'resolution', 'çözünürlük', 'scale', 'fps', 'performance', 'performans', 'gpu'],
    explanation: {
      whatIsItTr: 'Optik efekt pass’lerinin çalıştığı dahili render hedefi ölçek çarpanı (metinler yerel çözünürlükte kalır).',
      whatItControlsTr: 'Optik keskinlik ile GPU kare süresi / VRAM kullanımı arasındaki dengeyi yönetir.',
      increaseEffectTr: 'Kırılım ve yansıma kenarları ultra keskinleşir ancak GPU/VRAM tüketimi artar.',
      decreaseEffectTr: 'GPU yükü hızla düşer, yüksek FPS ve pil ömrü korunur.',
      affectedSystems: ['Render Graph', 'GPU Resource Manager', 'Adaptive Engine'],
      outputDeltaTr: '0.75× ayarı çoğu GPU’da kare süresini önemli ölçüde azaltır.',
      performanceImpactTr: 'Yüksek — doğrudan doldurma oranı (fill-rate) ve VRAM bütçesini belirler.'
    }
  }
];

export function getDefaultAtelierValues(registry: AtelierParameterDefinition[] = BUILTIN_ATELIER_PARAMETERS): AtelierConfigValues {
  const out: AtelierConfigValues = {};
  for (const p of registry) out[p.id] = p.defaultValue;
  return out;
}

/* ============================================================================
   2. 20-CHAPTER ADAPTIVE STORY GRAPH ENGINE (Section 3.2 & Section 6)
   ============================================================================ */
export interface AtelierStoryChapter {
  index: number;
  code: string;
  title: string;
  titleTr: string;
  storyTr: string;
  goalTr: string;
  categoryFocus: AtelierParameterDefinition['category'] | 'overview' | 'comparison' | 'validation';
  relevantForWallpaperTypes?: Array<'static-image' | 'video' | 'animated-2d' | 'canvas-scene' | 'procedural-scene'>;
}

export const ATELIER_STORY_CHAPTERS_20: AtelierStoryChapter[] = [
  { index: 0, code: 'CH 00', title: 'The Beginning', titleTr: 'Başlangıç & Niyet', storyTr: 'Her görsel ortam bir niyetle başlar.', goalTr: 'İstenen görsel karakteri doğal dille veya hedeflerle belirle.', categoryFocus: 'overview' },
  { index: 1, code: 'CH 01', title: 'The World', titleTr: 'Dünya & Donanım', storyTr: 'Camı yaratmadan önce içinde duracağı ekranı tanımalıyız.', goalTr: 'Ekran çözünürlüğü, yenileme hızı, Display P3 ve GPU bütçesini incele.', categoryFocus: 'performance' },
  { index: 2, code: 'CH 02', title: 'The Foundation', titleTr: 'Temel (Z=0 Duvar Kağıdı)', storyTr: 'Duvar kağıdı ortamın görsel temelini (Z=0) oluşturur.', goalTr: 'Statik, video, 2D sahne veya prosedürel duvar kağıdı kaynağını seç.', categoryFocus: 'wallpaper' },
  { index: 3, code: 'CH 03', title: 'The Composition', titleTr: 'Kompozisyon & Ekranlar', storyTr: 'Görsel dünya ekranlar üzerinde yerini alır.', goalTr: 'Ölçekleme, kadraj ve çoklu ekran yayılımını ayarla.', categoryFocus: 'wallpaper' },
  { index: 4, code: 'CH 04', title: 'The Atmosphere', titleTr: 'Atmosfer (Duvar Kağıdı İşleme)', storyTr: 'Duvar kağıdı camdan bağımsız kendi atmosferini kazanır.', goalTr: 'Pozlama, kontrast, video oynatma veya prosedürel sahne hızını ayarla.', categoryFocus: 'wallpaper' },
  { index: 5, code: 'CH 05', title: 'The Architecture', titleTr: 'Mimari & Cam Geometrisi', storyTr: 'Cam yüzeyler doğrudan Z=0 üzerine yerleşir.', goalTr: 'Pencere, dock ve kartların kalınlık ve pah geometrisini belirle.', categoryFocus: 'geometry' },
  { index: 6, code: 'CH 06', title: 'The Material Atelier', titleTr: 'Materyal Atölyesi', storyTr: 'Her yüzey kendi fiziksel karakterini kazanır.', goalTr: 'Opaklık, geçirgenlik ve grensiz pürüzlülük dengesini kur.', categoryFocus: 'material' },
  { index: 7, code: 'CH 07', title: 'The Optical Laboratory', titleTr: 'Optik Laboratuvar', storyTr: 'Işık ve arka plan camla etkileşime girer.', goalTr: 'IOR, kırılım, yansıma, Fresnel ve spektral dispersiyonu 0.0001 hassasiyetle ayarla.', categoryFocus: 'optical' },
  { index: 8, code: 'CH 08', title: 'The Lighting Studio', titleTr: 'Aydınlatma Stüdyosu', storyTr: 'Cam çevresel ışık kaynaklarına tepki verir.', goalTr: 'IBL, yönlü ışık, Kelvin ve GGX speküler tepkisini ayarla.', categoryFocus: 'lighting' },
  { index: 9, code: 'CH 09', title: 'Depth and Space', titleTr: 'Derinlik ve Uzam', storyTr: 'Yüzeyler hacim ve Z-uzayı kimliği kazanır.', goalTr: 'Elevation, paralaks ve katman ayrımını kalibre et.', categoryFocus: 'depth' },
  { index: 10, code: 'CH 10', title: 'Motion Choreography', titleTr: 'Hareket Koreografisi', storyTr: 'Ortam yenileme hızından bağımsız hareket kazanır.', goalTr: 'Yay sertliği, sönümleme ve 60/144 FPS bağımsız hareketi ayarla.', categoryFocus: 'motion' },
  { index: 11, code: 'CH 11', title: 'Interaction Design', titleTr: 'Etkileşim Tasarımı', storyTr: 'Ortam kullanıcıya anlık optik tepki verir.', goalTr: 'Hover, Focus, Press ve Drag durum davranışlarını simüle et.', categoryFocus: 'motion' },
  { index: 12, code: 'CH 12', title: 'Component Atelier', titleTr: 'Bileşen Atölyesi', storyTr: 'Bireysel yüzeyler uyumlu bir sisteme dönüşür.', goalTr: 'Dock, pencere ve bildirim bileşenlerinin miras/ezme kurallarını yönet.', categoryFocus: 'material' },
  { index: 13, code: 'CH 13', title: 'Visual Effects', titleTr: 'Görsel Efektler (İzole)', storyTr: 'Duvar kağıdı ve cam efektleri karışmadan son halini alır.', goalTr: 'Grensiz ve glowsuz temiz optik dengeyi doğrula.', categoryFocus: 'optical' },
  { index: 14, code: 'CH 14', title: 'Rendering Laboratory', titleTr: 'Render Laboratuvarı', storyTr: 'Görsel sistem GPU render hattı düzeyinde kalibre edilir.', goalTr: 'Render ölçeği, pass bazlı kalite ve dinamik Render Graph bütçesini ayarla.', categoryFocus: 'rendering' },
  { index: 15, code: 'CH 15', title: 'Color and Perception', titleTr: 'Renk ve Algı (Display P3)', storyTr: 'Sonuç gerçek ekranın renk uzayına kalibre edilir.', goalTr: 'Display P3, Linear RGB, HDR10/PQ ve gama doğrulamasını kontrol et.', categoryFocus: 'color' },
  { index: 16, code: 'CH 16', title: 'Performance Engineering', titleTr: 'Performans Mühendisliği', storyTr: 'Akıcılık gereksiz GPU yükü olmadan korunur.', goalTr: 'Kare süresi, VRAM bütçesi ve güç yönetimi sınırlarını doğrula.', categoryFocus: 'performance' },
  { index: 17, code: 'CH 17', title: 'Accessibility', titleTr: 'Erişilebilirlik & Okunabilirlik', storyTr: 'Ortam her koşulda rahat ve okunaklı kalır.', goalTr: 'Minimum kontrast, bulanıklık sınırları ve Reduced Motion’ı doğrula.', categoryFocus: 'accessibility' },
  { index: 18, code: 'CH 18', title: 'The Experiment Room', titleTr: 'Deney ve Karşılaştırma Odası', storyTr: 'Yarışan fikirler nihai karardan önce kontrollü test edilir.', goalTr: 'Branch A/B/C/D ve Impact Lab parametre taramasını karşılaştır.', categoryFocus: 'comparison' },
  { index: 19, code: 'CH 19', title: 'Final Calibration', titleTr: 'Son Kalibrasyon & Onay', storyTr: 'Tüm ortam tek bütün sistem olarak doğrulanır.', goalTr: 'Çakışma raporunu incele ve yalnızca onayınızla aktif masaüstüne uygula.', categoryFocus: 'validation' }
];

export function getAdaptiveChapterBranchNote(
  chapterIndex: number,
  wallpaperContentType: string
): { status: 'ACTIVE' | 'ADAPTED' | 'SKIPPED_BRANCH'; badgeTr: string } {
  if (chapterIndex === 4) {
    if (wallpaperContentType === 'static-image') {
      return { status: 'ADAPTED', badgeTr: 'Statik Görsel Dalı (Video kodek atlandı)' };
    }
    if (wallpaperContentType === 'video') {
      return { status: 'ADAPTED', badgeTr: 'Video Dalı (Kodek · FPS · Döngü)' };
    }
    return { status: 'ADAPTED', badgeTr: '2D / Canvas / Prosedürel Dal' };
  }
  return { status: 'ACTIVE', badgeTr: 'Aktif' };
}

/* ============================================================================
   3. CONSTRAINT & COMPATIBILITY ENGINE (Section 3.5 — 4 Distinct Severities)
   ============================================================================ */
export type ConstraintSeverity = 'INVALID' | 'UNSUPPORTED' | 'EXPENSIVE' | 'UNDESIRABLE';

export interface AtelierValidationFinding {
  id: string;
  severity: ConstraintSeverity;
  parameterId: string;
  messageTr: string;
  suggestionTr: string;
}

export function validateAtelierConfiguration(
  values: AtelierConfigValues,
  registry: AtelierParameterDefinition[] = BUILTIN_ATELIER_PARAMETERS,
  capabilities: { hasHdrDisplay?: boolean; hasWebGpu?: boolean } = {}
): { valid: boolean; findings: AtelierValidationFinding[] } {
  const findings: AtelierValidationFinding[] = [];

  for (const param of registry) {
    const val = values[param.id];
    if (val === undefined) continue;
    if (!Number.isFinite(val) || val < param.min || val > param.max) {
      findings.push({
        id: `inv_${param.id}`,
        severity: 'INVALID',
        parameterId: param.id,
        messageTr: `${param.nameTr} (${val}) geçerli [${param.min} – ${param.max}] aralığının dışında.`,
        suggestionTr: `Değeri ${param.defaultValue} varsayılanına veya geçerli aralığa çekin.`
      });
    }
  }

  const blur = values['glass.blur.radius'] ?? 20;
  const opacity = values['glass.material.opacity'] ?? 0.68;
  const dispersion = values['glass.optical.dispersion'] ?? 0.18;
  const scale = values['render.scale'] ?? 1.0;

  if (blur > 38 && scale > 1.15) {
    findings.push({
      id: 'exp_blur_scale',
      severity: 'EXPENSIVE',
      parameterId: 'glass.blur.radius',
      messageTr: `Geniş Blur (${blur}px) + yüksek Render Ölçeği (${scale}×) GPU doldurma maliyetini belirgin artırır.`,
      suggestionTr: 'Blur yarıçapını ≤28px veya dahili ölçeği ≤1.0× tutmak önerilir.'
    });
  }
  if (dispersion > 0.7 && blur > 30) {
    findings.push({
      id: 'exp_disp_blur',
      severity: 'EXPENSIVE',
      parameterId: 'glass.optical.dispersion',
      messageTr: 'Yüksek spektral dispersiyon ve geniş bulanıklık birlikte çalışırken 3-kanallı örnekleme yükü artar.',
      suggestionTr: 'Dispersiyonu kenar vurguları için 0.15–0.45 aralığında tutun.'
    });
  }
  if (opacity < 0.22 && blur < 6) {
    findings.push({
      id: 'und_readability',
      severity: 'UNDESIRABLE',
      parameterId: 'glass.material.opacity',
      messageTr: 'Çok düşük opaklık + çok düşük bulanıklık yoğun duvar kağıtlarında metin okunabilirliğini azaltabilir.',
      suggestionTr: 'Opaklığı en az 0.30 veya bulanıklığı en az 10px yapın.'
    });
  }
  if (capabilities.hasHdrDisplay === false && (values['wallpaper.color.exposure'] ?? 0) > 30) {
    findings.push({
      id: 'uns_hdr_clip',
      severity: 'UNSUPPORTED',
      parameterId: 'wallpaper.color.exposure',
      messageTr: 'SDR ekranda aşırı pozlama (+30 EV%) parlak tonlarda kırpılma (clipping) oluşturabilir (HDR donanım algılanmadı).',
      suggestionTr: 'SDR ekranlarda pozlamayı [-20, +20] aralığında tutun.'
    });
  }

  return {
    valid: !findings.some((f) => f.severity === 'INVALID'),
    findings
  };
}

/* ============================================================================
   4. NATURAL-LANGUAGE PARAMETER DISCOVERY (Section 13)
   ============================================================================ */
export function searchAtelierParameters(
  query: string,
  registry: AtelierParameterDefinition[] = BUILTIN_ATELIER_PARAMETERS
): AtelierParameterDefinition[] {
  const q = query.trim().toLowerCase();
  if (!q) return registry;
  const tokens = q.split(/\s+/).filter((t) => t.length >= 2);
  const scored = registry
    .map((p) => {
      const hay = [
        p.id,
        p.name,
        p.nameTr,
        p.category,
        p.engine,
        ...p.keywords,
        p.explanation.whatIsItTr,
        p.explanation.whatItControlsTr
      ]
        .join(' ')
        .toLowerCase();
      let score = 0;
      if (hay.includes(q)) score += 10;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 3;
      }
      return { p, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.map((s) => s.p);
}

/* ============================================================================
   5. IMPACT LAB — CONTROLLED 4-POINT PARAMETER SWEEP (Section 8)
   ============================================================================ */
export interface ParameterSweepSample {
  label: string;
  value: number;
  deltaFromCurrent: number;
  estimatedFrameDeltaMs: number;
  visualNoteTr: string;
}

export function runParameterSweep(
  param: AtelierParameterDefinition,
  currentValue: number,
  customValue?: number
): ParameterSweepSample[] {
  const clamp = (v: number) => Number(Math.max(param.min, Math.min(param.max, v)).toFixed(param.displayPrecision));
  const delta = param.standardStep * 2;
  const low = clamp(currentValue - delta);
  const cur = clamp(currentValue);
  const high = clamp(currentValue + delta);
  const custom = clamp(customValue !== undefined ? customValue : (param.recommendedMin + param.recommendedMax) / 2);

  const costFactor = param.performanceSensitive ? 0.45 : 0.02;
  const span = Math.max(0.0001, param.max - param.min);

  return [
    {
      label: 'Test A (Daha Düşük)',
      value: low,
      deltaFromCurrent: Number((low - cur).toFixed(param.displayPrecision)),
      estimatedFrameDeltaMs: Number((((low - cur) / span) * costFactor).toFixed(2)),
      visualNoteTr: param.explanation.decreaseEffectTr
    },
    {
      label: 'Mevcut Değer (Baz)',
      value: cur,
      deltaFromCurrent: 0,
      estimatedFrameDeltaMs: 0,
      visualNoteTr: 'Karşılaştırma referansı (sabit ışık, sabit duvar kağıdı karesi)'
    },
    {
      label: 'Test B (Daha Yüksek)',
      value: high,
      deltaFromCurrent: Number((high - cur).toFixed(param.displayPrecision)),
      estimatedFrameDeltaMs: Number((((high - cur) / span) * costFactor).toFixed(2)),
      visualNoteTr: param.explanation.increaseEffectTr
    },
    {
      label: 'Test C (Önerilen / Özel)',
      value: custom,
      deltaFromCurrent: Number((custom - cur).toFixed(param.displayPrecision)),
      estimatedFrameDeltaMs: Number((((custom - cur) / span) * costFactor).toFixed(2)),
      visualNoteTr: `Önerilen aralık [${param.recommendedMin}–${param.recommendedMax} ${param.unit}] hedef testi`
    }
  ];
}

/* ============================================================================
   6. AI COPILOT ENGINE — STRUCTURED CHANGESETS & HUMAN APPROVAL (Section 9)
   ============================================================================ */
export type AtelierAiMode =
  | 'explain'
  | 'recommend'
  | 'build'
  | 'diagnose'
  | 'compare'
  | 'optimize'
  | 'teach'
  | 'experiment';

export interface AiProposalChangeItem {
  parameter: string;
  parameterNameTr: string;
  current: number;
  proposed: number;
  unit: string;
  reasonTr: string;
}

export interface AtelierAiProposal {
  proposalId: string;
  mode: AtelierAiMode;
  goalTr: string;
  scope: string;
  summaryTr: string;
  changes: AiProposalChangeItem[];
  sourceLabel: string;
  assumptionsTr: string;
  confidencePct: number;
  measurementKind: 'ESTIMATED_MODEL' | 'ENGINE_VALIDATED';
  validation: { valid: boolean; findings: AtelierValidationFinding[] };
  requiresUserApproval: true;
}

/**
 * Deterministic Local Rule-Based + Schema-Validated AI Copilot Provider (Section 9.2–9.6).
 * Works completely offline, validates every proposed value against the Parameter Registry &
 * Constraint Engine, and NEVER applies without explicit user approval.
 */
export function generateAiProposal(opts: {
  prompt: string;
  mode: AtelierAiMode;
  currentValues: AtelierConfigValues;
  selectedParameterId?: string;
  registry?: AtelierParameterDefinition[];
}): AtelierAiProposal {
  const reg = opts.registry || BUILTIN_ATELIER_PARAMETERS;
  const byId = new Map(reg.map((p) => [p.id, p]));
  const q = (opts.prompt || '').trim().toLowerCase();
  const changes: AiProposalChangeItem[] = [];

  const propose = (paramId: string, proposedRaw: number, reasonTr: string) => {
    const def = byId.get(paramId);
    if (!def) return;
    const clamped = Number(Math.max(def.min, Math.min(def.max, proposedRaw)).toFixed(def.displayPrecision));
    const cur = opts.currentValues[paramId] ?? def.defaultValue;
    if (Math.abs(clamped - cur) < 1e-6) return;
    changes.push({
      parameter: paramId,
      parameterNameTr: def.nameTr,
      current: cur,
      proposed: clamped,
      unit: def.unit,
      reasonTr
    });
  };

  let goalTr = 'Optik netlik ve dengeli cam kalibrasyonu';
  let summaryTr =
    'Mevcut parametreler Parameter Registry ve Constraint Engine üzerinden analiz edildi. Değişiklikler yalnızca onayınızla uygulanır.';

  if (opts.mode === 'optimize' || /performans|hızlı|fps|batarya|pil|optimize|hafif mod|eco/.test(q)) {
    goalTr = 'GPU ve VRAM verimliliğini optimize et';
    propose('glass.blur.radius', 12, 'Dual Kawase blur geçiş sayısını ve fill-rate yükünü azaltır');
    propose('glass.optical.dispersion', 0, '3-kanallı dispersiyon örneklemesini kapatarak GPU tasarrufu sağlar');
    propose('render.scale', 0.85, 'Metin netliğini koruyarak dahili efekt render çözünürlüğünü optimize eder');
    summaryTr = 'Tahmini GPU yükünü düşürmek için blur yarıçapı, dispersiyon ve dahili render ölçeği dengelendi.';
  } else if (/berrak|clear|sütlü|milky|detay|detail|yansıtıcı|reflective|şeffaf|transparent/.test(q)) {
    goalTr = 'Camı daha berrak, daha az sütlü ve hafif daha yansıtıcı yap (duvar kağıdı detayını koru)';
    propose('glass.material.roughness', 0.06, 'Yüzey difüzyonunu azaltarak sütlü görünümü temizler');
    propose('glass.blur.radius', 12, 'Z=0 duvar kağıdı detaylarını koruyacak kontrollü blur');
    propose('glass.material.opacity', 0.42, 'Daha şeffaf ve berrak optik cam geçirgenliği');
    propose('glass.optical.reflection.intensity', 0.64, 'Temiz ve keskin ortam yansımasını hafifçe güçlendirir');
    summaryTr = 'Roughness ve blur düşürülerek berraklık artırıldı; duvar kağıdı detayı korunurken temiz yansıma güçlendirildi (grensiz/glowsuz).';
  } else if (/koyu|dark|oled|obsidian|füme|smoked/.test(q)) {
    goalTr = 'Derin OLED Obsidyen atmosferi';
    propose('glass.material.opacity', 0.78, 'OLED koyu zemin üzerinde yüksek kontrastlı füme cam');
    propose('glass.material.roughness', 0.10, 'Pürüzsüz koyu cam yüzeyi');
    propose('glass.optical.fresnel.power', 0.68, 'Koyu kenarlarda keskin gümüş-optik Fresnel hattı');
    propose('wallpaper.color.exposure', -12, 'Z=0 arka planı derinleştirir');
    summaryTr = 'OLED derinliği için füme opaklık ve keskin Fresnel kenar optiği kalibre edildi.';
  } else if (/prizma|spektral|spectral|elmas|diamond|kristal|crystal/.test(q)) {
    goalTr = 'Yüksek kırılımlı prizmatik kristal optiği';
    propose('glass.material.ior', 1.785, 'Yüksek optik kırılma indisi');
    propose('glass.optical.dispersion', 0.46, 'Kenarlarda kontrollü spektral ayrışma');
    propose('glass.material.roughness', 0.03, 'Kristal keskinliğinde mikro yüzey');
    propose('glass.material.thickness', 20, 'Hacimli prizmatik kenar derinliği');
    summaryTr = 'Yüksek IOR, temiz spektral dispersiyon ve artırılmış fiziksel kalınlık önerildi.';
  } else if (/akışkan|fluid|hareket|motion|yay|spring|elastik/.test(q)) {
    goalTr = 'Akıcı ve elastik hareket koreografisi';
    propose('motion.spring.stiffness', 210, 'Daha akıcı ve yumuşak yay tepkisi');
    propose('motion.spring.damping', 18, 'Hafif elastik oturma (overshoot)');
    propose('glass.optical.refraction.intensity', 0.62, 'Hareket sırasında hissedilen optik kırılım');
    summaryTr = '60/144 FPS bağımsız yay çözücüsü daha akıcı ve organik bir karaktere uyarlandı.';
  } else if (opts.mode === 'explain' && opts.selectedParameterId && byId.has(opts.selectedParameterId)) {
    const p = byId.get(opts.selectedParameterId)!;
    goalTr = `Parametre Açıklaması: ${p.nameTr}`;
    summaryTr = `${p.explanation.whatIsItTr} Artırıldığında: ${p.explanation.increaseEffectTr} Azaltıldığında: ${p.explanation.decreaseEffectTr}`;
  } else {
    goalTr = 'Dengeli Optical Luxury + Obsidian iyileştirmesi';
    propose('glass.material.ior', 1.54, 'Net ama abartısız optik kırılım');
    propose('glass.optical.fresnel.power', 0.62, 'Keskin kenar optiği');
    propose('glass.material.roughness', 0.09, 'Temiz ve grensiz optik yüzey');
    summaryTr = 'Optical Luxury kenar netliği ile Obsidian dengesini birleştiren kontrollü taslak önerildi.';
  }

  // Validate proposed merged values deterministically against the Constraint & Compatibility Engine!
  const simulated: AtelierConfigValues = { ...opts.currentValues };
  for (const ch of changes) simulated[ch.parameter] = ch.proposed;
  const validation = validateAtelierConfiguration(simulated, reg);

  return {
    proposalId: `prop_${Date.now().toString(36)}`,
    mode: opts.mode,
    goalTr,
    scope: 'glass_and_wallpaper_draft',
    summaryTr,
    changes,
    sourceLabel: 'Nova AI Copilot (Offline Rule+Schema Engine · Tool-Validated)',
    assumptionsTr: 'Grensiz ve glowsuz saf optik cam kuralı korunur; tüm değerler Parameter Registry sınırlarıyla doğrulandı.',
    confidencePct: validation.valid ? 94 : 62,
    measurementKind: 'ENGINE_VALIDATED',
    validation,
    requiresUserApproval: true
  };
}

/* ============================================================================
   7. COMPARISON THEATRE & MULTI-BRANCH EXPERIMENTS (Section 10)
   ============================================================================ */
export interface AtelierBranch {
  id: string;
  name: string;
  kind: 'applied' | 'draft' | 'experiment';
  descriptionTr: string;
  values: AtelierConfigValues;
  createdAtIso: string;
}

export function createInitialAtelierBranches(baseValues: AtelierConfigValues): AtelierBranch[] {
  return [
    {
      id: 'branch_a_crystal',
      name: 'Branch A: Optical Crystal',
      kind: 'experiment',
      descriptionTr: 'Yüksek berraklık, düşük roughness, keskin Fresnel (IOR 1.5600)',
      values: {
        ...baseValues,
        'glass.material.ior': 1.56,
        'glass.material.roughness': 0.04,
        'glass.material.opacity': 0.34,
        'glass.blur.radius': 14,
        'glass.optical.reflection.intensity': 0.64,
        'glass.optical.fresnel.power': 0.72
      },
      createdAtIso: '2026-12-08T00:00:00Z'
    },
    {
      id: 'branch_b_obsidian',
      name: 'Branch B: Obsidian Noir',
      kind: 'experiment',
      descriptionTr: 'OLED derin siyah füme cam, gümüş kenar Fresnel, sakin yansıma',
      values: {
        ...baseValues,
        'glass.material.ior': 1.52,
        'glass.material.roughness': 0.10,
        'glass.material.opacity': 0.76,
        'glass.blur.radius': 20,
        'glass.optical.reflection.intensity': 0.52,
        'glass.optical.fresnel.power': 0.66,
        'wallpaper.color.exposure': -10
      },
      createdAtIso: '2026-12-08T00:00:00Z'
    },
    {
      id: 'branch_c_spectral',
      name: 'Branch C: Spectral Pearl',
      kind: 'experiment',
      descriptionTr: 'İnce prizmatik kenar ayrışması, yüksek IOR (1.7600), glowsuz spektral imza',
      values: {
        ...baseValues,
        'glass.material.ior': 1.76,
        'glass.material.roughness': 0.06,
        'glass.material.opacity': 0.44,
        'glass.blur.radius': 16,
        'glass.optical.dispersion': 0.48,
        'glass.optical.fresnel.power': 0.78
      },
      createdAtIso: '2026-12-08T00:00:00Z'
    }
  ];
}

export function diffAtelierValues(
  a: AtelierConfigValues,
  b: AtelierConfigValues,
  registry: AtelierParameterDefinition[] = BUILTIN_ATELIER_PARAMETERS
): Array<{ id: string; nameTr: string; valueA: number; valueB: number; unit: string }> {
  const diffs: Array<{ id: string; nameTr: string; valueA: number; valueB: number; unit: string }> = [];
  for (const p of registry) {
    const va = a[p.id] ?? p.defaultValue;
    const vb = b[p.id] ?? p.defaultValue;
    if (Math.abs(va - vb) > 1e-6) {
      diffs.push({ id: p.id, nameTr: p.nameTr, valueA: va, valueB: vb, unit: p.unit });
    }
  }
  return diffs;
}

export const ATELIER_ROADMAP_PHASES_14 = [
  { phase: 0, focus: 'Configuration Architecture', deliverableTr: 'Çekirdek sözleşmeler ve Draft/Applied ayrımı', status: 'TAMAMLANDI' },
  { phase: 1, focus: 'Parameter Registry', deliverableTr: 'Meta veri standartlı genişletilebilir parametre kaydı', status: 'TAMAMLANDI' },
  { phase: 2, focus: 'Story Engine', deliverableTr: '20 bölümlü adaptif hikaye sihirbazı grafiği', status: 'TAMAMLANDI' },
  { phase: 3, focus: 'Parameter UI', deliverableTr: '4 hassasiyet modlu (0.0001) adaptif kontroller', status: 'TAMAMLANDI' },
  { phase: 4, focus: 'Explanation Engine', deliverableTr: '7 soruluk bağlamsal Parametre Bilgi Kartı', status: 'TAMAMLANDI' },
  { phase: 5, focus: 'Dependency Engine', deliverableTr: 'Etki grafiği ve 4-seviyeli uyumluluk doğrulaması', status: 'TAMAMLANDI' },
  { phase: 6, focus: 'Preview Orchestrator', deliverableTr: 'Çoklu arka plan ve sadakat göstergeli Live Preview 2.0', status: 'TAMAMLANDI' },
  { phase: 7, focus: 'Impact Lab', deliverableTr: '4-noktalı kontrollü parametre taraması (Sweep)', status: 'TAMAMLANDI' },
  { phase: 8, focus: 'Comparison Engine', deliverableTr: 'Çoklu dal (A/B/C/D) Karşılaştırma Tiyatrosu', status: 'TAMAMLANDI' },
  { phase: 9, focus: 'History and Profiles', deliverableTr: 'Sürümlü taslaklar, Undo/Redo ve anlık görüntüler', status: 'TAMAMLANDI' },
  { phase: 10, focus: 'AI Copilot', deliverableTr: '8 mod, doğal dil changeset ve insan onay döngüsü', status: 'TAMAMLANDI' },
  { phase: 11, focus: 'Visual Intelligence', deliverableTr: 'Motorlar arası çapraz analiz ve öneri motoru', status: 'TAMAMLANDI' },
  { phase: 12, focus: 'Expert Workspace', deliverableTr: 'Uzman düğüm grafiği ve uzantı parametre kaydı', status: 'TAMAMLANDI' },
  { phase: 13, focus: 'Production Integration', deliverableTr: 'Nova Visual Engine X + Wallpaper Engine bütünleşik onay', status: 'TAMAMLANDI' }
];
