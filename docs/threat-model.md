# Arissa Threat Model

This document is the current security baseline for Arissa.

Arissa is not just a UI. It is a control plane that can read local workspace data, inspect the Quest, start test commands, and coordinate trusted device workflows. That means the real security boundary is the bridge, the transport, and the trust model around approvals, not the visible client surface.

## Scope

This threat model covers the current Arissa prototype:

- the Node bridge under [`src`](../src)
- the Quest/browser client under [`client`](../client)
- the native Unity Quest track under [`unity`](../unity)
- the local HTTPS and Tailscale startup scripts under [`scripts`](../scripts)

It does not assume a hostile internet deployment. It does assume:

- a compromised or buggy client is possible
- the bridge may be exposed beyond localhost by mistake
- the Quest/device trust chain may drift between reboots
- voice input and approval UX are not security controls by themselves

## Protected Assets

The most sensitive things Arissa can currently expose or influence are:

- local workspace files and search results
- local machine command execution through allowed bridge commands
- Quest device state via ADB
- Tailscale serve and connectivity state
- transcripts, session history, and raw command outputs
- trust anchors and TLS material used for Quest HTTPS

## Trust Boundaries

Arissa currently crosses these trust boundaries:

1. `Quest/native client -> bridge`
The client is untrusted until the bridge authenticates it.

2. `bridge -> local machine`
Bridge commands execute with the privileges of the current laptop user.

3. `bridge -> workspace`
Workspace access must treat the configured root as a hard boundary, including symlink/junction handling.

4. `bridge -> Quest / Tailscale`
ADB and Tailscale commands are sensitive control-plane actions, even if they are not arbitrary shell.

5. `speech subsystem -> transcript -> command resolution`
Voice capture is sensitive user data, and intent resolution is not an authorization boundary.

6. `transport / certificate chain -> secure-origin browser features`
HTTPS and CA trust are prerequisites for reliable browser microphone use.

## Current Risk Priorities

### 1. Bridge requests are not strongly authenticated

The bridge currently behaves like an RPC surface with conversational UX on top.

High-risk consequences:

- any reachable client can submit commands
- any reachable client can attempt approval-gated actions
- CORS and UI prompts do not materially protect the bridge

Primary seams:

- [`src/httpServer.js`](../src/httpServer.js)
- [`src/commandRegistry.js`](../src/commandRegistry.js)

Required direction:

- bind to localhost by default
- require request authentication whenever the bridge is reachable through a proxy or tailnet route
- treat every request as untrusted until authenticated

### 2. `approved: true` is only a UX signal today

Approval-gated commands are currently too easy to spoof because the client supplies the approval boolean.

High-risk consequences:

- a compromised client can bypass the visible approval flow
- future voice-driven approvals would inherit the same weakness

Primary seams:

- [`src/httpServer.js`](../src/httpServer.js)
- [`src/commandRegistry.js`](../src/commandRegistry.js)

Required direction:

- replace the boolean flag with a server-minted, session-bound approval token or nonce
- make approval a server-side state transition

### 3. `run-tests` is remote code execution by design

`run-tests` shells into workspace package scripts as the current desktop user. That is acceptable only if the bridge is strongly trusted.

High-risk consequences:

- arbitrary package scripts run as the local user
- a compromised project or client can turn test execution into a general execution path

Primary seam:

- [`src/adapters/testAdapter.js`](../src/adapters/testAdapter.js)

Required direction:

- reduce `run-tests` to an allowlist of known-safe scripts
- or isolate it in a lower-privilege worker
- until then, treat it as high-risk local execution

### 4. Workspace containment is lexical, not canonical

Path checks currently rely on resolved strings and relative-path logic. That is not enough if symlinks, junctions, or other reparse points exist inside the workspace.

High-risk consequences:

- `read-file`, `inspect-path`, and related commands may escape the intended root
- secrets outside the workspace boundary may be disclosed

Primary seams:

- [`src/adapters/workspaceAdapter.js`](../src/adapters/workspaceAdapter.js)
- [`src/adapters/workspaceInspectAdapter.js`](../src/adapters/workspaceInspectAdapter.js)

Required direction:

- canonicalize targets with `realpath`
- explicitly reject escaping symlinks, junctions, and reparse points
- add deny rules for obvious secret locations and credential files

### 5. Transcript and session retention is too broad by default

Arissa currently retains transcripts, raw payloads, and session history in ways that are useful for debugging but too loose for a default regular-mode experience.

Medium-risk consequences:

- local screenshots, logs, or persistence can expose sensitive user speech
- raw JSON and file paths leak beyond the minimum needed surface

Primary seams:

- [`src/sessionStore.js`](../src/sessionStore.js)
- [`src/sessionPersistence.js`](../src/sessionPersistence.js)
- [`unity/Assets/Scripts/Runtime/ArissaBridgeClient.cs`](../unity/Assets/Scripts/Runtime/ArissaBridgeClient.cs)
- [`unity/Assets/Scripts/Runtime/ArissaTerminalSessionController.cs`](../unity/Assets/Scripts/Runtime/ArissaTerminalSessionController.cs)

Required direction:

- keep transcripts ephemeral by default
- redact in regular mode
- reserve raw payload visibility for explicit debug/operator mode
- avoid writing transcripts to disk unless the user explicitly opts in

### 6. Speech capture must fail closed

The native Quest direction is correct, but Android speech APIs can fall back to off-device recognition unless the app explicitly refuses that path.

High-risk consequences:

- unintended remote transcription of sensitive speech
- silent privacy drift between device/OS versions

Primary seam:

- [`unity/Assets/Scripts/Runtime/QuestNativeSpeechBridge.cs`](../unity/Assets/Scripts/Runtime/QuestNativeSpeechBridge.cs)

Required direction:

- prefer on-device recognition only
- if on-device recognition is unavailable, fail closed for v1
- keep voice capture push-to-talk and short-lived

### 7. Transport trust is fragile and mixed

Arissa has working HTTPS paths, but the operational posture is still inconsistent. Browser voice features should never rely on fallback HTTP.

Medium-risk consequences:

- cleartext session traffic can be observed or modified
- the headset may silently fail secure-origin features when trust drifts

Primary seams:

- [`docs/local-https.md`](./local-https.md)
- [`docs/startup-runbook.md`](./startup-runbook.md)
- [`scripts/start-tailnet-private-quest.ps1`](../scripts/start-tailnet-private-quest.ps1)
- [`scripts/generate-local-tls.ps1`](../scripts/generate-local-tls.ps1)

Required direction:

- make Quest/native transport HTTPS-only
- choose one trust strategy for the private path
- avoid mixed "sometimes HTTP, sometimes HTTPS" operator behavior

### 8. Native update/signing policy is not ready yet

The native Unity track is now real enough that signing continuity matters.

Medium-risk consequences:

- unstable update/install behavior across builds
- no trustworthy update story once native iteration becomes regular

Primary seams:

- [`scripts/build-unity-quest.ps1`](../scripts/build-unity-quest.ps1)
- [`scripts/deploy-unity-quest.ps1`](../scripts/deploy-unity-quest.ps1)
- [`docs/unity-deploy.md`](./unity-deploy.md)

Required direction:

- create a Unity keystore and signing policy
- define package/version continuity before relying on repeated installs

## Security Principles For Arissa

These rules should guide future development:

- `UI is not authorization.`
Visible prompts, pretty cards, and voice summaries are not security controls.

- `The bridge must distrust clients by default.`
Quest Browser, the Unity app, and any local desktop page are all clients.

- `Voice is sensitive input, not ambient telemetry.`
Keep it short-lived, local-first, and explicitly bounded.

- `Workspace scope must be real, not cosmetic.`
String-based path checks are not enough.

- `Regular mode should minimize disclosure.`
Debug depth belongs behind an explicit operator surface.

- `Quest-specific hacks should not become core dependencies.`
Prefer portable trust boundaries over shell-specific behavior.

## Immediate Mitigation Queue

This is the recommended order of operations before more feature expansion.

### Queue A: must happen first

1. Add bridge authentication and localhost-by-default binding.
2. Replace `approved: true` with server-issued approval tokens.
3. Restrict or temporarily disable `run-tests` until auth exists.
4. Canonicalize workspace paths and block escaping reparse points.

### Queue B: should happen next

1. Make Quest/native voice strictly on-device for v1.
2. Make transcript retention ephemeral by default.
3. Redact regular-mode responses further and keep raw payloads in operator mode only.
4. Add a documented route/command inventory with auth and approval status.

### Queue C: needed before native rollout becomes routine

1. Define the Unity signing and versioning policy.
2. Tighten deploy scripts with signature/version preflight checks.
3. Collapse startup/trust docs into one canonical operator security path.
4. Add regression tests for hostile workspace symlinks and hostile package scripts.

## Recommended Next Engineering Slice

If the goal is informed progress without stalling the whole project, the best next slice is:

1. implement bridge auth
2. implement server-side approval tokens
3. harden workspace path resolution
4. then resume native voice/session UX work

That sequence addresses the highest blast-radius risks without abandoning the product direction.
