param(
  [string]$Hostname = "quest.example.internal",
  [int]$TlsPort = 8788,
  [string]$CertPath = "",
  [string]$KeyPath = ""
)

$ErrorActionPreference = "Stop"

$workspaceRoot = Split-Path -Parent $PSScriptRoot
$defaultCertPath = Join-Path $workspaceRoot ".arissa/certs/$Hostname.pem"
$defaultKeyPath = Join-Path $workspaceRoot ".arissa/certs/$Hostname-key.pem"

Write-Output "Starting local Quest HTTPS path"
Write-Output "hostname=$Hostname"
Write-Output "tls_port=$TlsPort"

if (-not $CertPath) {
  $CertPath = $defaultCertPath
}

if (-not $KeyPath) {
  $KeyPath = $defaultKeyPath
}

if (-not (Test-Path $CertPath)) {
  throw "TLS certificate not found: $CertPath. Generate it first or pass -CertPath."
}

if (-not (Test-Path $KeyPath)) {
  throw "TLS key not found: $KeyPath. Generate it first or pass -KeyPath."
}

$env:ARISSA_QUEST_HOSTNAME = $Hostname
$env:ARISSA_TLS_PORT = "$TlsPort"
$env:ARISSA_TLS_CERT_PATH = $CertPath
$env:ARISSA_TLS_KEY_PATH = $KeyPath

Write-Output "cert_path=$CertPath"
Write-Output "key_path=$KeyPath"
Write-Output "quest_url=https://$Hostname`:$TlsPort"

& "C:\Program Files\nodejs\node.exe" (Join-Path $workspaceRoot "src/app.js")
