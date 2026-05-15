# Arissa Architecture

## Overview

Arissa is structured as a local control plane with a remote headset interface.

```text
Meta Quest Client
  -> voice/text input
  -> session UI
  -> approvals

        |
        v

Quest Proxy
  -> dedicated headset-facing origin
  -> TLS / access policy

        |
        v

Arissa Bridge (local machine)
  -> HTTP API
  -> Server-Sent Events stream
  -> static client hosting
  -> file-backed session store
  -> command registry
  -> provider coordination

        |
        v

Local Tool Adapters
  -> filesystem discovery
  -> workspace inspection
  -> git
  -> tests
  -> quest adb bridge
  -> logs
  -> shell wrappers

        |
        v

AI Providers
  -> transcription
  -> planning / summarization
  -> text-to-speech
```

## Why This Shape

- The Quest device should stay thin and focused on immersion.
- The development machine already has the repos, tools, and credentials Arissa needs.
- The headset can expose device context through ADB, but the bridge still owns code execution and workspace access.
- Local orchestration keeps the user in control and reduces cross-device complexity.

## Primary Flows

### Typed Command

1. Quest client sends `POST /v1/commands`.
2. Bridge validates payload and session.
3. Command registry checks whether the command is allowlisted and approval-gated.
4. Handler runs locally and returns structured output.
5. Client renders the result card.

### Voice Command

1. Quest client records audio and sends it to a transcription provider or bridge endpoint.
2. Transcription text is normalized into a command request.
3. Assistant provider optionally rewrites the utterance into a known intent.
4. Command registry executes the mapped action.
5. Result is rendered and optionally read aloud.

## Trust Model

Arissa should not expose raw machine access to a headset client. Instead:

- Every executable action belongs to a named command.
- Commands declare whether approval is required.
- Shell access, when added, is wrapped by task-specific adapters.
- Session history should record who requested what and when.

## API Shape

### `GET /health`

Returns bridge status, uptime, provider availability, and the preferred Quest proxy URL when configured.

### `GET /`

Serves the Quest client when a top-level `client/` directory is present. Otherwise it returns a small landing page with connection hints and live bridge status.

### `GET /v1/commands`

Returns the registered commands and whether they require approval.

The read-only commands that matter most for Quest navigation are:

- `project-summary`: one-shot workspace briefing with package data, top entries, and git context when available
- `inspect-path`: inspect one path and return either directory contents or a file preview
- `workspace-overview`: summarize a workspace or project with top-level entries and package metadata
- `find-path`: locate workspace file paths by a compact query
- `session-summary`: reorient on the current or selected Quest session

The machine-readable route and command inventory lives in [`docs/route-command-inventory.md`](docs/route-command-inventory.md) and is the best place to check bridge auth, session context, approval gating, and intended exposure together.

### `POST /v1/commands`

Example request:

```json
{
  "command": "projects",
  "sessionId": "quest-session-1",
  "source": "quest-browser",
  "approved": false,
  "args": {
    "limit": 10
  }
}
```

Example response:

```json
{
  "ok": true,
  "sessionId": "quest-session-1",
  "command": "projects",
  "output": {
    "projects": ["Arissa", "AlterProgramming"]
  }
}
```

If a command is approval-gated and `approved` is not `true`, the bridge returns `400` with:

```json
{
  "ok": false,
  "command": "run-tests",
  "approvalRequired": true,
  "approvalMessage": "Running tests can execute arbitrary project-defined scripts."
}
```

### `POST /v1/voice`

Accepts a voice transcript for the current session, resolves it against the explicit allowlist, and executes the matching command if one is found.

Example request:

```json
{
  "sessionId": "quest-session-1",
  "source": "quest-browser",
  "transcript": "projects"
}
```

The bridge records voice-specific session events in order:

- `voice.received`
- `voice.command.resolved`
- `voice.completed`

If the transcript maps to an approval-gated command, the bridge records `command.awaiting_approval` and `voice.awaiting_approval` instead of running the command immediately.

### `POST /v1/sessions/:sessionId/voice`

Session-scoped variant of `POST /v1/voice`. The bridge also returns this URL from `POST /v1/connect` as `voiceUrl`.

### `GET /v1/sessions`

Returns a summary list of sessions currently loaded from the bridge store.

### `POST /v1/sessions`

Creates or resolves a session before the client starts sending commands.

### `GET /v1/sessions/:sessionId`

Returns the full session record, including event history.

### `GET /v1/events`

Streams command and session events over Server-Sent Events. Add `?sessionId=...` to scope the stream to one session.

## Near-Term Implementation Notes

- Keep the server dependency-free until the interface stabilizes.
- Keep the event stream simple until the Quest client proves it needs richer bidirectional transport.
- Use a file-backed JSON session store for v1 and only move to a heavier database if multi-session usage proves it necessary.
- Add provider-backed command interpretation only after the manual command registry is working end to end.
- Treat the Quest origin as proxy-first. The bridge should advertise a dedicated proxy URL and avoid presenting direct bridge access as the normal headset path.
- Prefer a small set of explicit read-only inspection commands for Quest navigation instead of raw shell-style actions.
- Keep voice intake transcript-first and explicit: route known phrases to allowlisted commands, record session events, and avoid speculative free-form intent expansion.
