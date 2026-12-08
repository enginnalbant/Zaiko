import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const engineDir = path.resolve(__dirname, '../src/nova-visual-engine');

async function loadNovaEngineModule() {
  const result = await build({
    stdin: {
      contents: `
        export * from './catalogs.ts';
        export * from './v2-architecture.ts';
        export * from './x-architecture.ts';
        export * from './core-engines.ts';
        export * from './shaders.ts';
      `,
      resolveDir: engineDir,
      loader: 'ts'
    },
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    write: false
  });
  const code = result.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  return import(dataUrl);
}

const nova = await loadNovaEngineModule();

test('Nova Visual Engine catalogs cover all 61 Visual Styles across 4 categories (18+16+15+12)', () => {
  assert.equal(nova.NOVA_VISUAL_STYLES.length, 61);
  const counts = nova.NOVA_VISUAL_STYLES.reduce((acc, s) => {
    acc[s.category] = (acc[s.category] || 0) + 1;
    return acc;
  }, {});
  assert.equal(counts.glass, 18);
  assert.equal(counts.physical, 16);
  assert.equal(counts.geometric, 15);
  assert.equal(counts.atmosphere, 12);

  const ids = new Set(nova.NOVA_VISUAL_STYLES.map((s) => s.id));
  assert.equal(ids.size, 61);
  for (const style of nova.NOVA_VISUAL_STYLES) {
    const resolved = nova.createConfigFromStyle(style.id);
    assert.ok(resolved.material.ior >= 1.0 && resolved.material.ior <= 2.6, `Invalid IOR on ${style.id}`);
    assert.ok(resolved.material.opacity >= 5 && resolved.material.opacity <= 100, `Invalid opacity on ${style.id}`);
    assert.ok(resolved.material.blurRadius >= 0 && resolved.material.blurRadius <= 64, `Invalid blur on ${style.id}`);
  }
});

test('Nova Visual Engine decouples all 94 Composable Visual Effects across 6 categories (15+19+20+14+13+13)', () => {
  assert.equal(nova.NOVA_VISUAL_EFFECTS.length, 94);
  const counts = nova.NOVA_VISUAL_EFFECTS.reduce((acc, fx) => {
    acc[fx.category] = (acc[fx.category] || 0) + 1;
    return acc;
  }, {});
  assert.equal(counts.optical, 15);
  assert.equal(counts.light, 19);
  assert.equal(counts.surface, 20);
  assert.equal(counts.depth, 14);
  assert.equal(counts.color, 13);
  assert.equal(counts.interactive, 13);

  const ids = new Set(nova.NOVA_VISUAL_EFFECTS.map((fx) => fx.id));
  assert.equal(ids.size, 94);
});

test('Nova Visual Engine includes all 68 Animations, 12 State Choreographies, and 11 Timing Curves', () => {
  assert.equal(nova.NOVA_ANIMATIONS.length, 68);
  assert.equal(nova.STATE_CHOREOGRAPHY_TABLE.length, 12);
  assert.equal(nova.TIMING_CURVES.length, 11);

  const springEasing = nova.solveSpringLinearEasing(280, 24, 1.0);
  assert.ok(springEasing.startsWith('linear(') && springEasing.endsWith(')'));
});

test('Nova Visual Engine L0-L9 Architecture & Quality Profiles enforce strict GPU effect budgets', () => {
  assert.equal(nova.NOVA_ARCHITECTURE_LAYERS.length, 10);
  assert.equal(nova.NOVA_ARCHITECTURE_LAYERS[0].level, 'L0');
  assert.equal(nova.NOVA_ARCHITECTURE_LAYERS[9].level, 'L9');

  const heavyStack = nova.NOVA_VISUAL_EFFECTS.slice(0, 20).map((fx) => ({
    effectId: fx.id,
    enabled: true,
    intensity: 80,
    layerTarget: 'surface'
  }));

  const ecoConfig = nova.createConfigFromStyle('diamond', {
    qualityProfile: 'eco',
    effects: heavyStack
  });
  const ecoCompiled = nova.compileNovaVisualState(ecoConfig, 'dashboard');
  assert.ok(ecoCompiled.usedEffectBudget <= ecoCompiled.profile.maxEffectBudget);
  assert.ok(ecoCompiled.activeEffects.filter((e) => !e.activeUnderBudget).length > 0);

  const ultraConfig = nova.createConfigFromStyle('diamond', {
    qualityProfile: 'ultra',
    effects: heavyStack.slice(0, 6)
  });
  const ultraCompiled = nova.compileNovaVisualState(ultraConfig, 'dashboard');
  assert.equal(ultraCompiled.cssVariables['--nova-ior'], '2.42');
  assert.equal(ultraCompiled.dynamicRenderGraph.passes.length, 12);
});

test('Nova Visual Engine JSON Preset import/export round-trip and validation work deterministically', () => {
  const base = nova.createConfigFromStyle('holographic-glass', { qualityProfile: 'high' });
  const serialized = JSON.stringify({
    id: 'preset_test',
    name: 'Test Holographic Preset',
    version: '2.0.0',
    createdAtIso: '2026-12-08T00:00:00Z',
    author: 'Automated QA',
    config: base
  });

  const parsed = nova.parseNovaPresetJson(serialized);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.config.styleId, 'holographic-glass');
  assert.equal(nova.parseNovaPresetJson('{ not valid json').ok, false);
  assert.equal(nova.parseNovaPresetJson(JSON.stringify({ config: { styleId: 'nonexistent-style' } })).ok, false);
});

test('Nova Visual Engine WGSL and Dual Kawase GLSL shaders & WGSL Sandbox security validator work', () => {
  assert.ok(nova.NOVA_WGSL_OPTICAL_MATERIAL_SHADER.includes('@fragment'));
  assert.ok(nova.NOVA_WGSL_OPTICAL_MATERIAL_SHADER.includes('schlickFresnel'));
  assert.ok(nova.NOVA_WGSL_OPTICAL_MATERIAL_SHADER.includes('sdRoundedBox'));
  assert.ok(nova.NOVA_GLSL_DUAL_KAWASE_PASS.includes('#version 300 es'));
  assert.ok(nova.NOVA_GLSL_DUAL_KAWASE_PASS.includes('uOffset'));
  assert.ok(nova.NOVA_GLSL_DUAL_KAWASE_PASS.includes('uHalfPixel'));

  // Sandboxed WGSL Validator accepts default shader and blocks infinite loops / read_write storage
  assert.equal(nova.validateWgslShaderSandbox(nova.NOVA_WGSL_OPTICAL_MATERIAL_SHADER).valid, true);
  assert.equal(nova.validateWgslShaderSandbox('@fragment fn main() { while (true) {} }').valid, false);
  assert.equal(nova.validateWgslShaderSandbox('@fragment fn main() { var<storage, read_write> x; }').valid, false);
});

test('Nova Visual Engine 2.0: Nova Obsidian default, 5 Flagship Families, 12 Blur, 8 Reflection, 11 Refraction, 10 Light, 12 Surface, 8 Core Engines & 15 Infra Services', () => {
  const def = nova.createDefaultNovaConfig();
  assert.equal(def.presetName, 'Nova Obsidian (Default)');
  assert.equal(def.styleId, 'smoked-glass');
  assert.equal(def.qualityProfile, 'balanced');
  assert.equal(def.v2.flagshipFamilyId, 'obsidian-glass');
  assert.equal(def.v2.blurAlgorithm, 'dual-kawase');
  assert.equal(def.v2.colorManagement.standard, 'display-p3');
  assert.equal(def.v2.effectStack.length, 7);

  assert.equal(nova.NOVA_OPTICAL_PILLARS.length, 10);
  assert.equal(nova.NOVA_FLAGSHIP_GLASS_FAMILIES.length, 5);
  assert.equal(nova.NOVA_BLUR_ALGORITHMS.length, 12);
  assert.equal(nova.NOVA_REFLECTION_TECHNOLOGIES.length, 8);
  assert.equal(nova.NOVA_REFRACTION_CAPABILITIES.length, 11);
  assert.equal(nova.NOVA_EFFECT_SUB_ENGINES.length, 10);
  assert.equal(nova.NOVA_LIGHTING_MODELS.length, 10);
  assert.equal(nova.NOVA_MICRO_SURFACE_ITEMS.length, 12);
  assert.equal(nova.NOVA_V2_CORE_ENGINES.length, 8);
  assert.equal(nova.NOVA_V2_INFRASTRUCTURE_SERVICES.length, 15);
  assert.equal(nova.NOVA_8_SCOPES.length, 8);
  assert.equal(nova.NOVA_COLOR_STANDARDS.length, 8);
});

test('Nova Visual Engine 2.0: Dynamic Render Graph skips disabled passes, Animation Timeline evaluates, and Procedural Nodes compile', () => {
  // Dynamic Render Graph skips Reflection & Bloom when turned off
  const graphOff = nova.buildDynamicRenderGraph({
    blurAlgorithm: 'dual-kawase',
    blurRadiusPx: 20,
    reflectionEnabled: false,
    reflectionTech: 'environment-mapping',
    refractionEnabled: true,
    fresnelEnabled: true,
    bloomEnabled: false,
    colorSpace: 'display-p3',
    resolutionScale: 1.0,
    dirtyRegionUpdates: true
  });
  assert.equal(graphOff.passes.length, 12);
  assert.equal(graphOff.skippedPassCount, 2);
  assert.ok(graphOff.savedFrameMs > 0);
  assert.equal(graphOff.passes.find((p) => p.id === 'reflection-pass').active, false);
  assert.equal(graphOff.passes.find((p) => p.id === 'bloom-grading').active, false);

  // Synchronized multi-track Animation Composition Timeline
  const fStart = nova.evaluateCompositionTimeline(0);
  const fEnd = nova.evaluateCompositionTimeline(1);
  assert.equal(fStart.progressPct, 0);
  assert.equal(fEnd.progressPct, 100);
  assert.ok(fEnd.opacity > fStart.opacity);
  assert.ok(fEnd.blurPx < fStart.blurPx);

  // Procedural Material Node Graph compiles into real optical parameters
  const mat = nova.compileProceduralMaterialNodes(nova.DEFAULT_PROCEDURAL_NODES);
  assert.ok(mat.ior >= 1.0 && mat.ior <= 2.45);
  assert.ok(mat.opacity >= 12 && mat.opacity <= 100);
});

test('Nova Visual Engine X: Zero grain & zero glow on default glass, 48 Material Families, 110+ Effects, 7 BRDF, 6 Render Tiers, 15 Signatures, 14 Control Sections, 11 Phases', () => {
  const def = nova.createDefaultNovaConfig();
  const compiled = nova.compileNovaVisualState(def, 'dashboard');

  // User mandate: NO grain (gren) and NO glow on glass styles by default!
  assert.equal(def.x.cleanGlassNoGrainNoGlow, true);
  assert.equal(compiled.cssVariables['--glass-glow'], '0%');
  assert.equal(compiled.rootAttributes['data-nova-clean-glass'], 'true');
  assert.equal(compiled.rootAttributes['data-nova-fx-noise'], 'false');
  assert.equal(compiled.rootAttributes['data-nova-fx-bloom'], 'false');
  assert.equal(compiled.shaderUniforms.bloom, 0);
  assert.equal(compiled.shaderUniforms.microSurface, 0);
  assert.equal(compiled.typedSchemaV1.material.grainFree, true);
  assert.equal(compiled.typedSchemaV1.material.glowFree, true);

  // Catalog targets
  assert.equal(nova.NOVA_X_CHARACTERS.length, 4);
  assert.equal(nova.NOVA_X_MATERIAL_FAMILIES.length, 48);
  assert.equal(nova.NOVA_X_BRDF_MODELS.length, 7);
  assert.equal(nova.NOVA_X_EFFECT_CATEGORIES_10.length, 10);
  assert.equal(nova.NOVA_X_SIGNATURE_STYLES_10.length, 10);
  assert.equal(nova.NOVA_X_NEXTGEN_EFFECTS_16.length, 16);
  assert.equal(nova.NOVA_VISUAL_EFFECTS.length + nova.NOVA_X_NEXTGEN_EFFECTS_16.length, 110);
  assert.equal(nova.NOVA_X_EFFECT_COMBO_PRESETS.length, 4);
  assert.equal(nova.NOVA_X_MOTION_FAMILIES_10.length, 10);
  assert.equal(nova.NOVA_X_INTERACTION_STATES_9.length, 9);
  assert.equal(nova.NOVA_X_CONTROL_SECTIONS_14.length, 14);
  assert.equal(nova.NOVA_X_RENDER_QUALITY_TIERS.length, 6);
  assert.equal(nova.NOVA_X_RENDER_SYSTEMS_12.length, 12);
  assert.equal(nova.NOVA_X_3TIER_ENGINES.core18.length, 18);
  assert.equal(nova.NOVA_X_3TIER_ENGINES.specialized14.length, 14);
  assert.equal(nova.NOVA_X_3TIER_ENGINES.studio8.length, 8);
  assert.equal(nova.NOVA_X_SIGNATURES_15.length, 15);
  assert.equal(nova.NOVA_X_DATA_MODELS_14.length, 14);
  assert.equal(nova.NOVA_X_ROADMAP_PHASES_11.length, 11);
});

test('Nova Visual Engine X: Override Priority Cascade with Inheritance Lock & Frame-Rate Independent Physics (60 FPS == 144 FPS)', () => {
  // Unlocked cascade: Component (8px) wins
  const unlocked = nova.resolveOverrideCascade(nova.DEFAULT_BLUR_OVERRIDE_CASCADE);
  assert.equal(unlocked.effectiveValuePx, 8);
  assert.equal(unlocked.winningScope, 'component');
  assert.equal(unlocked.lockedByScope, null);

  // Locked at Application (14px): Component (8px) is blocked
  const lockedLayers = nova.DEFAULT_BLUR_OVERRIDE_CASCADE.map((l) =>
    l.scope === 'application' ? { ...l, locked: true } : l
  );
  const locked = nova.resolveOverrideCascade(lockedLayers);
  assert.equal(locked.effectiveValuePx, 14);
  assert.equal(locked.winningScope, 'application');
  assert.equal(locked.lockedByScope, 'application');

  // Frame-rate independence: 60 FPS and 144 FPS yield virtually identical spring displacement
  const p60 = nova.simulateFrameRateIndependentSpring(nova.DEFAULT_MOTION_13_PARAMS, 0.25, 60);
  const p144 = nova.simulateFrameRateIndependentSpring(nova.DEFAULT_MOTION_13_PARAMS, 0.25, 144);
  assert.ok(Math.abs(p60.position - p144.position) < 0.005, `60fps=${p60.position} vs 144fps=${p144.position}`);
});

