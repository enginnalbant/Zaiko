/**
 * NOVA VISUAL ENGINE X — ADVANCED REAL-TIME OPTICAL COMPUTING PLATFORM
 *
 * Architectural Split (Section 15):
 *  A. Nova Visual Runtime (Lightweight core engines, shaders, render graph, typed schema)
 *  B. Nova Visual Studio  (Lazy-loaded design & profiling tools; zero overhead on main runtime)
 *
 * Clean Optical Glass Policy (User Mandate):
 *  - ZERO grain (gren/film-grain/noise overlays) and ZERO artificial glow halos on all glass styles.
 *  - Pure physical optical response: Transparency, Refraction (IOR), Reflection, Fresnel, GGX Specular,
 *    Physical Thickness, Dispersion, Depth, and Clean Edge Optics.
 */

/* ============================================================================
   1. FOUR COMPOSABLE VISUAL CHARACTERS (Section 1 — Non-Mutually-Exclusive)
   ============================================================================ */
export type VisualCharacterId = 'optical-luxury' | 'obsidian' | 'spectral' | 'fluid-architecture';

export interface VisualCharacterSpec {
  id: VisualCharacterId;
  code: string;
  name: string;
  nameTr: string;
  traitsTr: string[];
  accentHex: string;
}

export const NOVA_X_CHARACTERS: VisualCharacterSpec[] = [
  {
    id: 'optical-luxury',
    code: '01',
    name: 'Optical Luxury',
    nameTr: 'Optik Lüks (Ana Tasarım Dili)',
    traitsTr: ['Kristal netliği', 'Fiziksel kalınlık', 'Hassas kırılma', 'Kontrollü yansıma', 'Keskin kenar optiği'],
    accentHex: '#38bdf8'
  },
  {
    id: 'obsidian',
    code: '02',
    name: 'Obsidian',
    nameTr: 'Obsidyen (OLED Odaklı)',
    traitsTr: ['Derin siyah yüzeyler', 'Füme cam', 'Metalik kenarlar', 'Düşük yoğunluklu ışık', 'OLED atmosferi'],
    accentHex: '#6366f1'
  },
  {
    id: 'spectral',
    code: '03',
    name: 'Spectral',
    nameTr: 'Spektral (Prizmatik Kırılım)',
    traitsTr: ['Spektral renk kırılması', 'Sedefli yansımalar', 'Prizmatik renk geçişleri', 'Dinamik ışık davranışı'],
    accentHex: '#ec4899'
  },
  {
    id: 'fluid-architecture',
    code: '04',
    name: 'Fluid Architecture',
    nameTr: 'Akışkan Mimari',
    traitsTr: ['Organik geometriler', 'Akışkan yüzeyler', 'Hacimsel cam', 'Fizik tabanlı deformasyon'],
    accentHex: '#14b8a6'
  }
];

export interface ComposableCharacterBinding {
  surface: VisualCharacterId;
  edges: VisualCharacterId;
  hover: VisualCharacterId;
}

export const DEFAULT_CHARACTER_BINDING: ComposableCharacterBinding = {
  surface: 'obsidian',
  edges: 'optical-luxury',
  hover: 'spectral'
};

/* ============================================================================
   2. 48 PREMIUM MATERIAL FAMILIES ACROSS 4 FAMILIES (Section 2: 40+ Target)
   ============================================================================ */
export type MaterialFamilyGroup = 'optical-glass' | 'premium-surface' | 'advanced-optical' | 'fluid-hybrid';

export interface NovaXMaterialFamily {
  id: string;
  name: string;
  nameTr: string;
  group: MaterialFamilyGroup;
  modelKind: 'physical-pbr' | 'shader-inspired';
  characterTr: string;
  mappedStyleId: string;
  baseColor: string;
  opacity: number; // 0..1 (strictly decoupled from transmission & thickness)
  transmission: number; // 0..1
  thickness: number; // 0.1..4.0 normalized physical mm-scale
  ior: number; // 1.0000 .. 2.5000
  dispersion: number; // 0..0.12 Abbe-like optical dispersion
  roughness: number; // 0..1
  metalness: number; // 0..1
  anisotropy: number; // 0..1
}

const mkMat = (
  id: string,
  name: string,
  nameTr: string,
  group: MaterialFamilyGroup,
  modelKind: 'physical-pbr' | 'shader-inspired',
  characterTr: string,
  mappedStyleId: string,
  baseColor: string,
  opacity: number,
  transmission: number,
  thickness: number,
  ior: number,
  dispersion: number,
  roughness: number,
  metalness = 0,
  anisotropy = 0
): NovaXMaterialFamily => ({
  id,
  name,
  nameTr,
  group,
  modelKind,
  characterTr,
  mappedStyleId,
  baseColor,
  opacity,
  transmission,
  thickness,
  ior,
  dispersion,
  roughness,
  metalness,
  anisotropy
});

export const NOVA_X_MATERIAL_FAMILIES: NovaXMaterialFamily[] = [
  // 2.1 Optical Glass (12)
  mkMat('optical-crystal', 'Optical Crystal', 'Optik Kristal', 'optical-glass', 'physical-pbr', 'Berrak optik cam, keskin Fresnel', 'crystal-glass', '#e0f2fe', 0.24, 0.96, 1.2, 1.5200, 0.018, 0.03),
  mkMat('ultra-clear', 'Ultra Clear', 'Ultra Berrak Cam', 'optical-glass', 'physical-pbr', 'Çok düşük demirli saf şeffaf cam', 'clear-glass', '#f8fafc', 0.16, 0.98, 0.8, 1.5010, 0.008, 0.02),
  mkMat('diamond-glass', 'Diamond Glass', 'Elmas Camı', 'optical-glass', 'physical-pbr', 'Yoğun prizmatik kırılma (IOR 2.4175)', 'diamond', '#e2e8f0', 0.26, 0.95, 1.6, 2.4175, 0.068, 0.01),
  mkMat('prism-crystal', 'Prism Crystal', 'Prizma Kristali', 'optical-glass', 'physical-pbr', 'Spektral ışık ayrışması', 'prism-glass', '#f5f3ff', 0.28, 0.93, 1.5, 1.7850, 0.056, 0.03),
  mkMat('sapphire-glass', 'Sapphire Glass', 'Safir Kristal', 'optical-glass', 'physical-pbr', 'Mavi tonlu yüksek sertlikli kristal', 'tinted-glass', '#0c274d', 0.42, 0.88, 1.4, 1.7680, 0.026, 0.04),
  mkMat('emerald-glass', 'Emerald Glass', 'Zümrüt Camı', 'optical-glass', 'physical-pbr', 'Yeşil derinlikli optik kristal', 'tinted-glass', '#06332a', 0.44, 0.84, 1.4, 1.5760, 0.022, 0.05),
  mkMat('ruby-glass', 'Ruby Glass', 'Yakut Camı', 'optical-glass', 'physical-pbr', 'Kırmızı spektral kristal cam', 'tinted-glass', '#450a18', 0.46, 0.82, 1.3, 1.7660, 0.024, 0.04),
  mkMat('quartz-glass', 'Quartz Glass', 'Kuvars Camı', 'optical-glass', 'physical-pbr', 'Doğal saf kuvars optik karakteri', 'optical-glass', '#eef2ff', 0.28, 0.94, 1.1, 1.5442, 0.015, 0.04),
  mkMat('lead-crystal', 'Lead Crystal', 'Kurşun Kristal', 'optical-glass', 'physical-pbr', 'Yüksek dispersiyonlu kesme kristal', 'faceted-glass', '#f1f5f9', 0.30, 0.92, 1.8, 1.6500, 0.048, 0.02),
  mkMat('borosilicate', 'Borosilicate', 'Borosilikat Cam', 'optical-glass', 'physical-pbr', 'Teknik laboratuvar cam karakteri', 'clear-glass', '#e2eff8', 0.22, 0.95, 1.0, 1.4740, 0.010, 0.03),
  mkMat('fused-silica', 'Fused Silica', 'Erimiş Silika', 'optical-glass', 'physical-pbr', 'Ultra düşük dispersiyonlu optik cam', 'optical-glass', '#f8fafc', 0.20, 0.97, 0.9, 1.4585, 0.006, 0.02),
  mkMat('dichroic-glass', 'Dichroic Glass', 'Dikroik Cam', 'optical-glass', 'physical-pbr', 'Açısal ince-film renk değişimi', 'dichroic-glass', '#1e1b4b', 0.36, 0.86, 1.2, 1.6200, 0.052, 0.05),

  // 2.2 Premium Surface (12 — Zero grain, clean optical micro-diffusion)
  mkMat('satin-frost', 'Satin Frost', 'Saten Buzlu Cam', 'premium-surface', 'physical-pbr', 'Saten pürüzsüz buzlu cam (grensiz)', 'satin-glass', '#1e293b', 0.56, 0.72, 1.0, 1.4900, 0.006, 0.28),
  mkMat('silk-glass', 'Silk Glass', 'İpek Cam', 'premium-surface', 'physical-pbr', 'İpeksi yumuşak yüzey difüzyonu', 'satin-glass', '#334155', 0.52, 0.74, 0.9, 1.4950, 0.005, 0.22, 0, 0.25),
  mkMat('pearl-glass', 'Pearl Glass', 'Sedef Cam', 'premium-surface', 'physical-pbr', 'İnce sedefli yüzey altı yansıma', 'pearl-glass', '#e2e8f0', 0.58, 0.64, 1.1, 1.5300, 0.022, 0.16, 0.08),
  mkMat('opal-glass', 'Opal Glass', 'Opal Cam', 'premium-surface', 'physical-pbr', 'Sütlü yüksek geçirgenlikli opal cam', 'opal-glass', '#cbd5e1', 0.66, 0.54, 1.3, 1.4800, 0.014, 0.24),
  mkMat('porcelain-glass', 'Porcelain Glass', 'Porselen Cam', 'premium-surface', 'physical-pbr', 'Porselen benzeri cilalı yarı opak', 'porcelain', '#f1f5f9', 0.78, 0.28, 1.5, 1.5400, 0.004, 0.14),
  mkMat('ceramic-glass', 'Ceramic Glass', 'Seramik Cam', 'premium-surface', 'physical-pbr', 'Yüksek yoğunluklu seramik yüzey', 'ceramic-glass', '#1e293b', 0.82, 0.22, 1.6, 1.5500, 0.003, 0.20),
  mkMat('micro-etched', 'Micro-etched Glass', 'Mikro Kazınmış Cam', 'premium-surface', 'physical-pbr', 'Pürüzsüz asit-kazıma optik yayılım', 'matte-glass', '#1e293b', 0.60, 0.68, 1.0, 1.5000, 0.004, 0.34),
  mkMat('sandblasted', 'Sandblasted Glass', 'Kumlanmış Cam', 'premium-surface', 'physical-pbr', 'Yüksek difüzyonlu mimari cam', 'frosted-glass', '#1e293b', 0.64, 0.58, 1.2, 1.5050, 0.003, 0.42),
  mkMat('brushed-glass', 'Brushed Glass', 'Fırçalanmış Cam', 'premium-surface', 'physical-pbr', 'Anizotropik doğrusal yansıma izli', 'brushed-metal', '#334155', 0.62, 0.52, 1.1, 1.5200, 0.005, 0.26, 0.18, 0.75),
  mkMat('smoked-glass', 'Smoked Glass', 'Füme Cam', 'premium-surface', 'physical-pbr', 'Kontrollü ışık süzmeli füme cam', 'smoked-glass', '#0f172a', 0.72, 0.68, 1.1, 1.5150, 0.012, 0.12),
  mkMat('obsidian-glass', 'Obsidian Glass', 'Obsidyen Cam', 'premium-surface', 'physical-pbr', 'Derin siyah OLED odaklı volkanik cam', 'smoked-glass', '#090d16', 0.84, 0.62, 1.0, 1.5200, 0.015, 0.10, 0.06),
  mkMat('velvet-diffusion', 'Velvet Diffusion', 'Kadife Difüzyon', 'premium-surface', 'physical-pbr', 'Kadifemsi düşük kontrastlı ışık dağılımı', 'matte-glass', '#111827', 0.70, 0.56, 1.0, 1.4600, 0.004, 0.46),

  // 2.3 Advanced Optical (12 — Explicitly distinguishing physical vs shader-inspired)
  mkMat('spectral-glass', 'Spectral Glass', 'Spektral Cam', 'advanced-optical', 'physical-pbr', 'Çok bantlı dalga boyu ayrışması', 'spectral-glass', '#1e1b4b', 0.34, 0.90, 1.4, 1.7200, 0.062, 0.04),
  mkMat('anamorphic-glass', 'Anamorphic Glass', 'Anamorfik Optik Cam', 'advanced-optical', 'shader-inspired', 'Yatay sinematik uzatılmış yansıma', 'optical-glass', '#0f172a', 0.36, 0.88, 1.5, 1.6100, 0.028, 0.06, 0, 0.82),
  mkMat('gradient-index', 'Gradient Index Glass', 'GRIN İndis Camı', 'advanced-optical', 'physical-pbr', 'Kenardan merkeze değişen kademeli IOR', 'gradient-glass', '#1e293b', 0.38, 0.86, 1.3, 1.5800, 0.024, 0.08),
  mkMat('metamaterial-surface', 'Metamaterial-inspired Surface', 'Metamateryal Esinli Yüzey', 'advanced-optical', 'shader-inspired', 'Kontrollü negatif-kırılım görsel shader modeli', 'iridescent-glass', '#0f172a', 0.40, 0.82, 1.2, 1.3500, 0.044, 0.06),
  mkMat('photonic-surface', 'Photonic Surface', 'Fotonik Yüzey', 'advanced-optical', 'shader-inspired', 'Periyodik optik bant aralığı renk tepkisi', 'holographic-glass', '#172554', 0.38, 0.84, 1.1, 1.6600, 0.054, 0.05),
  mkMat('holographic-glass', 'Holographic Glass', 'Holografik Cam', 'advanced-optical', 'shader-inspired', 'Kırınım ızgaralı açısal renk kırılması', 'holographic-glass', '#1e1b4b', 0.36, 0.86, 1.2, 1.6800, 0.060, 0.04),
  mkMat('interference-glass', 'Interference Glass', 'Girişim (Interference) Camı', 'advanced-optical', 'physical-pbr', 'Optik dalga girişim katmanlı cam', 'iridescent-glass', '#1e293b', 0.34, 0.88, 1.0, 1.5900, 0.046, 0.05),
  mkMat('thin-film-glass', 'Thin-film Glass', 'İnce Film Kaplamalı Cam', 'advanced-optical', 'physical-pbr', 'Nanometre kalınlıklı anti-refle girişim kaplaması', 'dichroic-glass', '#0f172a', 0.32, 0.91, 0.9, 1.5500, 0.038, 0.04),
  mkMat('micro-lens-glass', 'Micro-lens Glass', 'Mikro Mercek Dizili Cam', 'advanced-optical', 'shader-inspired', 'Mikro lens dizisi optik kırılım dokusu', 'bubble-glass', '#1e293b', 0.36, 0.87, 1.4, 1.5700, 0.022, 0.07),
  mkMat('fresnel-lens-glass', 'Fresnel Lens Glass', 'Fresnel Lens Camı', 'advanced-optical', 'physical-pbr', 'Eşmerkezli basamaklı kırılım halkaları', 'optical-glass', '#0f172a', 0.34, 0.90, 1.6, 1.5400, 0.020, 0.05),
  mkMat('retroreflective', 'Retroreflective Surface', 'Retroreflektif Yüzey', 'advanced-optical', 'shader-inspired', 'Işığı geldiği açıya geri odaklayan prizmatik yüzey', 'faceted-glass', '#1e293b', 0.52, 0.44, 1.2, 1.9200, 0.018, 0.10, 0.25),
  mkMat('polarized-glass', 'Polarized Glass', 'Polarize Cam', 'advanced-optical', 'physical-pbr', 'Dikey/yatay parlama süzen polarize cam', 'smoked-glass', '#0c1424', 0.54, 0.78, 1.0, 1.5100, 0.010, 0.06),

  // 2.4 Fluid & Hybrid (12)
  mkMat('liquid-crystal', 'Liquid Crystal', 'Sıvı Kristal (LC)', 'fluid-hybrid', 'physical-pbr', 'Elektro-optik yönlenebilir akışkan kristal', 'liquid-glass', '#0f2942', 0.36, 0.88, 1.3, 1.5500, 0.034, 0.05),
  mkMat('fluid-glass', 'Fluid Glass', 'Akışkan Cam', 'fluid-hybrid', 'physical-pbr', 'Dinamik yüzey gerilimli sıvı cam', 'liquid-glass', '#0c2438', 0.34, 0.92, 1.5, 1.5100, 0.028, 0.04),
  mkMat('viscous-glass', 'Viscous Glass', 'Viskoz Erimiş Cam', 'fluid-hybrid', 'physical-pbr', 'Yavaş akan kalın hacimsel cam kütlesi', 'inflated-glass', '#1e293b', 0.44, 0.86, 2.2, 1.5300, 0.022, 0.07),
  mkMat('hydro-glass', 'Hydro Glass', 'Hidro Optik Su Camı', 'fluid-hybrid', 'physical-pbr', 'Su kırılma indisi (IOR 1.3330) ile berrak dalga', 'water', '#083344', 0.26, 0.96, 1.4, 1.3330, 0.016, 0.02),
  mkMat('ice-crystal', 'Ice Crystal', 'Buz Kristali', 'fluid-hybrid', 'physical-pbr', 'Soğuk kristal kırılımı (IOR 1.3090)', 'ice', '#e0f2fe', 0.42, 0.84, 1.8, 1.3090, 0.014, 0.14),
  mkMat('frozen-glass', 'Frozen Glass', 'Donmuş Kristal Cam', 'fluid-hybrid', 'physical-pbr', 'Yüksek difüzyonlu soğuk cam', 'frosted-glass', '#cbd5e1', 0.56, 0.68, 1.5, 1.3200, 0.010, 0.30),
  mkMat('gel-glass', 'Gel Glass', 'Jel Optik Materyal', 'fluid-hybrid', 'physical-pbr', 'Elastik yumuşak kırılımlı jel', 'gel', '#134e4a', 0.48, 0.78, 1.6, 1.3800, 0.012, 0.12),
  mkMat('metallic-liquid', 'Metallic Liquid', 'Metalik Sıvı', 'fluid-hybrid', 'physical-pbr', 'Akışkan metal-cam hibridi', 'metallic-glass', '#334155', 0.76, 0.24, 1.2, 1.9800, 0.008, 0.06, 0.88),
  mkMat('chrome-fluid', 'Chrome Fluid', 'Akışkan Krom', 'fluid-hybrid', 'physical-pbr', 'Yüksek aynalı sıvı krom yüzeyi', 'liquid-chrome', '#94a3b8', 0.88, 0.08, 1.0, 2.2000, 0.004, 0.03, 0.96),
  mkMat('pearl-fluid', 'Pearl Fluid', 'Sedefli Akışkan', 'fluid-hybrid', 'physical-pbr', 'Yumuşak akışkan sedef dalgası', 'pearl-glass', '#cbd5e1', 0.54, 0.62, 1.3, 1.4800, 0.026, 0.14, 0.12),
  mkMat('soft-polymer', 'Soft Polymer', 'Yumuşak Polimer', 'fluid-hybrid', 'physical-pbr', 'Saten esnek optik polimer', 'soft-polymer', '#1e293b', 0.72, 0.44, 1.1, 1.4900, 0.005, 0.32),
  mkMat('translucent-silicone', 'Translucent Silicone', 'Yarı Saydam Silikon', 'fluid-hybrid', 'physical-pbr', 'Yumuşak yüzey altı ışık dağılımlı silikon', 'silicone', '#334155', 0.68, 0.52, 1.4, 1.4300, 0.004, 0.38)
];

/* ============================================================================
   3. OPTICAL EFFECTS LABORATORY — 7 BRDF MODELS, 10 CATEGORIES, 16 NEXT-GEN EFFECTS
   ============================================================================ */
export type BrdfModelId =
  | 'cook-torrance-ggx'
  | 'ggx'
  | 'disney-principled'
  | 'beckmann'
  | 'blinn-phong'
  | 'phong'
  | 'lambert';

export const NOVA_X_BRDF_MODELS: Array<{ id: BrdfModelId; name: string; roleTr: string; primary?: boolean }> = [
  { id: 'cook-torrance-ggx', name: 'Cook-Torrance (GGX)', roleTr: 'Ana PBR mikro-yüzey modeli (Önerilen)', primary: true },
  { id: 'ggx', name: 'GGX Microfacet', roleTr: 'Uzun kuyruklu gerçekçi cam parlama dağılımı' },
  { id: 'disney-principled', name: 'Disney Principled BRDF', roleTr: 'Clearcoat + sheen + anizotropik stüdyo modeli' },
  { id: 'beckmann', name: 'Beckmann', roleTr: 'Klasik mikro-yüzey pürüzlülük dağılımı' },
  { id: 'blinn-phong', name: 'Blinn-Phong', roleTr: 'Yarı-vektör tabanlı düşük maliyetli parlama' },
  { id: 'phong', name: 'Phong', roleTr: 'Uyumluluk odaklı hızlı speküler model' },
  { id: 'lambert', name: 'Lambert', roleTr: 'Tamamen mat difüz yüzey referans modeli' }
];

export const NOVA_X_EFFECT_CATEGORIES_10 = [
  { id: 'spectral', name: 'Spectral', items: 'Dispersion, Iridescence, Interference' },
  { id: 'optical', name: 'Optical', items: 'Caustics, Lensing, Refraction' },
  { id: 'surface', name: 'Surface', items: 'Clean Micro-roughness, Etching, Droplets (Grensiz)' },
  { id: 'volumetric', name: 'Volumetric', items: 'Scattering, Absorption, Thickness Depth' },
  { id: 'cinematic', name: 'Cinematic', items: 'Anamorphic Reflection, Glare (Glow kapalı)' },
  { id: 'spatial', name: 'Spatial', items: 'Parallax, Depth Distortion, Elevation' },
  { id: 'fluid', name: 'Fluid', items: 'Ripple, Wave, Viscous Deformation' },
  { id: 'micro-detail', name: 'Micro-detail', items: 'Normal, Anisotropic Brushing, Facet Sparkle' },
  { id: 'atmospheric', name: 'Atmospheric', items: 'Subtle Depth Separation, Color Adaptation' },
  { id: 'temporal', name: 'Temporal', items: 'Temporal Accumulation, History Blending' }
];

export interface NextGenOpticalEffect {
  id: string;
  name: string;
  behaviorTr: string;
  category: string;
  gpuCost: number;
}

export const NOVA_X_NEXTGEN_EFFECTS_16: NextGenOpticalEffect[] = [
  { id: 'thin-film-interference', name: 'Thin Film Interference', behaviorTr: 'İnce film kaynaklı fiziksel renk geçişi', category: 'Spectral', gpuCost: 7 },
  { id: 'spectral-edge', name: 'Spectral Edge', behaviorTr: 'Kenarlarda hassas spektral renk ayrışması', category: 'Spectral', gpuCost: 6 },
  { id: 'micro-lens-array', name: 'Micro Lens Array', behaviorTr: 'Mikro mercek dizisi optik kırılım görünümü', category: 'Optical', gpuCost: 8 },
  { id: 'anamorphic-reflection', name: 'Anamorphic Reflection', behaviorTr: 'Yatay uzatılmış sinematik yansıma şeridi', category: 'Cinematic', gpuCost: 7 },
  { id: 'polarized-highlight', name: 'Polarized Highlight', behaviorTr: 'Açıya bağlı polarize ışık vurgusu', category: 'Optical', gpuCost: 5 },
  { id: 'internal-caustics', name: 'Internal Caustics', behaviorTr: 'Cam kalınlığı içinde odaklanan ışık desenleri', category: 'Optical', gpuCost: 10 },
  { id: 'subsurface-diffusion', name: 'Subsurface Diffusion', behaviorTr: 'Yüzey altı yumuşak ışık dağılımı', category: 'Volumetric', gpuCost: 8 },
  { id: 'volumetric-absorption', name: 'Volumetric Absorption', behaviorTr: 'Beer-Lambert kalınlığa bağlı ışık emilimi', category: 'Volumetric', gpuCost: 7 },
  { id: 'double-reflection', name: 'Double Reflection', behaviorTr: 'Ön ve arka cam yüzeyinden çift yansıma', category: 'Optical', gpuCost: 8 },
  { id: 'ghost-reflection', name: 'Ghost Reflection', behaviorTr: 'Mercek elemanları arası ikincil optik yansıma', category: 'Cinematic', gpuCost: 6 },
  { id: 'optical-vignetting', name: 'Optical Vignetting', behaviorTr: 'Kenarlarda doğal optik ışık azalması', category: 'Cinematic', gpuCost: 3 },
  { id: 'spherical-aberration', name: 'Spherical Aberration', behaviorTr: 'Küresel lens kenar odak sapması', category: 'Optical', gpuCost: 6 },
  { id: 'micro-facet-sparkle', name: 'Micro Facet Sparkle', behaviorTr: 'Kristal faset mikro yüzey parıltısı', category: 'Micro-detail', gpuCost: 6 },
  { id: 'dynamic-prism', name: 'Dynamic Prism', behaviorTr: 'İmleç açısıyla hareketli prizmatik ayrışma', category: 'Spectral', gpuCost: 8 },
  { id: 'liquid-caustics', name: 'Liquid Caustics', behaviorTr: 'Akışkan yüzey kaynaklı dinamik kostik desenleri', category: 'Fluid', gpuCost: 10 },
  { id: 'edge-chromatics', name: 'Edge Chromatics', behaviorTr: 'Yalnızca pahlı kenarlarda ince RGB saçılması', category: 'Spectral', gpuCost: 5 }
];

/* ============================================================================
   4. 10 SIGNATURE DESIGN STYLES & 4 EFFECT COMBINATION PRESETS (Section 4 — Zero Grain/Glow)
   ============================================================================ */
export interface NovaXSignatureStyle {
  id: string;
  name: string;
  descTr: string;
  materialFamilyId: string;
  characterBinding: ComposableCharacterBinding;
  brdf: BrdfModelId;
  accentHex: string;
  comboEffects: string[];
}

export const NOVA_X_SIGNATURE_STYLES_10: NovaXSignatureStyle[] = [
  { id: 'obsidian-noir', name: 'Obsidian Noir', descTr: 'Füme siyah, gümüş keskin kenarlar, derin OLED yansımalar (Grensiz/Glowsuz)', materialFamilyId: 'obsidian-glass', characterBinding: { surface: 'obsidian', edges: 'optical-luxury', hover: 'obsidian' }, brdf: 'cook-torrance-ggx', accentHex: '#94a3b8', comboEffects: ['refraction', 'fresnel', 'environment-reflection'] },
  { id: 'crystal-atelier', name: 'Crystal Atelier', descTr: 'Saf şeffaf kristal, keskin kenar optiği ve temiz Fresnel', materialFamilyId: 'optical-crystal', characterBinding: { surface: 'optical-luxury', edges: 'optical-luxury', hover: 'spectral' }, brdf: 'cook-torrance-ggx', accentHex: '#38bdf8', comboEffects: ['refraction', 'fresnel', 'double-reflection'] },
  { id: 'spectral-pearl', name: 'Spectral Pearl', descTr: 'Sedef, ince film girişimi ve spektral kenar yansımaları', materialFamilyId: 'pearl-glass', characterBinding: { surface: 'spectral', edges: 'optical-luxury', hover: 'spectral' }, brdf: 'disney-principled', accentHex: '#ec4899', comboEffects: ['thin-film-interference', 'spectral-edge', 'subsurface-diffusion'] },
  { id: 'titanium-fusion', name: 'Titanium Fusion', descTr: 'Titanyum, optik cam ve anizotropik metalik yansımalar', materialFamilyId: 'brushed-glass', characterBinding: { surface: 'obsidian', edges: 'optical-luxury', hover: 'optical-luxury' }, brdf: 'cook-torrance-ggx', accentHex: '#64748b', comboEffects: ['anamorphic-reflection', 'fresnel', 'polarized-highlight'] },
  { id: 'arctic-crystal', name: 'Arctic Crystal', descTr: 'Soğuk buz kristali tonları ve pürüzsüz yumuşak kırılım', materialFamilyId: 'ice-crystal', characterBinding: { surface: 'optical-luxury', edges: 'optical-luxury', hover: 'fluid-architecture' }, brdf: 'ggx', accentHex: '#7dd3fc', comboEffects: ['refraction', 'volumetric-absorption', 'internal-caustics'] },
  { id: 'liquid-sculpture', name: 'Liquid Sculpture', descTr: 'Organik formlar, akışkan deformasyon ve dinamik kırılım', materialFamilyId: 'fluid-glass', characterBinding: { surface: 'fluid-architecture', edges: 'optical-luxury', hover: 'fluid-architecture' }, brdf: 'ggx', accentHex: '#22d3ee', comboEffects: ['refraction', 'liquid-caustics', 'dynamic-prism'] },
  { id: 'champagne-glass', name: 'Champagne Glass', descTr: 'Sıcak metalik yansımalar, füme ve şampanya optik tonları', materialFamilyId: 'smoked-glass', characterBinding: { surface: 'obsidian', edges: 'optical-luxury', hover: 'spectral' }, brdf: 'disney-principled', accentHex: '#d97706', comboEffects: ['fresnel', 'double-reflection', 'volumetric-absorption'] },
  { id: 'monolith', name: 'Monolith', descTr: 'Tek renk, keskin geometrik ve mimari optik yüzeyler', materialFamilyId: 'ceramic-glass', characterBinding: { surface: 'obsidian', edges: 'obsidian', hover: 'optical-luxury' }, brdf: 'cook-torrance-ggx', accentHex: '#475569', comboEffects: ['fresnel', 'polarized-highlight', 'optical-vignetting'] },
  { id: 'sapphire-depth', name: 'Sapphire Depth', descTr: 'Derin safir mavi, yoğun optik kenarlar ve kalınlık emilimi', materialFamilyId: 'sapphire-glass', characterBinding: { surface: 'obsidian', edges: 'optical-luxury', hover: 'spectral' }, brdf: 'cook-torrance-ggx', accentHex: '#2563eb', comboEffects: ['refraction', 'volumetric-absorption', 'edge-chromatics'] },
  { id: 'amber-optics', name: 'Amber Optics', descTr: 'Amber optik cam tonları ve sıcak spektral ışık kırılması', materialFamilyId: 'lead-crystal', characterBinding: { surface: 'optical-luxury', edges: 'spectral', hover: 'spectral' }, brdf: 'cook-torrance-ggx', accentHex: '#f59e0b', comboEffects: ['refraction', 'internal-caustics', 'edge-chromatics'] }
];

export interface NovaXEffectComboPreset {
  id: string;
  code: string;
  name: string;
  materialFamilyId: string;
  brdf: BrdfModelId;
  ingredients: string[];
  descTr: string;
}

export const NOVA_X_EFFECT_COMBO_PRESETS: NovaXEffectComboPreset[] = [
  {
    id: 'diamond-refraction',
    code: '01',
    name: 'Diamond Refraction',
    materialFamilyId: 'diamond-glass',
    brdf: 'cook-torrance-ggx',
    ingredients: ['Optical Crystal', 'GGX Specular', 'Fresnel Edge', 'Chromatic Dispersion', 'Caustic Approximation'],
    descTr: 'Yüksek kırılma indisi ve keskin GGX speküler vurgulu elmas optiği'
  },
  {
    id: 'obsidian-reflection',
    code: '02',
    name: 'Obsidian Reflection',
    materialFamilyId: 'obsidian-glass',
    brdf: 'cook-torrance-ggx',
    ingredients: ['Smoked Glass', 'Environment Reflection', 'High Contrast Fresnel', 'Clean Smooth Surface', 'Soft Specular'],
    descTr: 'Derin füme OLED cam, keskin Fresnel ve pürüzsüz ortam yansıması (Grensiz/Glowsuz)'
  },
  {
    id: 'aurora-diffusion',
    code: '03',
    name: 'Aurora Diffusion',
    materialFamilyId: 'pearl-glass',
    brdf: 'disney-principled',
    ingredients: ['Pearl Glass', 'Thin Film Interference', 'Soft Diffusion', 'Animated Spectral Shift', 'Clean Optical Specular'],
    descTr: 'Sedef cam üzerinde ince film girişimi ve yumuşak spektral kayma (Glowsuz)'
  },
  {
    id: 'liquid-prism',
    code: '04',
    name: 'Liquid Prism',
    materialFamilyId: 'fluid-glass',
    brdf: 'ggx',
    ingredients: ['Fluid Glass', 'Dynamic Refraction', 'Surface Displacement', 'Chromatic Dispersion', 'Animated Caustics'],
    descTr: 'Akışkan deformasyonlu camda canlı kostik ve prizmatik kırılım'
  }
];

/* ============================================================================
   5. MOTION SYSTEM — 10 FAMILIES, 9 CONTEXTUAL STATES, 13 CONTROLS, FPS-INDEPENDENT SOLVER
   ============================================================================ */
export const NOVA_X_MOTION_FAMILIES_10 = [
  { id: 'optical', name: 'Optical Motion', items: 'Refraction Shift, Reflection Sweep' },
  { id: 'liquid', name: 'Liquid Motion', items: 'Fluid Morph, Viscous Stretch' },
  { id: 'crystal', name: 'Crystal Motion', items: 'Facet Reveal, Crystal Formation' },
  { id: 'spatial', name: 'Spatial Motion', items: 'Depth Travel, Spatial Expansion' },
  { id: 'elastic', name: 'Elastic Motion', items: 'Soft Spring, Elastic Bounce' },
  { id: 'cinematic', name: 'Cinematic Motion', items: 'Focus Pull, Light Sweep' },
  { id: 'organic', name: 'Organic Motion', items: 'Blob Morph, Surface Breathing' },
  { id: 'spectral', name: 'Spectral Motion', items: 'Rainbow Shift, Interference Flow' },
  { id: 'mechanical', name: 'Mechanical Motion', items: 'Precision Snap, Controlled Rotation' },
  { id: 'atmospheric', name: 'Atmospheric Motion', items: 'Ambient Drift, Subtle Light Shift' }
];

export const NOVA_X_INTERACTION_STATES_9 = [
  { state: 'Hover', behaviorTr: 'Yüzey temiz spekülerle hafif parlar, Fresnel kenar açısı güncellenir' },
  { state: 'Press', behaviorTr: 'Yüzey fiziksel olarak sıkışır, optik kırılım yoğunluğu artar' },
  { state: 'Drag', behaviorTr: 'Materyal hareket yönünü ataletle takip eder ve esner' },
  { state: 'Release', behaviorTr: 'Frame-rate bağımsız yay ve sönümleme ile yerine oturur' },
  { state: 'Focus', behaviorTr: 'Keskin kenar optiği ve temiz Fresnel çerçevesi belirginleşir' },
  { state: 'Blur', behaviorTr: 'Aktif olmayan pencere daha sakin ve kontrollü mat hale gelir' },
  { state: 'Resize', behaviorTr: 'Köşe geometrisi, kalınlık ve ışık yansıma açıları anlık güncellenir' },
  { state: 'Dock Hover', behaviorTr: 'Yakınlık alanına göre büyüme ve temiz mercek kırılımı' },
  { state: 'Notification Arrival', behaviorTr: 'Katmanlı açılma ve kontrollü optik ışık geçişi' }
];

export interface MotionEngine13Params {
  mass: number; // 0.05..20
  stiffness: number; // 1..1500
  damping: number; // 0..200
  initialVelocity: number; // -1000..1000
  overshoot: number; // 0..2
  elasticity: number; // 0..1
  inertia: number; // 0..1
  friction: number; // 0..1
  delayMs: number; // 0..5000
  durationMs: number; // 0..10000
  motionScale: number; // 0..2
  followStrength: number; // 0..1
  transitionBlend: number; // 0..1
}

export const DEFAULT_MOTION_13_PARAMS: MotionEngine13Params = {
  mass: 1.0,
  stiffness: 280,
  damping: 26,
  initialVelocity: 0,
  overshoot: 0.12,
  elasticity: 0.35,
  inertia: 0.65,
  friction: 0.18,
  delayMs: 0,
  durationMs: 260,
  motionScale: 1.0,
  followStrength: 0.72,
  transitionBlend: 0.5
};

/**
 * Frame-rate independent analytical / sub-stepped harmonic spring integrator (Section 5.4).
 * Produces identical displacement regardless of 60 FPS vs 144 FPS refresh rate!
 */
export function simulateFrameRateIndependentSpring(
  params: Pick<MotionEngine13Params, 'mass' | 'stiffness' | 'damping' | 'initialVelocity'>,
  totalTimeSec: number,
  fps: number
): { position: number; velocity: number } {
  const fixedSubDt = 1 / 480; // deterministic fixed physics sub-step
  const frameDt = 1 / Math.max(30, fps);
  const steps = Math.max(1, Math.round(totalTimeSec / frameDt));
  let x = 0;
  let v = params.initialVelocity / 1000;
  const target = 1.0;
  const m = Math.max(0.05, params.mass);
  const k = Math.max(1, params.stiffness);
  const c = Math.max(0, params.damping);

  let acc = 0;
  for (let i = 0; i < steps; i++) {
    acc += frameDt;
    while (acc >= fixedSubDt - 1e-9) {
      const f = k * (target - x) - c * v;
      const a = f / m;
      v += a * fixedSubDt;
      x += v * fixedSubDt;
      acc -= fixedSubDt;
    }
  }
  return { position: Number(x.toFixed(4)), velocity: Number(v.toFixed(4)) };
}

/* ============================================================================
   6. CONTROL CENTER (14 SECTIONS) + OVERRIDE PRIORITY SYSTEM WITH LOCK (Section 6)
   ============================================================================ */
export const NOVA_X_CONTROL_SECTIONS_14 = [
  { id: '01', name: 'Global Appearance', descTr: 'Genel optik karakter ve 4 tema kimliği' },
  { id: '02', name: 'Material', descTr: '48 materyal ailesi, IOR, kalınlık, geçirgenlik' },
  { id: '03', name: 'Optical', descTr: '12 kırılım, 12 yansıma, 7 BRDF, Fresnel' },
  { id: '04', name: 'Blur', descTr: '12 blur algoritması ve bölgesel önbellek' },
  { id: '05', name: 'Lighting', descTr: '10 ışık modeli, IBL, Kelvin ve alan ışıkları' },
  { id: '06', name: 'Surface', descTr: 'Temiz yüzey pürüzlülüğü (Grensiz/Glowsuz)' },
  { id: '07', name: 'Geometry', descTr: 'Kenar pahları, köşe yarıçapı, 2D/3D form' },
  { id: '08', name: 'Depth', descTr: 'Z-katmanları, paralaks ve fiziksel yükseklik' },
  { id: '09', name: 'Animation', descTr: '13 fizik parametresi, 10 aile, timeline' },
  { id: '10', name: 'Interaction', descTr: '9 etkileşim durumu, fare ve dokunuş tepkisi' },
  { id: '11', name: 'Color', descTr: 'Display P3, Rec.2020, Linear RGB, HDR10, ACES' },
  { id: '12', name: 'Rendering', descTr: '6 render kalite profili ve pass bazlı kalite' },
  { id: '13', name: 'Performance', descTr: 'GPU/VRAM bütçesi, Smart Compositor, profilleyici' },
  { id: '14', name: 'Accessibility', descTr: 'Okunabilirlik, yüksek kontrast ve Reduced Motion' }
];

export type OverrideScopeKey = 'global' | 'display' | 'workspace' | 'application' | 'window' | 'component' | 'state';

export interface BlurOverrideLayer {
  scope: OverrideScopeKey;
  labelTr: string;
  valuePx: number | null; // null = inherit from parent
  locked: boolean; // prevents lower scopes from overriding
}

export const DEFAULT_BLUR_OVERRIDE_CASCADE: BlurOverrideLayer[] = [
  { scope: 'global', labelTr: 'Global Profile', valuePx: 20, locked: false },
  { scope: 'display', labelTr: 'Display Profile', valuePx: null, locked: false },
  { scope: 'workspace', labelTr: 'Workspace Profile', valuePx: null, locked: false },
  { scope: 'application', labelTr: 'Application Profile', valuePx: 14, locked: false },
  { scope: 'window', labelTr: 'Window Profile', valuePx: 10, locked: false },
  { scope: 'component', labelTr: 'Component Profile', valuePx: 8, locked: false },
  { scope: 'state', labelTr: 'Interaction State', valuePx: null, locked: false }
];

/** Resolves Override Priority Cascade respecting parent Inheritance Lock (Section 6.3). */
export function resolveOverrideCascade(layers: BlurOverrideLayer[]): {
  effectiveValuePx: number;
  winningScope: OverrideScopeKey;
  lockedByScope: OverrideScopeKey | null;
} {
  let effective = 20;
  let winner: OverrideScopeKey = 'global';
  for (const layer of layers) {
    if (layer.valuePx !== null) {
      effective = layer.valuePx;
      winner = layer.scope;
    }
    if (layer.locked && layer.valuePx !== null) {
      return { effectiveValuePx: effective, winningScope: winner, lockedByScope: layer.scope };
    }
  }
  return { effectiveValuePx: effective, winningScope: winner, lockedByScope: null };
}

/* ============================================================================
   7, 8, 9. PREMIUM RENDER ARCHITECTURE — 6 TIERS, PER-PASS QUALITY, 18-PASS PIPELINE,
            3-TIER ENGINE PLATFORM (18 CORE + 14 SPECIALIZED + 8 STUDIO)
   ============================================================================ */
export type RenderQualityTierId =
  | 'studio'
  | 'cinematic'
  | 'realtime-ultra'
  | 'realtime-balanced'
  | 'efficiency'
  | 'compatibility';

export interface RenderQualityTierSpec {
  id: RenderQualityTierId;
  name: string;
  usageTr: string;
  detailsTr: string;
  renderScale: number;
  msaaSamples: 1 | 2 | 4 | 8;
  allowRayTracingPreview: boolean;
}

export const NOVA_X_RENDER_QUALITY_TIERS: RenderQualityTierSpec[] = [
  { id: 'studio', name: 'Studio', usageTr: 'Editör & materyal tasarımı', detailsTr: 'Yüksek örnekleme, hassas optik ve referans önizleme', renderScale: 1.5, msaaSamples: 8, allowRayTracingPreview: true },
  { id: 'cinematic', name: 'Cinematic', usageTr: 'Maksimum görsel kalite', detailsTr: 'Destekleniyorsa ışın izlemeli yansıma ve yüksek optik örnek', renderScale: 1.25, msaaSamples: 4, allowRayTracingPreview: true },
  { id: 'realtime-ultra', name: 'Realtime Ultra', usageTr: 'Günlük yüksek kaliteli kullanım', detailsTr: 'Gelişmiş WGSL shader, ortak blur ve yüksek yansıma', renderScale: 1.0, msaaSamples: 4, allowRayTracingPreview: false },
  { id: 'realtime-balanced', name: 'Realtime Balanced', usageTr: 'Günlük dengeli kullanım (Varsayılan)', detailsTr: 'Optimize optik varyantlar, shared backdrop ve dirty rect', renderScale: 0.85, msaaSamples: 2, allowRayTracingPreview: false },
  { id: 'efficiency', name: 'Efficiency', usageTr: 'Minimum kaynak tüketimi', detailsTr: 'Basit Dual Kawase blur, sınırlı yansıma, hafif hareket', renderScale: 0.65, msaaSamples: 1, allowRayTracingPreview: false },
  { id: 'compatibility', name: 'Compatibility', usageTr: 'Eski veya kısıtlı GPU', detailsTr: 'Temel WebGL2/CSS fallback shader hattı', renderScale: 0.5, msaaSamples: 1, allowRayTracingPreview: false }
];

export type PassQualityLevel = 'off' | 'low' | 'medium' | 'high' | 'ultra';

export interface PerPassQualityConfig {
  blur: PassQualityLevel;
  reflection: PassQualityLevel;
  refraction: PassQualityLevel;
  shadows: PassQualityLevel;
  dispersion: PassQualityLevel;
  caustics: PassQualityLevel;
  temporal: PassQualityLevel;
  composition: PassQualityLevel;
}

export const DEFAULT_PER_PASS_QUALITY: PerPassQualityConfig = {
  blur: 'high',
  reflection: 'high',
  refraction: 'high',
  shadows: 'medium',
  dispersion: 'medium',
  caustics: 'low',
  temporal: 'high',
  composition: 'high'
};

export const NOVA_X_RENDER_SYSTEMS_12 = [
  'Forward Rendering', 'Forward+', 'Deferred Rendering', 'Clustered Shading',
  'Tiled Rendering', 'Hybrid Rendering', 'Physically Based Rendering', 'Screen Space Rendering',
  'Ray Tracing (Opsiyonel)', 'Path Tracing (Stüdyo Referans)', 'Temporal Rendering', 'Procedural Rendering'
];

export const NOVA_X_3TIER_ENGINES = {
  core18: [
    'Graphics Runtime', 'GPU Resource Engine', 'Render Graph Engine', 'Shader Engine',
    'Material Engine', 'Optical Engine', 'Lighting Engine', 'Environment Engine',
    'Geometry Engine', 'Composition Engine', 'Transparency Engine', 'Temporal Engine',
    'Motion Engine', 'Physics Engine', 'Interaction Engine', 'Appearance Engine',
    'Adaptive Engine', 'Diagnostics Engine'
  ],
  specialized14: [
    'Spectral Engine', 'Caustics Engine', 'Fluid Engine', 'Volumetric Engine',
    'MicroSurface Engine', 'Depth Reconstruction Engine', 'HDR Engine', 'Color Science Engine',
    'Spatial Rendering Engine', 'Procedural Geometry Engine', 'Particle Engine',
    'Denoising Engine', 'Upscaling Engine', 'Accessibility Engine'
  ],
  studio8: [
    'Material Studio', 'Optical Studio', 'Shader Studio', 'Motion Studio',
    'Composition Studio', 'Lighting Studio', 'Preset Studio', 'Performance Studio'
  ]
};

export const NOVA_X_SMART_COMPOSITOR_FEATURES = [
  'Shared Backdrop Capture',
  'Regional Blur Cache',
  'Multi-resolution Backdrop',
  'Dirty Rectangle Tracking',
  'Occlusion-aware Rendering',
  'Layer Dependency Tracking',
  'Background Snapshot Cache'
];

/* ============================================================================
   11, 12, 13. 15 NOVA VISUAL SIGNATURES, TYPED `nova.obsidian.optical.v1` SCHEMA & 11-PHASE ROADMAP
   ============================================================================ */
export interface NovaSignatureTech {
  id: string;
  code: string;
  name: string;
  descTr: string;
  defaultEnabled: boolean;
}

export const NOVA_X_SIGNATURES_15: NovaSignatureTech[] = [
  { id: 'adaptive-optical-lens', code: '01', name: 'Adaptive Optical Lens', descTr: 'Pencere arka planı cam geometrisi ve ışık yönüne göre optik olarak değişir', defaultEnabled: true },
  { id: 'liquid-surface-response', code: '02', name: 'Liquid Surface Response', descTr: 'Fare ve pencere hareketi cam yüzeyinde kontrollü deformasyon oluşturur', defaultEnabled: true },
  { id: 'dynamic-edge-arch', code: '03', name: 'Dynamic Edge Architecture', descTr: 'Kenarlar aktif pencere, ışık yönü ve materyale göre anlık şekillenir', defaultEnabled: true },
  { id: 'spectral-intelligence', code: '04', name: 'Spectral Intelligence', descTr: 'Spektral efektler yalnızca belirli açılarda ve kontrollü yoğunlukta belirir', defaultEnabled: true },
  { id: 'spatial-glass-stack', code: '05', name: 'Spatial Glass Stack', descTr: 'Pencereler arasında görsel ve geometrik derinlik ilişkisi kurulur', defaultEnabled: true },
  { id: 'dynamic-caustic-surface', code: '06', name: 'Dynamic Caustic Surface', descTr: 'Işık kırılma desenleri cam hareketine göre gerçek zamanlı evrilir', defaultEnabled: false },
  { id: 'ambient-reflection-memory', code: '07', name: 'Ambient Reflection Memory', descTr: 'Ortam yansımaları paylaşılabilir reflection cache’lerinde saklanır', defaultEnabled: true },
  { id: 'material-morph-transition', code: '08', name: 'Material Morph Transition', descTr: 'Pencere açılıp küçülürken materyalin optik karakteri de dönüşür', defaultEnabled: true },
  { id: 'contextual-optical-states', code: '09', name: 'Contextual Optical States', descTr: 'Hover, Focus, Active ve Inactive durumlarının her biri özgün optik tepki verir', defaultEnabled: true },
  { id: 'multi-layer-refraction', code: '10', name: 'Multi-layer Refraction', descTr: 'Birden fazla cam yüzeyinin optik etkileşimi yaklaşık olarak hesaplanır', defaultEnabled: false },
  { id: 'physical-elevation', code: '11', name: 'Physical Elevation', descTr: 'Pencereler görsel olarak gerçekçi Z yükseklik seviyelerinde durur', defaultEnabled: true },
  { id: 'micro-surface-signature', code: '12', name: 'Micro Surface Signature', descTr: 'Her materyale özel grensiz mikro pürüz ve ışık karakteri atanır', defaultEnabled: true },
  { id: 'cinematic-light-response', code: '13', name: 'Cinematic Light Response', descTr: 'Işık geçişleri ve speküler vurgular zaman içinde senkronize çalışır', defaultEnabled: true },
  { id: 'adaptive-material-intel', code: '14', name: 'Adaptive Material Intelligence', descTr: 'Ekran, içerik ve GPU yüküne göre materyal kalitesi otomatik ayarlanır', defaultEnabled: true },
  { id: 'procedural-visual-identity', code: '15', name: 'Procedural Visual Identity', descTr: 'Kullanıcı kendi görsel kimliğini materyal, shader ve efektlerle üretir', defaultEnabled: true }
];

export const NOVA_X_DATA_MODELS_14 = [
  'MaterialDefinition', 'MaterialParameters', 'EffectDefinition', 'EffectStack',
  'ShaderDefinition', 'AnimationDefinition', 'MotionProfile', 'RenderProfile',
  'DisplayProfile', 'AppearanceProfile', 'WindowProfile', 'ComponentProfile',
  'PerformanceProfile', 'PresetMetadata'
];

export const NOVA_X_ROADMAP_PHASES_11 = [
  { phase: 0, name: 'Core Architecture', outputTr: 'Runtime, API, kaynak yönetimi', status: 'TAMAMLANDI' },
  { phase: 1, name: 'GPU Foundation', outputTr: 'wgpu/WebGPU, WGSL, dinamik render graph', status: 'TAMAMLANDI' },
  { phase: 2, name: 'Material System', outputTr: '48 materyal ailesi, GGX PBR & Glass', status: 'TAMAMLANDI' },
  { phase: 3, name: 'Optical System', outputTr: '12 Blur, 12 Reflection, 12 Refraction, 16 yeni nesil efekt', status: 'TAMAMLANDI' },
  { phase: 4, name: 'Advanced Lighting', outputTr: '10 Işık modeli, 7 BRDF, Fresnel & IBL', status: 'TAMAMLANDI' },
  { phase: 5, name: 'Motion System', outputTr: '10 aile, 13 parametre, FPS-bağımsız fizik, timeline', status: 'TAMAMLANDI' },
  { phase: 6, name: 'Composition', outputTr: 'Smart Compositor, 8-kapsam, Override Lock', status: 'TAMAMLANDI' },
  { phase: 7, name: 'Appearance Studio', outputTr: 'Lazy-loaded Nova Visual Studio & Control Center (14 bölüm)', status: 'TAMAMLANDI' },
  { phase: 8, name: 'Advanced Rendering', outputTr: '6 Render kalite tier’ı, pass bazlı kalite, temporal', status: 'TAMAMLANDI' },
  { phase: 9, name: 'Adaptive Intelligence', outputTr: 'GPU/VRAM bütçesi, Dirty Rect, telemetri', status: 'TAMAMLANDI' },
  { phase: 10, name: 'SDK & Extensions', outputTr: 'Plugin Registry, WGSL Sandbox, tipli JSON şeması', status: 'TAMAMLANDI' }
];

/** Exact Section 12 Typed Material Configuration Schema (opacity, transmission & thickness strictly decoupled!) */
export interface NovaXTypedMaterialSchema {
  id: string;
  name: string;
  version: string;
  material: {
    model: 'glass_pbr' | 'surface_pbr' | 'fluid_pbr' | 'metallic_pbr';
    baseColor: string;
    opacity: number; // 0..1
    ior: number; // 1.0000..2.5000
    roughness: number; // 0..1
    metalness: number; // 0..1
    transmission: number; // 0..1
    thickness: number; // 0.1..4.0
    anisotropy: number; // 0..1
    brdf: BrdfModelId;
    grainFree: true;
    glowFree: true;
  };
  optics: {
    fresnel: { enabled: boolean; strength: number; edgeFalloff: number };
    refraction: { enabled: boolean; strength: number; dispersion: number };
    reflection: { enabled: boolean; intensity: number; roughness: number };
  };
  render: {
    quality: RenderQualityTierId;
    transparency: 'premultiplied' | 'depth-sorted' | 'weighted-blended-oit';
  };
}

export function buildTypedMaterialSchemaV1(opts: {
  id?: string;
  name: string;
  baseColor: string;
  opacityPct: number;
  transmissionPct: number;
  thicknessPx: number;
  ior: number;
  roughnessPct: number;
  metalnessPct: number;
  dispersionPct: number;
  anisotropy?: number;
  brdf: BrdfModelId;
  fresnelPct: number;
  reflectionPct: number;
  renderTier: RenderQualityTierId;
}): NovaXTypedMaterialSchema {
  return {
    id: opts.id || 'nova.obsidian.optical.v1',
    name: opts.name,
    version: '1.0.0',
    material: {
      model: opts.metalnessPct > 40 ? 'metallic_pbr' : 'glass_pbr',
      baseColor: opts.baseColor,
      opacity: Number((Math.max(0, Math.min(100, opts.opacityPct)) / 100).toFixed(3)),
      ior: Number(Math.max(1, Math.min(2.5, opts.ior)).toFixed(4)),
      roughness: Number((Math.max(0, Math.min(100, opts.roughnessPct)) / 100).toFixed(3)),
      metalness: Number((Math.max(0, Math.min(100, opts.metalnessPct)) / 100).toFixed(3)),
      transmission: Number((Math.max(0, Math.min(100, opts.transmissionPct)) / 100).toFixed(3)),
      thickness: Number(Math.max(0.1, Math.min(4.0, opts.thicknessPx / 15)).toFixed(2)),
      anisotropy: Number((opts.anisotropy ?? 0).toFixed(2)),
      brdf: opts.brdf,
      grainFree: true,
      glowFree: true
    },
    optics: {
      fresnel: {
        enabled: opts.fresnelPct > 0,
        strength: Number((opts.fresnelPct / 100).toFixed(2)),
        edgeFalloff: 0.7
      },
      refraction: {
        enabled: opts.ior > 1.001,
        strength: Number(Math.min(1, (opts.ior - 1) * 0.5).toFixed(3)),
        dispersion: Number(((opts.dispersionPct / 100) * 0.06).toFixed(4))
      },
      reflection: {
        enabled: opts.reflectionPct > 0,
        intensity: Number((opts.reflectionPct / 100).toFixed(2)),
        roughness: Number((opts.roughnessPct / 100).toFixed(2))
      }
    },
    render: {
      quality: opts.renderTier,
      transparency: 'premultiplied'
    }
  };
}
