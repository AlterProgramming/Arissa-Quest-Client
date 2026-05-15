param(
  [string]$Hostname = "quest.example.internal",
  [string]$Address = "127.0.0.1"
)

$ErrorActionPreference = "Stop"

$hostsPath = "C:\Windows\System32\drivers\etc\hosts"
$entry = "$Address`t$Hostname"
$content = Get-Content -Path $hostsPath -ErrorAction Stop

if ($content -contains $entry) {
  Write-Output "updated=false"
  Write-Output "entry=$entry"
  exit 0
}

Add-Content -Path $hostsPath -Value $entry

Write-Output "updated=true"
Write-Output "entry=$entry"
