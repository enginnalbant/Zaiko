import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const atelierDir = path.resolve(__dirname, '../src/nova-visual-atelier');

async function loadAtelierModule() {
  const result = await build({
    stdin: {
      contents: `export * from './atelier-core.ts';`,
      resolveDir: atelierDir,
      loader: 'ts'
    },
    bundle: true,
    format: 'esm',
    platform: 'neutral',
    write: false
  });
  const code = result.outputFiles[0].text;
  return import(`data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`);
}

const atelier = await loadAtelierModule();

test('Nova Visual Atelier X provides 20-chapter Adaptive Story Graph, 14 roadmap phases, and 7-question Knowledge Cards', () => {
  assert.equal(atelier.ATELIER_STORY_CHAPTERS_20.length, 20);
  assert.equal(atelier.ATELIER_STORY_CHAPTERS_20[0].code, 'CH 00');
  assert.equal(atelier.ATELIER_STORY_CHAPTERS_20[19].code, 'CH 19');
  assert.equal(atelier.ATELIER_ROADMAP_PHASES_14.length, 14);

  const staticBranch = atelier.getAdaptiveChapterBranchNote(4, 'static-image');
  const videoBranch = atelier.getAdaptiveChapterBranchNote(4, 'video');
  assert.equal(staticBranch.status, 'ADAPTED');
  assert.match(staticBranch.badgeTr, /Statik/);
  assert.equal(videoBranch.status, 'ADAPTED');
  assert.match(videoBranch.badgeTr, /Video/);

  assert.ok(atelier.BUILTIN_ATELIER_PARAMETERS.length >= 12);
  for (const param of atelier.BUILTIN_ATELIER_PARAMETERS) {
    assert.ok(param.explanation.whatIsItTr.length > 5);
    assert.ok(param.explanation.whatItControlsTr.length > 5);
    assert.ok(param.explanation.increaseEffectTr.length > 5);
    assert.ok(param.explanation.decreaseEffectTr.length > 5);
    assert.ok(param.explanation.affectedSystems.length >= 1);
    assert.ok(param.explanation.outputDeltaTr.length > 5);
    assert.ok(param.explanation.performanceImpactTr.length >= 3);
  }
});

test('Nova Visual Atelier X Constraint & Compatibility Engine enforces all 4 severities (INVALID, UNSUPPORTED, EXPENSIVE, UNDESIRABLE)', () => {
  const defaults = atelier.getDefaultAtelierValues();
  const baseCheck = atelier.validateAtelierConfiguration(defaults);
  assert.equal(baseCheck.valid, true);
  assert.equal(baseCheck.findings.length, 0);

  const badCheck = atelier.validateAtelierConfiguration(
    {
      ...defaults,
      'glass.material.ior': 9.5, // INVALID (> max 2.5)
      'glass.blur.radius': 44, // EXPENSIVE with render.scale > 1.15
      'render.scale': 1.35,
      'glass.material.opacity': 0.15, // UNDESIRABLE when blur < 6 (tested below)
      'wallpaper.color.exposure': 36 // UNSUPPORTED when hasHdrDisplay === false
    },
    atelier.BUILTIN_ATELIER_PARAMETERS,
    { hasHdrDisplay: false }
  );
  assert.equal(badCheck.valid, false);
  const sevSet = new Set(badCheck.findings.map((f) => f.severity));
  assert.ok(sevSet.has('INVALID'));
  assert.ok(sevSet.has('UNSUPPORTED'));
  assert.ok(sevSet.has('EXPENSIVE'));

  const readabilityCheck = atelier.validateAtelierConfiguration({
    ...defaults,
    'glass.material.opacity': 0.14,
    'glass.blur.radius': 3
  });
  assert.equal(readabilityCheck.valid, true);
  assert.ok(readabilityCheck.findings.some((f) => f.severity === 'UNDESIRABLE'));
});

test('Nova Visual Atelier X supports Turkish/English Natural-Language Parameter Discovery, Impact Lab 4-point sweep, and Dynamic Plugin Registry', () => {
  const trResults = atelier.searchAtelierParameters('kırılma indisi');
  assert.ok(trResults.length >= 1);
  assert.equal(trResults[0].id, 'glass.material.ior');

  const enResults = atelier.searchAtelierParameters('spring stiffness');
  assert.ok(enResults.length >= 1);
  assert.equal(enResults[0].id, 'motion.spring.stiffness');

  const iorParam = atelier.BUILTIN_ATELIER_PARAMETERS.find((p) => p.id === 'glass.material.ior');
  const sweep = atelier.runParameterSweep(iorParam, 1.52, 1.65);
  assert.equal(sweep.length, 4);
  assert.equal(sweep[1].value, 1.52);
  assert.equal(sweep[1].deltaFromCurrent, 0);
  assert.equal(sweep[3].value, 1.65);

  // Dynamic Extension/Plugin parameter registration
  const pluginParam = {
    ...iorParam,
    id: 'plugin.caustics.intensity',
    name: 'Caustics Intensity',
    nameTr: 'Kostik Işık Yoğunluğu',
    engine: 'ExtensionPlugin',
    defaultValue: 0.25,
    min: 0,
    max: 1,
    keywords: ['caustics', 'kostik', 'plugin']
  };
  const extendedRegistry = [...atelier.BUILTIN_ATELIER_PARAMETERS, pluginParam];
  const pluginHits = atelier.searchAtelierParameters('kostik', extendedRegistry);
  assert.equal(pluginHits[0].id, 'plugin.caustics.intensity');
});

test('Nova Visual Atelier X AI Copilot generates tool-validated changesets requiring explicit user approval and Comparison Theatre computes multi-branch diffs', () => {
  const defaults = atelier.getDefaultAtelierValues();

  const clearProposal = atelier.generateAiProposal({
    prompt: 'Camı daha berrak, daha az sütlü ve hafif daha yansıtıcı yap',
    mode: 'recommend',
    currentValues: defaults
  });
  assert.equal(clearProposal.requiresUserApproval, true);
  assert.equal(clearProposal.measurementKind, 'ENGINE_VALIDATED');
  assert.equal(clearProposal.validation.valid, true);
  assert.ok(clearProposal.changes.length >= 3);
  assert.ok(clearProposal.changes.some((c) => c.parameter === 'glass.material.roughness'));

  const perfProposal = atelier.generateAiProposal({
    prompt: 'Performans ve GPU pil ömrünü optimize et',
    mode: 'optimize',
    currentValues: defaults
  });
  assert.equal(perfProposal.requiresUserApproval, true);
  assert.ok(perfProposal.changes.some((c) => c.parameter === 'render.scale'));

  const branches = atelier.createInitialAtelierBranches(defaults);
  assert.equal(branches.length, 3);
  const diffs = atelier.diffAtelierValues(branches[0].values, branches[1].values);
  assert.ok(diffs.length >= 4);
  assert.ok(diffs.some((d) => d.id === 'glass.material.opacity'));
});

test('Nova Visual Atelier X resolves 7-level Smart Configuration Hierarchy with Inheritance Lock and computes Impact Lab Sensitivity Curves', () => {
  assert.equal(atelier.ATELIER_STORY_ACTS.length, 5);
  assert.equal(atelier.ATELIER_HIERARCHY_SCOPES.length, 7);
  assert.ok(atelier.BUILTIN_ATELIER_PARAMETERS.length >= 24);

  const unlocked = atelier.resolveEffectiveScopeValue('glass.blur.radius', 20, [
    { scope: 'global', mode: 'override', value: 20 },
    { scope: 'application', mode: 'override', value: 14 },
    { scope: 'component', mode: 'override', value: 8 }
  ]);
  assert.equal(unlocked.effectiveValue, 8);
  assert.equal(unlocked.sourceScope, 'component');
  assert.equal(unlocked.lockedByScope, null);

  const locked = atelier.resolveEffectiveScopeValue('glass.blur.radius', 20, [
    { scope: 'global', mode: 'override', value: 20 },
    { scope: 'application', mode: 'lock', value: 14 },
    { scope: 'component', mode: 'override', value: 8 }
  ]);
  assert.equal(locked.effectiveValue, 14);
  assert.equal(locked.sourceScope, 'application');
  assert.equal(locked.lockedByScope, 'application');

  const ior = atelier.BUILTIN_ATELIER_PARAMETERS.find((p) => p.id === 'glass.material.ior');
  const curve = atelier.computeSensitivityCurve(ior, 9);
  assert.equal(curve.measurementKind, 'MODEL_ESTIMATE');
  assert.equal(curve.points.length, 9);
  assert.equal(curve.points[0].paramValue, ior.min);
  assert.equal(curve.points[8].paramValue, ior.max);
});
