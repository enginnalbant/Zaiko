# Zaiko Pre-Build Repository Audit & Build-Readiness Report
*(Per `Zaiko_Build_and_Release_Guide` Section 4.3 — Updated for Inventory Expansion Workstreams A–F & Native Rust Windows Executable)*

## 1. Repository & Environment Metadata
- **Product:** Zaiko Multi-Platform Ecosystem (`Android`, `Web PWA`, `Windows Native Rust PE32+ x64`, `Central Backend`, `Standalone HTML Preview`, `Versioned Excel Import Template`)
- **Coordinated Release Version:** `1.0.0` (API Compatibility `v1..v1`, Sync Protocol `1`, Application Schema `v3`, Android Room Schema `v5`, AI Schema `v3`)
- **Included Scope:** Core Systems 1–10, Systems 11–21, and Inventory Expansion Workstreams A–F
- **Build Host OS:** Ubuntu 24.04 Linux (`x86_64`)
- **Toolchains Verified:**
  - Node.js `v22.23.5` (built-in `node:sqlite` WAL support) + `npm` workspaces (`package-lock.json` committed)
  - Rust stable (`rustc` / `cargo`) + `x86_64-pc-windows-gnu` cross-target + `gcc-mingw-w64-x86-64` (`x86_64-w64-mingw32-windres`) + `rusqlite 0.32` (`bundled`)
  - Gradle `9.3.1` + JDK + Android SDK (`minSdk = 33`, `targetSdk = 36`)

## 2. Verified Module Structure & Build Commands (Section 4.1–4.2 & 10.2)
| Layer | Root Path | Verified Build / Test Command | Output Artifact |
|---|---|---|---|
| Shared Design Tokens | `shared/design-tokens/` | `npm run tokens:generate` | `shared/design-tokens/generated/zaiko-tokens.{css,js,ts,d.ts}` |
| Shared Domain Core + Systems 11–21 + Inventory Expansion | `shared/domain-core/` | `npm run test:domain` | 13/13 unit & parity tests + `docs/templates/Zaiko-Stok-Sablon-v1.0.xlsx` |
| Central Modular Monolith Backend | `backend/` | `npm run test:backend` | `/v1/*` REST + `/v1/sync/stream` SSE + Dual SQLite WAL v3 + 5/5 test suites (incl. 1,000-row benchmark) |
| Android Native App | `app/` (`:app`) | `npm run verify:android:release` | 70/70 Robolectric/Room v5 tests + `app/build/outputs/apk/debug/app-debug.apk` |
| Web PWA Client | `apps/web/` (`@zaiko/web`) | `npm run build:web:production` | `apps/web/dist/` -> `release/1.0.0/web/static-export/` |
| Windows Native Desktop Client | `apps/windows/` (`@zaiko/windows`, `src-tauri/`) | `npm run build:windows:release` + `npm run verify:windows:installer` | `apps/windows/src-tauri/target/x86_64-pc-windows-gnu/release/zaiko-windows.exe` (`PE32+ GUI x86-64`) + `zaiko-setup.iss` |
| HTML Export, Template & Full Release Staging | `scripts/release/build-all.mjs` | `npm run verify:release:all` | `release/1.0.0/` (`android/`, `windows/`, `web/`, `html/`, `templates/`, `checksums.sha256`, `release-manifest.json`, `release-notes.md`, `test-report.md`) |

## 3. Web Deployment Mode Decision (Section 8.2)
- **Selected Mode:** Static Production Export (`apps/web/dist/` staged to `release/1.0.0/web/static-export/`) communicating with the separately deployed Central Backend API over HTTPS/SSE.
- **PWA Installability:** Complete `manifest.webmanifest` (`id`, `start_url`, `scope`, `display: standalone`, `#8E1823` theme, genuine `192x192` & `512x512` PNG icons) + hardened `sw.js` (caches app shell only; never caches `/v1/` authenticated API responses; clears caches on logout).

## 4. Signing Readiness & Known Host Limitations (Honest Status)
1. **Android Production Release Signing (Section 6.4):** Existing `app/build.gradle.kts` `signingConfigs` was preserved untouched. Local `debug.keystore` produces a verified **debug-signed local test APK** (`signed: false` in `release-manifest.json`). For public production distribution, place external `keystore.properties` outside Git and run `scripts/build-android.ps1`.
2. **Windows Native `.exe` & Installer Signing (Section 7.2 & 7.7):** Native 64-bit Windows PE32+ executable `Zaiko-1.0.0-windows-x64.exe` (embedding the production React UI, Windows ICO icon, `VERSIONINFO` metadata, and bundled SQLite WAL engine) is cross-compiled and staged directly on this Linux VM (`signed: false`). Inno Setup packaging (`windows/zaiko-setup.iss`) and Authenticode code signing require a Windows 10/11 host with Inno Setup & signing certificate.
3. **Central Backend Production Deployment (Section 2.3):** Local central backend runs cleanly with `/v1/health`, `/v1/compatibility`, `/v1/sync/stream`, Systems 11–21, and Inventory Expansion Workstreams A–F; staged outputs are labeled `local-integration-staging` until deployed behind production HTTPS/TLS.
