# Arissa Route and Command Inventory

This document is the machine-readable source of truth for exposed routes and command behavior.

Conventions:

- `bridge_auth`: whether the route is protected when bridge auth is enabled.
- `session_context`: whether the route or command is tied to a live `sessionId`, can reuse the current session, or is sessionless.
- `approval`: whether the action is approval-gated by the bridge.
- `intended_exposure`: how the route or command is meant to be reached in normal use.

## Routes

```yaml
routes:
  - route: GET /
    bridge_auth: optional
    session_context: none
    approval: none
    intended_exposure: bridge-local landing page or Quest-facing client through the dedicated proxy URL
    notes: Serves the Quest client when present; otherwise shows local bridge status and setup hints.

  - route: GET /health
    bridge_auth: optional
    session_context: none
    approval: none
    intended_exposure: bridge-local tooling and proxy health checks
    notes: Returns bridge, provider, session, quest access, and transport status.

  - route: POST /v1/connect
    bridge_auth: optional
    session_context: creates or resumes a live session
    approval: none
    intended_exposure: Quest-facing connection handshake
    notes: Returns device, session, heartbeat, stream, and command capability metadata.

  - route: GET /v1/commands
    bridge_auth: optional
    session_context: none
    approval: none
    intended_exposure: Quest-facing command discovery
    notes: Returns the allowlisted command registry and approval flags.

  - route: POST /v1/commands
    bridge_auth: optional
    session_context: sessionId optional but recommended
    approval: command-dependent
    intended_exposure: Quest-facing command execution
    notes: Executes allowlisted commands only; approval-gated commands require a valid bridge-issued approvalToken or approvalNonce.

  - route: POST /v1/voice
    bridge_auth: optional
    session_context: creates or resumes a live session
    approval: command-dependent
    intended_exposure: Quest-facing voice intake
    notes: Accepts transcript-first voice input and resolves it against the allowlist.

  - route: GET /v1/sessions
    bridge_auth: optional
    session_context: session store overview
    approval: none
    intended_exposure: Quest-facing or operator reorientation
    notes: Summarizes loaded sessions.

  - route: POST /v1/sessions
    bridge_auth: optional
    session_context: creates or resolves a session
    approval: none
    intended_exposure: Quest-facing session bootstrap
    notes: Creates or resolves a session before command traffic starts.

  - route: GET /v1/sessions/:sessionId
    bridge_auth: optional
    session_context: explicit session lookup
    approval: none
    intended_exposure: Quest-facing or operator session inspection
    notes: Returns the full session record.

  - route: POST /v1/sessions/:sessionId/voice
    bridge_auth: optional
    session_context: explicit session-scoped voice
    approval: command-dependent
    intended_exposure: Quest-facing voice intake
    notes: Session-scoped variant of POST /v1/voice.

  - route: POST /v1/sessions/:sessionId/heartbeat
    bridge_auth: optional
    session_context: explicit session-scoped heartbeat
    approval: none
    intended_exposure: Quest-facing session maintenance
    notes: Keeps the session alive and updates lastSeenAt.

  - route: GET /v1/events
    bridge_auth: optional
    session_context: optional sessionId query filter
    approval: none
    intended_exposure: Quest-facing event stream
    notes: Server-Sent Events stream for command and session updates.

  - route: GET /v1/sessions/:sessionId/events
    bridge_auth: optional
    session_context: explicit session-scoped event stream
    approval: none
    intended_exposure: Quest-facing event stream
    notes: Session-scoped Server-Sent Events stream.
```

## Commands

```yaml
commands:
  - command: status
    bridge_auth: optional
    session_context: none
    approval: false
    intended_exposure: general bridge health

  - command: projects
    bridge_auth: optional
    session_context: optional
    approval: false
    intended_exposure: workspace navigation

  - command: project-summary
    bridge_auth: optional
    session_context: optional
    approval: false
    intended_exposure: workspace navigation and summary

  - command: workspace-overview
    bridge_auth: optional
    session_context: optional
    approval: false
    intended_exposure: workspace navigation and summary

  - command: inspect-path
    bridge_auth: optional
    session_context: optional
    approval: false
    intended_exposure: workspace inspection

  - command: find-path
    bridge_auth: optional
    session_context: optional
    approval: false
    intended_exposure: workspace navigation

  - command: list-dir
    bridge_auth: optional
    session_context: optional
    approval: false
    intended_exposure: workspace inspection

  - command: read-file
    bridge_auth: optional
    session_context: optional
    approval: false
    intended_exposure: workspace inspection

  - command: search
    bridge_auth: optional
    session_context: optional
    approval: false
    intended_exposure: workspace inspection

  - command: session-summary
    bridge_auth: optional
    session_context: current or explicitly selected sessionId
    approval: false
    intended_exposure: session reorientation

  - command: plan
    bridge_auth: optional
    session_context: none
    approval: false
    intended_exposure: product/roadmap summary

  - command: quest-status
    bridge_auth: optional
    session_context: none
    approval: false
    intended_exposure: Quest device status via ADB

  - command: quest-files
    bridge_auth: optional
    session_context: none
    approval: false
    intended_exposure: Quest device file inspection via ADB

  - command: https-status
    bridge_auth: optional
    session_context: none
    approval: false
    intended_exposure: transport and private HTTPS readiness

  - command: https-publish
    bridge_auth: optional
    session_context: none
    approval: true
    intended_exposure: private HTTPS publishing on the local machine

  - command: git-status
    bridge_auth: optional
    session_context: optional
    approval: false
    intended_exposure: workspace git inspection

  - command: run-tests
    bridge_auth: optional
    session_context: optional
    approval: true
    intended_exposure: workspace test execution
```

## Notes

- When `ARISSA_BRIDGE_TOKEN` is set, the bridge applies bridge auth to the HTTP routes above.
- Session context does not imply separate authentication. It only indicates whether the command or route is tied to an active conversation/session record.
- Approval-gated commands stay explicit even on authenticated or sessioned connections.
- The intended exposure is the normal path, not the only possible transport.
