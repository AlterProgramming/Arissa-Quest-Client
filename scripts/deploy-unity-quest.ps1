param(
    [string]$ProjectPath = (Join-Path $PSScriptRoot "..\\unity"),
    [string]$UnityExePath,
    [string]$OutputPath = (Join-Path $PSScriptRoot "..\\unity\\Builds\\Quest\\Arissa.apk"),
    [string]$LogPath = (Join-Path $PSScriptRoot "..\\unity\\Builds\\Quest\\unity-build.log"),
    [string]$PackageName = "com.arissa.client",
    [string]$DeviceSerial
)

$ErrorActionPreference = "Stop"

$buildScript = Join-Path $PSScriptRoot "build-unity-quest.ps1"
$installScript = Join-Path $PSScriptRoot "install-unity-quest.ps1"

& powershell -NoProfile -ExecutionPolicy Bypass -File $buildScript `
    -ProjectPath $ProjectPath `
    -UnityExePath $UnityExePath `
    -OutputPath $OutputPath `
    -LogPath $LogPath

if ($LASTEXITCODE -ne 0) {
    throw "Arissa Quest build step failed."
}

& powershell -NoProfile -ExecutionPolicy Bypass -File $installScript `
    -ApkPath $OutputPath `
    -PackageName $PackageName `
    -DeviceSerial $DeviceSerial `
    -Launch

if ($LASTEXITCODE -ne 0) {
    throw "Arissa Quest install step failed."
}

Write-Output "Arissa Quest deploy completed."
