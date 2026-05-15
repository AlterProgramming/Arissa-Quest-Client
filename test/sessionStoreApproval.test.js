import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createSessionStore } from '../src/sessionStore.js';
import { removeTreeWithRetry } from './testCleanup.js';

function createLogger() {
  return {
    info() {},
    warn() {},
    error() {},
  };
}

test('pending approvals persist and redeem by token', async (t) => {
  const workspaceRoot = await mkdtemp(path.join(os.tmpdir(), 'arissa-approval-'));
  const persistencePath = path.join(workspaceRoot, '.arissa', 'sessions.json');

  const firstStore = createSessionStore({
    persistencePath,
    logger: createLogger(),
  });
  await firstStore.ready;

  const sessionId = firstStore.ensureSession('approval-session', 'test-suite');
  const approval = firstStore.setPendingApproval(sessionId, {
    token: 'approval-token-1',
    command: 'run-tests',
    source: 'quest-voice',
    requestedAt: '2099-04-19T04:00:00.000Z',
    expiresAt: '2099-04-19T04:10:00.000Z',
    args: { project: 'alpha' },
    fingerprint: '{"project":"alpha"}',
  });

  assert.equal(approval.token, 'approval-token-1');
  assert.equal(firstStore.list().find((entry) => entry.sessionId === sessionId)?.approvalPending, true);

  await firstStore.flush();

  const secondStore = createSessionStore({
    persistencePath,
    logger: createLogger(),
  });
  await secondStore.ready;

  const restored = secondStore.getPendingApproval(sessionId);
  assert.equal(restored?.token, 'approval-token-1');
  assert.equal(restored?.command, 'run-tests');

  const consumed = secondStore.consumePendingApproval(sessionId, 'approval-token-1');
  assert.equal(consumed?.token, 'approval-token-1');
  assert.equal(secondStore.getPendingApproval(sessionId), null);
  assert.equal(secondStore.list().find((entry) => entry.sessionId === sessionId)?.approvalPending, false);

  t.after(async () => {
    await secondStore.flush();
    await removeTreeWithRetry(workspaceRoot);
  });
});
