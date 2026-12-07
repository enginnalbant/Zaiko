# Zaiko 1.0.0 Release Acceptance Checklist
*(Per `Zaiko_Build_and_Release_Guide` Section 15 & `Zaiko_Inventory_Expansion_Development_Guide` Part III — Honest Verification Status)*

## 15.1 Common & Inventory Expansion Workstreams A–F
- [x] Source commit recorded in `release/1.0.0/release-manifest.json` and build info files.
- [x] Working tree and branch audited; existing `app/build.gradle.kts` `signingConfigs` untouched.
- [x] Toolchain versions recorded (`docs/release/build-readiness-report.md`).
- [x] Shared core, Systems 11–21 & Inventory Expansion tests passed (**13/13** Node domain tests + **5/5** Rust parity tests).
- [x] API, sync protocol, Systems 11–21 & Inventory Expansion integration tests passed (**5/5** backend suites including RBAC `403`, scoped uniqueness `409`/`201`, media CRUD, ZIP archive image matching, SoD approval gate, immutable movement reversals, multi-page OCR, Section 29 routes, and **1,000-row CSV benchmark ~430 ms**).
- [x] Local central backend health & `/v1/compatibility` (`applicationSchema: 3`, `androidRoomSchema: 5`, `aiSchema: 3`, `inventoryExpansionWorkstreams: A–F`) verified.
- [x] Database migrations (`V001__initial_dual_schema.sql`, `V002__systems_11_21_schema.sql`, `V003__inventory_expansion_schema.sql`, Android Room `MIGRATION_4_5` non-destructive) implemented and verified.
- [x] Versioned Excel import template (`docs/templates/Zaiko-Stok-Sablon-v1.0.xlsx` with OOXML `<dataValidations>` dropdown lists) generated, validated, and staged in `release/1.0.0/templates/`.
- [x] Automated Section 12 client bundle secret-leak scan passed (`0` secrets embedded).
- [x] Section 20 technical architecture/contracts (`docs/architecture/inventory-expansion-architecture-and-contracts.md`), Turkish user guide (`docs/user-guide-tr.md`), release notes, test report, and manifest prepared.

## 15.2 Android APK
- [x] Stable `applicationId`, `minSdk = 33`, `targetSdk = 36` verified.
- [x] Android Room v5 (`MIGRATION_4_5`, 26 registered tables) and Inventory Expansion Hub UI compiled and unit/Robolectric test suite passed (**70/70** tests, `0` failures, `0` errors).
- [x] Debug APK assembled (`release/1.0.0/android/Zaiko-1.0.0-android-debug.apk`) and certificate printed via `keytool`.
- [ ] Production release keystore signing (`keystore.properties` outside repo + `apksigner verify` on `assembleRelease`) — *Requires external production keystore on release host*.
- [ ] Physical device clean install & upgrade test via `adb install -r` — *Requires attached Android device*.

## 15.3 Windows EXE (Native Rust PE32+ x86-64)
- [x] Stable product identifier (`com.zaiko.desktop`), version `1.0.0`, embedded Windows icon (`icon.ico`), `VERSIONINFO`, bundled SQLite WAL, and Inno Setup script (`apps/windows/installer/zaiko-setup.iss`) verified.
- [x] Rust native capability-checked IPC, Dual SQLite WAL, HID scanner, ZPL printer, Systems 11/18/21 & Inventory Expansion OCR/dedup/GS1 tests passed (**5/5**).
- [x] Windows frontend production bundle compiled cleanly (`apps/windows/dist`) and embedded inside native binary via `build.rs`.
- [x] Native 64-bit Windows PE32+ GUI executable compiled and staged (`release/1.0.0/windows/Zaiko-1.0.0-windows-x64.exe`).
- [ ] Inno Setup `Zaiko-1.0.0-windows-x64-setup.exe` compilation, Authenticode code signing & clean Windows 10/11 VM install test — *Requires Windows 10/11 host with Inno Setup & signing certificate*.

## 15.4 Web and Shortcut
- [x] Static export deployment mode selected and documented.
- [x] Web production build succeeded (`0` errors) including upgraded Bulk Intake Wizard, 9-Step Single Item Wizard, Rich Product Detail Modal, Dynamic Stock List (Saved Views, Evidence-Backed AI Insights, Pagination, CSV Export), and Unified Movement & OCR Modal.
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
- [ ] Production sign-off by release owner after external Android release signing, Windows Authenticode/Inno installer signing, and staging HTTPS deployment.
