param(
  [string]$CertPath = ""
)

$ErrorActionPreference = "Stop"

$workspaceRoot = Split-Path -Parent $PSScriptRoot

if (-not $CertPath) {
  $CertPath = Join-Path $workspaceRoot ".arissa/certs/arissa-local-ca.pem"
}

if (-not (Test-Path $CertPath)) {
  throw "TLS certificate not found: $CertPath"
}

$certificate = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2($CertPath)
$store = New-Object System.Security.Cryptography.X509Certificates.X509Store("Root", "CurrentUser")
$store.Open([System.Security.Cryptography.X509Certificates.OpenFlags]::ReadWrite)

try {
  $existing = $store.Certificates | Where-Object { $_.Thumbprint -eq $certificate.Thumbprint }
  if (-not $existing) {
    $store.Add($certificate)
  }
} finally {
  $store.Close()
}

Write-Output "installed=true"
Write-Output "subject=$($certificate.Subject)"
Write-Output "thumbprint=$($certificate.Thumbprint)"
Write-Output "store=CurrentUser\\Root"
