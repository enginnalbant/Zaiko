/**
 * ZAIKO × GLASSCN — 109-Primitive Liquid Glass Theme Engine
 * Directly integrates `third_party/glasscn/src/lib/glass-theme.ts` with Zaiko's
 * multi-platform DCI-P3, OLED True-Black, and WCAG OKLCH legibility verification.
 */
import {
  DENSITIES,
  EASINGS,
  FONTS,
  MATERIALS,
  MOTIONS,
  PALETTES,
  SHAPES,
  TEXTURES,
  TOKENS,
  TYPE_PRESETS,
  createGlassTheme,
  decodeTheme,
  encodeTheme,
  legibilityReport,
  paletteFromHue,
  spring,
  themeToCss,
  themeVars,
  type GlassTheme,
  type LegibilityReport,
  type Scheme,
  type Tokens
} from '../../../../third_party/glasscn/src/lib/glass-theme';

export {
  DENSITIES,
  EASINGS,
  FONTS,
  MATERIALS,
  MOTIONS,
  PALETTES,
  SHAPES,
  TEXTURES,
  TOKENS,
  TYPE_PRESETS,
  createGlassTheme,
  decodeTheme,
  encodeTheme,
  legibilityReport,
  paletteFromHue,
  spring,
  themeToCss,
  themeVars,
  type GlassTheme,
  type LegibilityReport,
  type Scheme,
  type Tokens
};

export type GlassPaletteKey =
  | 'zaiko-crimson'
  | 'ocean'
  | 'lagoon'
  | 'sage'
  | 'mint'
  | 'amber'
  | 'dusk'
  | 'rose'
  | 'cherry'
  | 'sand'
  | 'graphite'
  | 'system'
  | 'lavender'
  | 'midnight';

export type GlassMaterialKey = 'frosted' | 'vivid' | 'crystal' | 'smoked' | 'matte' | 'vapor' | 'neon';
export type GlassShapeKey = 'round' | 'soft' | 'sharp' | 'square';
export type GlassMotionKey = 'spring' | 'smooth' | 'snappy' | 'still';
export type GlassDensityKey = 'compact' | 'default' | 'comfortable';
export type GlassTextureKey = 'none' | 'fine' | 'coarse' | 'heavy';
export type OpticalRefractionMode = 'snell' | 'squircle';

export interface PaletteCatalogEntry {
  id: GlassPaletteKey;
  titleTr: string;
  descriptionTr: string;
  swatchPrimary: string;
  swatchAurora: [string, string, string];
}

/** Signature Zaiko Vermilion / Obsidian Liquid Glass theme built on Glasscn's OKLCH generator */
const zaikoCrimsonBase = paletteFromHue({ hue: 18, harmony: 'split', chroma: 0.19, tintedGround: false });
export const ZAIKO_CRIMSON_THEME: GlassTheme = {
  light: {
    ...zaikoCrimsonBase.light,
    primary: 'oklch(0.505 0.192 17.5)',
    ring: 'oklch(0.505 0.192 17.5)',
    'primary-foreground': 'oklch(0.99 0 0)',
    'chart-1': 'oklch(0.505 0.192 17.5)',
    'chart-2': 'oklch(0.62 0.15 162)',
    'chart-3': 'oklch(0.66 0.16 68)',
    'aurora-base': 'oklch(0.958 0.008 240)',
    'aurora-1': 'oklch(0.875 0.068 20)',
    'aurora-2': 'oklch(0.885 0.065 215)',
    'aurora-3': 'oklch(0.91 0.055 170)'
  },
  dark: {
    ...zaikoCrimsonBase.dark,
    primary: 'oklch(0.64 0.205 18)',
    ring: 'oklch(0.64 0.205 18)',
    'primary-foreground': 'oklch(0.99 0 0)',
    'chart-1': 'oklch(0.64 0.205 18)',
    'chart-2': 'oklch(0.73 0.165 162)',
    'chart-3': 'oklch(0.78 0.155 72)',
    'aurora-base': 'oklch(0.115 0.012 248)',
    'aurora-1': 'oklch(0.36 0.115 19)',
    'aurora-2': 'oklch(0.34 0.095 222)',
    'aurora-3': 'oklch(0.32 0.075 178)'
  }
};

export const ZAIKO_GLASS_PALETTES: PaletteCatalogEntry[] = [
  {
    id: 'zaiko-crimson',
    titleTr: 'Zaiko Kristal Kırmızı',
    descriptionTr: 'Japon lake kırmızısı, buz mavisi ve cam yeşili aurora.',
    swatchPrimary: 'oklch(0.58 0.20 18)',
    swatchAurora: ['oklch(0.58 0.16 19)', 'oklch(0.56 0.12 222)', 'oklch(0.58 0.10 175)']
  },
  {
    id: 'ocean',
    titleTr: 'Okyanus Camı',
    descriptionTr: 'Derin safir mavi, turkuaz ve soğuk deniz parıltısı.',
    swatchPrimary: 'oklch(0.62 0.19 256)',
    swatchAurora: ['oklch(0.55 0.14 258)', 'oklch(0.66 0.11 195)', 'oklch(0.52 0.13 282)']
  },
  {
    id: 'lagoon',
    titleTr: 'Lagün Akua',
    descriptionTr: 'Berrak akua, petrol yeşili ve okyanus derinliği.',
    swatchPrimary: 'oklch(0.60 0.15 202)',
    swatchAurora: ['oklch(0.58 0.13 200)', 'oklch(0.65 0.11 178)', 'oklch(0.48 0.12 232)']
  },
  {
    id: 'sage',
    titleTr: 'Adaçayı Deniz Camı',
    descriptionTr: 'Doğal zümrüt yeşili, misket limonu ve cam tonları.',
    swatchPrimary: 'oklch(0.64 0.14 158)',
    swatchAurora: ['oklch(0.58 0.11 160)', 'oklch(0.66 0.11 130)', 'oklch(0.56 0.09 212)']
  },
  {
    id: 'amber',
    titleTr: 'Kehribar Altın',
    descriptionTr: 'Sıcak bal, kehribar ve gün batımı kırılımı.',
    swatchPrimary: 'oklch(0.72 0.15 68)',
    swatchAurora: ['oklch(0.62 0.12 72)', 'oklch(0.56 0.12 38)', 'oklch(0.65 0.10 100)']
  },
  {
    id: 'dusk',
    titleTr: 'Alacakaranlık',
    descriptionTr: 'Mercan, şeftali ve akşam ufku yansımaları.',
    swatchPrimary: 'oklch(0.69 0.18 36)',
    swatchAurora: ['oklch(0.60 0.14 34)', 'oklch(0.52 0.15 292)', 'oklch(0.64 0.11 66)']
  },
  {
    id: 'graphite',
    titleTr: 'Titanyum Grafit',
    descriptionTr: 'Monokrom buzlu cam ve yüksek kontrastlı mürekkep.',
    swatchPrimary: 'oklch(0.56 0.01 285)',
    swatchAurora: ['oklch(0.45 0.02 265)', 'oklch(0.52 0.02 295)', 'oklch(0.48 0.02 235)']
  },
  {
    id: 'system',
    titleTr: 'Apple Sistem',
    descriptionTr: 'iOS 26 / macOS Liquid Glass doğal nötr sistem paleti.',
    swatchPrimary: 'oklch(0.56 0.19 256)',
    swatchAurora: ['oklch(0.62 0.02 260)', 'oklch(0.56 0.02 260)', 'oklch(0.50 0.02 260)']
  },
  {
    id: 'mint',
    titleTr: 'Nane Kristali',
    descriptionTr: 'Ferah nane yeşili ve berrak gökyüzü tonları.',
    swatchPrimary: 'oklch(0.66 0.14 166)',
    swatchAurora: ['oklch(0.62 0.12 165)', 'oklch(0.60 0.11 218)', 'oklch(0.54 0.10 186)']
  },
  {
    id: 'cherry',
    titleTr: 'Kiraz & Buz',
    descriptionTr: 'Canlı kiraz kırmızısı ve soğuk tamamlayıcı cam.',
    swatchPrimary: 'oklch(0.60 0.21 22)',
    swatchAurora: ['oklch(0.56 0.16 22)', 'oklch(0.54 0.11 202)', 'oklch(0.48 0.10 230)']
  },
  {
    id: 'rose',
    titleTr: 'Gül Kuvarsı',
    descriptionTr: 'Yumuşak pembe kuvars ve lila ışık kırılımı.',
    swatchPrimary: 'oklch(0.66 0.19 10)',
    swatchAurora: ['oklch(0.58 0.14 6)', 'oklch(0.55 0.14 308)', 'oklch(0.60 0.10 22)']
  },
  {
    id: 'sand',
    titleTr: 'Sıcak Kumtaşı',
    descriptionTr: 'Doğal şampanya ve nötr mimari cam yüzeyi.',
    swatchPrimary: 'oklch(0.64 0.08 70)',
    swatchAurora: ['oklch(0.62 0.06 70)', 'oklch(0.58 0.05 55)', 'oklch(0.66 0.05 85)']
  },
  {
    id: 'lavender',
    titleTr: 'Lavanta Prizma',
    descriptionTr: 'Prizmatik lavanta ve yumuşak mavi geçişler.',
    swatchPrimary: 'oklch(0.64 0.16 298)',
    swatchAurora: ['oklch(0.56 0.14 298)', 'oklch(0.58 0.12 268)', 'oklch(0.60 0.13 324)']
  },
  {
    id: 'midnight',
    titleTr: 'Gece Yarısı',
    descriptionTr: 'Derin indigo, camgöbeği ve gece camı parlaklığı.',
    swatchPrimary: 'oklch(0.62 0.19 274)',
    swatchAurora: ['oklch(0.42 0.16 275)', 'oklch(0.46 0.14 210)', 'oklch(0.40 0.15 320)']
  }
];

export const ZAIKO_GLASS_MATERIALS: Array<{ id: GlassMaterialKey; titleTr: string; descriptionTr: string }> = [
  { id: 'frosted', titleTr: 'Buzlu (Frosted)', descriptionTr: 'Dengeli yumuşak buzlanma ve ince ışık kenarı' },
  { id: 'crystal', titleTr: 'Kristal (Crystal)', descriptionTr: 'Düşük bulanıklık, keskin çift kenarlı optik parıltı' },
  { id: 'vivid', titleTr: 'Canlı (Vivid)', descriptionTr: 'Yüksek doygunluk (%240), berrak cam ve parlak sheen' },
  { id: 'smoked', titleTr: 'Füme (Smoked)', descriptionTr: 'Koyu füme cam panel, her iki temada yüksek okunabilirlik' },
  { id: 'vapor', titleTr: 'Buhar (Vapor)', descriptionTr: 'Yoğun sisli bulanıklık (56px) ve ultra yumuşak derinlik' },
  { id: 'neon', titleTr: 'İçten Işıltılı (Neon)', descriptionTr: 'Vurgu rengiyle içeriden aydınlatılmış cam derinliği' },
  { id: 'matte', titleTr: 'Mat (Hızlı Mod)', descriptionTr: 'Düşük güç tüketimli cihazlar için sıfır blur mat cam' }
];

export const ZAIKO_GLASS_SHAPES: Array<{ id: GlassShapeKey; titleTr: string }> = [
  { id: 'round', titleTr: 'Yuvarlak Kapsül' },
  { id: 'soft', titleTr: 'Yumuşak Köşe' },
  { id: 'sharp', titleTr: 'Keskin Teknik' },
  { id: 'square', titleTr: 'Dikdörtgen' }
];

export const ZAIKO_GLASS_MOTIONS: Array<{ id: GlassMotionKey; titleTr: string }> = [
  { id: 'spring', titleTr: 'Yay Fiziği (Spring)' },
  { id: 'snappy', titleTr: 'Çevik (Snappy)' },
  { id: 'smooth', titleTr: 'Akıcı (Smooth)' },
  { id: 'still', titleTr: 'Sabit (0ms)' }
];

export interface LiquidGlassThemeConfig {
  palette: GlassPaletteKey;
  material: GlassMaterialKey;
  shape: GlassShapeKey;
  motion: GlassMotionKey;
  density: GlassDensityKey;
  texture: GlassTextureKey;
  scheme: Scheme;
  oledTrueBlack: boolean;
  clarity: number; // 0..1 (iOS 26/27 clarity slider)
  blurPx: number; // 0..64
  refractionPx: number; // 0..24
  specularPct: number; // 0..100
  auroraOpacityPct: number; // 0..100
  auroraSpeed: number; // 0..2.5
  opticalMode: OpticalRefractionMode;
  reduceTransparency: boolean;
  highContrast: boolean;
  customHue?: number | null;
}

export const DEFAULT_LIQUID_GLASS_CONFIG: LiquidGlassThemeConfig = {
  palette: 'zaiko-crimson',
  material: 'frosted',
  shape: 'round',
  motion: 'spring',
  density: 'default',
  texture: 'fine',
  scheme: 'dark',
  oledTrueBlack: false,
  clarity: 0.48,
  blurPx: 26,
  refractionPx: 14,
  specularPct: 58,
  auroraOpacityPct: 86,
  auroraSpeed: 1.0,
  opticalMode: 'snell',
  reduceTransparency: false,
  highContrast: false,
  customHue: null
};

export interface ResolvedLiquidGlassTheme {
  theme: GlassTheme;
  cssVariables: Record<string, string>;
  legibility: LegibilityReport;
  liquidGLTint: string;
}

export function resolveLiquidGlassTheme(cfg: LiquidGlassThemeConfig): ResolvedLiquidGlassTheme {
  const basePalette =
    typeof cfg.customHue === 'number'
      ? { hue: cfg.customHue, harmony: 'split' as const, chroma: 0.18 }
      : cfg.palette === 'zaiko-crimson'
        ? 'cherry'
        : cfg.palette;

  const built = createGlassTheme({
    palette: basePalette,
    material: cfg.material,
    shape: cfg.shape,
    motion: cfg.motion,
    density: cfg.density,
    tokens: {
      'glass-clarity': String(cfg.clarity.toFixed(2)),
      'glass-blur': `${Math.round(cfg.blurPx)}px`,
      'glass-liquid-blur': `${Math.max(4, Math.round(cfg.blurPx * 0.72))}px`,
      'glass-refraction': `${Math.round(cfg.refractionPx)}px`,
      'glass-specular': `${Math.round(cfg.specularPct)}%`,
      'glass-texture': TEXTURES[cfg.texture] || 'none',
      'aurora-opacity': `${Math.round(cfg.auroraOpacityPct)}%`,
      'aurora-speed': String(Math.max(0.0001, cfg.auroraSpeed))
    }
  });

  if (cfg.palette === 'zaiko-crimson' && typeof cfg.customHue !== 'number') {
    Object.assign(built.light, ZAIKO_CRIMSON_THEME.light);
    Object.assign(built.dark, ZAIKO_CRIMSON_THEME.dark);
  }

  // Re-apply user tuning overrides on top of signature palette
  const overrides: Tokens = {
    'glass-clarity': String(cfg.clarity.toFixed(2)),
    'glass-blur': `${Math.round(cfg.blurPx)}px`,
    'glass-liquid-blur': `${Math.max(4, Math.round(cfg.blurPx * 0.72))}px`,
    'glass-refraction': `${Math.round(cfg.refractionPx)}px`,
    'glass-specular': `${Math.round(cfg.specularPct)}%`,
    'glass-texture': TEXTURES[cfg.texture] || 'none',
    'aurora-opacity': `${Math.round(cfg.auroraOpacityPct)}%`,
    'aurora-speed': String(Math.max(0.0001, cfg.auroraSpeed))
  };
  Object.assign(built.light, overrides);
  Object.assign(built.dark, overrides);

  if (cfg.oledTrueBlack && cfg.scheme === 'dark') {
    built.dark['aurora-base'] = 'oklch(0 0 none)';
    built.dark['glass-tint'] = 'oklch(0.14 0.004 260)';
    built.dark['aurora-opacity'] = `${Math.min(52, Math.round(cfg.auroraOpacityPct))}%`;
  }

  const vars = themeVars(built, cfg.scheme);
  const legibility = legibilityReport(built, cfg.scheme, { clarity: cfg.clarity });

  const isDark = cfg.scheme === 'dark';
  // Bridge Glasscn 109 primitives seamlessly into Zaiko semantic CSS variables
  const bridgeVars: Record<string, string> = {
    ...vars,
    '--zk-brand': vars['--primary'] || (isDark ? '#E14658' : '#8E1823'),
    '--zk-brand-action': `color-mix(in oklch, ${vars['--primary']} 84%, ${isDark ? '#ffffff' : '#000000'})`,
    '--zk-brand-container': `color-mix(in oklch, ${vars['--primary']} ${isDark ? '24%' : '15%'}, transparent)`,
    '--zk-on-brand': vars['--primary-foreground'] || '#ffffff',
    '--zk-bg': vars['--aurora-base'] || (isDark ? '#080b12' : '#eef2f7'),
    '--zk-bg-elevated': `color-mix(in oklch, ${vars['--glass-tint']} ${isDark ? '44%' : '62%'}, transparent)`,
    '--zk-surface': `color-mix(in oklch, ${vars['--glass-tint']} ${isDark ? '48%' : '66%'}, transparent)`,
    '--zk-surface-2': `color-mix(in oklch, ${vars['--glass-tint']} ${isDark ? '34%' : '48%'}, transparent)`,
    '--zk-surface-hover': `color-mix(in oklch, ${vars['--glass-fill-tint']} ${isDark ? '32%' : '18%'}, transparent)`,
    '--zk-text': vars['--glass-label'] || (isDark ? '#f8fafc' : '#0b0f17'),
    '--zk-text-secondary': vars['--glass-label-secondary'] || (isDark ? '#cbd5e1' : '#334155'),
    '--zk-text-muted': vars['--glass-label-tertiary'] || (isDark ? '#94a3b8' : '#64748b'),
    '--zk-border': `color-mix(in oklch, ${vars['--glass-border-color']} ${isDark ? '22%' : '48%'}, transparent)`,
    '--zk-border-strong': `color-mix(in oklch, ${vars['--glass-border-color']} ${isDark ? '38%' : '68%'}, transparent)`,
    '--zk-success': vars['--success'] || (isDark ? '#34d399' : '#047857'),
    '--zk-success-bg': `color-mix(in oklch, ${vars['--success']} ${isDark ? '22%' : '15%'}, transparent)`,
    '--zk-success-fg': `color-mix(in oklch, ${vars['--success']} 76%, ${vars['--glass-label']})`,
    '--zk-warning': vars['--warning'] || '#f59e0b',
    '--zk-warning-bg': `color-mix(in oklch, ${vars['--warning']} ${isDark ? '22%' : '18%'}, transparent)`,
    '--zk-warning-fg': `color-mix(in oklch, ${vars['--warning']} 64%, ${vars['--glass-label']})`,
    '--zk-critical': isDark ? 'oklch(0.71 0.21 20)' : 'oklch(0.54 0.22 22)',
    '--zk-critical-bg': `color-mix(in oklch, ${isDark ? 'oklch(0.71 0.21 20)' : 'oklch(0.54 0.22 22)'} ${isDark ? '22%' : '15%'}, transparent)`,
    '--zk-critical-fg': `color-mix(in oklch, ${isDark ? 'oklch(0.75 0.20 20)' : 'oklch(0.46 0.22 22)'} 82%, ${vars['--glass-label']})`,
    '--zk-danger': isDark ? 'oklch(0.71 0.21 20)' : 'oklch(0.54 0.22 22)',
    '--zk-info': vars['--info'] || (isDark ? '#38bdf8' : '#0369a1'),
    '--zk-info-bg': `color-mix(in oklch, ${vars['--info']} ${isDark ? '22%' : '15%'}, transparent)`,
    '--zk-info-fg': `color-mix(in oklch, ${vars['--info']} 74%, ${vars['--glass-label']})`,
    '--zk-accent': vars['--primary'] || '#E14658',
    '--zk-scrim': isDark ? 'rgba(4, 7, 14, 0.56)' : 'rgba(15, 23, 42, 0.28)',
    '--zk-radius-sm': vars['--glass-radius-control'] || '12px',
    '--zk-radius-md': vars['--glass-radius-surface'] || '20px',
    '--zk-radius-lg': `calc(${vars['--glass-radius-surface'] || '20px'} * 1.25)`,
    '--zk-radius-pill': '9999px',
    '--zk-ease-spring': vars['--glass-ease'] || EASINGS.spring
  };

  const liquidGLTint = isDark
    ? cfg.oledTrueBlack
      ? 'rgba(8, 10, 18, 0.34)'
      : 'rgba(18, 22, 34, 0.24)'
    : 'rgba(255, 255, 255, 0.28)';

  return {
    theme: built,
    cssVariables: bridgeVars,
    legibility,
    liquidGLTint
  };
}
