# Arissa Connection Model

## Goal

Make the Quest-to-PC experience feel close to seamless after one-time setup, while keeping the headset from getting direct uncontrolled access to the machine.

## Recommended V1 Topology

```text
Meta Quest Browser
  -> HTTPS
  -> event stream / commands

Quest-facing proxy
  -> Quest-facing origin
  -> TLS termination
  -> access policy

Arissa Bridge on PC
  -> session management
  -> command routing
  -> local tool execution
```

## Why This Topology

- The Quest browser needs HTTPS for microphone access.
- The development machine should stay private.
- The bridge should trust the network layer before it trusts app-level claims.

## Identity Layers

Arissa should identify the connection at three layers.

### 1. Network Identity

The recommended v1 default is a dedicated proxy URL exposed for Quest. That proxy may itself be backed by Tailscale or another private network layer, but Arissa should still treat the aimed proxy URL as the headset-facing origin instead of a raw bridge port or ad hoc LAN IP.

### 2. Device Identity

On the first successful load, the Quest client generates a random `deviceId` and stores it in browser storage. This survives reconnects and allows session resumption without relying on fragile browser tab state.

Suggested shape:

```json
{
  "deviceId": "quest-0f19f8db-3a0e-48c6-bb0b-c44f86fe2e07",
  "deviceLabel": "Jean Quest"
}
```

### 3. Session Identity

Each live connection gets a `sessionId`. Sessions are temporary and recoverable. Devices are long-lived. The split matters:

- `deviceId` says who is reconnecting.
- `sessionId` says which live conversation or control loop is active.

## Handshake Flow

### First Connection

1. User opens the Arissa URL in Quest Browser.
2. Client checks local storage for a saved `deviceId`.
3. Client calls `POST /v1/connect`.
4. Request includes:
   - optional `deviceId`
   - optional `deviceLabel`
   - client capabilities such as microphone support
5. Server responds with:
   - `sessionId`
   - accepted `deviceId`
   - server time
   - heartbeat interval
   - streaming endpoint
   - command capabilities

Example request:

```json
{
  "deviceId": "quest-0f19f8db-3a0e-48c6-bb0b-c44f86fe2e07",
  "deviceLabel": "Jean Quest",
  "source": "quest-browser",
  "capabilities": {
    "microphone": true,
    "speechSynthesis": true
  }
}
```

Example response:

```json
{
  "ok": true,
  "deviceId": "quest-0f19f8db-3a0e-48c6-bb0b-c44f86fe2e07",
  "sessionId": "sess-82e5ed72-f1aa-46ff-a667-a0407a1e3c8d",
  "heartbeatIntervalMs": 15000,
  "eventsUrl": "/v1/sessions/sess-82e5ed72-f1aa-46ff-a667-a0407a1e3c8d/events",
  "commandsUrl": "/v1/commands"
}
```

## Maintaining The Connection

V1 should use one of these patterns:

- Preferred: Server-Sent Events for bridge-to-client updates plus normal POST requests for commands and heartbeats.
- Alternative: WebSocket for both directions after the simpler event model is stable.

### Heartbeat

The client should send a heartbeat on an interval, for example every 15 seconds:

`POST /v1/sessions/:sessionId/heartbeat`

The server updates `lastSeenAt`. If enough heartbeats are missed, the session becomes stale instead of being deleted immediately.

### Reconnect

If the event stream drops, the client should:

1. Client shows `reconnecting`.
2. Client retries with exponential backoff.
3. Client sends stored `deviceId` and previous `sessionId`.
4. Server resumes the session if it is still valid.
5. If resumption fails, server creates a new session and returns a recovery message.

### Session State

The bridge should keep enough recent state to recover cleanly:

- current session metadata
- last heartbeat time
- recent command history
- last known connection state

## User Experience Rules

To feel seamless, the UI needs explicit connection states:

- `connecting`
- `connected`
- `listening`
- `thinking`
- `needs approval`
- `reconnecting`
- `disconnected`

The user should never have to guess whether the system heard them or whether the bridge is still connected.

## Security Rules

- Do not trust only a browser-generated `deviceId`.
- Do not expose the bridge publicly by default.
- Do not execute arbitrary shell commands from the connection layer.
- Require explicit approval for risky actions even on an authenticated connection.

For a compact route and command inventory with bridge auth, session context, approval status, and intended exposure, see [`docs/route-command-inventory.md`](docs/route-command-inventory.md).

## Practical V1 Setup

1. Run the Arissa bridge on the PC.
2. Publish it behind a dedicated Quest proxy URL.
3. Open that URL in Quest Browser.
4. Grant microphone permission once.
5. Let the client keep its `deviceId` and reconnect automatically after that.

## Definition Of "Seamless Enough" For V1

Arissa v1 is seamless enough if:

- first connection takes one saved URL and one microphone permission prompt
- reconnect after temporary network loss is automatic
- the user does not need to manually recreate a session after brief drops
- the connection state is always visible
