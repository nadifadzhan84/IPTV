$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectDir = Get-ChildItem -LiteralPath $root -Directory |
    Where-Object {
        (Test-Path -LiteralPath (Join-Path $_.FullName "build-debug.ps1")) -and
        (Test-Path -LiteralPath (Join-Path $_.FullName "app\src\main"))
    } |
    Select-Object -First 1

if ($null -eq $projectDir) {
    throw "Folder project Android tidak ditemukan di dalam: $root"
}

$project = $projectDir.FullName
$projectBuild = Join-Path $project "build-debug.ps1"
$apkSource = Join-Path $project "app\build\outputs\apk\debug\app-debug.apk"
$apkDestination = Join-Path $root "Yoyong Masamba TV.apk"

if (!(Test-Path -LiteralPath $projectBuild)) {
    throw "File build project tidak ditemukan: $projectBuild"
}

Write-Host "Membuat APK Yoyong Masamba TV..."
Write-Host "Folder project terdeteksi:" $project
& $projectBuild

if (!(Test-Path -LiteralPath $apkSource)) {
    throw "APK hasil build tidak ditemukan: $apkSource"
}

Copy-Item -LiteralPath $apkSource -Destination $apkDestination -Force
Write-Host ""
Write-Host "SELESAI."
Write-Host "APK siap dipasang di HP:"
Write-Host $apkDestination
