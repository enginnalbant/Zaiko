# Zaiko Pre-Build Repository Audit & Build-Readiness Report
*(Per `Zaiko_Build_and_Release_Guide` Section 4.3)*

## 1. Repository & Environment Metadata
- **Product:** Zaiko Multi-Platform Ecosystem (`Android`, `Web PWA`, `Windows Desktop Tauri 2`, `Central Backend`, `Standalone HTML Preview`)
- **Coordinated Release Version:** `1.0.0` (API Compatibility `v1..v1`, Sync Protocol `1`, Application Schema `v2`, AI Schema `v2`)
- **Build Host OS:** Ubuntu 24.04 Linux (`x86_64`)
- **Toolchains Verified:**
  - Node.js `v22.23.5` (built-in `node:sqlite` WAL support) + `npm` workspaces (`package-lock.json` committed)
  - Rust stable (`rustc` / `cargo`) + `libsqlite3-dev` (`rusqlite 0.32`)
  - Gradle `9.3.1` + JDK + Android SDK (`minSdk = 33`, `targetSdk = 36`)

## 2. Verified Module Structure & Build Commands (Section 4.1–4.2)
| Layer | Root Path | Verified Build / Test Command | Output Artifact |
|---|---|---|---|
| Shared Design Tokens | `shared/design-tokens/` | `npm run tokens:generate` | `shared/design-tokens/generated/zaiko-tokens.{css,js,ts,d.ts}` |
| Shared Domain Core + Systems 11–21 | `shared/domain-core/` | `npm run test:domain` | 10/10 unit & parity test suites |
| Central Modular Monolith Backend | `backend/` | `npm run test:backend` | `/v1/*` REST + `/v1/sync/stream` SSE + Dual SQLite WAL |
| Android Native App | `app/` (`:app`) | `gradle :app:testDebugUnitTest :app:assembleDebug` | `app/build/outputs/apk/debug/app-debug.apk` |
| Web PWA Client | `apps/web/` (`@zaiko/web`) | `npm run build:web:production` | `apps/web/dist/` -> `release/1.0.0/web/static-export/` |
| Windows Desktop Client | `apps/windows/` (`@zaiko/windows`, `src-tauri/`) | `npm run build:windows` + `npm run test:rust` | `apps/windows/dist/` + verified `zaiko-windows-native` crate |
| HTML Export & Standalone Preview | `scripts/release/build-all.mjs` | `npm run verify:release:all` | `release/1.0.0/html/Zaiko-1.0.0-web-export/` & `Zaiko-1.0.0-preview.html` |

## 3. Web Deployment Mode Decision (Section 8.2)
- **Selected Mode:** Static Production Export (`apps/web/dist/` staged to `release/1.0.0/web/static-export/`) communicating with the separately deployed Central Backend API over HTTPS/SSE.
- **PWA Installability:** Complete `manifest.webmanifest` (`id`, `start_url`, `scope`, `display: standalone`, `#8E1823` theme, genuine `192x192` & `512x512` PNG icons) + hardened `sw.js` (caches app shell only; never caches `/v1/` authenticated API responses; clears caches on logout).

## 4. Signing Readiness & Known Host Blockers
1. **Android Production Release Signing (Section 6.4):** Existing `app/build.gradle.kts` `signingConfigs` was preserved untouched. Local `debug.keystore` is git-ignored and produces a verified **debug-signed local test APK** (`signed: false` in `release-manifest.json`). For public production distribution, place external `keystore.properties` outside Git and run `scripts/build-android.ps1`.
2. **Windows NSIS `.exe` Packaging & Authenticode Signing (Section 7.2 & 7.7):** Rust native tests (`4/4`) and Windows React/Vite UI bundle build cleanly on this Linux VM, and `tauri.conf.json` is configured for NSIS `currentUser` with WebView2 `downloadBootstrapper`. Final `.exe` NSIS compilation and Authenticode signing require a Windows 10/11 host with Microsoft C++ Build Tools (`x86_64-pc-windows-msvc`) running `scripts/build-windows.ps1`.
3. **Central Backend Production Deployment (Section 2.3):** Local central backend runs cleanly on port `8787` with `/v1/health`, `/v1/compatibility`, `/v1/sync/stream`, and all Systems 11–21 endpoints; staged outputs are accurately labeled `local-integration-staging` until deployed behind production HTTPS/TLS.
