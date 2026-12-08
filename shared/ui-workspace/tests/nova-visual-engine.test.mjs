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

  // Every style has unique id and physically valid resolved optical ranges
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
  assert.ok(
    ecoCompiled.usedEffectBudget <= ecoCompiled.profile.maxEffectBudget,
    'Eco profile must cap active GPU effect cost within maxEffectBudget'
  );
  const ecoDropped = ecoCompiled.activeEffects.filter((e) => !e.activeUnderBudget);
  assert.ok(ecoDropped.length > 0, 'Eco profile must drop overflow/disallowed effects');

  const ultraConfig = nova.createConfigFromStyle('diamond', {
    qualityProfile: 'ultra',
    effects: heavyStack.slice(0, 6)
  });
  const ultraCompiled = nova.compileNovaVisualState(ultraConfig, 'dashboard');
  const ultraActiveCount = ultraCompiled.activeEffects.filter((e) => e.activeUnderBudget).length;
  const ecoActiveCount = ecoCompiled.activeEffects.filter((e) => e.activeUnderBudget).length;
  assert.ok(ultraActiveCount >= ecoActiveCount);
  assert.equal(ultraCompiled.cssVariables['--nova-ior'], '2.42');
  assert.ok(ultraCompiled.renderGraphNodes.length >= 6);
});

test('Nova Visual Engine JSON Preset import/export round-trip and validation work deterministically', () => {
  const base = nova.createConfigFromStyle('holographic-glass', { qualityProfile: 'high' });
  const serialized = JSON.stringify({
    id: 'preset_test',
    name: 'Test Holographic Preset',
    version: '2.0.0',
    createdAtIso: '2026-12-07T00:00:00Z',
    author: 'Automated QA',
    config: base
  });

  const parsed = nova.parseNovaPresetJson(serialized);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.config.styleId, 'holographic-glass');

  const broken = nova.parseNovaPresetJson('{ not valid json');
  assert.equal(broken.ok, false);

  const missingStyle = nova.parseNovaPresetJson(JSON.stringify({ config: { styleId: 'nonexistent-style' } }));
  assert.equal(missingStyle.ok, false);
});

test('Nova Visual Engine WGSL and Dual Kawase GLSL shaders are well-formed', () => {
  assert.ok(nova.NOVA_WGSL_OPTICAL_MATERIAL_SHADER.includes('@fragment'));
  assert.ok(nova.NOVA_WGSL_OPTICAL_MATERIAL_SHADER.includes('schlickFresnel'));
  assert.ok(nova.NOVA_WGSL_OPTICAL_MATERIAL_SHADER.includes('sdRoundedBox'));
  assert.ok(nova.NOVA_GLSL_DUAL_KAWASE_PASS.includes('#version 300 es'));
  assert.ok(nova.NOVA_GLSL_DUAL_KAWASE_PASS.includes('uOffset'));
  assert.ok(nova.NOVA_GLSL_DUAL_KAWASE_PASS.includes('uHalfPixel'));
});
