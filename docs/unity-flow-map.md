# Arissa Unity Flow Map

This is the shortest useful map of how the native Unity client currently works.

If the goal is "understand the Unity flow fast," read this file before diving into individual scripts.

## The Four Main Flows

### 1. Scene startup flow

This is the path from opening the scene to having a usable terminal surface.

1. Unity loads the `Workbench` scene.
2. `ArissaTerminalSceneBinder` checks whether serialized UI references already exist.
3. If they do not, `ArissaTerminalRuntimeUiFactory` generates the runtime canvas and controls.
4. `ArissaTerminalSessionController` initializes the session view model and syncs bridge settings.
5. `ArissaBridgeClient` loads the saved bridge URL and the OAuth resource config.
6. If `autoConnectOnEnable` is enabled, the controller asks the bridge client to fetch health and connect.

Primary files:

- `unity/Assets/Scripts/Runtime/ArissaTerminalSceneBinder.cs`
- `unity/Assets/Scripts/Runtime/ArissaTerminalRuntimeUiFactory.cs`
- `unity/Assets/Scripts/Runtime/ArissaTerminalSessionController.cs`
- `unity/Assets/Scripts/Runtime/ArissaBridgeClient.cs`

### 2. Command flow

This is the main text-command path.

1. The user enters a command in the Unity UI.
2. `ArissaTerminalSceneBinder` sends it to `ArissaTerminalSessionController`.
3. The controller updates the local session phase to `Working`.
4. The controller calls `ArissaBridgeClient.SendCommand(...)`.
5. `ArissaBridgeClient` posts to the Node bridge at `POST /v1/commands`.
6. The bridge returns a response envelope.
7. The controller applies that response back into the Unity view model.
8. The binder re-renders the screen from the updated view model.

Primary files:

- `unity/Assets/Scripts/Runtime/ArissaTerminalSceneBinder.cs`
- `unity/Assets/Scripts/Runtime/ArissaTerminalSessionController.cs`
- `unity/Assets/Scripts/Runtime/ArissaBridgeClient.cs`
- `src/httpServer.js`
- `src/commandRegistry.js`

### 3. Voice flow

This is the native Quest speech path.

1. The user taps `Start Mic`.
2. `QuestNativeSpeechBridge` checks Android microphone permission.
3. It verifies on-device speech recognition is available.
4. Android `SpeechRecognizer` begins listening.
5. Partial transcripts are pushed into the controller as "hearing" updates.
6. Final recognition results are passed to `ApplyNativeTranscript(...)`.
7. If auto-send is enabled, the controller forwards the transcript to the bridge as a voice draft.
8. The bridge resolves the transcript through the same command system used by manual commands.

Primary files:

- `unity/Assets/Scripts/Runtime/QuestNativeSpeechBridge.cs`
- `unity/Assets/Scripts/Runtime/ArissaTerminalSessionController.cs`
- `unity/Assets/Scripts/Runtime/ArissaTerminalSceneBinder.cs`
- `src/commandRegistry.js`

### 4. Build and release flow

This is the path from Unity project to Quest APK.

1. The Unity project contains `Assets/Scenes/Workbench.unity`.
2. `BuildArissaQuest.PerformBuild()` selects enabled scenes or falls back to `Assets/Scenes/Workbench.unity`.
3. It switches the active build target to Android.
4. It applies package name, version, product name, company name, and optional signing from environment variables.
5. It resolves Android SDK, NDK, and JDK paths.
6. It builds the APK to `unity/Builds/Quest/Arissa.apk` by default.
7. PowerShell wrappers handle validation and repeatable release commands.

Primary files:

- `unity/Assets/Editor/BuildArissaQuest.cs`
- `scripts/build-unity-quest.ps1`
- `scripts/release-unity-quest.ps1`
- `docs/unity-build.md`
- `docs/first-release.md`

## The Core Runtime Roles

Use this when you want to know "which script owns what."

- `ArissaTerminalSceneBinder`
  Owns UI bindings and button wiring.
- `ArissaTerminalSessionController`
  Owns session state transitions and the user-facing interaction flow.
- `ArissaSessionViewModel`
  Owns the renderable state of the current session.
- `ArissaBridgeClient`
  Owns HTTP communication with the local Node bridge.
- `QuestNativeSpeechBridge`
  Owns Android speech-recognition integration.
- `ArissaTerminalRuntimeUiFactory`
  Owns generated runtime UI when the scene is not fully hand-wired.
- `ArissaResponseFormatter`
  Owns readable summaries versus debug payload rendering.
- `SpatialWorkbenchLayout`
  Owns spatial panel positioning behavior.

## Where To Look When Something Breaks

- "The scene opens but the UI is wrong."
  Start with `ArissaTerminalSceneBinder.cs` and `ArissaTerminalRuntimeUiFactory.cs`.
- "The app connects badly or the session state is wrong."
  Start with `ArissaTerminalSessionController.cs` and `ArissaBridgeClient.cs`.
- "A command button fires but the result is nonsense."
  Start with `ArissaBridgeClient.cs`, then inspect `src/commandRegistry.js`.
- "Voice does not work on Quest."
  Start with `QuestNativeSpeechBridge.cs`.
- "The OAuth status shows up but does not do anything useful."
  Start with `ArissaGoogleOAuthConfig.cs`.
- "The APK build fails."
  Start with `BuildArissaQuest.cs`, then `docs/unity-build.md` and `docs/first-release.md`.

## Best Reading Order

If you are trying to build fast intuition rather than debug one bug, use this order:

1. `docs/unity-terminal-scene-contract.md`
2. `docs/unity-flow-map.md`
3. `unity/Assets/Scripts/Runtime/ArissaTerminalSceneBinder.cs`
4. `unity/Assets/Scripts/Runtime/ArissaTerminalSessionController.cs`
5. `unity/Assets/Scripts/Runtime/ArissaBridgeClient.cs`
6. `unity/Assets/Scripts/Runtime/QuestNativeSpeechBridge.cs`
7. `unity/Assets/Editor/BuildArissaQuest.cs`

## How Unity AI Should Help Here

The highest-value use is not "write random features." It is targeted flow compression:

- Ask it to explain one of the four flows above from the exact script you are in.
- Ask it what state enters and leaves a given method.
- Ask it what the next file in the handoff chain is.
- Ask it to summarize only the branch you are touching, not the whole project.

Good prompts inside Unity:

- "Explain this script only in terms of startup flow."
- "Trace what happens after this button click."
- "Which runtime object owns this state?"
- "What is the next handoff after this method?"
- "Summarize this file for Arissa terminal-session behavior only."

That is the real speedup here: faster local understanding of the existing seams.
