# Unity First-Run Checklist

This is the shortest path from the current repo state to the first native Arissa run on Quest.

## What Is Missing Right Now

On this machine, Arissa does **not** yet have:

- a Unity editor install
- a real Unity project under `unity/ProjectSettings`
- a saved scene such as `Assets/Scenes/Workbench.unity`

So the immediate job is to turn `unity/` from runtime scaffolding into a real Unity project once, then keep using it.

## 1. Install Unity Once

Use Unity Hub and install:

- `Unity 2022.3 LTS`
- `Android Build Support`
- `Android SDK & NDK Tools`
- `OpenJDK`

Unity docs:
- Unity Hub projects: https://docs.unity3d.com/hub/manual/Projects.html
- Android environment setup: https://docs.unity3d.com/2022.3/Manual/android-sdksetup.html
- Android build process: https://docs.unity3d.com/2022.3/Manual/android-BuildProcess.html

## 2. Create The Real Unity Project In `unity/`

Create or initialize the Unity project so this folder gains:

- `unity/ProjectSettings/ProjectSettings.asset`
- `unity/Packages/manifest.json`
- `unity/Assets/Scenes/`
- `unity/Assets/Plugins/Android/AndroidManifest.xml`

Target path:

```text
C:\Users\jeanj\Documents\Programming\Arissa\unity
```

Use a simple 3D/Core template. Do not start with a heavy sample template.

## 3. Save The First Scene

Create and save:

```text
Assets/Scenes/Workbench.unity
```

Then add it to Build Settings and enable it.

This matters because the build script already expects:

- an enabled scene in Build Settings
- or `Assets/Scenes/Workbench.unity` as the fallback

## 4. Drop In The Existing Arissa Runtime

The repo already contains the native runtime layer:

- `unity/Assets/Scripts/Runtime/ArissaBridgeClient.cs`
- `unity/Assets/Scripts/Runtime/ArissaTerminalSessionController.cs`
- `unity/Assets/Scripts/Runtime/ArissaTerminalSceneBinder.cs`
- `unity/Assets/Scripts/Runtime/QuestNativeSpeechBridge.cs`
- `unity/Assets/Scripts/Runtime/SpatialWorkbenchLayout.cs`
- `unity/Assets/Scripts/Runtime/Arissa.UnityClient.asmdef`

And the editor build hook:

- `unity/Assets/Editor/BuildArissaQuest.cs`
- `unity/Assets/Editor/Arissa.UnityClient.Editor.asmdef`

## 5. Build The Smallest Scene

Create one world-space canvas and bind the scene according to:

- [unity-scene-assembly.md](./unity-scene-assembly.md)
- [unity-terminal-scene-contract.md](./unity-terminal-scene-contract.md)

Minimum root object:

- `ArissaBridgeClient`
- `ArissaTerminalSessionController`
- `QuestNativeSpeechBridge`
- `SpatialWorkbenchLayout`
- `ArissaTerminalSceneBinder`

## 6. Set The First Inspector Defaults

Use these initial values:

- `ArissaBridgeClient.bridgeBaseUrl`
  - `http://127.0.0.1:8786` for editor-side testing
- `ArissaTerminalSessionController.initialViewMode`
  - `Regular`
- `ArissaTerminalSessionController.autoConnectOnEnable`
  - `true`
- `QuestNativeSpeechBridge.preferOnDeviceRecognition`
  - `true`
- `QuestNativeSpeechBridge.autoSendRecognizedText`
  - `true`

For Quest-on-device testing later, replace localhost with the bridge address reachable from the headset.

## 7. Set Android / Quest Basics

In Player Settings:

- switch platform to `Android`
- package name:
  - for example `com.arissa.client`
- minimum API:
  - keep Unity/Quest-compatible defaults for 2022.3
- scripting backend:
  - `IL2CPP`
- architecture:
  - `ARM64`

We are not trying to over-tune Quest settings on the first run. The first goal is simply: native app opens and connects.

## 8. Make Sure Native Speech Can Work

Arissa’s native speech path is built around Android `SpeechRecognizer`, so the app needs microphone permission.

At minimum, verify:

- `RECORD_AUDIO` is present in the generated manifest or Player/permission flow
- the scene includes `QuestNativeSpeechBridge`
- the UI binds:
  - `startVoiceCaptureButton`
  - `stopVoiceCaptureButton`
  - `refreshVoiceButton`

Relevant docs:
- [unity-native-speech.md](./unity-native-speech.md)
- [unity-deploy.md](./unity-deploy.md)
- Android `SpeechRecognizer`: https://developer.android.com/reference/android/speech/SpeechRecognizer

## 9. Run The First Build

Once the Unity editor and project exist, use:

```powershell
cd C:\Users\jeanj\Documents\Programming\Arissa
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-unity-quest.ps1
```

That script already exists and is the intended stable entry point.

Output target:

```text
unity/Builds/Quest/Arissa.apk
```

## 10. First Success Criteria

The first native run is good enough when:

- the app opens on Quest
- the bridge connects
- the session strip shows `ready`
- a typed command works
- native speech availability reports correctly
- `Start Listening` produces transcript text or a clear error

Do not wait for perfect spatial polish before clearing first run.

## Recommended Next Order

1. Install Unity + Android modules.
2. Initialize the real Unity project in `unity/`.
3. Run `Arissa.UnityClient.Editor.CreateArissaWorkbenchScene.EnsureScene` once, or create and save `Assets/Scenes/Workbench.unity` manually.
4. Wire the minimal scene.
5. Run the build script.
6. Use the deploy script to install and launch on Quest.
7. Only then move on to iteration speed.
