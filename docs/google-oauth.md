# Arissa Google OAuth Setup

Arissa uses a Google Cloud project named `arissa-494409` for the Android OAuth 2.0 clients.

## Current Client Mapping

- Production client: the older downloaded JSON file from `Downloads`
- Debug client: the newest downloaded JSON file from `Downloads`

The setup helper copies both files into the workspace so they have stable names:

- `.secrets/google-oauth/arissa-google-oauth-production.json`
- `.secrets/google-oauth/arissa-google-oauth-debug.json`
- `.secrets/google-oauth/arissa-google-oauth.env.ps1`
- `unity/Assets/Resources/ArissaGoogleOAuthConfig.json`

## Setup Command

Run:

```powershell
cd C:\Users\jeanj\Documents\Programming\Arissa
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\install-google-oauth.ps1
```

## Acceptance

The setup is complete when:

- both JSON files are copied into `.secrets/google-oauth`
- the env file contains the correct production and debug client IDs
- the production client is the older file and the debug client is the newest file
- the Unity runtime can load `ArissaGoogleOAuthConfig` from `Resources`
- the bridge client reports the current OAuth project and build variant in its status surface

## Notes

- The repo still does not include the third-party Google Sign-In package itself.
- This step standardizes the OAuth artifacts and exposes a Unity runtime seam so a plugin can consume the config cleanly later.
