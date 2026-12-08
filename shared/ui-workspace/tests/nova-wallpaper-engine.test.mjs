import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const wpDir = path.resolve(__dirname, '../src/nova-wallpaper-engine');

async function loadWallpaperModule() {
  const result = await build({
    stdin: {
      contents: `export * from './wallpaper-core.ts';`,
      resolveDir: wpDir,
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

const wp = await loadWallpaperModule();

test('Nova Wallpaper Engine security validator accepts Image/Video/Animated formats and blocks traversal, executables & oversized media', () => {
  assert.equal(wp.validateWallpaperFileImport({ fileName: 'hero.avif', fileSizeBytes: 120000, width: 3840, height: 2160 }).detectedType, 'static-image');
  assert.equal(wp.validateWallpaperFileImport({ fileName: 'photo.tiff', fileSizeBytes: 500000 }).detectedType, 'static-image');
  assert.equal(wp.validateWallpaperFileImport({ fileName: 'loop.mp4', fileSizeBytes: 4_000_000 }).detectedType, 'video');
  assert.equal(wp.validateWallpaperFileImport({ fileName: 'clip.webm', fileSizeBytes: 2_000_000 }).detectedType, 'video');
  assert.equal(wp.validateWallpaperFileImport({ fileName: 'motion.gif', fileSizeBytes: 900_000 }).detectedType, 'animated-image');
  assert.equal(wp.validateWallpaperFileImport({ fileName: 'motion.apng', fileSizeBytes: 900_000 }).detectedType, 'animated-image');

  assert.equal(wp.validateWallpaperFileImport({ fileName: '../secret.png', fileSizeBytes: 1000 }).valid, false);
  assert.equal(wp.validateWallpaperFileImport({ fileName: 'payload.exe', fileSizeBytes: 1000 }).valid, false);
  assert.equal(wp.validateWallpaperFileImport({ fileName: 'huge.png', fileSizeBytes: 1000, width: 20000, height: 20000 }).valid, false);
  assert.equal(wp.validateWallpaperFileImport({ fileName: 'giant.mp4', fileSizeBytes: 300 * 1024 * 1024 }).valid, false);
});

test('Nova Wallpaper Engine built-in library covers Static, 2D Animated Scene, Canvas Scene & Procedural Scene with multi-display defaults', () => {
  assert.ok(wp.BUILTIN_WALLPAPER_LIBRARY.length >= 6);
  const types = new Set(wp.BUILTIN_WALLPAPER_LIBRARY.map((w) => w.contentType));
  assert.ok(types.has('static-image'));
  assert.ok(types.has('procedural-scene'));
  assert.ok(types.has('animated-2d'));
  assert.ok(types.has('canvas-scene'));

  assert.equal(wp.DEFAULT_DISPLAY_MONITORS.length, 3);
  assert.equal(wp.WALLPAPER_ROADMAP_PHASES_12.length, 12);
  assert.equal(Object.keys(wp.WALLPAPER_PERFORMANCE_PROFILES).length, 4);
});

test('Nova Wallpaper Engine 2D Animation Engine interpolates keyframes independently of refresh rate & wallpaper-only effects are neutral by default', () => {
  const track = wp.DEFAULT_2D_SCENE.tracks[0];
  const at0 = wp.evaluateTrackAtProgress(track, 0);
  const at50 = wp.evaluateTrackAtProgress(track, 50);
  assert.equal(at0.x, 68);
  assert.equal(at50.x, 76);

  assert.equal(wp.countActiveWallpaperEffects(wp.DEFAULT_WALLPAPER_EFFECTS), 0);
  assert.equal(wp.buildWallpaperCssFilter(wp.DEFAULT_WALLPAPER_EFFECTS), 'none');
  assert.equal(wp.countActiveWallpaperEffects({ ...wp.DEFAULT_WALLPAPER_EFFECTS, brightness: 115, vignette: 20 }), 2);
});
