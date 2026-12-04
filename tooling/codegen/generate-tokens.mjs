import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..', '..');
const tokensPath = path.join(repoRoot, 'shared', 'design-tokens', 'tokens.json');
const outDir = path.join(repoRoot, 'shared', 'design-tokens', 'generated');

fs.mkdirSync(outDir, { recursive: true });
const tokens = JSON.parse(fs.readFileSync(tokensPath, 'utf8'));

const b = tokens.color.brand;
const n = tokens.color.neutral;
const sl = tokens.color.semantic.light;
const sd = tokens.color.semantic.dark;
const sp = tokens.spacing;
const rad = tokens.radii;
const m = tokens.motion;

const css = `/* AUTO-GENERATED FROM shared/design-tokens/tokens.json — DO NOT EDIT MANUALLY */
/* Zaiko Precision Commerce Ultra — sRGB + Display-P3, Light / Dark Graphite / OLED True-Black */

:root,
[data-theme="light"] {
  --zk-bg: ${n['100'].$value};
  --zk-bg-elevated: ${n['50'].$value};
  --zk-surface: ${n.white.$value};
  --zk-surface-2: ${n['100'].$value};
  --zk-surface-hover: #ECEFF3;
  --zk-text: #17202D;
  --zk-text-secondary: ${n['600'].$value};
  --zk-text-muted: ${n['500'].$value};
  --zk-border: ${n['200'].$value};
  --zk-border-strong: ${n['300'].$value};
  --zk-brand: ${b.zaikoRed.$value};
  --zk-brand-action: ${b.actionRed.$value};
  --zk-brand-container: ${b.zaikoRedLightContainer.$value};
  --zk-on-brand: #FFFFFF;
  --zk-success: ${sl.success.$value};
  --zk-success-bg: ${sl.successContainer.$value};
  --zk-success-fg: ${sl.onSuccessContainer.$value};
  --zk-warning: ${sl.warning.$value};
  --zk-warning-bg: ${sl.warningContainer.$value};
  --zk-warning-fg: ${sl.onWarningContainer.$value};
  --zk-critical: ${sl.critical.$value};
  --zk-critical-bg: ${sl.criticalContainer.$value};
  --zk-critical-fg: ${sl.onCriticalContainer.$value};
  --zk-info: ${sl.info.$value};
  --zk-info-bg: ${sl.infoContainer.$value};
  --zk-info-fg: ${sl.onInfoContainer.$value};
  --zk-scrim: rgba(17, 21, 27, 0.52);
  --zk-shadow-sm: 0 1px 2px rgba(17, 21, 27, 0.05);
  --zk-shadow-md: 0 6px 18px rgba(17, 21, 27, 0.08);
  --zk-shadow-lg: 0 16px 40px rgba(17, 21, 27, 0.14);

  /* Spacing & Radii */
  --zk-space-1: ${sp.space1}px;
  --zk-space-2: ${sp.space2}px;
  --zk-space-3: ${sp.space3}px;
  --zk-space-4: ${sp.space4}px;
  --zk-space-5: ${sp.space5}px;
  --zk-space-6: ${sp.space6}px;
  --zk-space-8: ${sp.space8}px;
  --zk-space-10: ${sp.space10}px;
  --zk-space-12: ${sp.space12}px;
  --zk-radius-xs: ${rad.xs}px;
  --zk-radius-sm: ${rad.sm}px;
  --zk-radius-md: ${rad.md}px;
  --zk-radius-lg: ${rad.lg}px;
  --zk-radius-xl: ${rad.xl}px;
  --zk-radius-pill: ${rad.pill}px;

  /* Typography & Scale */
  --zk-font-sans: ${tokens.typography.fontTree.PRECISION_INTER.sansStack};
  --zk-font-heading: ${tokens.typography.fontTree.PRECISION_INTER.headingStack};
  --zk-font-mono: ${tokens.typography.monoTree.JETBRAINS_MONO.monoStack};
  --zk-font-scale: 1;

  /* Motion Physics */
  --zk-dur-press: ${m.buttonPressMs}ms;
  --zk-dur-hover: ${m.hoverShiftMs}ms;
  --zk-dur-card: ${m.smallCardMs}ms;
  --zk-dur-modal: ${m.modalAppearanceMs}ms;
  --zk-dur-route: ${m.screenTransitionMs}ms;
  --zk-dur-detail: ${m.detailSpringMs}ms;
  --zk-dur-approval: ${m.approvalStampMs}ms;
  --zk-dur-chart: ${m.chartRevealMs}ms;
  --zk-stagger-step: ${m.staggerStepMs}ms;
  --zk-ease-standard: ${m.easingStandard};
  --zk-ease-decel: ${m.easingDecelerate};
  --zk-ease-accel: ${m.easingAccelerate};
  --zk-ease-spring: ${m.easingSpring};
}

[data-theme="dark"] {
  --zk-bg: ${n['950'].$value};
  --zk-bg-elevated: ${n['900'].$value};
  --zk-surface: ${n['900'].$value};
  --zk-surface-2: ${n['800'].$value};
  --zk-surface-hover: #2C3645;
  --zk-text: #F5F7FA;
  --zk-text-secondary: #B3BDCA;
  --zk-text-muted: ${n['500'].$value};
  --zk-border: ${n['700'].$value};
  --zk-border-strong: ${n['600'].$value};
  --zk-brand: ${b.zaikoRedDarkAccent.$value};
  --zk-brand-action: ${b.actionRed.$value};
  --zk-brand-container: ${b.zaikoRedDarkContainer.$value};
  --zk-on-brand: #FFFFFF;
  --zk-success: ${sd.success.$value};
  --zk-success-bg: ${sd.successContainer.$value};
  --zk-success-fg: ${sd.onSuccessContainer.$value};
  --zk-warning: ${sd.warning.$value};
  --zk-warning-bg: ${sd.warningContainer.$value};
  --zk-warning-fg: ${sd.onWarningContainer.$value};
  --zk-critical: ${sd.critical.$value};
  --zk-critical-bg: ${sd.criticalContainer.$value};
  --zk-critical-fg: ${sd.onCriticalContainer.$value};
  --zk-info: ${sd.info.$value};
  --zk-info-bg: ${sd.infoContainer.$value};
  --zk-info-fg: ${sd.onInfoContainer.$value};
  --zk-scrim: rgba(5, 7, 11, 0.72);
  --zk-shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.35);
  --zk-shadow-md: 0 8px 22px rgba(0, 0, 0, 0.45);
  --zk-shadow-lg: 0 20px 48px rgba(0, 0, 0, 0.62);
}

/* True-Black OLED Mode (#000000 zero-emission background, calibrated >=7:1 contrast, crisp hairlines) */
[data-theme="oled"] {
  --zk-bg: ${n.oledBlack.$value};
  --zk-bg-elevated: ${n.oledSurface1.$value};
  --zk-surface: ${n.oledSurface1.$value};
  --zk-surface-2: ${n.oledSurface2.$value};
  --zk-surface-hover: #18202D;
  --zk-text: #F8FAFC;
  --zk-text-secondary: #C4CDD9;
  --zk-text-muted: #8B96A6;
  --zk-border: ${n.oledBorder.$value};
  --zk-border-strong: #323E52;
  --zk-brand: ${b.zaikoRedOledAccent.$value};
  --zk-brand-action: ${b.zaikoRedDarkAccent.$value};
  --zk-brand-container: ${b.zaikoRedOledContainer.$value};
  --zk-on-brand: #FFFFFF;
  --zk-success: ${sd.success.$value};
  --zk-success-bg: #0A291C;
  --zk-success-fg: #D1F7E3;
  --zk-warning: ${sd.warning.$value};
  --zk-warning-bg: #2B1E07;
  --zk-warning-fg: #FDECC8;
  --zk-critical: ${sd.critical.$value};
  --zk-critical-bg: #320B10;
  --zk-critical-fg: #FFE0E3;
  --zk-info: ${sd.info.$value};
  --zk-info-bg: #0C2036;
  --zk-info-fg: #DCF0FF;
  --zk-scrim: rgba(0, 0, 0, 0.86);
  --zk-shadow-sm: none;
  --zk-shadow-md: 0 0 0 1px ${n.oledBorder.$value};
  --zk-shadow-lg: 0 14px 36px rgba(0, 0, 0, 0.9), 0 0 0 1px #2A3548;
}

/* Wide-Gamut Display-P3 / DCI-P3 Automatic & Explicit Promotion */
@supports (color: color(display-p3 1 1 1)) {
  [data-gamut="p3"][data-theme="light"],
  [data-gamut="auto"][data-p3-capable="true"][data-theme="light"] {
    --zk-brand: ${b.zaikoRed.p3};
    --zk-brand-action: ${b.actionRed.p3};
    --zk-brand-container: ${b.zaikoRedLightContainer.p3};
    --zk-success: ${sl.success.p3};
    --zk-warning: ${sl.warning.p3};
    --zk-critical: ${sl.critical.p3};
    --zk-info: ${sl.info.p3};
  }

  [data-gamut="p3"][data-theme="dark"],
  [data-gamut="auto"][data-p3-capable="true"][data-theme="dark"] {
    --zk-brand: ${b.zaikoRedDarkAccent.p3};
    --zk-brand-action: ${b.actionRed.p3};
    --zk-brand-container: ${b.zaikoRedDarkContainer.p3};
    --zk-success: ${sd.success.p3};
    --zk-warning: ${sd.warning.p3};
    --zk-critical: ${sd.critical.p3};
    --zk-info: ${sd.info.p3};
  }

  [data-gamut="p3"][data-theme="oled"],
  [data-gamut="auto"][data-p3-capable="true"][data-theme="oled"] {
    --zk-brand: ${b.zaikoRedOledAccent.p3};
    --zk-brand-action: ${b.zaikoRedDarkAccent.p3};
    --zk-brand-container: ${b.zaikoRedOledContainer.p3};
    --zk-success: ${sd.success.p3};
    --zk-warning: ${sd.warning.p3};
    --zk-critical: ${sd.critical.p3};
    --zk-info: ${sd.info.p3};
  }
}

/* High Contrast WCAG AAA Override */
[data-high-contrast="true"][data-theme="light"] {
  --zk-text: #000000;
  --zk-text-secondary: #1F2937;
  --zk-border: #6B7280;
  --zk-border-strong: #111827;
}
[data-high-contrast="true"][data-theme="dark"],
[data-high-contrast="true"][data-theme="oled"] {
  --zk-text: #FFFFFF;
  --zk-text-secondary: #E5E7EB;
  --zk-border: #64748B;
  --zk-border-strong: #CBD5E1;
}

/* Reduced Motion Override */
[data-reduced-motion="true"] {
  --zk-dur-press: 0ms;
  --zk-dur-hover: 0ms;
  --zk-dur-card: 0ms;
  --zk-dur-modal: 0ms;
  --zk-dur-route: 0ms;
  --zk-dur-detail: 0ms;
  --zk-dur-approval: 0ms;
  --zk-dur-chart: 0ms;
  --zk-stagger-step: 0ms;
}

@media (prefers-reduced-motion: reduce) {
  :root:not([data-reduced-motion="false"]) {
    --zk-dur-press: 0ms;
    --zk-dur-hover: 0ms;
    --zk-dur-card: 0ms;
    --zk-dur-modal: 0ms;
    --zk-dur-route: 0ms;
    --zk-dur-detail: 0ms;
    --zk-dur-approval: 0ms;
    --zk-dur-chart: 0ms;
    --zk-stagger-step: 0ms;
  }
}
`;

const jsContent = `// AUTO-GENERATED FROM shared/design-tokens/tokens.json — DO NOT EDIT MANUALLY
export const ZAIKO_MASTER_TOKENS = ${JSON.stringify(tokens, null, 2)};
`;

const dtsContent = `// AUTO-GENERATED FROM shared/design-tokens/tokens.json — DO NOT EDIT MANUALLY
export declare const ZAIKO_MASTER_TOKENS: ${JSON.stringify(tokens, null, 2)};
export type ZaikoFontTreeId = keyof typeof ZAIKO_MASTER_TOKENS.typography.fontTree;
export type ZaikoMonoTreeId = keyof typeof ZAIKO_MASTER_TOKENS.typography.monoTree;
export type ZaikoThemeModeId = 'light' | 'dark' | 'oled' | 'system';
export type ZaikoColorGamutModeId = 'auto' | 'p3' | 'srgb';
`;

const tsContent = `// AUTO-GENERATED FROM shared/design-tokens/tokens.json — DO NOT EDIT MANUALLY
export const ZAIKO_MASTER_TOKENS = ${JSON.stringify(tokens, null, 2)} as const;
export type ZaikoFontTreeId = keyof typeof ZAIKO_MASTER_TOKENS.typography.fontTree;
export type ZaikoMonoTreeId = keyof typeof ZAIKO_MASTER_TOKENS.typography.monoTree;
export type ZaikoThemeModeId = 'light' | 'dark' | 'oled' | 'system';
export type ZaikoColorGamutModeId = 'auto' | 'p3' | 'srgb';
`;

fs.writeFileSync(path.join(outDir, 'zaiko-tokens.css'), css, 'utf8');
fs.writeFileSync(path.join(outDir, 'zaiko-tokens.ts'), tsContent, 'utf8');
fs.writeFileSync(path.join(outDir, 'zaiko-tokens.js'), jsContent, 'utf8');
fs.writeFileSync(path.join(outDir, 'zaiko-tokens.d.ts'), dtsContent, 'utf8');
console.log('Generated zaiko-tokens.{css,js,d.ts,ts} successfully.');

