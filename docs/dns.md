# Arissa DNS Notes

## Simple Goal

Use one human-friendly hostname for Quest, such as `https://quest.example.internal`, and keep the PC bridge private behind it.

## Recommended Shape

```text
Quest Browser
  -> https://quest.example.internal
  -> HTTPS endpoint on this machine or another local proxy
  -> Arissa bridge on localhost:8787
```

## What DNS Should Do

- Resolve `quest.example.internal` to the machine serving HTTPS.
- Keep that HTTPS endpoint trusted so Quest microphone access stays available.
- Leave the bridge on `localhost` or LAN-only access behind the HTTPS entrypoint.

## Practical Options

1. Home router DNS override
2. Local DNS server on the PC or router
3. This machine hosting HTTPS directly with `ARISSA_TLS_CERT_PATH` and `ARISSA_TLS_KEY_PATH`
4. `quest.local` only if you already rely on mDNS and know the Quest can resolve it

## Simplest User Journey

1. Open `https://quest.example.internal` in Quest Browser.
2. The page auto-connects.
3. The bridge advertises the proxy URL and session state.
4. The user never types the raw bridge port on Quest.

## Operator Rule

If `quest.example.internal` is the chosen name, either set `ARISSA_QUEST_PROXY_URL=https://quest.example.internal` for an external proxy, or set `ARISSA_QUEST_HOSTNAME=quest.example.internal` with local TLS certificate paths when this PC hosts HTTPS directly. Keep the bridge itself on `http://localhost:8787`.
