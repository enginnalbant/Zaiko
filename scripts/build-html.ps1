# Zaiko HTML Export & Standalone Preview Builder (Guide Section 9 & 16)
param(
    [string]$Version = "1.0.0"
)
$ErrorActionPreference = "Stop"
Write-Host "=== Zaiko HTML Export & Standalone Preview ===" -ForegroundColor Cyan
node scripts/release/build-all.mjs --version $Version
if ($LASTEXITCODE -ne 0) { throw "HTML export & release pipeline failed" }
