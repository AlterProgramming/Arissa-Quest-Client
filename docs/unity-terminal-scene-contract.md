# Arissa Unity Terminal Scene Contract

This document defines the first native Quest scene for Arissa as a terminal-first Codex session surface.

The goal is not code browsing. The goal is to make the headset feel like a live command session that can be driven by voice or text, while the PC bridge does the actual work.

## Contract

The native scene must preserve these properties:

- one active Codex session at a time
- command input is always obvious and reachable
- the latest response is easy to surface
- approval requests interrupt cleanly without losing context
- background work can continue while the user looks away
- regular mode is readable without raw transport noise
- debug mode preserves the full trace for operator use

## Scene Structure

The scene should be composed of a small number of stable panels:

1. `Session Rail`
   Shows connection state, session state, and current mode.
2. `Command Dock`
   Holds the text or voice-driven command entry surface and the primary action button.
3. `Codex Session View`
   The main terminal-style feed for heard, resolved, working, approval, done, and error states.
4. `Approval Card`
   Blocks only when a command needs explicit approval and shows the reason clearly.
5. `Status Strip`
   Small persistent footer for bridge health, tailnet/HTTPS state, and request progress.
6. `Debug Drawer`
   Hidden by default in regular mode, expanded in debug mode for raw payloads and transport details.

## Panel Responsibilities

`Session Rail`

- show `idle`, `heard`, `resolved`, `working`, `approval`, `done`, `error`
- show session identity and reconnect state
- show whether the app is connected to the bridge

`Command Dock`

- accept the next command by text or dictated intent
- keep the primary action explicit
- stay compact enough that it does not dominate the scene
- include native `Start Listening` / `Stop Listening` controls for Quest speech input

`Codex Session View`

- render the conversation as a terminal-like stream
- keep the latest response reachable with one action
- summarize normal results without exposing raw JSON in regular mode

`Approval Card`

- surface only when a command is gated
- explain what is about to happen
- offer clear approve / decline actions

`Status Strip`

- stay visible but understated
- report bridge health, secure URL state, and any blocked condition
- avoid duplicating the main session content

`Debug Drawer`

- show raw command payloads, bridge events, and transport diagnostics
- preserve data that regular mode hides
- stay collapsed unless the user explicitly asks for operator detail

## States

The scene uses a small state model for the active command flow:

- `idle`
  - no active request
  - command dock ready
  - session view calm
- `heard`
  - voice or text intent was received
  - the UI should show that Arissa heard the request
- `resolved`
  - the intent was mapped to a bridge command
  - the UI should show the command name and short natural-language summary
- `working`
  - the bridge is executing the command
  - the session view should show progress without flooding the screen
- `approval`
  - the command requires explicit approval
  - the approval card becomes the center of attention
- `done`
  - the request completed successfully
  - the latest result should remain easy to revisit
- `error`
  - the request failed or could not be resolved
  - the UI should show the human-readable reason first

## Minimal Interaction Model

The first scene should support this minimal loop:

1. Speak or type a command.
2. Arissa shows that it heard the request.
3. Arissa resolves the request into a bridge action.
4. If approval is needed, the approval card appears.
5. If approved, the command runs on the PC bridge.
6. The terminal view shows the result in a compact, readable form.
7. The latest response can be brought forward without hunting through the history.

Interaction should stay simple:

- Enter submits the current command.
- Voice fill should place text into the same command path as manual typing.
- Native push-to-talk should use Quest's Android on-device speech recognizer and fail closed if that service is unavailable. No cloud transcription fallback should be used in v1.
- The latest response should be reachable with one obvious command or button.
- Background activity should continue while the user looks elsewhere.

## Regular Versus Debug

`Regular mode`

- prefer natural-language summaries over raw JSON
- emphasize command intent, outcome, and next step
- hide transport noise unless it blocks the session
- keep the session readable from a distance

`Debug mode`

- reveal raw payloads, event envelopes, and transport state
- expose approval reasons, session IDs, and bridge diagnostics
- make failures inspectable without changing the underlying session

The same session should be rendered differently, not duplicated into separate experiences.

## What Not To Put In The Primary Scene

The first native scene should not lead with:

- code browser panes
- dense file trees
- raw bridge internals
- multiple competing command editors

Those can exist later, but the initial native experience should feel like a focused command terminal, not a file manager.

## Acceptance Test

The scene is ready when a user can:

- open the Unity app
- see connection and session status immediately
- issue a command by text or voice
- watch the session move through `heard`, `resolved`, and `working`
- approve a gated command when needed
- read the result without opening a code browser
- switch to debug view only when operator detail is wanted
