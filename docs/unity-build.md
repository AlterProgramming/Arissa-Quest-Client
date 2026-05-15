# Unity Build Loop

This is the first native build entry point for Arissa on Quest.

## Current Reality

The repository now contains:

- runtime Unity scripts in `unity/Assets/Scripts/Runtime`
- editor build entry point in `unity/Assets/Editor/BuildArissaQuest.cs`
- PowerShell wrapper in `scripts/build-unity-quest.ps1`

What it does **not** contain yet is a complete Unity project. You still need:

- a Unity editor install, ideally `2022.3 LTS`
- `unity/ProjectSettings/ProjectSettings.asset`
- at least one enabled scene, ideally `Assets/Scenes/Workbench.unity`

## Build Command

```powershell
cd C:\Users\jeanj\Documents\Programming\Arissa
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-unity-quest.ps1
```

Optional explicit editor path:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-unity-quest.ps1 `
  -UnityExePath "C:\Program Files\Unity\Hub\Editor\2022.3.62f1\Editor\Unity.exe"
```

## Output

Default output path:

```text
unity/Builds/Quest/Arissa.apk
```

Unity batch log:

```text
unity/Builds/Quest/unity-build.log
```

## Intended Loop

1. Open the `unity/` folder as a real Unity project.
2. Create and save `Assets/Scenes/Workbench.unity`.
3. Add the Workbench scene to Build Settings.
4. Run the build script.
5. When the editor is installed and the project exists, the same script becomes the stable native build entry point.
