# Arissa Bridge Auth

Arissa's bridge is designed to stay private by default and require an explicit token when you turn on bridge auth.

## Default Bind

The bridge and Quest-facing HTTPS listener bind to `127.0.0.1` by default.

To expose the service on another interface, set:

```powershell
$env:ARISSA_BIND_HOST = '0.0.0.0'
```

Use a specific LAN IP only when you intentionally want another host, reverse proxy, or tunnel to reach the process.

## Bridge Auth

Set `ARISSA_BRIDGE_TOKEN` to require bridge auth on requests.

Requests may send the token in either header:

- `Authorization: Bearer <token>`
- `X-Arissa-Token: <token>`

When bridge auth is enabled, the bridge returns `401 Unauthorized` until the token matches.

## Practical Notes

- `OPTIONS` preflight remains allowed so browser clients can still negotiate headers.
- The current browser client does not inject the token automatically yet.
- If you enable bridge auth now, you will need a client or proxy layer to add the token.
- Keep the Quest-facing URL private even when auth is enabled. Auth is defense in depth, not a replacement for private transport.
