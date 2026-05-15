param(
  [string]$Hostname = "",
  [int]$BridgePort = 8786,
  [int]$TlsPort = 8788,
  [switch]$GenerateCert
)

$ErrorActionPreference = "Stop"

$workspaceRoot = Split-Path -Parent $PSScriptRoot
$tailscale = "C:\Program Files\Tailscale\tailscale.exe"
$node = "C:\Program Files\nodejs\node.exe"

function Resolve-QuestHostname {
  param([string]$ExplicitHostname)

  if ($ExplicitHostname) {
    return $ExplicitHostname.Trim().TrimEnd('.')
  }

  if ($env:ARISSA_QUEST_HOSTNAME) {
    return $env:ARISSA_QUEST_HOSTNAME.Trim().TrimEnd('.')
  }

  if (Test-Path $tailscale) {
    try {
      $status = & $tailscale status --json 2>$null | ConvertFrom-Json
      $dnsName = $status.Self.DNSName
      if ($dnsName) {
        return $dnsName.Trim().TrimEnd('.')
      }
    } catch {
      # Fall through to the explicit guidance below.
    }
  }

  throw "Unable to resolve a Quest HTTPS hostname automatically. Pass -Hostname <quest-hostname.example> or set ARISSA_QUEST_HOSTNAME first."
}

$resolvedHostname = Resolve-QuestHostname -ExplicitHostname $Hostname
$certPath = Join-Path $workspaceRoot ".arissa/certs/$resolvedHostname.pem"
$keyPath = Join-Path $workspaceRoot ".arissa/certs/$resolvedHostname-key.pem"

Write-Output "Starting tailnet-private Quest path"
Write-Output "hostname=$resolvedHostname"
Write-Output "bridge_port=$BridgePort"
Write-Output "tls_port=$TlsPort"

if ($GenerateCert -or -not (Test-Path $certPath) -or -not (Test-Path $keyPath)) {
  Write-Output "Generating local TLS material for $resolvedHostname"
  & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $workspaceRoot "scripts/generate-local-tls.ps1") -Hostname $resolvedHostname
}

if (-not (Test-Path $certPath)) {
  throw "TLS certificate not found: $certPath. Re-run with -GenerateCert or pass -Hostname explicitly."
}

if (-not (Test-Path $keyPath)) {
  throw "TLS key not found: $keyPath. Re-run with -GenerateCert or pass -Hostname explicitly."
}

$env:ARISSA_QUEST_HOSTNAME = $resolvedHostname
$env:ARISSA_PORT = "$BridgePort"
$env:ARISSA_TLS_PORT = "$TlsPort"
$env:ARISSA_TLS_CERT_PATH = $certPath
$env:ARISSA_TLS_KEY_PATH = $keyPath

Write-Output "hostname=$resolvedHostname"
Write-Output "bridge_port=$BridgePort"
Write-Output "tls_port=$TlsPort"
Write-Output "cert_path=$certPath"
Write-Output "key_path=$keyPath"
Write-Output "ca_path=$(Join-Path $workspaceRoot '.arissa/certs/arissa-local-ca.pem')"
Write-Output "quest_url=https://$resolvedHostname`:$TlsPort"

& $node (Join-Path $workspaceRoot "src/app.js")
