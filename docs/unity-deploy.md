# Unity Quest Deploy

Once the `unity/` folder is a real Unity project and the editor is installed, Arissa's native Quest deploy loop is:

1. build the APK
2. install it over ADB
3. launch it on the headset

## Files

- build script: [`scripts/build-unity-quest.ps1`](../scripts/build-unity-quest.ps1)
- install script: [`scripts/install-unity-quest.ps1`](../scripts/install-unity-quest.ps1)
- deploy script: [`scripts/deploy-unity-quest.ps1`](../scripts/deploy-unity-quest.ps1)

## Install Only

```powershell
cd C:\Users\jeanj\Documents\Programming\Arissa
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install-unity-quest.ps1 -Launch
```

Optional explicit device serial:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install-unity-quest.ps1 `
  -DeviceSerial 192.168.50.108:5555 `
  -Launch
```

## Build And Deploy

```powershell
cd C:\Users\jeanj\Documents\Programming\Arissa
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\deploy-unity-quest.ps1
```

Optional explicit editor path:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\deploy-unity-quest.ps1 `
  -UnityExePath "C:\Program Files\Unity\Hub\Editor\2022.3.62f1\Editor\Unity.exe"
```

## Signed Release Build

For the first intentional release, use the release wrapper instead of the plain deploy script:

```powershell
. .\.secrets\arissa-release.env.ps1
cd C:\Users\jeanj\Documents\Programming\Arissa
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\release-unity-quest.ps1 `
  -UnityExePath "C:\Program Files\Unity\Hub\Editor\6000.4.3f1\Editor\Unity.exe" `
  -PackageName "com.arissa.client" `
  -VersionName "0.1.0" `
  -VersionCode 1 `
  -KeystorePath ".\.secrets\arissa-release.keystore" `
  -KeystorePass "..." `
  -KeyaliasName "arissa" `
  -KeyaliasPass "..."
```

Release validation can also be run independently:

```powershell
. .\.secrets\arissa-release.env.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\validate-first-release.ps1
```

## ADB Resolution

The install/deploy scripts look for `adb.exe` in this order:

1. `ANDROID_SDK_ROOT\platform-tools\adb.exe`
2. `ANDROID_HOME\platform-tools\adb.exe`
3. `C:\Program Files\Immersed\adb.exe`
4. `%LOCALAPPDATA%\Android\Sdk\platform-tools\adb.exe`

## Android Build Support

The Unity editor must include:

- `Android Build Support`
- `Android SDK & NDK Tools`
- `OpenJDK`

Without those modules, Quest builds fail with an unsupported Android target before the APK export even starts.

## Native Speech Requirement

Arissa's Quest-native speech path needs:

- `android.permission.RECORD_AUDIO`
- `INTERNET`
- `ACCESS_NETWORK_STATE`

Those are declared in:

- [`unity/Assets/Plugins/Android/AndroidManifest.xml`](../unity/Assets/Plugins/Android/AndroidManifest.xml)

## First Deploy Success

The deploy loop is working when:

- the APK installs without replacement errors
- the app launches on Quest
- the bridge connects
- native speech can request microphone permission
