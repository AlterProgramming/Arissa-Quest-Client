# Arissa Approval Tokens

Arissa approval-gated commands now use a server-minted, session-bound token instead of a client-supplied `approved: true` flag.

## Flow

1. The client sends a gated command without a token.
2. The bridge creates or reuses a pending approval for that session.
3. The bridge returns `approvalRequired: true` plus a session-bound `approvalToken`.
4. The client resends the same command with `approvalToken` or `approvalNonce`.
5. The bridge consumes the token and executes the command.

## Properties

- The token is bound to one live session.
- The token is not exposed in session summaries or event history.
- The token survives bridge restarts while the session record persists.
- The token expires after a short TTL if it is not redeemed.

## Current Commands

The approval-token flow currently applies to commands such as:

- `run-tests`
- `https-publish`

Voice routes use the same token path because voice resolution delegates to the same command execution layer.

## Client Guidance

- Do not rely on `approved: true` for gated commands.
- Store the bridge-issued token only long enough to resend the command.
- If the token expires, ask the bridge for a fresh approval request.
