# Arissa

Arissa is a Quest-first developer control plane: you wear the headset, issue commands by voice or text, and a local bridge service handles development workflows on your machine with explicit safety boundaries.

Quest access is HTTPS-first. The headset should use one stable browser URL for Arissa, not the raw bridge port.
For private development, the cleanest shape is for this machine to serve HTTPS while the bridge stays on local HTTP for tooling. If the Quest is already on your tailnet, keep the route private and use the device's `*.ts.net` hostname with a private CA instead of publishing public HTTPS certificates.
By default, the bridge binds to `127.0.0.1`. Enable request authentication when you want the process to reject unauthenticated calls.

## V1 Outcome

Version 1 is intentionally narrow:

- Connect to a local Arissa bridge from a Meta Quest browser experience.
- Reach Arissa from a Meta Quest browser experience through a dedicated proxy URL.
- Send voice or text commands to a local orchestration service.
- Route commands through an allowlisted tool registry instead of raw shell access.
- Return structured status, summaries, and follow-up prompts that can be rendered in an immersive UI.

V1 is not a full metaverse platform, a general autonomous agent, or a native Quest app.

## Current Scaffold

This repository starts with:

- a targeted product and architecture plan in [`docs/v1-plan.md`](docs/v1-plan.md)
- a technical architecture note in [`docs/architecture.md`](docs/architecture.md)
- a current security baseline in [`docs/threat-model.md`](docs/threat-model.md)
- a dependency-free Node bridge skeleton in [`src`](src)
- a Quest browser client slice in [`client`](client)

The bridge currently exposes:

- `GET /`
- `GET /health`
- `POST /v1/connect`
- `GET /v1/commands`
- `POST /v1/commands`
- `POST /v1/voice`
- `GET /v1/sessions`
- `POST /v1/sessions`
- `GET /v1/sessions/:sessionId`
- `POST /v1/sessions/:sessionId/voice`
- `POST /v1/sessions/:sessionId/heartbeat`
- `GET /v1/events` and `GET /v1/sessions/:sessionId/events` for SSE updates

The command registry currently includes:

- safe: `status`, `projects`, `project-summary`, `workspace-overview`, `inspect-path`, `find-path`, `list-dir`, `read-file`, `search`, `plan`, `quest-status`, `quest-files`, `https-status`, `git-status`, `session-summary`
- approval-gated: `https-publish`, `run-tests`

For a machine-readable route and command inventory, including bridge auth, session context, approval gating, and intended exposure, see [`docs/route-command-inventory.md`](docs/route-command-inventory.md).

Voice intake is transcript-first in v1: the client posts a transcript to `POST /v1/voice` or `POST /v1/sessions/:sessionId/voice`, the bridge resolves it against the explicit allowlist, and the session timeline records receipt, resolution, and approval state.

## Quick Start

Use Node 20 or newer.

```powershell
node src/app.js
```

Run the built-in test suite with:

```powershell
npm test
```

Optional environment variables:

- `ARISSA_PORT` defaults to `8787`
- `ARISSA_BIND_HOST` defaults to `127.0.0.1`
- `ARISSA_HEARTBEAT_INTERVAL_MS` defaults to `15000`
- `ARISSA_WORKSPACE_ROOT` defaults to the current working directory
- `ARISSA_ALLOWED_ORIGIN` defaults to `*`
- `ARISSA_CLIENT_ROOT` defaults to `<workspaceRoot>/client`
- `ARISSA_SESSION_STORE_PATH` defaults to `<workspaceRoot>/.arissa/sessions.json`
- `ARISSA_BRIDGE_TOKEN` enables request authentication with `Authorization: Bearer <token>` or `X-Arissa-Token: <token>`
- `ARISSA_QUEST_PROXY_URL` sets the preferred Quest-facing proxy URL
- `ARISSA_PUBLIC_BASE_URL` is accepted as a legacy alias for `ARISSA_QUEST_PROXY_URL`
- `ARISSA_QUEST_HOSTNAME` sets the local HTTPS hostname Arissa should advertise when TLS is enabled
- `ARISSA_TLS_PORT` defaults to `8788`
- `ARISSA_TLS_CERT_PATH` points to the Quest-facing TLS certificate PEM
- `ARISSA_TLS_KEY_PATH` points to the Quest-facing TLS private key PEM
- `ARISSA_ADB_BIN` optionally points to a specific `adb` executable
- `ARISSA_ADB_ARGS` optionally adds fixed arguments before bridge-managed `adb` commands

Helper scripts:

- `scripts/generate-local-tls.ps1` creates a local CA plus a signed server certificate for a local Quest hostname
- `scripts/start-local-quest.ps1` starts Arissa with local HTTPS environment variables set for this machine
- `scripts/start-tailnet-private-quest.ps1` starts Arissa on a private-CA HTTPS URL using the machine's Tailscale hostname
- `scripts/install-local-cert.ps1` installs the generated local CA into `CurrentUser\Root` on this PC
- `scripts/add-local-hostname.ps1` adds a Windows hosts entry for local desktop testing on this PC

Example command request:

```powershell
Invoke-RestMethod `
  -Method Post `
  -Uri http://localhost:8787/v1/commands `
  -ContentType 'application/json' `
  -Body '{"command":"status","source":"manual"}'
```

Approval-gated commands now use a bridge-issued approval token:

```powershell
$approval = Invoke-RestMethod `
  -Method Post `
  -Uri http://localhost:8787/v1/commands `
  -ContentType 'application/json' `
  -Body '{"command":"run-tests","source":"manual"}'

Invoke-RestMethod `
  -Method Post `
  -Uri http://localhost:8787/v1/commands `
  -ContentType 'application/json' `
  -Body (@{
    command = 'run-tests'
    source = 'manual'
    approvalToken = $approval.approvalToken
    approvalNonce = $approval.approvalNonce
  } | ConvertTo-Json)
```

To connect from Quest, open the dedicated HTTPS URL in the headset browser. If a top-level `client/` directory exists, the bridge serves it automatically. Otherwise, the root page still shows live bridge status and API routes for local setup work.

For local-only setup on this PC:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\generate-local-tls.ps1
powershell -ExecutionPolicy Bypass -File .\scripts\start-local-quest.ps1 -TlsPort 8788
```

This produces a private local CA and a signed server certificate for `quest.example.internal`. Desktop browsers can trust the CA on this PC, and Quest Browser will only treat Arissa as trusted if that CA is trusted on the headset. Without that trust, the page may still load behind a certificate warning, but microphone access remains unreliable or blocked.

For a private tailnet route without public certificate transparency logs:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-tailnet-private-quest.ps1 -GenerateCert
```

That path reuses the same private CA but signs the certificate for this machine's Tailscale hostname, such as `device.tailnet.ts.net`. The Quest already knows how to resolve that hostname while it is on the tailnet, so router DNS is not required. The remaining trust requirement is the same: install `arissa-local-ca.pem` on the Quest so the headset accepts the certificate chain.

## Repo Layout

```text
client/               Quest browser client and local static server
docs/                  product and architecture planning
src/app.js             process entrypoint
src/httpServer.js      HTTP API, static hosting, and SSE transport
src/commandRegistry.js safe command routing
src/sessionStore.js    file-backed session state and event bus
src/adapters/          local machine adapters
src/providers/         AI and transcription provider seams
```

## Immediate Next Build Steps

1. Replace the mock providers with real transcription and assistant integrations.
2. Harden the dedicated Quest proxy path and secure-origin deployment flow.
3. Add richer workspace-aware adapters for logs, summaries, and failure follow-up.
4. Add response compression and presentation tuned for headset reading at longer session lengths.

## Quest Client

The first client slice lives in [`client/index.html`](client/index.html) and can be served locally with:

```powershell
node client/serve.mjs
```

Then open `http://localhost:4173` on the development machine for local work. If the client is served by the bridge itself behind the Quest proxy, it will default to the current origin automatically. If you serve it separately, local tooling may use the bridge URL, but Quest should open the dedicated proxy URL instead of the raw bridge port.

The Quest client now maintains:

- a persistent `deviceId`
- a resumable `sessionId`
- a `POST /v1/connect` handshake
- a heartbeat loop to `POST /v1/sessions/:sessionId/heartbeat`
- a session event stream via SSE
- an explicit approval toggle for risky commands
- preset command chips and focus-jump controls in the dock for lower-typing Quest use
- a session-scoped voice intake endpoint for transcript-based command routing

Bridge sessions now persist to `.arissa/sessions.json` by default, so reconnect can survive a bridge restart as long as the workspace root stays stable.

Microphone capture is scaffolded in the UI, but browser audio capture requires a secure context. The intended Quest path is a dedicated HTTPS URL configured via `ARISSA_QUEST_PROXY_URL`, or derived from `ARISSA_QUEST_HOSTNAME` plus the local TLS certificate settings when this PC hosts HTTPS directly. If you use the private-CA tailnet path, Quest should open the HTTPS `*.ts.net` URL only after the local Arissa CA is trusted on the headset.

When Developer Mode and USB debugging are enabled, Arissa can also inspect the connected headset through ADB. The first read-only device commands are `quest-status` and `quest-files`, which let the bridge confirm headset authorization and list remote paths such as `/sdcard/Download`.

The first read-only coding commands are also available through the bridge:

- `project-summary` to get a one-shot project briefing with package metadata, top entries, and git context when available
- `inspect-path` to open either a directory or a file preview without switching commands first
- `list-dir` to inspect directories inside the workspace
- `workspace-overview` to get a compact project summary with package metadata
- `find-path` to jump to file names without typing full paths
- `read-file` to pull UTF-8 file content with optional line ranges
- `search` to run ripgrep-backed text search inside the workspace
- `session-summary` to reorient on the current or selected Quest session

For an evolving note on Quest interaction and debugging paths, see [`docs/interaction-modes.md`](docs/interaction-modes.md). For the repeatable reboot and reconnect flow, see [`docs/startup-runbook.md`](docs/startup-runbook.md).
For the current threat posture and mitigation order, see [`docs/threat-model.md`](docs/threat-model.md).
For bridge authentication and localhost binding, see [`docs/bridge-auth.md`](docs/bridge-auth.md).
For the first signed native release path, see [`docs/first-release.md`](docs/first-release.md).

The native Quest track now has a terminal-first scene contract in [`docs/unity-terminal-scene-contract.md`](docs/unity-terminal-scene-contract.md), with runtime scaffolding under [`unity/Assets/Scripts/Runtime`](unity/Assets/Scripts/Runtime).
