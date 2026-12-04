#!/usr/bin/env node
/**
 * Zaiko Multi-Platform Release Pipeline (Build & Release Guide Sections 9, 10, 11, 13)
 * - Runs automated quality gates across Domain Core, Systems 11-21, Backend, Rust, Web & Windows
 * - Generates Standalone Single-File HTML Output (release/html/zaiko-standalone.html)
 * - Collects built artifacts & emits release/release-manifest.json + release/SHA256SUMS.txt
 */
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../..');
const RELEASE_DIR = path.join(ROOT, 'release');
const HTML_DIR = path.join(RELEASE_DIR, 'html');
const ANDROID_DIR = path.join(RELEASE_DIR, 'android');

fs.mkdirSync(HTML_DIR, { recursive: true });
fs.mkdirSync(ANDROID_DIR, { recursive: true });

function runGate(label, cmd) {
  console.log(`\n[GATE] ${label}...`);
  execSync(cmd, { cwd: ROOT, stdio: 'inherit' });
}

function sha256File(filePath) {
  const hash = createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

// 1. Quality Gates
runGate('Design Tokens Codegen', 'node tooling/codegen/generate-tokens.mjs');
runGate('Domain Core + Systems 11-21 Unit Tests', 'node --test shared/domain-core/tests/domain-parity.test.mjs shared/domain-core/tests/systems-11-21.test.mjs');
runGate('Central Backend Multi-Client Sync Tests', 'node --no-warnings --test backend/tests/sync-and-api.test.mjs');
runGate('Windows Tauri Native Rust Engine Tests', 'cargo test --manifest-path apps/windows/src-tauri/Cargo.toml -q');
runGate('Web PWA Production Build', 'npm --workspace=@zaiko/web run build');
runGate('Windows Desktop UI Production Build', 'npm --workspace=@zaiko/windows run build');

// 2. Standalone Single-File HTML Output (Guide Section 9)
console.log('\n[BUNDLE] Building Standalone Single-File HTML (release/html/zaiko-standalone.html)...');
const webDistDir = path.join(ROOT, 'apps/web/dist');
let indexHtml = fs.readFileSync(path.join(webDistDir, 'index.html'), 'utf8');

// Inline stylesheets
indexHtml = indexHtml.replace(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/g, (_m, href) => {
  const cssPath = path.join(webDistDir, href.replace(/^\//, ''));
  if (!fs.existsSync(cssPath)) return '';
  const css = fs.readFileSync(cssPath, 'utf8');
  return `<style>\n${css}\n</style>`;
});

// Inline module scripts
indexHtml = indexHtml.replace(/<script[^>]+type="module"[^>]+src="([^"]+)"[^>]*><\/script>/g, (_m, src) => {
  const jsPath = path.join(webDistDir, src.replace(/^\//, ''));
  if (!fs.existsSync(jsPath)) return '';
  const js = fs.readFileSync(jsPath, 'utf8').replace(/<\/script>/gi, '<\\/script>');
  return `<script type="module">\n${js}\n</script>`;
});

// Remove manifest link for file:// standalone portability
indexHtml = indexHtml.replace(/<link[^>]+rel="manifest"[^>]*>/g, '');
const standalonePath = path.join(HTML_DIR, 'zaiko-standalone.html');
fs.writeFileSync(standalonePath, indexHtml, 'utf8');

// 3. Collect Android APK if built
const artifacts = [
  { name: 'zaiko-standalone.html', platform: 'html-standalone', path: standalonePath }
];

const apkDebugPath = path.join(ROOT, 'app/build/outputs/apk/debug/app-debug.apk');
if (fs.existsSync(apkDebugPath)) {
  const destApk = path.join(ANDROID_DIR, 'zaiko-android-debug.apk');
  fs.copyFileSync(apkDebugPath, destApk);
  artifacts.push({ name: 'zaiko-android-debug.apk', platform: 'android', path: destApk });
}

// 4. Emit Release Manifest & SHA256SUMS (Guide Section 13)
let gitCommit = 'unknown';
try {
  gitCommit = execSync('git rev-parse --short HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
} catch {}

const manifest = {
  product: 'Zaiko Multi-Platform Ecosystem',
  version: '1.0.0',
  apiProtocolVersion: 1,
  systemsIncluded: ['1-10 Core & Multi-Platform', '11-21 Shared Engines & Barcode'],
  gitCommit,
  generatedAt: new Date().toISOString(),
  artifacts: artifacts.map((a) => ({
    name: a.name,
    platform: a.platform,
    relativePath: path.relative(RELEASE_DIR, a.path),
    sizeBytes: fs.statSync(a.path).size,
    sha256: sha256File(a.path)
  }))
};

fs.writeFileSync(path.join(RELEASE_DIR, 'release-manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
const checksumLines = manifest.artifacts.map((a) => `${a.sha256}  ${a.relativePath}`).join('\n') + '\n';
fs.writeFileSync(path.join(RELEASE_DIR, 'SHA256SUMS.txt'), checksumLines, 'utf8');

console.log('\n[DONE] Release manifest & SHA256SUMS generated in release/');
console.log(JSON.stringify(manifest, null, 2));
