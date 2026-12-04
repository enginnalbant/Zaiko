# Zaiko Windows Tauri 2 NSIS EXE Installer Build & Signature Check Script (Guide Section 7 & 16)
param(
    [string]$Version = "1.0.0"
)
$ErrorActionPreference = "Stop"

Write-Host "=== Zaiko Windows Tauri 2 NSIS Installer Build ===" -ForegroundColor Cyan
node --version
rustc --version
cargo --version

Push-Location apps\windows
try {
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "Windows frontend build failed" }
    cargo test --manifest-path src-tauri\Cargo.toml
    if ($LASTEXITCODE -ne 0) { throw "Windows Rust engine tests failed" }
    npx tauri build --bundles nsis
    if ($LASTEXITCODE -ne 0) { throw "Tauri NSIS build failed" }
} finally {
    Pop-Location
}

$setup = Get-ChildItem -Path "apps\windows\src-tauri\target\release\bundle\nsis" -Recurse -Filter "*setup.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $setup) { throw "NSIS setup.exe not found under target\release\bundle\nsis" }

$outDir = "release\$Version\windows"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
$dest = Join-Path $outDir "Zaiko-$Version-windows-x64-setup.exe"
Copy-Item $setup.FullName $dest -Force

Get-AuthenticodeSignature $dest | Format-List
Write-Host "Windows NSIS installer staged: $dest" -ForegroundColor Green
