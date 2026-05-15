# Arissa V1 Plan

## Product Thesis

Arissa should make development feel spatial and conversational on Meta Quest without trying to solve full-world immersion in the first release. The first useful product is a headset-accessible command surface for developer workflows, backed by a local machine bridge with explicit safety controls.

## V1 Definition

By the end of v1, a user should be able to:

1. Open an Arissa client from Meta Quest.
2. Speak or type a command such as "show project status", "run tests for this repo", or "summarize the last failure".
3. Reach the bridge through a dedicated Quest proxy, then have the command transcribed, interpreted, and routed through a safe command registry on the local development machine.
4. Receive a structured response in the headset, with confirmation required for risky actions.

## Target Users

- Solo developer using a Meta Quest as an immersive workstation layer.
- Early builder comfortable with local setup and experimental interaction loops.

## Non-Goals For V1

- Fully native Quest application.
- Open-ended shell execution without safety policy.
- General desktop replacement.
- Multi-user collaboration world.
- Photorealistic or high-fidelity 3D metaverse environment.

## Product Shape

V1 should be a three-part system:

1. `Quest Client`
   A web-based client opened in the Quest browser. It handles push-to-talk, text fallback, session history, and response rendering.
2. `Local Bridge`
   A service running on the development machine. It exposes HTTP endpoints and a simple event stream, manages sessions, and connects the client to local tooling.
3. `Command Orchestrator`
   A safety-first layer that maps user intent to explicit tools such as repo discovery, test execution, git status, file inspection, and AI summarization.

## Recommended Technical Decisions

### 1. Use a browser client first

This keeps v1 reachable. A native Quest app adds deployment, SDK, and device-iteration complexity before the core loop is proven.

### 2. Prefer explicit commands over arbitrary shell

The experience only becomes trustworthy if the system can explain what it is about to do and ask for confirmation when needed.

### 3. Treat speech-to-text and assistant logic as replaceable providers

You may want local models later for privacy or latency, but v1 should not lock into one provider.

### 4. Keep the "metaverse" layer thin in v1

Use spatial presentation and ambient UI, but keep the core value on fast command execution and feedback.

## V1 Backlog

### Phase 0: Foundations

- Create repo, architecture docs, and bridge skeleton.
- Define command contract and response schema.
- Establish environment variables and local workspace assumptions.

### Phase 1: Local Bridge

- Add HTTP API for health, session creation, and command execution.
- Add Server-Sent Events stream for progressive status updates.
- Persist session state so reconnect survives bridge restarts.
- Add allowlisted command registry.
- Add static hosting for the Quest client when a `client/` directory is present.
- Advertise a dedicated Quest proxy URL instead of treating the raw bridge port as the normal headset path.

### Phase 2: Provider Integration

- Add speech transcription provider interface.
- Add assistant planner interface for command interpretation and summarization.
- Add one working provider pair with configurable environment variables.

### Phase 3: Quest Client

- Build a Quest browser UI with:
  - push-to-talk
  - text command entry
  - session timeline
  - approvals for risky actions
  - response cards for logs and summaries
  - visible proxy/access state

### Phase 4: Immersion Layer

- Add spatial layout modes for focus, terminal output, and summaries.
- Add text-to-speech playback for responses.
- Add lightweight environment theming that supports long sessions.

## Candidate V1 Commands

- `status`: health, active session, provider state, and session count
- `projects`: list available workspaces
- `plan`: summarize the current Arissa roadmap
- `git-status`: inspect repository state for the active workspace
- `run-tests`: trigger predefined test scripts for the active workspace
- `summarize-output`: summarize logs from a previous command

The first three are safe baseline commands. The others should require workspace-aware setup and approval rules.

## Success Criteria

- Quest can reach Arissa reliably through a dedicated secure proxy path, and the bridge can host the client shell behind that proxy when present.
- End-to-end command roundtrip feels responsive enough for conversational use.
- Risky actions require explicit confirmation.
- The system can recover gracefully from provider failures and surface actionable errors.
- The user can complete at least one meaningful development workflow without removing the headset.

## Main Risks

- Quest browser microphone and local-network constraints.
- Certificate and trusted-origin setup for secure media APIs.
- Latency if transcription and assistant calls are chained poorly.
- Over-scoping visuals before the command loop is stable.

## First Build Target After This Scaffold

Harden the secure Quest access path: keep the web client and event stream working through a dedicated proxy URL, then replace the mock providers with one real transcription-plus-assistant pair.
