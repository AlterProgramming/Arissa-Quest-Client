param(
    [string]$ProjectPath = (Join-Path $PSScriptRoot "..\\unity"),
    [string]$UnityExePath,
    [string]$OutputPath = (Join-Path $PSScriptRoot "..\\unity\\Builds\\Quest\\Arissa.apk"),
    [string]$LogPath = (Join-Path $PSScriptRoot "..\\unity\\Builds\\Quest\\unity-build.log"),
    [string]$ApplicationIdentifier = "com.arissa.client",
    [string]$VersionName = "0.1.0",
    [int]$VersionCode = 1,
    [string]$ProductName = "Arissa",
    [string]$CompanyName = "Arissa",
    [string]$JdkPath,
    [string]$KeystorePath,
    [string]$KeystorePass,
    [string]$KeyaliasName,
    [string]$KeyaliasPass
)

$ErrorActionPreference = "Stop"

function Resolve-UnityExePath {
    param([string]$ExplicitPath)

    if ($ExplicitPath) {
        return (Resolve-Path $ExplicitPath).Path
    }

    $defaultHub = "C:\Program Files\Unity\Hub\Editor"
    if (Test-Path $defaultHub) {
        $candidate = Get-ChildItem $defaultHub -Directory |
            Sort-Object Name -Descending |
            ForEach-Object { Join-Path $_.FullName "Editor\Unity.exe" } |
            Where-Object { Test-Path $_ } |
            Select-Object -First 1

        if ($candidate) {
            return $candidate
        }
    }

    throw "Unity Editor was not found. Install Unity Hub + a 2022.3 LTS editor, or pass -UnityExePath explicitly."
}

function Assert-AndroidBuildSupport {
    param([string]$UnityExe)

    $editorRoot = Split-Path $UnityExe -Parent
    $androidPlayerPath = Join-Path $editorRoot "Data\\PlaybackEngines\\AndroidPlayer"
    if (-not (Test-Path $androidPlayerPath)) {
        throw "Android Build Support is not installed for '$UnityExe'. Add Android Build Support, Android SDK & NDK Tools, and OpenJDK in Unity Hub first."
    }
}

function Resolve-JdkPath {
    param(
        [string]$ExplicitPath,
        [string]$UnityExe
    )

    $candidates = @()
    if ($ExplicitPath) {
        $candidates += $ExplicitPath
    }

    $editorRoot = Split-Path $UnityExe -Parent
    $candidates += (Join-Path $editorRoot "Data\\PlaybackEngines\\AndroidPlayer\\OpenJDK")
    $candidates += "C:\Program Files\JetBrains\PyCharm 2024.3.1.1\jbr"
    $candidates += "C:\Program Files\JetBrains\RustRover 2025.1.3\jbr"
    $candidates += "C:\Program Files\Java\latest"
    $candidates += "C:\Program Files\Java\jdk-25.0.2"

    foreach ($candidate in $candidates) {
        if (-not $candidate) {
            continue
        }

        $resolved = [System.IO.Path]::GetFullPath($candidate)
        if (Test-Path (Join-Path $resolved "bin\\java.exe")) {
            return $resolved
        }
    }

    throw "A usable JDK was not found. Install Unity OpenJDK or pass -JdkPath explicitly."
}

function Import-LocalSigningEnvironment {
    param([string]$RepoRoot)

    $envPath = Join-Path $RepoRoot ".secrets\arissa-release.env.ps1"
    if (Test-Path $envPath) {
        . $envPath
    }
}

function Resolve-GeneratedApkPath {
    param(
        [string]$ProjectPath,
        [string]$ExpectedOutputPath
    )

    if (Test-Path $ExpectedOutputPath) {
        return (Resolve-Path $ExpectedOutputPath).Path
    }

    $gradleOutputRoot = Join-Path $ProjectPath "Library\Bee\Android\Prj\IL2CPP\Gradle\launcher\build\outputs\apk"
    if (-not (Test-Path $gradleOutputRoot)) {
        return $null
    }

    $generatedApk = Get-ChildItem -LiteralPath $gradleOutputRoot -Recurse -File -Filter "*.apk" |
        Sort-Object LastWriteTime -Descending |
        Select-Object -First 1

    if ($generatedApk) {
        return $generatedApk.FullName
    }

    return $null
}

$resolvedProjectPath = (Resolve-Path $ProjectPath).Path
$projectSettingsPath = Join-Path $resolvedProjectPath "ProjectSettings\ProjectSettings.asset"
if (-not (Test-Path $projectSettingsPath)) {
    throw "Unity project settings were not found at '$projectSettingsPath'. The repo currently contains runtime scaffolding only; create/open a real Unity project at '$resolvedProjectPath' first."
}

$repoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Import-LocalSigningEnvironment -RepoRoot $repoRoot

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

$unityExe = Resolve-UnityExePath -ExplicitPath $UnityExePath
Assert-AndroidBuildSupport -UnityExe $unityExe
$resolvedOutputPath = [System.IO.Path]::GetFullPath($OutputPath)
$resolvedLogPath = [System.IO.Path]::GetFullPath($LogPath)

New-Item -ItemType Directory -Force -Path ([System.IO.Path]::GetDirectoryName($resolvedOutputPath)) | Out-Null
New-Item -ItemType Directory -Force -Path ([System.IO.Path]::GetDirectoryName($resolvedLogPath)) | Out-Null

$env:ARISSA_UNITY_BUILD_OUTPUT = $resolvedOutputPath
$env:ARISSA_UNITY_APPLICATION_IDENTIFIER = $ApplicationIdentifier
$env:ARISSA_UNITY_VERSION_NAME = $VersionName
$env:ARISSA_UNITY_VERSION_CODE = [string]$VersionCode
$env:ARISSA_UNITY_PRODUCT_NAME = $ProductName
$env:ARISSA_UNITY_COMPANY_NAME = $CompanyName
$env:ARISSA_UNITY_JDK_PATH = Resolve-JdkPath -ExplicitPath $JdkPath -UnityExe $unityExe

if ($KeystorePath) {
    if (-not $KeystorePass -or -not $KeyaliasName -or -not $KeyaliasPass) {
        throw "Keystore release builds require -KeystorePass, -KeyaliasName, and -KeyaliasPass."
    }

    $env:ARISSA_UNITY_KEYSTORE_PATH = [System.IO.Path]::GetFullPath($KeystorePath)
    $env:ARISSA_UNITY_KEYSTORE_PASS = $KeystorePass
    $env:ARISSA_UNITY_KEYALIAS_NAME = $KeyaliasName
    $env:ARISSA_UNITY_KEYALIAS_PASS = $KeyaliasPass
}

& $unityExe `
    -batchmode `
    -quit `
    -projectPath $resolvedProjectPath `
    -executeMethod Arissa.UnityClient.Editor.BuildArissaQuest.PerformBuild `
    -logFile $resolvedLogPath

if ($LASTEXITCODE -ne 0) {
    throw "Unity build failed. Check '$resolvedLogPath' for details."
}

$generatedApkPath = Resolve-GeneratedApkPath -ProjectPath $resolvedProjectPath -ExpectedOutputPath $resolvedOutputPath
if (-not $generatedApkPath) {
    throw "Unity build completed but no APK was found at '$resolvedOutputPath' or under the generated Gradle APK output tree."
}

if ($generatedApkPath -ne $resolvedOutputPath) {
    Copy-Item -LiteralPath $generatedApkPath -Destination $resolvedOutputPath -Force
    Write-Output "Copied Unity-generated APK to requested output: $resolvedOutputPath"
}

Write-Output "Arissa Quest build completed: $resolvedOutputPath"
