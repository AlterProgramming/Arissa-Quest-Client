# Arissa Unity Client

## Why Unity

Unity is the first native Quest path for Arissa because it gives direct control over:

- panel anchoring and snapping
- controller-driven layout behavior
- focus / theater modes
- immersive scene composition
- native app launch from the Quest library

The browser client remains useful as a fast bridge shell, but Unity is the route for a real spatial workstation.

## Native Client Boundary

The Unity app should not replace the bridge. It should replace the browser frontend.

```text
Arissa Quest App (Unity)
  -> spatial workbench
  -> file reading view
  -> command launcher
  -> session timeline
  -> headset-native controller interactions

        |
        v

Arissa Bridge on PC
  -> session state
  -> command registry
  -> workspace inspection
  -> git / tests
  -> quest adb integration
```

## First Native Workbench

The first useful Unity scene should be terminal-first, not code-first. The native app should feel like a live Codex session surface that can later expand into richer project tools.

The first useful Unity scene should include:

1. `Connection Panel`
   Bridge URL, session state, Quest device state
2. `Command Dock`
   Known commands, shortcuts, and the next request entry point
3. `Codex Session View`
   Structured terminal-style session history
4. `Approval Card`
   Focused surface for approval-gated actions
5. `Debug Drawer`
   Hidden-by-default transport and raw payload detail

## Movement Goals

Unlike the Quest browser shell, Arissa native movement should be explicit and stable:

- left / center / right snap lanes
- grab-and-drag with controller smoothing
- world-anchored by default
- focus mode that enlarges the active panel
- head-follow only when explicitly enabled

## Immediate Build Steps

1. Create a Unity project and import the scripts from `unity/Assets/Scripts/Runtime`.
2. Add XR packages and Quest Android target settings.
3. Build one scene with dock anchors and the `SpatialWorkbenchLayout` component.
4. Bind controller input to:
   - grab
   - snap left
   - snap center
   - snap right
   - focus active panel
5. Connect the scene to the existing bridge endpoints on this PC and follow the terminal-scene contract in [`docs/unity-terminal-scene-contract.md`](unity-terminal-scene-contract.md).
