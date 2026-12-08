/**
 * NOVA VISUAL ATELIER X — CORE INTELLIGENCE ENGINES
 * (USER + AI + ENGINES = COLLABORATIVE VISUAL DESIGN)
 *
 * Implements all 12 Atelier Intelligence Engines (Section 3):
 *  1. Visual Intelligence Core       7. Preview Orchestration Engine
 *  2. Story Engine (20 Chapters)     8. Experiment & Comparison Engine
 *  3. Parameter Intelligence Engine  9. AI Copilot Engine (8 Modes + Structured Changesets)
 *  4. Parameter Dependency Engine   10. Profile & History Engine (Draft vs Applied Isolation)
 *  5. Constraint & Compatibility    11. Adaptive Capability Engine
 *  6. Parameter Impact Engine       12. Extension & Plugin Registry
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

export type AtelierHierarchyScope =
  | 'global'
  | 'display'
  | 'workspace'
  | 'application'
  | 'window'
  | 'component'
  | 'interaction_state';

export const ATELIER_HIERARCHY_SCOPES: Array<{
  id: AtelierHierarchyScope;
  labelTr: string;
  depth: number;
  descTr: string;
}> = [
  { id: 'global', labelTr: 'Global Sistem', depth: 0, descTr: 'Tüm masaüstü için temel varsayılanlar' },
  { id: 'display', labelTr: 'Ekran (Display)', depth: 1, descTr: 'Monitör bazlı duvar kağıdı, cam ve gamut' },
  { id: 'workspace', labelTr: 'Çalışma Alanı', depth: 2, descTr: 'Sanal masaüstü ve görev bağlamı' },
  { id: 'application', labelTr: 'Uygulama', depth: 3, descTr: 'Uygulama bazlı görsel profil' },
  { id: 'window', labelTr: 'Pencere', depth: 4, descTr: 'Aktif / pasif pencere düzeyi' },
  { id: 'component', labelTr: 'Bileşen (Component)', depth: 5, descTr: 'Dock, kart, kenar çubuğu, modal, bildirim' },
  { id: 'interaction_state', labelTr: 'Etkileşim Durumu', depth: 6, descTr: 'Idle, Hover, Focus, Press, Drag anlık tepkileri' }
];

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
  category:
    | 'wallpaper'
    | 'material'
    | 'optical'
    | 'lighting'
    | 'geometry'
    | 'depth'
    | 'motion'
    | 'rendering'
    | 'color'
    | 'performance'
    | 'accessibility';
  engine:
    | 'WallpaperEngine'
    | 'MaterialEngine'
    | 'OpticalEngine'
    | 'LightingEngine'
    | 'MotionEngine'
    | 'RenderEngine'
    | 'AccessibilityEngine'
    | 'ExtensionPlugin';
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
  scopes: AtelierHierarchyScope[];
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
  /* ----- OPTICAL LABORATORY ----- */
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
      { targetParamId: 'glass.material.thickness', relation: 'indirect-influence', noteTr: 'Fiziksel kalınlık ile çarpılarak kenar kırılımı üretir' },
      { targetParamId: 'glass.material.transmission', relation: 'optional-interaction', noteTr: 'Yüksek transmission ile kırılım netliği artar' }
    ],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: true,
    keywords: ['refraction', 'kırılım', 'distortion', 'bozulma', 'lens', 'mercek', 'backdrop'],
    explanation: {
      whatIsItTr: 'Cam yüzeyine uygulanan ekran-uzayı arka plan kırılım etkisinin genlik çarpanı.',
      whatItControlsTr: 'Z=0 duvar kağıdının cam arkasında ne kadar optik olarak büküleceğini yönetir.',
      increaseEffectTr: 'Arka plan bükülmesi ve kenar eğriliği daha belirgin hale gelir.',
      decreaseEffectTr: 'Duvar kağıdı cam arkasında daha düz ve bozulmasız görünür.',
      affectedSystems: ['Optical Engine', 'Backdrop Sampling', 'Glass Renderer'],
      outputDeltaTr: '0.10 artış yüksek kontrastlı duvar kağıdı kenarlarında anında seçilir.',
      performanceImpactTr: 'Örnekleme sayısına bağlı orta düzey GPU shader maliyeti.'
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
      { targetParamId: 'render.scale', relation: 'performance-relationship', noteTr: 'Yüksek çözünürlükte geniş blur VRAM ve pass süresini artırır' },
      { targetParamId: 'a11y.max_blur', relation: 'hard-constraint', noteTr: 'Erişilebilirlik üst sınırı ile sınırlanabilir' }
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
      { targetParamId: 'glass.material.roughness', relation: 'direct-dependency', noteTr: 'Düşük roughness ile keskin ayna benzeri yansıma verir' },
      { targetParamId: 'lighting.ibl_intensity', relation: 'indirect-influence', noteTr: 'IBL ortam haritası şiddetine bağlıdır' }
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
      { targetParamId: 'glass.material.ior', relation: 'direct-dependency', noteTr: 'Schlick F0 denklemine doğrudan bağlıdır' },
      { targetParamId: 'glass.edge.width', relation: 'indirect-influence', noteTr: 'Kenar kalınlığıyla birlikte optik kenar hattını oluşturur' }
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
      { targetParamId: 'glass.material.ior', relation: 'direct-dependency', noteTr: 'RGB dalga boyu sapması IOR farkına göre büyür' },
      { targetParamId: 'glass.blur.radius', relation: 'performance-relationship', noteTr: 'Yüksek blur ile birlikte 3-kanallı örnekleme maliyetini artırır' }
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

  /* ----- MATERIAL ATELIER ----- */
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
      { targetParamId: 'a11y.min_contrast', relation: 'hard-constraint', noteTr: 'Çok düşük opaklık metin okunabilirliğini zayıflatabilir' }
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
    id: 'glass.material.metalness',
    name: 'Metallic Coating',
    nameTr: 'Metalik Kaplama (Metalness)',
    category: 'material',
    engine: 'MaterialEngine',
    type: 'normalized_float',
    defaultValue: 0.08,
    min: 0.0,
    max: 1.0,
    recommendedMin: 0.0,
    recommendedMax: 0.45,
    standardStep: 0.02,
    fineStep: 0.005,
    ultraStep: 0.001,
    displayPrecision: 3,
    unit: 'norm',
    mapping: 'linear',
    scopes: ['global', 'component'],
    dependencies: [
      { targetParamId: 'glass.optical.reflection.intensity', relation: 'direct-dependency', noteTr: 'Metalik yüzeylerde speküler yansıma renklendirilir' }
    ],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['metal', 'metalness', 'titanyum', 'krom', 'liquid chrome', 'kaplama'],
    explanation: {
      whatIsItTr: 'Dielektrik cam ile metalik sıvı/titanyum kaplama arasındaki fiziksel geçiş faktörü.',
      whatItControlsTr: 'Yüzey yansımasının metalik speküler tonlamasını yönetir.',
      increaseEffectTr: 'Sıvı krom, titanyum ve anodize alüminyum karakteri güçlenir.',
      decreaseEffectTr: 'Saf dielektrik optik cam karakteri korunur.',
      affectedSystems: ['Material Engine', 'GGX BRDF'],
      outputDeltaTr: '0.20 üzeri metalik hibrit yüzey hissini belirginleştirir.',
      performanceImpactTr: 'Ek GPU maliyeti yoktur.'
    }
  },

  /* ----- ARCHITECTURE & GEOMETRY ----- */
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
    id: 'glass.geometry.corner_radius',
    name: 'Corner Radius',
    nameTr: 'Köşe Yarıçapı (Corner Radius)',
    category: 'geometry',
    engine: 'MaterialEngine',
    type: 'physical_unit',
    defaultValue: 18,
    min: 0,
    max: 42,
    recommendedMin: 10,
    recommendedMax: 28,
    standardStep: 2,
    fineStep: 0.5,
    ultraStep: 0.1,
    displayPrecision: 1,
    unit: 'px',
    mapping: 'linear',
    scopes: ['global', 'window', 'component'],
    dependencies: [
      { targetParamId: 'glass.edge.width', relation: 'optional-interaction', noteTr: 'Yuvarlatılmış köşelerde keskin kenar çizgisini yumuşatır' }
    ],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['radius', 'köşe', 'yuvarlak', 'corner', 'geometri', 'geometry', 'shape'],
    explanation: {
      whatIsItTr: 'Cam pencereler, kartlar ve bileşenlerin köşe kavis yarıçapı.',
      whatItControlsTr: 'Keskin mimari köşeler ile akışkan organik kapsül formu arasındaki dengeyi belirler.',
      increaseEffectTr: 'Bileşenler daha akışkan, yumuşak ve modern görünür.',
      decreaseEffectTr: 'Daha keskin, teknik ve endüstriyel pencere geometrisi elde edilir.',
      affectedSystems: ['Geometry Engine', 'Component Architecture'],
      outputDeltaTr: 'Tüm cam kart ve pencere profillerinde anında görülür.',
      performanceImpactTr: 'Yok (CSS / SDF uniform).'
    }
  },
  {
    id: 'glass.edge.width',
    name: 'Specular Edge Thickness',
    nameTr: 'Optik Kenar Kalınlığı (Edge Specular)',
    category: 'geometry',
    engine: 'OpticalEngine',
    type: 'physical_unit',
    defaultValue: 1.0,
    min: 0.5,
    max: 3.5,
    recommendedMin: 0.8,
    recommendedMax: 1.8,
    standardStep: 0.25,
    fineStep: 0.05,
    ultraStep: 0.01,
    displayPrecision: 2,
    unit: 'px',
    mapping: 'linear',
    scopes: ['global', 'component'],
    dependencies: [
      { targetParamId: 'glass.optical.fresnel.power', relation: 'direct-dependency', noteTr: 'Kenar ışık hattının parlaklığı Fresnel ile belirlenir' }
    ],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['edge', 'kenar', 'border', 'çerçeve', 'kalınlık', 'bevel', 'pah'],
    explanation: {
      whatIsItTr: 'Cam kenarındaki pahlı (bevel) optik çerçeve kalınlığı.',
      whatItControlsTr: 'Bileşen sınırlarının Z=0 arka plandan ayrılma netliğini ayarlar.',
      increaseEffectTr: 'Kenar pah hattı daha dolgun ve belirgin görünür.',
      decreaseEffectTr: 'Ultra ince hairline optik sınır elde edilir.',
      affectedSystems: ['Geometry Engine', 'Fresnel Engine'],
      outputDeltaTr: '0.5px fark bile yüksek DPI ekranlarda netçe seçilir.',
      performanceImpactTr: 'Yok.'
    }
  },

  /* ----- LIGHTING STUDIO ----- */
  {
    id: 'lighting.direction_deg',
    name: 'Key Light Azimuth',
    nameTr: 'Ana Işık Açısı (Azimuth)',
    category: 'lighting',
    engine: 'LightingEngine',
    type: 'angle',
    defaultValue: 135,
    min: 0,
    max: 360,
    recommendedMin: 95,
    recommendedMax: 175,
    standardStep: 5,
    fineStep: 1,
    ultraStep: 0.25,
    displayPrecision: 2,
    unit: '°',
    mapping: 'linear',
    scopes: ['global', 'display'],
    dependencies: [
      { targetParamId: 'glass.optical.reflection.intensity', relation: 'indirect-influence', noteTr: 'Yansıma ve üst kenar speküler vurgusunun yönünü çevirir' }
    ],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['light', 'ışık', 'açı', 'angle', 'azimuth', 'direction', 'yön', 'lighting'],
    explanation: {
      whatIsItTr: 'Sahnedeki yönlü ana ışık kaynağının derece cinsinden açısı.',
      whatItControlsTr: 'Cam pahındaki speküler parlama ve gölge yönelimini belirler.',
      increaseEffectTr: 'Işık vektörü saat yönünde döner.',
      decreaseEffectTr: 'Işık vektörü saat yönünün tersine döner.',
      affectedSystems: ['Lighting Engine', 'GGX Specular', 'Shadow Engine'],
      outputDeltaTr: 'Tüm cam kenar parlamaları ve yönlü gölgeler eşzamanlı döner.',
      performanceImpactTr: 'Yok — tek yönlü ışık vektörü uniformu.'
    }
  },
  {
    id: 'lighting.kelvin',
    name: 'Light Color Temperature',
    nameTr: 'Işık Renk Sıcaklığı (Kelvin)',
    category: 'lighting',
    engine: 'LightingEngine',
    type: 'physical_unit',
    defaultValue: 6200,
    min: 2700,
    max: 10000,
    recommendedMin: 4800,
    recommendedMax: 7500,
    standardStep: 100,
    fineStep: 25,
    ultraStep: 5,
    displayPrecision: 0,
    unit: 'K',
    mapping: 'linear',
    scopes: ['global', 'display'],
    dependencies: [
      { targetParamId: 'lighting.ibl_intensity', relation: 'indirect-influence', noteTr: 'IBL ortam yansımalarının sıcak/soğuk tonunu etkiler' }
    ],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['kelvin', 'sıcaklık', 'temperature', 'warm', 'cool', 'soğuk', 'sıcak', 'ışık'],
    explanation: {
      whatIsItTr: 'Sahne aydınlatmasının siyah-cisim renk sıcaklığı (2700K sıcak amber — 10000K soğuk mavi).',
      whatItControlsTr: 'Cam kenar speküler vurgularının ve IBL yansımalarının ton sıcaklığını yönetir.',
      increaseEffectTr: 'Daha soğuk, berrak ve teknik safir/gün ışığı tonu verir.',
      decreaseEffectTr: 'Daha sıcak, sinematik stüdyo/amber ışık atmosferi yaratır.',
      affectedSystems: ['Lighting Engine', 'Color Management'],
      outputDeltaTr: '500K değişim cam yansıma sıcaklığında hemen hissedilir.',
      performanceImpactTr: 'Yok.'
    }
  },
  {
    id: 'lighting.ibl_intensity',
    name: 'IBL Environment Intensity',
    nameTr: 'IBL Ortam Aydınlatma Şiddeti',
    category: 'lighting',
    engine: 'LightingEngine',
    type: 'normalized_float',
    defaultValue: 0.72,
    min: 0.0,
    max: 1.5,
    recommendedMin: 0.35,
    recommendedMax: 1.05,
    standardStep: 0.05,
    fineStep: 0.01,
    ultraStep: 0.002,
    displayPrecision: 3,
    unit: 'EV',
    mapping: 'linear',
    scopes: ['global', 'display'],
    dependencies: [
      { targetParamId: 'glass.optical.reflection.intensity', relation: 'direct-dependency', noteTr: 'Ortam yansımalarının toplam enerjisini belirler' }
    ],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['ibl', 'environment', 'ortam', 'ambient', 'aydınlatma', 'lighting', 'probe'],
    explanation: {
      whatIsItTr: 'Image-Based Lighting (IBL) ve yansıma problarının cam yüzeyine aktardığı ortam enerjisi.',
      whatItControlsTr: 'Camın çevresel sahne ışığına ne kadar canlı tepki vereceğini yönetir.',
      increaseEffectTr: 'Yüzeyler daha aydınlık ve optik kontrastlı tepki verir.',
      decreaseEffectTr: 'Daha sakin, düşük anahtarlı Obsidian stüdyo aydınlatması oluşur.',
      affectedSystems: ['Lighting Engine', 'Reflection Probes'],
      outputDeltaTr: 'Koyu sahnelerde 0.20 artış yüzey okunabilirliğini belirginleştirir.',
      performanceImpactTr: 'Çok düşük — önceden filtrelenmiş ortam haritası çarpanı.'
    }
  },

  /* ----- DEPTH & SPACE ----- */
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
      { targetParamId: 'glass.material.thickness', relation: 'indirect-influence', noteTr: 'Yükseklik ve pah derinliği ile birlikte hacim hissi oluşturur' },
      { targetParamId: 'glass.depth.parallax', relation: 'optional-interaction', noteTr: 'Yüksek elevation paralaks derinlik kaymasını güçlendirir' }
    ],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['depth', 'derinlik', 'elevation', 'yükseklik', 'z-depth', 'shadow', 'gölge', 'spatial'],
    explanation: {
      whatIsItTr: 'Cam bileşenin Z=0 duvar kağıdı üzerindeki fiziksel yükseklik ve temas gölgesi mesafesi.',
      whatItControlsTr: 'Katman ayrımını, temas gölgesi yumuşaklığını ve derinlik hiyerarşisini belirler.',
      increaseEffectTr: 'Bileşen arka plandan daha yüksekte havada süzülüyormuş gibi görünür.',
      decreaseEffectTr: 'Yüzey duvar kağıdına yakın, düz ve minimal oturur.',
      affectedSystems: ['Composition Engine', 'Depth Engine', 'Shadow Engine'],
      outputDeltaTr: 'Çoklu pencere yığınında odak penceresini belirginleştirir.',
      performanceImpactTr: 'İhmal edilebilir.'
    }
  },
  {
    id: 'glass.depth.parallax',
    name: 'Spatial Parallax Strength',
    nameTr: 'Uzamsal Paralaks Şiddeti',
    category: 'depth',
    engine: 'MotionEngine',
    type: 'normalized_float',
    defaultValue: 0.25,
    min: 0.0,
    max: 1.0,
    recommendedMin: 0.0,
    recommendedMax: 0.45,
    standardStep: 0.05,
    fineStep: 0.01,
    ultraStep: 0.002,
    displayPrecision: 3,
    unit: 'norm',
    mapping: 'linear',
    scopes: ['global', 'window', 'component'],
    dependencies: [
      { targetParamId: 'glass.depth.elevation', relation: 'direct-dependency', noteTr: 'Z-yüksekliği sıfırken paralaks kayması oluşmaz' }
    ],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['parallax', 'paralaks', 'derinlik', 'depth', 'mouse', 'fare', 'tilt'],
    explanation: {
      whatIsItTr: 'İşaretçi hareketine göre Z-katmanları arasında oluşturulan kontrollü derinlik kayması.',
      whatItControlsTr: 'Ön plan cam yüzeyleri ile Z=0 duvar kağıdı arasındaki uzamsal derinlik algısını ayarlar.',
      increaseEffectTr: 'Katmanlar arası 3B derinlik hissi güçlenir.',
      decreaseEffectTr: 'Sabit, hareketsiz ve baş dönmesi yapmayan düzlem korunur (Reduced Motion 0’lar).',
      affectedSystems: ['Depth Engine', 'Interaction Engine', 'Accessibility Engine'],
      outputDeltaTr: 'Fare hareketiyle cam önizlemesinde anlık derinlik paralaksı görülür.',
      performanceImpactTr: 'Çok düşük (GPU transform katmanı).'
    }
  },

  /* ----- MOTION CHOREOGRAPHY ----- */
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
      { targetParamId: 'motion.spring.damping', relation: 'direct-dependency', noteTr: 'Sönümleme oranı ile birlikte salınım (overshoot) karakterini belirler' },
      { targetParamId: 'motion.duration_scale', relation: 'indirect-influence', noteTr: 'Genel hız çarpanıyla ölçeklenir' }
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
      performanceImpactTr: 'Ek maliyet yok.'
    }
  },
  {
    id: 'motion.duration_scale',
    name: 'Global Motion Speed Scale',
    nameTr: 'Küresel Hareket Hız Çarpanı',
    category: 'motion',
    engine: 'MotionEngine',
    type: 'normalized_float',
    defaultValue: 1.0,
    min: 0.25,
    max: 2.0,
    recommendedMin: 0.7,
    recommendedMax: 1.35,
    standardStep: 0.05,
    fineStep: 0.01,
    ultraStep: 0.005,
    displayPrecision: 3,
    unit: '×',
    mapping: 'linear',
    scopes: ['global', 'application'],
    dependencies: [
      { targetParamId: 'motion.spring.stiffness', relation: 'indirect-influence', noteTr: 'Tüm geçiş sürelerini orantılı ölçekler' }
    ],
    animatable: false,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['speed', 'hız', 'duration', 'süre', 'animasyon', 'motion', 'choreography'],
    explanation: {
      whatIsItTr: 'Tüm arayüz geçişleri ve koreografi zaman çizelgeleri için küresel hız ölçeği.',
      whatItControlsTr: 'Arayüzün ne kadar çevik veya sinematik ağır çekim davranacağını yönetir.',
      increaseEffectTr: 'Geçişler daha hızlı tamamlanır.',
      decreaseEffectTr: 'Daha sakin ve sinematik geçiş ritmi oluşur.',
      affectedSystems: ['Motion Engine', 'Timeline Scheduler'],
      outputDeltaTr: 'Etkileşim simülatöründe hover/press tepkisinde hemen hissedilir.',
      performanceImpactTr: 'Ek maliyet yok.'
    }
  },

  /* ----- WALLPAPER ENGINE (Z=0 ISOLATED) ----- */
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
    id: 'wallpaper.color.saturation',
    name: 'Wallpaper Saturation',
    nameTr: 'Duvar Kağıdı Doygunluğu (Saturation)',
    category: 'wallpaper',
    engine: 'WallpaperEngine',
    type: 'percentage',
    defaultValue: 100,
    min: 0,
    max: 180,
    recommendedMin: 70,
    recommendedMax: 125,
    standardStep: 5,
    fineStep: 1,
    ultraStep: 0.2,
    displayPrecision: 1,
    unit: '%',
    mapping: 'linear',
    scopes: ['global', 'display'],
    dependencies: [
      { targetParamId: 'wallpaper.color.contrast', relation: 'optional-interaction', noteTr: 'Kontrast ile birlikte renk canlılığını dengeler' }
    ],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['saturation', 'doygunluk', 'renk', 'wallpaper', 'duvar kağıdı', 'vivid'],
    explanation: {
      whatIsItTr: 'Yalnızca Z=0 duvar kağıdının renk doygunluğu (cam arayüz renklerini etkilemez).',
      whatItControlsTr: 'Arka planın canlı renkli veya monokrom/sakin atmosferini belirler.',
      increaseEffectTr: 'Cam arkasındaki renk yansımaları daha canlı görünür.',
      decreaseEffectTr: 'Sakin, profesyonel ve nötr monokrom arka plan oluşur.',
      affectedSystems: ['Wallpaper Engine (Z=0)', 'Color Grading Pass'],
      outputDeltaTr: 'Cam arkasındaki renk kırılım zenginliğini anında değiştirir.',
      performanceImpactTr: 'Çok düşük.'
    }
  },
  {
    id: 'wallpaper.color.vignette',
    name: 'Wallpaper Vignette',
    nameTr: 'Duvar Kağıdı Vinyet (Kenar Karartma)',
    category: 'wallpaper',
    engine: 'WallpaperEngine',
    type: 'percentage',
    defaultValue: 0,
    min: 0,
    max: 80,
    recommendedMin: 0,
    recommendedMax: 35,
    standardStep: 5,
    fineStep: 1,
    ultraStep: 0.5,
    displayPrecision: 1,
    unit: '%',
    mapping: 'linear',
    scopes: ['global', 'display'],
    dependencies: [],
    animatable: true,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['vignette', 'vinyet', 'kenar', 'wallpaper', 'duvar kağıdı', 'sinematik'],
    explanation: {
      whatIsItTr: 'Duvar kağıdı ekran köşelerinde odak toplayan sinematik vinyet karartması (varsayılan 0% nötr).',
      whatItControlsTr: 'Ekran kenarlarındaki görsel odağı ve kenar çubuğu okunabilirliğini yönetir.',
      increaseEffectTr: 'Ekran köşeleri yumuşakça kararır, merkezdeki içerik öne çıkar.',
      decreaseEffectTr: '0% değerinde duvar kağıdı kenarlara kadar eşit parlaklıkta kalır.',
      affectedSystems: ['Wallpaper Engine (Z=0)'],
      outputDeltaTr: 'Kenar çubuğu ve üst bar arkasındaki kontrastı artırır.',
      performanceImpactTr: 'İhmal edilebilir.'
    }
  },

  /* ----- RENDERING & PERFORMANCE ----- */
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
      { targetParamId: 'glass.blur.radius', relation: 'performance-relationship', noteTr: 'Çözünürlük artışı blur ve refraction GPU süresini karesel etkiler' },
      { targetParamId: 'perf.vram_budget_mb', relation: 'performance-relationship', noteTr: 'Hedef doku VRAM tüketimini belirler' }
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
  },
  {
    id: 'render.target_fps',
    name: 'Target Refresh Rate',
    nameTr: 'Hedef Yenileme Hızı (FPS)',
    category: 'performance',
    engine: 'RenderEngine',
    type: 'frame_rate',
    defaultValue: 60,
    min: 30,
    max: 240,
    recommendedMin: 60,
    recommendedMax: 144,
    standardStep: 15,
    fineStep: 5,
    ultraStep: 1,
    displayPrecision: 0,
    unit: 'Hz',
    mapping: 'linear',
    scopes: ['global', 'display'],
    dependencies: [
      { targetParamId: 'perf.vram_budget_mb', relation: 'performance-relationship', noteTr: 'Yüksek FPS kare başına render bütçesini daraltır (144Hz = 6.94ms)' }
    ],
    animatable: false,
    comparisonSupported: true,
    performanceSensitive: true,
    keywords: ['fps', 'hz', 'refresh', 'yenileme', 'performans', 'performance', 'akıcı'],
    explanation: {
      whatIsItTr: 'Görsel motor ve duvar kağıdı zamanlayıcısının hedeflediği kare hızı sınırı.',
      whatItControlsTr: 'Animasyon akıcılığı ile GPU/pil güç tüketimi arasındaki dengeyi belirler.',
      increaseEffectTr: '120–240Hz monitörlerde ultra akıcı kare zamanlaması sağlar.',
      decreaseEffectTr: 'Dizüstü ve pil kullanımında güç tüketimini belirgin azaltır.',
      affectedSystems: ['Frame Pacing', 'Wallpaper Scheduler', 'Motion Engine'],
      outputDeltaTr: 'Fiziksel hareket hızı sabit kalır (60 FPS == 144 FPS), yalnızca kare sıklığı artar.',
      performanceImpactTr: 'Doğrudan GPU kare zamanı bütçesini belirler.'
    }
  },
  {
    id: 'perf.vram_budget_mb',
    name: 'GPU VRAM Budget',
    nameTr: 'GPU VRAM Bellek Bütçesi',
    category: 'performance',
    engine: 'RenderEngine',
    type: 'data_size',
    defaultValue: 192,
    min: 48,
    max: 1024,
    recommendedMin: 96,
    recommendedMax: 384,
    standardStep: 32,
    fineStep: 8,
    ultraStep: 1,
    displayPrecision: 0,
    unit: 'MB',
    mapping: 'logarithmic',
    scopes: ['global', 'display'],
    dependencies: [
      { targetParamId: 'render.scale', relation: 'performance-relationship', noteTr: 'Doku havuzu ve önizleme tamponları bu bütçe içinde tutulur' }
    ],
    animatable: false,
    comparisonSupported: true,
    performanceSensitive: true,
    expertOnly: true,
    keywords: ['vram', 'gpu', 'memory', 'bellek', 'budget', 'bütçe', 'performans'],
    explanation: {
      whatIsItTr: 'Z=0 duvar kağıdı dokuları, Dual Kawase zinciri ve önizleme havuzu için ayrılan maksimum VRAM sınırı.',
      whatItControlsTr: 'Çoklu monitör ve 4K/video duvar kağıdı önbellek kapasitesini sınırlar.',
      increaseEffectTr: 'Daha yüksek çözünürlüklü yansıma probları ve eşzamanlı önizleme tamponlarına izin verir.',
      decreaseEffectTr: 'Bellek baskısını düşürerek diğer uygulamalara GPU belleği bırakır.',
      affectedSystems: ['GPU Resource Manager', 'Texture Pool', 'Preview Orchestrator'],
      outputDeltaTr: 'Aşıldığında Constraint Engine uyarısı verir ve eski önizleme dokularını temizler.',
      performanceImpactTr: 'GPU bellek tavanını doğrudan belirler.'
    }
  },

  /* ----- COLOR & ACCESSIBILITY ----- */
  {
    id: 'color.gamma',
    name: 'Display Gamma Calibration',
    nameTr: 'Ekran Gama Kalibrasyonu',
    category: 'color',
    engine: 'RenderEngine',
    type: 'float',
    defaultValue: 2.2,
    min: 1.8,
    max: 2.6,
    recommendedMin: 2.1,
    recommendedMax: 2.3,
    standardStep: 0.05,
    fineStep: 0.01,
    ultraStep: 0.002,
    displayPrecision: 3,
    unit: 'γ',
    mapping: 'linear',
    scopes: ['global', 'display'],
    dependencies: [],
    animatable: false,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['gamma', 'gama', 'renk', 'color', 'p3', 'srgb', 'hdr', 'kalibrasyon'],
    explanation: {
      whatIsItTr: 'Linear RGB optik hesaplama çıktısının hedef ekrana dönüştürülme gama eğrisi.',
      whatItControlsTr: 'Orta ton parlaklığını ve koyu cam geçişlerinin doğrusal algısını ayarlar.',
      increaseEffectTr: 'Orta tonlar daha derin ve yüksek kontrastlı görünür.',
      decreaseEffectTr: 'Gölge detayları ve karanlık cam katmanları daha aydınlık seçilir.',
      affectedSystems: ['Color Management', 'Display P3 / sRGB Pipeline'],
      outputDeltaTr: 'Özellikle OLED ekranlarda karanlık detay ayrımını kalibre eder.',
      performanceImpactTr: 'Yok — çıkış LUT / shader dönüşümü.'
    }
  },
  {
    id: 'a11y.min_contrast',
    name: 'Minimum Text Contrast Target',
    nameTr: 'Minimum Metin Kontrast Hedefi (WCAG)',
    category: 'accessibility',
    engine: 'AccessibilityEngine',
    type: 'float',
    defaultValue: 4.5,
    min: 3.0,
    max: 9.0,
    recommendedMin: 4.5,
    recommendedMax: 7.0,
    standardStep: 0.5,
    fineStep: 0.1,
    ultraStep: 0.05,
    displayPrecision: 2,
    unit: ':1',
    mapping: 'linear',
    scopes: ['global', 'application', 'component'],
    dependencies: [
      { targetParamId: 'glass.material.opacity', relation: 'hard-constraint', noteTr: 'Hedef kontrast sağlanmazsa Constraint Engine okunabilirlik uyarısı üretir' }
    ],
    animatable: false,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['contrast', 'kontrast', 'wcag', 'okunabilirlik', 'readability', 'accessibility', 'erişilebilirlik'],
    explanation: {
      whatIsItTr: 'Cam yüzeyler üzerindeki metin ve simgeler için zorunlu minimum WCAG kontrast oranı (AA: 4.5:1, AAA: 7.0:1).',
      whatItControlsTr: 'Düşük opaklık/bulanıklık kombinasyonlarında okunabilirlik güvenlik eşiklerini belirler.',
      increaseEffectTr: 'Daha sıkı okunabilirlik doğrulaması ve yüksek kontrast koruması sağlar.',
      decreaseEffectTr: 'Daha saydam deneysel cam tasarımlarına izin verir.',
      affectedSystems: ['Accessibility Engine', 'Constraint Engine', 'Legibility Guard'],
      outputDeltaTr: 'Opaklık kritik eşiğin altına indiğinde anında UNDESIRABLE uyarısı tetikler.',
      performanceImpactTr: 'Yok.'
    }
  },
  {
    id: 'a11y.max_blur',
    name: 'Accessibility Blur Limit',
    nameTr: 'Erişilebilirlik Üst Bulanıklık Sınırı',
    category: 'accessibility',
    engine: 'AccessibilityEngine',
    type: 'physical_unit',
    defaultValue: 40,
    min: 0,
    max: 64,
    recommendedMin: 16,
    recommendedMax: 44,
    standardStep: 2,
    fineStep: 1,
    ultraStep: 0.5,
    displayPrecision: 1,
    unit: 'px',
    mapping: 'linear',
    scopes: ['global', 'display'],
    dependencies: [
      { targetParamId: 'glass.blur.radius', relation: 'hard-constraint', noteTr: 'Cam bulanıklığının bu eşiği aşmasını denetler' }
    ],
    animatable: false,
    comparisonSupported: true,
    performanceSensitive: false,
    keywords: ['blur', 'limit', 'erişilebilirlik', 'accessibility', 'göz', 'rahatlık'],
    explanation: {
      whatIsItTr: 'Görsel yorgunluğu önlemek için tüm bileşenlere uygulanabilecek üst bulanıklık sınırı.',
      whatItControlsTr: 'Geniş yarıçaplı bulanıklıkların konfor eşiği içinde kalmasını sağlar.',
      increaseEffectTr: 'Daha yoğun buzlu cam efektlerine izin verir.',
      decreaseEffectTr: 'Daha keskin ve düşük bulanıklıklı konforlu görünüm zorlar.',
      affectedSystems: ['Accessibility Engine', 'Constraint Engine'],
      outputDeltaTr: 'Blur yarıçapı bu sınırı aştığında uyumluluk uyarısı gösterir.',
      performanceImpactTr: 'Düşük sınırlar GPU blur maliyetini de sınırlar.'
    }
  }
];

export function getDefaultAtelierValues(
  registry: AtelierParameterDefinition[] = BUILTIN_ATELIER_PARAMETERS
): AtelierConfigValues {
  const out: AtelierConfigValues = {};
  for (const p of registry) out[p.id] = p.defaultValue;
  return out;
}

/* ============================================================================
   2. 20-CHAPTER ADAPTIVE STORY GRAPH ENGINE (Section 3.2 & Section 6)
   ============================================================================ */
export type StoryActId = 'act-1' | 'act-2' | 'act-3' | 'act-4' | 'act-5';

export const ATELIER_STORY_ACTS: Array<{ id: StoryActId; titleTr: string; range: [number, number] }> = [
  { id: 'act-1', titleTr: 'I. Niyet & Dünya', range: [0, 1] },
  { id: 'act-2', titleTr: 'II. Z=0 Duvar Kağıdı', range: [2, 4] },
  { id: 'act-3', titleTr: 'III. Cam, Materyal & Optik', range: [5, 9] },
  { id: 'act-4', titleTr: 'IV. Hareket, Bileşen & Render', range: [10, 14] },
  { id: 'act-5', titleTr: 'V. Renk, Deney & Onay', range: [15, 19] }
];

export interface AtelierStoryChapter {
  index: number;
  actId: StoryActId;
  code: string;
  title: string;
  titleTr: string;
  storyTr: string;
  goalTr: string;
  categoryFocus: AtelierParameterDefinition['category'] | 'overview' | 'comparison' | 'validation';
  relevantForWallpaperTypes?: Array<'static-image' | 'video' | 'animated-2d' | 'canvas-scene' | 'procedural-scene'>;
}

export const ATELIER_STORY_CHAPTERS_20: AtelierStoryChapter[] = [
  { index: 0, actId: 'act-1', code: 'CH 00', title: 'The Beginning', titleTr: 'Başlangıç & Niyet', storyTr: 'Her görsel ortam bir niyetle başlar.', goalTr: 'İstenen görsel karakteri, birleştirilebilir tasarım yönlerini ve doğal dil hedefini belirle.', categoryFocus: 'overview' },
  { index: 1, actId: 'act-1', code: 'CH 01', title: 'The World', titleTr: 'Dünya & Donanım', storyTr: 'Camı yaratmadan önce içinde duracağı ekranı tanımalıyız.', goalTr: 'Ekran çözünürlüğü, cihaz önizleyici, yenileme hızı, Display P3 ve GPU bütçesini incele.', categoryFocus: 'performance' },
  { index: 2, actId: 'act-2', code: 'CH 02', title: 'The Foundation', titleTr: 'Temel (Z=0 Duvar Kağıdı)', storyTr: 'Duvar kağıdı ortamın görsel temelini (Z=0) oluşturur.', goalTr: 'Statik 4K, video, 2D sahne veya prosedürel duvar kağıdı kaynağını seç veya içe aktar.', categoryFocus: 'wallpaper' },
  { index: 3, actId: 'act-2', code: 'CH 03', title: 'The Composition', titleTr: 'Kompozisyon & Ekranlar', storyTr: 'Görsel dünya ekranlar üzerinde yerini alır.', goalTr: 'Ölçekleme, kadraj, geçiş animasyonu ve 3-monitör çoklu ekran yayılımını ayarla.', categoryFocus: 'wallpaper' },
  { index: 4, actId: 'act-2', code: 'CH 04', title: 'The Atmosphere', titleTr: 'Atmosfer (Duvar Kağıdı İşleme)', storyTr: 'Duvar kağıdı camdan bağımsız kendi atmosferini kazanır.', goalTr: 'Pozlama, kontrast, doygunluk, vinyet ve içeriğe özel video/prosedürel kontrolleri ayarla.', categoryFocus: 'wallpaper' },
  { index: 5, actId: 'act-3', code: 'CH 05', title: 'The Architecture', titleTr: 'Mimari & Cam Geometrisi', storyTr: 'Cam yüzeyler doğrudan Z=0 üzerine yerleşir.', goalTr: 'Pencere, dock ve kartların kalınlık, köşe yarıçapı, kenar ve geometrik formunu belirle.', categoryFocus: 'geometry' },
  { index: 6, actId: 'act-3', code: 'CH 06', title: 'The Material Atelier', titleTr: 'Materyal Atölyesi (48 Aile)', storyTr: 'Her yüzey kendi fiziksel karakterini kazanır.', goalTr: '48 materyal ailesi, 61 stil, opaklık, geçirgenlik ve grensiz pürüzlülük dengesini kur.', categoryFocus: 'material' },
  { index: 7, actId: 'act-3', code: 'CH 07', title: 'The Optical Laboratory', titleTr: 'Optik Laboratuvar (0.0001)', storyTr: 'Işık ve arka plan camla etkileşime girer.', goalTr: 'IOR, kırılım, Dual Kawase blur, yansıma, Fresnel ve spektral dispersiyonu hassas ayarla.', categoryFocus: 'optical' },
  { index: 8, actId: 'act-3', code: 'CH 08', title: 'The Lighting Studio', titleTr: 'Aydınlatma Stüdyosu (GGX)', storyTr: 'Cam çevresel ışık kaynaklarına tepki verir.', goalTr: '7 BRDF modeli, yönlü ışık açısı, Kelvin sıcaklığı ve IBL ortam şiddetini ayarla.', categoryFocus: 'lighting' },
  { index: 9, actId: 'act-3', code: 'CH 09', title: 'Depth and Space', titleTr: 'Derinlik ve Uzam (Z-Stack)', storyTr: 'Yüzeyler hacim ve Z-uzayı kimliği kazanır.', goalTr: 'Elevation, paralaks ve Z=0 → Z+4 katman hiyerarşisini sıfır ara katmanla kalibre et.', categoryFocus: 'depth' },
  { index: 10, actId: 'act-4', code: 'CH 10', title: 'Motion Choreography', titleTr: 'Hareket Koreografisi', storyTr: 'Ortam yenileme hızından bağımsız hareket kazanır.', goalTr: 'Yay sertliği, sönümleme, hız çarpanı ve 60/144 FPS bağımsız hareket profilini ayarla.', categoryFocus: 'motion' },
  { index: 11, actId: 'act-4', code: 'CH 11', title: 'Interaction Design', titleTr: 'Etkileşim Tasarımı (16 Durum)', storyTr: 'Ortam kullanıcıya anlık optik tepki verir.', goalTr: 'Idle, Hover, Focus, Press, Drag, Error durumlarının optik tepkilerini simüle et.', categoryFocus: 'motion' },
  { index: 12, actId: 'act-4', code: 'CH 12', title: 'Component Atelier', titleTr: 'Bileşen & 7-Katmanlı Hiyerarşi', storyTr: 'Bireysel yüzeyler uyumlu bir sisteme dönüşür.', goalTr: 'Global → Ekran → Uygulama → Pencere → Bileşen miras/ezme/kilit kurallarını yönet.', categoryFocus: 'material' },
  { index: 13, actId: 'act-4', code: 'CH 13', title: 'Visual Effects', titleTr: 'Görsel Efektler & Düğüm Grafiği', storyTr: 'Duvar kağıdı ve cam efektleri karışmadan son halini alır.', goalTr: 'Grensiz ve glowsuz temiz cam efektleri ile prosedürel materyal düğüm grafiğini düzenle.', categoryFocus: 'optical' },
  { index: 14, actId: 'act-4', code: 'CH 14', title: 'Rendering Laboratory', titleTr: 'Render Laboratuvarı (Graph)', storyTr: 'Görsel sistem GPU render hattı düzeyinde kalibre edilir.', goalTr: 'Render ölçeği, dinamik Render Graph pass atlama ve pipeline önbelleğini ayarla.', categoryFocus: 'rendering' },
  { index: 15, actId: 'act-5', code: 'CH 15', title: 'Color and Perception', titleTr: 'Renk, Display P3 & Font Ağacı', storyTr: 'Sonuç gerçek ekranın renk uzayına ve tipografisine kalibre edilir.', goalTr: 'Tema modu, OLED Saf Siyah, Display P3, gama ve 6+4 dal Font Ağacı ölçeğini ayarla.', categoryFocus: 'color' },
  { index: 16, actId: 'act-5', code: 'CH 16', title: 'Performance Engineering', titleTr: 'Performans & Güç Mühendisliği', storyTr: 'Akıcılık gereksiz GPU yükü olmadan korunur.', goalTr: 'Hedef FPS, VRAM bütçesi ve tam ekran/pil/kilit otomatik duraklatma kurallarını ayarla.', categoryFocus: 'performance' },
  { index: 17, actId: 'act-5', code: 'CH 17', title: 'Accessibility', titleTr: 'Erişilebilirlik & Okunabilirlik', storyTr: 'Ortam her koşulda rahat ve okunaklı kalır.', goalTr: 'WCAG AA/AAA kontrast hedefi, üst bulanıklık sınırı ve Azaltılmış Hareket’i doğrula.', categoryFocus: 'accessibility' },
  { index: 18, actId: 'act-5', code: 'CH 18', title: 'The Experiment Room', titleTr: 'Deney ve Karşılaştırma Odası', storyTr: 'Yarışan fikirler nihai karardan önce kontrollü test edilir.', goalTr: 'Branch A/B/C/D, 5 görünüm modu ve Impact Lab 4-noktalı taramasını karşılaştır.', categoryFocus: 'comparison' },
  { index: 19, actId: 'act-5', code: 'CH 19', title: 'Final Calibration', titleTr: 'Son Kalibrasyon, Profil & Onay', storyTr: 'Tüm ortam tek bütün sistem olarak doğrulanır.', goalTr: '4-seviyeli uyumluluk raporunu incele, profili dışa aktar ve onayınızla uygula.', categoryFocus: 'validation' }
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
   3. SMART CONFIGURATION HIERARCHY (Section 11 — 7 Scopes)
   ============================================================================ */
export type HierarchyBindingMode = 'inherit' | 'override' | 'link' | 'lock';

export interface ScopeOverrideEntry {
  scope: AtelierHierarchyScope;
  mode: HierarchyBindingMode;
  value: number | null;
  linkedToParamId?: string;
}

export function resolveEffectiveScopeValue(
  paramId: string,
  baseGlobalValue: number,
  entries: ScopeOverrideEntry[]
): { effectiveValue: number; sourceScope: AtelierHierarchyScope; lockedByScope: AtelierHierarchyScope | null } {
  let effectiveValue = baseGlobalValue;
  let sourceScope: AtelierHierarchyScope = 'global';
  let lockedByScope: AtelierHierarchyScope | null = null;

  for (const scopeDef of ATELIER_HIERARCHY_SCOPES) {
    const entry = entries.find((e) => e.scope === scopeDef.id);
    if (!entry) continue;
    if (lockedByScope) break; // Higher scope lock wins!
    if ((entry.mode === 'override' || entry.mode === 'lock') && entry.value !== null) {
      effectiveValue = entry.value;
      sourceScope = entry.scope;
    }
    if (entry.mode === 'lock') {
      lockedByScope = entry.scope;
    }
  }
  void paramId;
  return { effectiveValue, sourceScope, lockedByScope };
}

/* ============================================================================
   4. CONSTRAINT & COMPATIBILITY ENGINE (Section 3.5 — 4 Distinct Severities)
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
  const maxBlurLimit = values['a11y.max_blur'] ?? 40;
  const minContrast = values['a11y.min_contrast'] ?? 4.5;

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
  if ((opacity < 0.22 && blur < 6) || (minContrast >= 7.0 && opacity < 0.52)) {
    findings.push({
      id: 'und_readability',
      severity: 'UNDESIRABLE',
      parameterId: 'glass.material.opacity',
      messageTr: 'Düşük opaklık/bulanıklık kombinasyonu yoğun duvar kağıtlarında metin okunabilirliğini azaltabilir.',
      suggestionTr: 'Opaklığı en az 0.35–0.55 veya bulanıklığı en az 12px yapın.'
    });
  }
  if (blur > maxBlurLimit) {
    findings.push({
      id: 'und_a11y_blur_cap',
      severity: 'UNDESIRABLE',
      parameterId: 'glass.blur.radius',
      messageTr: `Bulanıklık (${blur}px) Erişilebilirlik Üst Sınırını (${maxBlurLimit}px) aşıyor.`,
      suggestionTr: `Blur yarıçapını ≤${maxBlurLimit}px seviyesine çekin.`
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
   5. NATURAL-LANGUAGE PARAMETER DISCOVERY (Section 13)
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
   6. IMPACT LAB — 4-POINT SWEEP & SENSITIVITY RESPONSE CURVE (Section 8)
   ============================================================================ */
export interface ParameterSweepSample {
  label: string;
  value: number;
  deltaFromCurrent: number;
  estimatedFrameDeltaMs: number;
  estimatedPixelDeltaPct: number;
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
  const pxDelta = (v: number) => Number((Math.min(100, (Math.abs(v - cur) / span) * 140)).toFixed(1));

  return [
    {
      label: 'Test A (Daha Düşük)',
      value: low,
      deltaFromCurrent: Number((low - cur).toFixed(param.displayPrecision)),
      estimatedFrameDeltaMs: Number((((low - cur) / span) * costFactor).toFixed(2)),
      estimatedPixelDeltaPct: pxDelta(low),
      visualNoteTr: param.explanation.decreaseEffectTr
    },
    {
      label: 'Mevcut Değer (Baz)',
      value: cur,
      deltaFromCurrent: 0,
      estimatedFrameDeltaMs: 0,
      estimatedPixelDeltaPct: 0,
      visualNoteTr: 'Karşılaştırma referansı (sabit ışık, sabit duvar kağıdı karesi)'
    },
    {
      label: 'Test B (Daha Yüksek)',
      value: high,
      deltaFromCurrent: Number((high - cur).toFixed(param.displayPrecision)),
      estimatedFrameDeltaMs: Number((((high - cur) / span) * costFactor).toFixed(2)),
      estimatedPixelDeltaPct: pxDelta(high),
      visualNoteTr: param.explanation.increaseEffectTr
    },
    {
      label: 'Test C (Önerilen / Özel)',
      value: custom,
      deltaFromCurrent: Number((custom - cur).toFixed(param.displayPrecision)),
      estimatedFrameDeltaMs: Number((((custom - cur) / span) * costFactor).toFixed(2)),
      estimatedPixelDeltaPct: pxDelta(custom),
      visualNoteTr: `Önerilen aralık [${param.recommendedMin}–${param.recommendedMax} ${param.unit}] hedef testi`
    }
  ];
}

export interface SensitivityCurvePoint {
  xNorm: number; // 0..1
  paramValue: number;
  visualIntensityNorm: number; // 0..1
  costNorm: number; // 0..1
}

export function computeSensitivityCurve(
  param: AtelierParameterDefinition,
  steps = 9
): { points: SensitivityCurvePoint[]; measurementKind: 'MODEL_ESTIMATE' } {
  const points: SensitivityCurvePoint[] = [];
  const span = Math.max(0.0001, param.max - param.min);
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const val = Number((param.min + span * t).toFixed(param.displayPrecision));
    // Nonlinear perceptual curve for logarithmic / optical params
    const visualIntensityNorm =
      param.mapping === 'logarithmic' ? Math.pow(t, 0.72) : Math.min(1, Math.pow(t, 0.92));
    const costNorm = param.performanceSensitive ? Math.min(1, 0.12 + 0.88 * Math.pow(t, 1.45)) : 0.06 + 0.08 * t;
    points.push({ xNorm: t, paramValue: val, visualIntensityNorm, costNorm });
  }
  return { points, measurementKind: 'MODEL_ESTIMATE' };
}

/* ============================================================================
   7. AI COPILOT ENGINE — 8 MODES & STRUCTURED CHANGESETS (Section 9)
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
    propose('glass.material.roughness', 0.1, 'Pürüzsüz koyu cam yüzeyi');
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
  } else if (/sinematik|cinematic|atmosfer/.test(q)) {
    goalTr = 'Sinematik ve atmosferik derinlik';
    propose('wallpaper.color.contrast', 118, 'Daha sinematik Z=0 arka plan kontrastı');
    propose('wallpaper.color.vignette', 24, 'Ekran kenarlarında odak toplayan vinyet');
    propose('lighting.kelvin', 5200, 'Hafif sıcak sinematik kenar yansıması');
    propose('glass.depth.elevation', 24, 'Derin katman ayrımı');
    summaryTr = 'Sinematik kontrast, vinyet ve sıcak ışık dengesi önerildi.';
  } else if (opts.mode === 'diagnose') {
    const currentCheck = validateAtelierConfiguration(opts.currentValues, reg);
    goalTr = `Tanılama Raporu (${currentCheck.findings.length} Bulgu)`;
    if (currentCheck.findings.length === 0) {
      summaryTr = 'Aktif taslakta geçersiz değer, maliyet uyarısı veya okunabilirlik riski tespit edilmedi.';
    } else {
      summaryTr = `${currentCheck.findings.length} uyumluluk/performans bulgusu tespit edildi; güvenli denge önerileri üretildi.`;
      propose('glass.blur.radius', 20, 'Güvenli Dual Kawase aralığına çek');
      propose('glass.material.opacity', 0.64, 'WCAG okunabilirlik eşiğini koru');
      propose('render.scale', 1.0, 'Doğal çözünürlük dengesi');
    }
  } else if ((opts.mode === 'explain' || opts.mode === 'teach') && opts.selectedParameterId && byId.has(opts.selectedParameterId)) {
    const p = byId.get(opts.selectedParameterId)!;
    goalTr = opts.mode === 'teach' ? `Manuel Kalibrasyon Rehberi: ${p.nameTr}` : `Parametre Açıklaması: ${p.nameTr}`;
    summaryTr = `${p.explanation.whatIsItTr} Artırıldığında: ${p.explanation.increaseEffectTr} Azaltıldığında: ${p.explanation.decreaseEffectTr} Önerilen aralık: ${p.recommendedMin}–${p.recommendedMax} ${p.unit}.`;
  } else {
    goalTr = 'Dengeli Optical Luxury + Obsidian iyileştirmesi';
    propose('glass.material.ior', 1.54, 'Net ama abartısız optik kırılım');
    propose('glass.optical.fresnel.power', 0.62, 'Keskin kenar optiği');
    propose('glass.material.roughness', 0.09, 'Temiz ve grensiz optik yüzey');
    summaryTr = 'Optical Luxury kenar netliği ile Obsidian dengesini birleştiren kontrollü taslak önerildi.';
  }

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
   8. COMPARISON THEATRE & MULTI-BRANCH EXPERIMENTS (Section 10)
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
        'glass.material.roughness': 0.1,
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
  { phase: 7, focus: 'Impact Lab', deliverableTr: '4-noktalı kontrollü parametre taraması ve duyarlılık eğrisi', status: 'TAMAMLANDI' },
  { phase: 8, focus: 'Comparison Engine', deliverableTr: '5 modlu çoklu dal (A/B/C/D) Karşılaştırma Tiyatrosu', status: 'TAMAMLANDI' },
  { phase: 9, focus: 'History and Profiles', deliverableTr: 'Sürümlü taslaklar, Undo/Redo ve anlık görüntüler', status: 'TAMAMLANDI' },
  { phase: 10, focus: 'AI Copilot', deliverableTr: '8 mod, doğal dil changeset ve insan onay döngüsü', status: 'TAMAMLANDI' },
  { phase: 11, focus: 'Visual Intelligence', deliverableTr: 'Motorlar arası çapraz analiz ve öneri motoru', status: 'TAMAMLANDI' },
  { phase: 12, focus: 'Expert Workspace', deliverableTr: 'Uzman düğüm grafiği, 7-katmanlı hiyerarşi ve eklenti kaydı', status: 'TAMAMLANDI' },
  { phase: 13, focus: 'Production Integration', deliverableTr: 'Nova Visual Engine X + Wallpaper Engine bütünleşik onay', status: 'TAMAMLANDI' }
];
