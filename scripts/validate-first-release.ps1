param(
    [string]$RepoRoot = (Join-Path $PSScriptRoot ".."),
    [string]$UnityExePath,
    [switch]$RequireSigning
)

$ErrorActionPreference = "Stop"

$resolvedRepoRoot = (Resolve-Path $RepoRoot).Path
$unityRoot = Join-Path $resolvedRepoRoot "unity"
$projectSettingsPath = Join-Path $unityRoot "ProjectSettings\\ProjectSettings.asset"
$projectVersionPath = Join-Path $unityRoot "ProjectSettings\\ProjectVersion.txt"
$scenePath = Join-Path $unityRoot "Assets\\Scenes\\Workbench.unity"
$packageJsonPath = Join-Path $resolvedRepoRoot "package.json"

$failures = [System.Collections.Generic.List[string]]::new()
$warnings = [System.Collections.Generic.List[string]]::new()

function Require-Path {
    param(
        [string]$Path,
        [string]$Message
    )

    if (-not (Test-Path $Path)) {
        $failures.Add($Message)
    }
}

function Get-ProjectSettingValue {
    param(
        [string[]]$Lines,
        [string]$Prefix
    )

    $line = $Lines | Where-Object { $_ -like "$Prefix*" } | Select-Object -First 1
    if (-not $line) {
        return ""
    }

    return ($line -replace "^\s*$([regex]::Escape($Prefix))", "").Trim()
}

function Resolve-UnityExePath {
    param([string]$ExplicitPath)

    if ($ExplicitPath) {
        if (Test-Path $ExplicitPath) {
            return (Resolve-Path $ExplicitPath).Path
        }

        $failures.Add("UnityExePath does not exist: $ExplicitPath")
        return ""
    }

    $defaultHub = "C:\Program Files\Unity\Hub\Editor"
    if (Test-Path $defaultHub) {
        $candidate = Get-ChildItem $defaultHub -Directory |
            Sort-Object Name -Descending |
            ForEach-Object { Join-Path $_.FullName "Editor\\Unity.exe" } |
            Where-Object { Test-Path $_ } |
            Select-Object -First 1

        if ($candidate) {
            return $candidate
        }
    }

    return ""
}

function Import-LocalSigningEnvironment {
    param([string]$RepoRoot)

    $envPath = Join-Path $RepoRoot ".secrets\arissa-release.env.ps1"
    if (Test-Path $envPath) {
        . $envPath
    }
}

Require-Path -Path $packageJsonPath -Message "package.json is missing."
Require-Path -Path $projectSettingsPath -Message "Unity ProjectSettings.asset is missing."
Require-Path -Path $projectVersionPath -Message "Unity ProjectVersion.txt is missing."
Require-Path -Path $scenePath -Message "Assets/Scenes/Workbench.unity is missing."

$packageVersion = ""
if (Test-Path $packageJsonPath) {
    $package = Get-Content $packageJsonPath | ConvertFrom-Json
    $packageVersion = [string]$package.version
    if (-not $packageVersion -or $packageVersion -notmatch '^\d+\.\d+\.\d+$') {
        $failures.Add("package.json version must be a semver string like 0.1.0.")
    }
}

if (Test-Path $projectVersionPath) {
    $projectVersionText = Get-Content $projectVersionPath
    if ($projectVersionText -match 'UnknownUnityVersion') {
        $warnings.Add("Unity ProjectVersion.txt still reports UnknownUnityVersion. Open and save the project in Unity before release.")
    }
}

if (Test-Path $projectSettingsPath) {
    $projectSettingsLines = Get-Content $projectSettingsPath
    $companyName = Get-ProjectSettingValue -Lines $projectSettingsLines -Prefix '  companyName:'
    $productName = Get-ProjectSettingValue -Lines $projectSettingsLines -Prefix '  productName:'
    $bundleVersion = Get-ProjectSettingValue -Lines $projectSettingsLines -Prefix '  bundleVersion:'
    $androidBundleVersionCode = Get-ProjectSettingValue -Lines $projectSettingsLines -Prefix '  AndroidBundleVersionCode:'

    if ($companyName -eq 'DefaultCompany') {
        $failures.Add("Unity companyName is still DefaultCompany.")
    }

    if ($productName -like 'ArissaUnitySeed-*') {
        $failures.Add("Unity productName is still the generated seed placeholder.")
    }

    if ($bundleVersion -and $packageVersion -and $bundleVersion -ne $packageVersion) {
        $warnings.Add("Unity bundleVersion ($bundleVersion) does not match package.json version ($packageVersion). The release build script can override this, but set it intentionally.")
    }

    if (-not ($androidBundleVersionCode -as [int])) {
        $warnings.Add("Unity AndroidBundleVersionCode does not parse as a positive integer.")
    }
}

$unityExe = Resolve-UnityExePath -ExplicitPath $UnityExePath
if (-not $unityExe) {
    $warnings.Add("Unity editor was not found locally. Release validation cannot confirm Android build support.")
} else {
    $editorRoot = Split-Path $unityExe -Parent
    $androidPlayerPath = Join-Path $editorRoot "Data\\PlaybackEngines\\AndroidPlayer"
    if (-not (Test-Path $androidPlayerPath)) {
        $failures.Add("Android Build Support is not installed for $unityExe.")
    }
}

if ($RequireSigning.IsPresent) {
    Import-LocalSigningEnvironment -RepoRoot $resolvedRepoRoot

    foreach ($setting in @(
        "ARISSA_UNITY_KEYSTORE_PATH",
        "ARISSA_UNITY_KEYSTORE_PASS",
        "ARISSA_UNITY_KEYALIAS_NAME",
        "ARISSA_UNITY_KEYALIAS_PASS"
    )) {
        $settingValue = [Environment]::GetEnvironmentVariable($setting)
        if (-not $settingValue) {
            $failures.Add("Missing required signing environment variable $setting.")
        }
    }

    $keystorePath = [Environment]::GetEnvironmentVariable("ARISSA_UNITY_KEYSTORE_PATH")
    if ($keystorePath -and -not (Test-Path $keystorePath)) {
        $failures.Add("ARISSA_UNITY_KEYSTORE_PATH does not point to an existing file.")
    }
}

Write-Output "Arissa first-release validation"
Write-Output "repo: $resolvedRepoRoot"

if ($warnings.Count -gt 0) {
    Write-Output ""
    Write-Output "Warnings:"
    foreach ($warning in $warnings) {
        Write-Output "- $warning"
    }
}

if ($failures.Count -gt 0) {
    Write-Output ""
    Write-Output "Failures:"
    foreach ($failure in $failures) {
        Write-Output "- $failure"
    }

    exit 1
}

Write-Output ""
Write-Output "Release validation passed."
