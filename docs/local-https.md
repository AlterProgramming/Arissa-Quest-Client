# Local HTTPS on This Machine

## Goal

Make this Windows PC serve the Quest-facing HTTPS origin directly, while the Arissa bridge stays on local HTTP behind it.

## What This Solves

- one stable Quest URL on your Wi-Fi
- local TLS termination on this machine
- no Quest-side Tailscale install

If the Quest is already on your tailnet, this same approach also works without router DNS:

- one stable Quest URL on your tailnet
- local TLS termination on this machine
- no public certificate transparency disclosure for the hostname

## What This Does Not Solve

- DNS publication on your router or local DNS server
- Quest trust of a private CA

Those are separate. The headset must resolve the hostname, and it must trust the presented certificate chain for microphone access to behave like a normal secure origin.

## Generate Local TLS Files

From the repo root:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\generate-local-tls.ps1
```

That writes:

- `.arissa/certs/arissa-local-ca.pem`
- `.arissa/certs/arissa-local-ca-key.pem`
- `.arissa/certs/quest.example.internal.pem`
- `.arissa/certs/quest.example.internal-key.pem`

Use `arissa-local-ca.pem` as the CA certificate you import on Quest. Arissa itself uses `quest.example.internal.pem` and `quest.example.internal-key.pem`.

## Trust the Cert on This PC

For local browser testing on Windows:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install-local-cert.ps1
```

This only affects the Windows trust store on this PC. It does not publish trust to the Quest.

## Optional: Local Hostname on This PC

For local browser testing on this PC only:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\add-local-hostname.ps1 -Address 127.0.0.1
```

This edits the Windows hosts file and typically requires a real Administrator shell. It does not create DNS for the Quest or the rest of your network.

## Start Arissa with Local HTTPS

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-local-quest.ps1 -TlsPort 8788
```

This sets:

- `ARISSA_QUEST_HOSTNAME=quest.example.internal`
- `ARISSA_TLS_PORT=8788`
- `ARISSA_TLS_CERT_PATH=<repo>/.arissa/certs/quest.example.internal.pem`
- `ARISSA_TLS_KEY_PATH=<repo>/.arissa/certs/quest.example.internal-key.pem`

The bridge still listens on `http://localhost:8787`.

## Start Arissa with a Private-CA Tailnet Hostname

If the Quest is connected to Tailscale and you want to avoid publishing the device hostname in public certificate transparency logs, use the machine's tailnet hostname with the private CA:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-tailnet-private-quest.ps1 -GenerateCert
```

That script tries to resolve the machine hostname from `tailscale status --json`, generates the signed server certificate if needed, and starts Arissa with a Quest URL like:

```text
https://device.tailnet.ts.net:8788
```

If auto-detection fails, pass the hostname explicitly:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-tailnet-private-quest.ps1 -Hostname device.tailnet.ts.net -GenerateCert
```

## Network Requirement

Your router or local DNS server must resolve:

```text
quest.example.internal -> this PC's LAN IP
```

Quest cannot use the hostname until that exists.

If you use the tailnet hostname path instead, Quest only needs to be online in Tailscale. No router DNS change is required.

## Trust Requirement

The generated setup uses a private local CA. That is enough for local smoke testing on a desktop once trusted, but it is not the same as a publicly trusted certificate.

For Quest Browser:

- if the certificate chain is trusted, HTTPS behaves like a normal secure origin
- if the certificate chain is not trusted, page load may warn or fail, and microphone access should be assumed blocked
- install `arissa-local-ca.pem` on the headset, not `quest.example.internal.pem`

## Preferred Production-Like Path

If you want Quest to behave cleanly without installing a private CA on the headset, use a certificate chain the headset already trusts. Practically, that means a public CA for a hostname you control, or another HTTPS endpoint whose certificate is already trusted by Quest Browser.
