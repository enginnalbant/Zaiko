# Zaiko Coordinated Multi-Client Release Orchestrator (Guide Section 10 & 16)
param(
    [string]$Version = "1.0.0",
    [switch]$IncludeAndroid,
    [switch]$IncludeWindowsInstaller,
    [switch]$DebugAndroid
)
$ErrorActionPreference = "Stop"

function Invoke-Checked {
    param([Parameter(Mandatory = $true)][string]$Label, [Parameter(Mandatory = $true)][scriptblock]$Command)
    Write-Host "`n=== $Label ===" -ForegroundColor Cyan
    & $Command
    if ($LASTEXITCODE -ne 0) { throw "$Label failed with exit code $LASTEXITCODE" }
}

Invoke-Checked "Shared Domain, Backend, Rust & Web/HTML Quality Gates" { node scripts/release/build-all.mjs --version $Version }

if ($IncludeAndroid) {
    Invoke-Checked "Android APK Build" {
        if ($DebugAndroid) { & .\scripts\build-android.ps1 -Version $Version -DebugBuild }
        else { & .\scripts\build-android.ps1 -Version $Version }
    }
}

if ($IncludeWindowsInstaller) {
    Invoke-Checked "Windows NSIS Installer Build" { & .\scripts\build-windows.ps1 -Version $Version }
}

Write-Host "`nRelease pipeline completed. Inspect release\$Version\release-manifest.json and checksums.sha256." -ForegroundColor Green
