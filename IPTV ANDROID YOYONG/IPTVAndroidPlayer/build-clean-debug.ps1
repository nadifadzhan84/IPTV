$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$env:JAVA_HOME = Join-Path $root ".tools\jdk\jdk-17.0.19+10"
$env:ANDROID_HOME = Join-Path $root ".tools\android-sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$gradle = Join-Path $root ".tools\gradle\gradle-8.7\bin\gradle.bat"

Push-Location $root
try {
    & $gradle --no-daemon clean
    & $gradle --no-daemon assembleDebug
} finally {
    Pop-Location
}
