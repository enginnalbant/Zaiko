# Zaiko Web PWA Production Build & Optional Edge Desktop Shortcut Script (Guide Section 8 & 16)
param(
    [string]$Version = "1.0.0",
    [string]$DeployedHttpsUrl = "",
    [switch]$CreateEdgeShortcut
)
$ErrorActionPreference = "Stop"

Write-Host "=== Zaiko Web Production Static Export ===" -ForegroundColor Cyan
npm run build:web
if ($LASTEXITCODE -ne 0) { throw "Web production build failed" }

$outDir = "release\$Version\web\static-export"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
Copy-Item "apps\web\dist\*" $outDir -Recurse -Force
Copy-Item (Join-Path $outDir "index.html") (Join-Path $outDir "404.html") -Force

if ($CreateEdgeShortcut) {
    if (-not $DeployedHttpsUrl) { throw "Provide -DeployedHttpsUrl (HTTPS origin) when creating an Edge PWA desktop shortcut." }
    $desktop = [Environment]::GetFolderPath("Desktop")
    $shortcutPath = Join-Path $desktop "Zaiko.lnk"
    $edgePath = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
    $wsh = New-Object -ComObject WScript.Shell
    $sc = $wsh.CreateShortcut($shortcutPath)
    $sc.TargetPath = $edgePath
    $sc.Arguments = "--app=$DeployedHttpsUrl"
    $sc.Description = "Zaiko Multi-Platform Web PWA"
    $sc.Save()
    Write-Host "Edge app shortcut created: $shortcutPath" -ForegroundColor Green
}

Write-Host "Web static export staged: $outDir" -ForegroundColor Green
