# Arissa First Release

This is the minimum bar for the first intentional Arissa release. It is scoped to the native Quest client plus the local bridge.

## Release Scope

The first release should ship only when these are true:

- the Node bridge test suite is green
- the Unity `Workbench` scene builds into a signed Quest APK
- native speech fails closed to on-device recognition
- the bridge uses approval tokens instead of trusting `approved: true`
- regular mode hides raw transcript and raw payload details by default
- the package name, product name, and company name are intentional rather than generated placeholders

## Required Inputs

Before a signed release build, set or provide:

- application identifier, for example `com.arissa.client`
- version name, for example `0.1.0`
- version code, for example `1`
- product name, for example `Arissa`
- company name, for example `Arissa`
- Android keystore path
- keystore password
- key alias name
- key alias password

For local release builds, the repo now keeps those values in:

- `.secrets\arissa-release.keystore`
- `.secrets\arissa-release.env.ps1`

## Release Validation

Run:

```powershell
cd C:\Users\jeanj\Documents\Programming\Arissa
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\validate-first-release.ps1
```

For a signed release gate:

```powershell
. .\.secrets\arissa-release.env.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\validate-first-release.ps1 -RequireSigning
```

The validator checks:

- `package.json` version shape
- Unity project presence
- `Assets/Scenes/Workbench.unity`
- obvious placeholder `companyName` / `productName`
- Android Build Support presence for the installed Unity editor
- signing environment variables when signing is required

## Signed Release Build

The release wrapper validates first, then builds with release metadata and signing:

```powershell
cd C:\Users\jeanj\Documents\Programming\Arissa
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\release-unity-quest.ps1 `
  -UnityExePath "C:\Program Files\Unity\Hub\Editor\6000.4.3f1\Editor\Unity.exe" `
  -PackageName "com.arissa.client" `
  -VersionName "0.1.0" `
  -VersionCode 1 `
  -ProductName "Arissa" `
  -CompanyName "Arissa" `
  -KeystorePath ".\.secrets\arissa-release.keystore" `
  -KeystorePass "..." `
  -KeyaliasName "arissa" `
  -KeyaliasPass "..."
```

Optional device install after the release build:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\release-unity-quest.ps1 `
  -Install `
  -Launch `
  -DeviceSerial 192.168.50.108:5555 `
  -KeystorePath ".\.secrets\arissa-release.keystore" `
  -KeystorePass "..." `
  -KeyaliasName "arissa" `
  -KeyaliasPass "..."
```

## Notes

- Do not commit the keystore or its passwords into the repo.
- `.gitignore` now excludes Unity caches, builds, and generated APKs.
- The release build path sets Unity Android metadata through environment variables at build time, so the repo can stay development-friendly while the release artifact stays intentional.
- The current Unity install still needs Android Build Support, Android SDK & NDK Tools, and OpenJDK before a real Quest APK release build can succeed.
