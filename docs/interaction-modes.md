# Arissa Interaction Modes

This is a running document for the different ways we can interact with a Meta Quest while building and using `Arissa`.

The important distinction is that these modes are not equivalent. Some are good for development speed, some are good for immersion, and some are good for debugging system behavior.

## Current Recommendation

Default development loop:

1. Use a desktop browser on the laptop for fast iteration.
2. Use `scrcpy` to mirror and control the Quest from the laptop.
3. Put on the headset only when spatial comfort, controller ergonomics, or final presentation must be checked.

This avoids wasting time repeatedly putting the headset on for ordinary UI checks.

## Mode 1: Quest Browser In-Headset

What it is:

- Open Arissa directly in Quest Browser on the headset.

What it is good for:

- real headset use
- true comfort and readability checks
- controller and gaze-driven interaction checks
- final validation

What it is bad for:

- rapid iteration
- long typing sessions
- inspecting small UI changes repeatedly

Notes:

- This is the primary user-facing mode for the current web client.
- Browser permissions, secure-context requirements, and Quest shell behavior all matter here.

## Mode 2: Desktop Browser On The Laptop

What it is:

- Open the same Arissa client in a normal desktop browser on this machine.

What it is good for:

- fast CSS and layout iteration
- command flow debugging
- reading long outputs
- general development speed

What it is bad for:

- validating actual Quest shell behavior
- validating headset comfort
- reproducing browser-specific Quest constraints

Notes:

- This is the fastest way to iterate on the client, but it is not a substitute for Quest-side validation.

## Mode 3: `scrcpy` Mirroring And Control

What it is:

- Mirror the Quest’s Android app/display output to the laptop and control it with laptop keyboard and mouse.

What it is good for:

- using the laptop keyboard instead of the Quest keyboard
- using a mouse to drive Quest Android apps
- checking headset-side output without wearing the headset
- app and browser interaction debugging

What it is bad for:

- reproducing the exact lens/3D user experience
- true window-specific casting
- full-confidence theater-mode validation

Important limitation:

- This is display mirroring and control, not a clean tab-level or window-level projection.
- In practice, you are seeing the mirrored Android/Quest app surface, not an isolated “just this browser tab” output.

Notes discovered so far:

- `scrcpy` can be run over wireless ADB.
- `scrcpy` audio forwarding can be disabled with `--no-audio`.
- With `--no-audio`, Quest sound stays on the Quest while keyboard and mouse still work from the laptop.

Current useful launch shape:

```powershell
scrcpy --serial 192.168.50.108:5555 --no-audio
```

## Mode 4: USB ADB

What it is:

- Direct wired Android Debug Bridge access from this laptop to the Quest.

What it is good for:

- first-time authorization
- reliable sideloading
- shell access
- launching apps
- recovering when wireless debugging fails

What it is bad for:

- convenience
- room-scale freedom

Notes:

- USB is the most reliable recovery path.
- Wireless ADB usually depends on first establishing or restoring trust over USB.

## Mode 5: Wireless ADB

What it is:

- ADB over Wi‑Fi after the headset is authorized.

What it is good for:

- running `scrcpy` without staying plugged in
- launching apps remotely
- sideloading when the wireless connection is healthy

What it is bad for:

- first-time setup
- recovery when authorization breaks

Notes:

- Current known headset address used in this session: `192.168.50.108:5555`
- This is the best convenience path once trust is restored.

## Mode 6: Sideloaded Android Apps On Quest

What it is:

- Install standard Android APKs onto Quest through ADB.

What it is good for:

- experimenting with non-Quest-native tools
- browser alternatives
- testing Android compatibility on Quest

What it is bad for:

- relying on official Quest support guarantees
- assuming proper VR-first behavior

Notes:

- This is how Brave was installed in this environment.
- A sideloaded Android app on Quest is not the same thing as an officially supported Quest app.

## Mode 7: Arissa Native Unity Client

What it is:

- A future native Quest application shell for Arissa, with the PC bridge still doing the actual work.

What it is good for:

- true headset-native UX
- spatial panel control
- better keyboard-aware layouts
- stronger “theater mode” or immersive workbench behavior

What it is bad for:

- short-term iteration speed
- low-cost experimentation

Notes:

- This is the long-term path if we want stronger control than Quest Browser allows.
- Unity should be treated as a presentation shell, not the intelligence layer.

## Theater Mode Reality

There is no reliable generic system toggle we can force from ADB that turns arbitrary apps into a true Netflix-style Quest theater mode.

What exists instead:

- native apps may implement their own immersive/theater presentation
- Quest shell windows can sometimes be enlarged and centered
- Arissa can build its own focused “theater-like” mode inside its UI

So:

- true native theater mode for arbitrary apps: not generally available to us
- closest practical current setup: centered app/window plus `scrcpy` for control
- best long-term solution: native Arissa client

## Regular View vs Debug View

Arissa should preserve both:

- `Regular view`
  - abstracted
  - conversational
  - low-friction

- `Debug view`
  - raw session events
  - command payloads
  - voice resolution details
  - approval traces
  - bridge and transport diagnostics

The debug surface should be hidden by default, not removed.

## Open Questions

- Whether Brave is meaningfully better than Quest Browser for keyboard/mouse-heavy use on this headset
- Whether Quest Browser or Brave handles the Arissa command dock and session feed better under headset constraints
- Whether we should explicitly add an `Operator / Debug` toggle to the client now
- Whether a more window-specific monitoring path exists beyond general display mirroring
