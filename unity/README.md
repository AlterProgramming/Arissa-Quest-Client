# Arissa Unity Client

This folder is the native Quest app track for Arissa.

The web client remains the fastest prototype path, but the Unity client is where Arissa gets full control over:

- spatial panel behavior
- controller-driven layout
- immersive focus modes
- native Quest app launch
- reduced dependence on Meta browser window rules

## Current Scope

This is a scaffold, not a complete Unity-exportable project yet. It includes:

- runtime bridge client code
- serializable bridge/session models
- a native Quest speech bridge targeting Android `SpeechRecognizer`
- a spatial workbench layout script for left/center/right panel snapping
- a native runtime assembly definition at `Assets/Scripts/Runtime/Arissa.UnityClient.asmdef`
- an editor build entry point at `Assets/Editor/BuildArissaQuest.cs`
- the native terminal-scene contract in [`docs/unity-terminal-scene-contract.md`](../docs/unity-terminal-scene-contract.md)
- a fast orientation guide in [`docs/unity-flow-map.md`](../docs/unity-flow-map.md)

What it does not include yet:

- generated Unity metadata
- scenes and prefabs
- imported XR packages
- Quest build settings
- `ProjectSettings/ProjectSettings.asset`

## Recommended Unity Baseline

- Unity `2022.3 LTS` or newer
- Android build target
- OpenXR or Meta XR stack for Quest input and rendering

## First Native Milestones

1. Create a Unity project that points its `Assets/` folder at this runtime code.
2. Build a terminal-first `Workbench` scene with:
   - session rail
   - command dock
   - Codex session view
   - approval card
   - debug drawer
3. Bind controller grabs to `SpatialWorkbenchLayout`.
4. Reuse the existing Arissa bridge endpoints:
   - `GET /health`
   - `POST /v1/connect`
   - `GET /v1/commands`
   - `POST /v1/commands`
5. Add immersive focus mode and native panel anchoring.

## Build Entry Point

Use [`docs/unity-build.md`](../docs/unity-build.md) and [`scripts/build-unity-quest.ps1`](../scripts/build-unity-quest.ps1) once the `unity/` folder has been turned into a real Unity project.

For the exact first-run path from the current repo state, use [`docs/unity-first-run-checklist.md`](../docs/unity-first-run-checklist.md).

For Quest install and launch after the build exists, use [`docs/unity-deploy.md`](../docs/unity-deploy.md).

## Expected App Shape

```text
Quest App (Unity)
  -> terminal-first spatial workbench
  -> controller / hand input
  -> command session flow
  -> approval prompts
  -> hidden operator/debug detail
  -> bridge connection status

        |
        v

Arissa Bridge on PC
  -> command registry
  -> workspace inspection
  -> git / tests
  -> quest adb bridge
```
