# Zaiko Android Release APK Build & apksigner Verification Script (Guide Section 6 & 16)
param(
    [string]$Version = "1.0.0",
    [switch]$DebugBuild
)
$ErrorActionPreference = "Stop"

$task = if ($DebugBuild) { ":app:assembleDebug" } else { ":app:assembleRelease" }
Write-Host "=== Zaiko Android Build ($task) ===" -ForegroundColor Cyan

if (-not $DebugBuild -and -not (Test-Path "keystore.properties")) {
    throw "Release signing aborted: keystore.properties not found (must stay outside Git per Section 6.4). Use -DebugBuild for local test APK."
}

& .\gradlew.bat :app:testDebugUnitTest $task
if ($LASTEXITCODE -ne 0) { throw "Android Gradle build failed with exit code $LASTEXITCODE" }

$apk = Get-ChildItem -Path "app\build\outputs\apk" -Recurse -Filter *.apk | Select-Object -First 1
if (-not $apk) { throw "No APK found under app\build\outputs\apk" }

$outDir = "release\$Version\android"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
$suffix = if ($DebugBuild) { "debug" } else { "release" }
$dest = Join-Path $outDir "Zaiko-$Version-android-$suffix.apk"
Copy-Item $apk.FullName $dest -Force

if ($env:ANDROID_HOME) {
    $apksigner = Get-ChildItem -Path "$env:ANDROID_HOME\build-tools" -Recurse -Filter "apksigner.bat" -ErrorAction SilentlyContinue | Select-Object -Last 1
    if ($apksigner) {
        & $apksigner.FullName verify --verbose --print-certs $dest
    }
}

Write-Host "Android APK staged: $dest" -ForegroundColor Green
