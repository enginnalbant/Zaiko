# Zaiko Windows Release Pipeline & Edge PWA Desktop Shortcut Script
# Guide Sections 7, 8.5, 10
param(
    [string]$WebAppUrl = "http://localhost:5173",
    [switch]$BuildTauriInstaller,
    [switch]$CreateEdgeShortcut
)

$ErrorActionPreference = "Stop"

function Invoke-Checked($Name, $Block) {
    Write-Host "`n=== $Name ===" -ForegroundColor Cyan
    & $Block
    if ($LASTEXITCODE -ne 0) { throw "$Name failed with exit code $LASTEXITCODE" }
}

Invoke-Checked "Shared Quality Gates & Standalone HTML" { node scripts/release/build-all.mjs }

if ($BuildTauriInstaller) {
    Invoke-Checked "Windows Tauri NSIS Installer Build" {
        Push-Location apps/windows
        npx tauri build --bundles nsis
        Pop-Location
    }
}

if ($CreateEdgeShortcut) {
    $desktop = [Environment]::GetFolderPath("Desktop")
    $shortcutPath = Join-Path $desktop "Zaiko Web.lnk"
    $edgePath = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
    $wsh = New-Object -ComObject WScript.Shell
    $sc = $wsh.CreateShortcut($shortcutPath)
    $sc.TargetPath = $edgePath
    $sc.Arguments = "--app=$WebAppUrl"
    $sc.Description = "Zaiko Multi-Platform Inventory & Finance"
    $sc.Save()
    Write-Host "Edge PWA desktop shortcut created: $shortcutPath" -ForegroundColor Green
}
