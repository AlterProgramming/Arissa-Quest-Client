# Quest Smoke Test

## Goal

Verify that a Meta Quest can:

1. reach the Arissa proxy endpoint
2. establish a session handshake
3. keep the session alive
4. send a safe command
5. receive structured output

## Readiness Gates

### Text-only Gate

This is enough to test typed commands:

- the Arissa bridge is running on the PC
- the Quest can reach the dedicated proxy URL aimed at Arissa

### Voice Gate

This is enough to test microphone capture:

- the Arissa proxy URL is reachable over HTTPS
- the Quest browser opens the client from that secure proxy origin
- microphone permission is granted

## Recommended Access Path

Use one HTTPS URL for Quest. That URL can come from this PC hosting TLS directly, or from a separate proxy layer, but the headset-facing URL should be the single address you intend Quest to open.

High-level flow:

1. run the bridge on the PC
2. configure `ARISSA_QUEST_PROXY_URL` to the Quest URL, or set `ARISSA_QUEST_HOSTNAME` plus the TLS certificate paths if this PC hosts HTTPS directly
3. make sure that HTTPS endpoint reaches the local Arissa bridge
4. open the Quest URL in Quest Browser

## Local Commands

### Start the bridge

```powershell
node src/app.js
```

### Start the bridge with a Quest proxy URL

```powershell
$env:ARISSA_QUEST_PROXY_URL='https://quest.example.internal'
node src/app.js
```

### Start the bridge with local HTTPS on this machine

```powershell
$env:ARISSA_QUEST_HOSTNAME='quest.example.internal'
$env:ARISSA_TLS_PORT='443'
$env:ARISSA_TLS_CERT_PATH='C:\certs\arissa.pem'
$env:ARISSA_TLS_KEY_PATH='C:\certs\arissa-key.pem'
node src/app.js
```

### Check bridge-reported access state

```powershell
Invoke-RestMethod http://localhost:8787/health
```

The health payload should report:

- `questAccess.mode = "proxy"`
- `questAccess.preferredUrl = "<your proxy url>"`
- `questAccess.localTls.enabled = true` when this machine is serving HTTPS directly

### Optional: inspect Tailscale readiness

```powershell
Invoke-RestMethod `
  -Method Post `
  -Uri http://localhost:8787/v1/commands `
  -ContentType 'application/json' `
  -Body '{"command":"https-status","source":"manual"}'
```

On some Windows setups, the local Tailscale CLI may still report `NeedsLogin` or require elevated access to read its state. That should not change the proxy-first requirement for Quest itself.

## Quest Steps

1. Turn on the Quest.
2. Make sure it is on the correct Wi-Fi.
3. Open the Quest URL in Quest Browser.
4. Confirm the bridge badge changes to `Connected`.
5. Confirm a session ID appears.
6. Send the `status` command.
7. Confirm the response card renders.

## Expected Good States

- bridge badge: `Connected`
- mic badge:
  - `Mic scaffold ready` or `Recording` on HTTPS
  - `Mic requires HTTPS` on plain HTTP
- session badge: `Session <id>`
- health card: bridge online, heartbeat interval visible, quest access mode set to `proxy`
- timeline: one connect card plus one command completion card

## Fallback Path

Direct bridge access is acceptable for local desktop debugging, but it is not the intended Quest path for v1. For headset use, keep the connection aimed at the Quest HTTPS URL.
