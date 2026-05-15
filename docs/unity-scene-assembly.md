# Unity Scene Assembly

This is the smallest concrete scene wiring for the first native Arissa terminal.

## Core Components

Add these runtime components to one root `Workbench` GameObject:

- `ArissaBridgeClient`
- `ArissaTerminalSessionController`
- `QuestNativeSpeechBridge`
- `SpatialWorkbenchLayout`
- `ArissaTerminalSceneBinder`

## Minimal Canvas Wiring

Use one world-space canvas for the first scene and bind:

- `bridgeUrlInput`
- `commandInput`
- `argsInput`
- `voiceDraftInput`
- `approvalToggle`
- `connectButton`
- `sendCommandButton`
- `sendVoiceButton`
- `startVoiceCaptureButton`
- `stopVoiceCaptureButton`
- `refreshVoiceButton`
- `toggleViewButton`
- `refreshHealthButton`
- `sessionPhaseLabel`
- `commandStateLabel`
- `voiceStateLabel`
- `approvalStateLabel`
- `latestTitleLabel`
- `latestBodyLabel`
- `statusStripLabel`
- `modeLabel`
- `approvalCardLabel`
- `approvalCard`

## Shortcut Strip

For the command shortcuts:

1. Create an empty `ShortcutStrip` object.
2. Add `ArissaTerminalShortcutStrip`.
3. Assign:
   - a `container` transform
   - a `shortcutButtonPrefab`

The prefab only needs:

- `Button`
- child `Text`

## First Scene Behavior

With only the bindings above, the scene should already support:

- connect to the bridge
- refresh health
- send a shortcut-backed command
- send a manual command
- start native Quest speech capture
- stop native Quest speech capture
- send a voice draft into the same bridge session
- toggle regular vs debug rendering
- show approval state when a gated command stops the flow

## Recommended First Inspector Defaults

- `ArissaBridgeClient.bridgeBaseUrl`
  - `http://127.0.0.1:8786`
- `ArissaTerminalSessionController.initialViewMode`
  - `Regular`
- `ArissaTerminalSessionController.autoConnectOnEnable`
  - `true`

If the native client is running on Quest against the laptop bridge, replace the localhost bridge URL with the real bridge address reachable from the headset.
