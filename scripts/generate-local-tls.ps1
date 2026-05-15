param(
  [string]$Hostname = "quest.example.internal",
  [string]$OutputDir = ".arissa/certs",
  [int]$Days = 365,
  [int]$CaDays = 3650
)

$ErrorActionPreference = "Stop"

$workspaceRoot = Split-Path -Parent $PSScriptRoot
$resolvedOutputDir = Join-Path $workspaceRoot $OutputDir
$openssl = "C:\Program Files\Git\mingw64\bin\openssl.exe"

if (-not (Test-Path $openssl)) {
  throw "OpenSSL was not found at $openssl"
}

New-Item -ItemType Directory -Force -Path $resolvedOutputDir | Out-Null

$safeHostname = $Hostname -replace '[^a-zA-Z0-9.-]', '_'
$caKeyPath = Join-Path $resolvedOutputDir "arissa-local-ca-key.pem"
$caCertPath = Join-Path $resolvedOutputDir "arissa-local-ca.pem"
$serverKeyPath = Join-Path $resolvedOutputDir "$Hostname-key.pem"
$serverCsrPath = Join-Path $resolvedOutputDir "$Hostname.csr"
$serverCertPath = Join-Path $resolvedOutputDir "$Hostname.pem"
$serialPath = Join-Path $resolvedOutputDir "arissa-local-ca.srl"
$caConfigPath = Join-Path $resolvedOutputDir "openssl-ca-$safeHostname.cnf"
$serverConfigPath = Join-Path $resolvedOutputDir "openssl-server-$safeHostname.cnf"

@"
[req]
default_bits = 4096
prompt = no
default_md = sha256
x509_extensions = v3_ca
distinguished_name = req_distinguished_name

[req_distinguished_name]
CN = Arissa Local Root CA

[v3_ca]
basicConstraints = critical, CA:true
keyUsage = critical, keyCertSign, cRLSign
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid:always,issuer
"@ | Set-Content -Path $caConfigPath -Encoding ascii

@"
[req]
default_bits = 2048
prompt = no
default_md = sha256
distinguished_name = req_distinguished_name
req_extensions = v3_req

[req_distinguished_name]
CN = $Hostname

[v3_req]
basicConstraints = CA:false
keyUsage = critical, digitalSignature, keyEncipherment
extendedKeyUsage = serverAuth
subjectAltName = @alt_names

[alt_names]
DNS.1 = $Hostname
"@ | Set-Content -Path $serverConfigPath -Encoding ascii

if (-not (Test-Path $caKeyPath) -or -not (Test-Path $caCertPath)) {
  & $openssl req `
    -x509 `
    -nodes `
    -days $CaDays `
    -newkey rsa:4096 `
    -keyout $caKeyPath `
    -out $caCertPath `
    -config $caConfigPath | Out-Null
}

& $openssl req `
  -nodes `
  -newkey rsa:2048 `
  -keyout $serverKeyPath `
  -out $serverCsrPath `
  -config $serverConfigPath | Out-Null

& $openssl x509 `
  -req `
  -days $Days `
  -in $serverCsrPath `
  -CA $caCertPath `
  -CAkey $caKeyPath `
  -CAcreateserial `
  -CAserial $serialPath `
  -out $serverCertPath `
  -extensions v3_req `
  -extfile $serverConfigPath | Out-Null

Remove-Item $serverCsrPath -Force -ErrorAction SilentlyContinue

Write-Output "hostname=$Hostname"
Write-Output "ca_cert=$caCertPath"
Write-Output "ca_key=$caKeyPath"
Write-Output "server_cert=$serverCertPath"
Write-Output "server_key=$serverKeyPath"
Write-Output "note=Install the CA certificate on Quest, not the server certificate."
