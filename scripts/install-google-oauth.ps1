param(
  [string]$DownloadsPath = (Join-Path $env:USERPROFILE "Downloads"),
  [string]$ProjectId = "example-project-123456",
  [string]$DestinationDir = (Join-Path (Split-Path -Parent $PSScriptRoot) ".secrets\google-oauth"),
  [ValidateSet('production', 'debug')]
  [string]$BuildVariant = "production",
  [switch]$Overwrite
)

$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot

if (-not (Test-Path $DownloadsPath)) {
  throw "Downloads folder not found: $DownloadsPath"
}

New-Item -ItemType Directory -Force -Path $DestinationDir | Out-Null

$oauthFiles = Get-ChildItem -LiteralPath $DownloadsPath -File -Filter "client_secret_*.json" |
  ForEach-Object {
    try {
      $json = Get-Content -LiteralPath $_.FullName -Raw | ConvertFrom-Json
    } catch {
      return $null
    }

    $client = $json.installed
    if (-not $client) {
      return $null
    }

    if ($client.project_id -ne $ProjectId) {
      return $null
    }

    [pscustomobject]@{
      Path = $_.FullName
      Name = $_.Name
      LastWriteTime = $_.LastWriteTime
      ClientId = [string]$client.client_id
      ProjectId = [string]$client.project_id
    }
  } | Where-Object { $_ -ne $null } | Sort-Object LastWriteTime -Descending

if ($oauthFiles.Count -lt 2) {
  throw "Expected at least two Google OAuth client JSON files for project '$ProjectId' in $DownloadsPath."
}

$debugSource = $oauthFiles[0]
$productionSource = $oauthFiles[1]

$debugDestination = Join-Path $DestinationDir "arissa-google-oauth-debug.json"
$productionDestination = Join-Path $DestinationDir "arissa-google-oauth-production.json"
$envPath = Join-Path $DestinationDir "arissa-google-oauth.env.ps1"
$resourcePath = Join-Path $repoRoot "unity\Assets\Resources\ArissaGoogleOAuthConfig.json"

if (((Test-Path $debugDestination) -or (Test-Path $productionDestination) -or (Test-Path $envPath)) -and -not $Overwrite.IsPresent) {
  throw "Google OAuth setup already exists in $DestinationDir. Re-run with -Overwrite to replace it."
}

Copy-Item -LiteralPath $debugSource.Path -Destination $debugDestination -Force
Copy-Item -LiteralPath $productionSource.Path -Destination $productionDestination -Force

$envTemplate = @'
$env:ARISSA_GOOGLE_OAUTH_PROJECT_ID = '{0}'
$env:ARISSA_GOOGLE_OAUTH_DEBUG_CLIENT_ID = '{1}'
$env:ARISSA_GOOGLE_OAUTH_DEBUG_JSON_PATH = '{2}'
$env:ARISSA_GOOGLE_OAUTH_PRODUCTION_CLIENT_ID = '{3}'
$env:ARISSA_GOOGLE_OAUTH_PRODUCTION_JSON_PATH = '{4}'
$env:ARISSA_GOOGLE_OAUTH_BUILD_VARIANT = '{5}'
'@

$envTemplate = [string]::Format(
  $envTemplate,
  $ProjectId,
  $debugSource.ClientId,
  $debugDestination,
  $productionSource.ClientId,
  $productionDestination,
  $BuildVariant)

$envTemplate | Set-Content -LiteralPath $envPath -Encoding ascii

New-Item -ItemType Directory -Force -Path (Split-Path -Parent $resourcePath) | Out-Null

$resourcePayload = [ordered]@{
  projectId = $ProjectId
  buildVariant = $BuildVariant
  debugClientId = $debugSource.ClientId
  productionClientId = $productionSource.ClientId
}

$resourcePayload | ConvertTo-Json -Depth 4 | Set-Content -LiteralPath $resourcePath -Encoding utf8

Write-Output "project_id=$ProjectId"
Write-Output "build_variant=$BuildVariant"
Write-Output "debug_client_id=$($debugSource.ClientId)"
Write-Output "debug_json=$debugDestination"
Write-Output "production_client_id=$($productionSource.ClientId)"
Write-Output "production_json=$productionDestination"
Write-Output "env_file=$envPath"
Write-Output "resource_file=$resourcePath"
