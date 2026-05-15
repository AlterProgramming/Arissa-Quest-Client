# Arissa Startup Runbook

This is the repeatable operator path for bringing `Quest + Tailscale + ADB + Arissa` online with the least friction.

The core rule is simple:

- treat `Tailscale` and `ADB` as separate handshakes
- do not assume either one survives every headset reboot
- keep explicit accept points for anything security-sensitive

## Stable Order

1. Boot the Quest and let Horizon finish settling.
2. Open `Tailscale` on the headset first.
3. Wait until the Quest reports that it is online on the tailnet.
4. Only after the tailnet connection is healthy, open `Arissa` or `Brave`.
5. If remote control is needed, establish `ADB` after the headset UI is stable.
6. Start `scrcpy` only after both the headset shell and `ADB` are healthy.

## Quest Tailnet Path

Confirmed from current official docs:

- Tailscale on Android requires first-run sign-in and VPN approval.
- Android supports `always-on VPN`, which is the platform feature most likely to make reconnect survive reboot.
- Tailscale device keys can expire; expired keys will break unattended reconnect.

Sources:

- Tailscale Android install: https://tailscale.com/kb/1079/install-android
- Android VPN guide: https://developer.android.com/develop/connectivity/vpn
- Android `VpnService`: https://developer.android.com/reference/android/net/VpnService
- Tailscale key expiry: https://tailscale.com/docs/features/access-control/key-expiry

Practical guidance:

1. Install and sign in to Tailscale once.
2. Accept the Android VPN prompt once.
3. If Quest exposes Android VPN settings, enable `Always-on VPN` for Tailscale.
4. In Tailscale admin, disable key expiry for the Quest device if this is your trusted always-on headset.
5. After a reboot, check Tailscale before anything else.

Quest-specific note:

- Meta does not appear to publish a Quest-specific Tailscale startup guarantee.
- So the Quest recommendation here is an inference from standard Android VPN behavior, not a Meta-specific promise.

## ADB Path

Confirmed from current Android docs:

- USB debugging approval is a manual RSA trust step.
- Wireless debugging is the official modern Android path when the device exposes it.
- `adb tcpip 5555` is a legacy bootstrap flow that still works, but should be treated as fallback, not as permanent desired state.

Source:

- Android Debug Bridge: https://developer.android.com/studio/command-line/adb.html
- Run and debug on a hardware device: https://developer.android.com/studio/run/device

Practical guidance:

1. If ADB is already present, verify it before doing anything else.
2. If ADB is missing, plug in USB once to establish trust.
3. Accept `Allow USB debugging`.
4. Check `Always allow from this computer`.
5. If Quest exposes `Wireless debugging`, prefer that path.
6. Otherwise, while USB is attached:
   - run `adb tcpip 5555`
   - run `adb connect <quest-ip>:5555`
7. Verify `adb devices` shows both the USB and Wi-Fi endpoints when both are available.

## What Should Stay Manual

Do not try to automate these steps in the background:

- USB debugging approval
- Android VPN approval
- pairing-code or QR-based debugging approval
- reconnect decisions after a reboot when the headset shell is not yet stable
- forced browser tab or activity launches while the headset is still settling

## What We Can Safely Automate

Once the device is trusted and stable, the PC side can safely automate:

- checking whether Arissa is running
- checking whether the Quest is online in the tailnet
- checking whether ADB is present
- reconnecting `adb connect <quest-ip>:5555`
- launching `scrcpy --display-id=0 --no-audio` only after explicit user intent
- verifying the Arissa bridge health URL

## Recommended Daily Flow

1. Turn on the Quest.
2. Confirm controllers and shell input feel normal.
3. Open Tailscale and confirm the Quest is online.
4. Open Arissa using:
   - preferred private HTTPS path: `https://<this-machine>.tail56f4a0.ts.net:8788/`
   - fallback HTTP path while HTTPS is not ready: `http://device.tailnet.ts.net:8787/`
   - raw IP fallback only if MagicDNS is failing: `http://100.72.226.109:8787/`
5. If laptop-side control is needed, re-establish `ADB`.
6. Only then start `scrcpy` on display `0` with `--no-audio`.

## Private HTTPS Path

For the current private dev posture, the cleanest Quest voice path is:

1. Keep both the laptop and Quest connected to Tailscale.
2. Trust `arissa-local-ca.pem` on the laptop and Quest.
3. Start Arissa with:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start-tailnet-private-quest.ps1 -GenerateCert
```

4. Open the returned `https://<hostname>.tail56f4a0.ts.net:8788/` URL on the Quest.

This avoids public certificate issuance while still giving the browser a real HTTPS origin for microphone access, assuming the Quest trusts the CA first.

## Recovery Rules

If the headset enters a weird state:

- stop `scrcpy` first
- stop sending remote input
- let controller input recover
- re-open Tailscale before re-opening Arissa
- do not force Brave activities directly unless the normal launcher path fails and you explicitly want that risk
