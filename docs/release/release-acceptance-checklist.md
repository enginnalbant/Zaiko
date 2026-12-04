# Zaiko 1.0.0 Release Acceptance Checklist
*(Per `Zaiko_Build_and_Release_Guide` Section 15 — Honest Verification Status)*

## 15.1 Common
- [x] Source commit recorded in `release/1.0.0/release-manifest.json` and build info files.
- [x] Working tree and branch audited.
- [x] Toolchain versions recorded (`docs/release/build-readiness-report.md`).
- [x] Shared core & Systems 11–21 tests passed (`10/10` Node domain tests + `4/4` Rust parity tests).
- [x] API, sync protocol & Systems 11–21 integration tests passed (`2/2` multi-client & API suites).
- [x] Local central backend health & `/v1/compatibility` verified.
- [x] Database migrations (`V001__initial_dual_schema.sql`, `V002__systems_11_21_schema.sql`, Room non-destructive baseline) documented.
- [x] Automated Section 12 client bundle secret-leak scan passed (`0` secrets embedded).
- [x] Release notes, test report, and manifest prepared under `release/1.0.0/`.

## 15.2 Android APK
- [x] Stable `applicationId`, `minSdk = 33`, `targetSdk = 36` verified.
- [x] Android unit & Robolectric Compose test suite passed (`0` failures, `0` errors).
- [x] Debug APK assembled (`release/1.0.0/android/Zaiko-1.0.0-android-debug.apk`) and certificate printed via `keytool`.
- [ ] Production release keystore signing (`keystore.properties` outside repo + `apksigner verify` on `assembleRelease`) — *Requires external production keystore on release host*.
- [ ] Physical device clean install & upgrade test via `adb install -r` — *Requires attached Android device*.

## 15.3 Windows EXE
- [x] Stable product identifier (`com.zaiko.desktop`), version `1.0.0`, NSIS `currentUser` and WebView2 `downloadBootstrapper` configured in `tauri.conf.json`.
- [x] Rust native capability-checked IPC, Dual SQLite WAL, HID scanner, ZPL printer, Systems 11/18/21 parity tests passed (`4/4`).
- [x] Windows frontend production bundle compiled cleanly (`apps/windows/dist`).
- [ ] NSIS `Zaiko-1.0.0-windows-x64-setup.exe` packaging & clean Windows VM install/Authenticode signature verification — *Requires Windows 10/11 MSVC host (`scripts/build-windows.ps1`)*.

## 15.4 Web and Shortcut
- [x] Static export deployment mode selected and documented.
- [x] Web production build succeeded (`0` errors).
- [x] No private secrets in generated bundle (verified by automated regex gate).
- [x] `manifest.webmanifest`, `sw.js`, `icons/zaiko-192.png`, `icons/zaiko-512.png`, `404.html`, and `lang="tr"` verified via automated local HTTP smoke test (`200 OK`).
- [ ] Production HTTPS origin deployment & Microsoft Edge PWA desktop shortcut verification — *Execute `scripts/build-web.ps1 -CreateEdgeShortcut -DeployedHttpsUrl <https-url>` after hosting*.

## 15.5 HTML
- [x] Multi-file HTML export staged (`release/1.0.0/html/Zaiko-1.0.0-web-export/`).
- [x] Standalone single-file preview generated (`release/1.0.0/html/Zaiko-1.0.0-preview.html`) with explicit `Demo / Önizleme — Üretim Verisine Bağlı Değildir` banner and synthetic data.
- [x] No credentials or private business data embedded.
- [x] Tested through local HTTP server (`127.0.0.1`).

## 15.6 Final Approval
- [x] SHA-256 checksums generated (`release/1.0.0/checksums.sha256`).
- [x] `release/1.0.0/release-manifest.json` matches actual staged files with honest `signed` flags.
- [x] Automated quality gate report attached (`release/1.0.0/test-report.md`).
- [x] Rollback and recovery runbook documented (`docs/architecture/systems-11-21-and-multiplatform-adrs.md`).
- [ ] Production sign-off by release owner after external Android release signing, Windows MSVC NSIS build, and staging HTTPS deployment.
