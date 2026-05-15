param(
    [string]$ApkPath = (Join-Path $PSScriptRoot "..\\unity\\Builds\\Quest\\Arissa.apk"),
    [string]$PackageName = "com.arissa.client",
    [string]$DeviceSerial,
    [switch]$Launch
)

$ErrorActionPreference = "Stop"

function Resolve-AdbPath {
    $candidates = @()

    if ($env:ANDROID_SDK_ROOT) {
        $candidates += (Join-Path $env:ANDROID_SDK_ROOT "platform-tools\\adb.exe")
    }

    if ($env:ANDROID_HOME) {
        $candidates += (Join-Path $env:ANDROID_HOME "platform-tools\\adb.exe")
    }

    $candidates += (Join-Path $env:LOCALAPPDATA "Android\\Sdk\\platform-tools\\adb.exe")
    $candidates += (Join-Path $HOME ".local\\android\\platform-tools\\adb.exe")
    $candidates += @(
        "C:\Program Files\Immersed\adb.exe"
    )

    foreach ($candidate in $candidates) {
        if ($candidate -and (Test-Path $candidate)) {
            return (Resolve-Path $candidate).Path
        }
    }

    throw "adb.exe was not found. Install Android platform-tools or ensure a usable adb binary exists."
}

function Get-AdbArgs {
    param([string]$Serial, [string[]]$CommandArgs)

    if ($Serial) {
        return @("-s", $Serial) + $CommandArgs
    }

    return $CommandArgs
}

$resolvedApkPath = (Resolve-Path $ApkPath).Path
$adb = Resolve-AdbPath

& $adb @((Get-AdbArgs -Serial $DeviceSerial -CommandArgs @("install", "-r", $resolvedApkPath)))
if ($LASTEXITCODE -ne 0) {
    throw "Quest APK install failed."
}

if ($Launch.IsPresent) {
    & $adb @((Get-AdbArgs -Serial $DeviceSerial -CommandArgs @("shell", "monkey", "-p", $PackageName, "-c", "android.intent.category.LAUNCHER", "1")))
    if ($LASTEXITCODE -ne 0) {
        throw "Quest APK launch failed."
    }
}

Write-Output "Arissa Quest APK installed: $resolvedApkPath"
if ($Launch.IsPresent) {
    Write-Output "Arissa Quest app launched: $PackageName"
}
