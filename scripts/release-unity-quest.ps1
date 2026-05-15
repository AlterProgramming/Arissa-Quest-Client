param(
    [string]$ProjectPath = (Join-Path $PSScriptRoot "..\\unity"),
    [string]$UnityExePath,
    [string]$OutputPath = (Join-Path $PSScriptRoot "..\\unity\\Builds\\Quest\\Arissa-release.apk"),
    [string]$LogPath = (Join-Path $PSScriptRoot "..\\unity\\Builds\\Quest\\unity-release.log"),
    [string]$PackageName = "com.arissa.client",
    [string]$VersionName = "0.1.0",
    [int]$VersionCode = 1,
    [string]$ProductName = "Arissa",
    [string]$CompanyName = "Arissa",
    [string]$KeystorePath,
    [string]$KeystorePass,
    [string]$KeyaliasName,
    [string]$KeyaliasPass,
    [string]$DeviceSerial,
    [switch]$Install,
    [switch]$Launch
)

$ErrorActionPreference = "Stop"

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$validateScript = Join-Path $PSScriptRoot "validate-first-release.ps1"
$buildScript = Join-Path $PSScriptRoot "build-unity-quest.ps1"
$installScript = Join-Path $PSScriptRoot "install-unity-quest.ps1"

function Import-LocalSigningEnvironment {
    param([string]$RepoRoot)

    $envPath = Join-Path $RepoRoot ".secrets\arissa-release.env.ps1"
    if (Test-Path $envPath) {
        . $envPath
    }
}

Import-LocalSigningEnvironment -RepoRoot $repoRoot

if ($KeystorePath) {
    $env:ARISSA_UNITY_KEYSTORE_PATH = [System.IO.Path]::GetFullPath($KeystorePath)
}
if ($KeystorePass) {
    $env:ARISSA_UNITY_KEYSTORE_PASS = $KeystorePass
}
if ($KeyaliasName) {
    $env:ARISSA_UNITY_KEYALIAS_NAME = $KeyaliasName
}
if ($KeyaliasPass) {
    $env:ARISSA_UNITY_KEYALIAS_PASS = $KeyaliasPass
}

if (-not $KeystorePath) {
    $KeystorePath = $env:ARISSA_UNITY_KEYSTORE_PATH
}
if (-not $KeystorePass) {
    $KeystorePass = $env:ARISSA_UNITY_KEYSTORE_PASS
}
if (-not $KeyaliasName) {
    $KeyaliasName = $env:ARISSA_UNITY_KEYALIAS_NAME
}
if (-not $KeyaliasPass) {
    $KeyaliasPass = $env:ARISSA_UNITY_KEYALIAS_PASS
}

& powershell -NoProfile -ExecutionPolicy Bypass -File $validateScript -RepoRoot $repoRoot -RequireSigning
if ($LASTEXITCODE -ne 0) {
    throw "Arissa release validation failed."
}

& powershell -NoProfile -ExecutionPolicy Bypass -File $buildScript `
    -ProjectPath $ProjectPath `
    -UnityExePath $UnityExePath `
    -OutputPath $OutputPath `
    -LogPath $LogPath `
    -ApplicationIdentifier $PackageName `
    -VersionName $VersionName `
    -VersionCode $VersionCode `
    -ProductName $ProductName `
    -CompanyName $CompanyName `
    -KeystorePath $KeystorePath `
    -KeystorePass $KeystorePass `
    -KeyaliasName $KeyaliasName `
    -KeyaliasPass $KeyaliasPass

if ($LASTEXITCODE -ne 0) {
    throw "Arissa release build failed."
}

if ($Install.IsPresent) {
    & powershell -NoProfile -ExecutionPolicy Bypass -File $installScript `
        -ApkPath $OutputPath `
        -PackageName $PackageName `
        -DeviceSerial $DeviceSerial `
        -Launch:$Launch.IsPresent

    if ($LASTEXITCODE -ne 0) {
        throw "Arissa release install failed."
    }
}

Write-Output "Arissa release build completed: $OutputPath"
