import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createCommandRegistry } from '../src/commandRegistry.js';
import { createHttpServer } from '../src/httpServer.js';
import { createSessionStore } from '../src/sessionStore.js';
import { createAssistantProvider } from '../src/providers/assistantProvider.js';
import { createTranscriptionProvider } from '../src/providers/transcriptionProvider.js';
import { removeTreeWithRetry } from './testCleanup.js';

function createLogger() {
  return {
    info() {},
    warn() {},
    error() {},
  };
}

async function createHarness(t) {
  const workspaceRoot = await mkdtemp(path.join(os.tmpdir(), 'arissa-http-auth-'));
  await mkdir(path.join(workspaceRoot, 'alpha'));
  await writeFile(
    path.join(workspaceRoot, 'package.json'),
    JSON.stringify({
      name: 'arissa-fixture',
      private: true,
      scripts: {
        test: 'node --test',
      },
    }, null, 2),
    'utf8',
  );

  const sessionStore = createSessionStore({
    persistencePath: path.join(workspaceRoot, '.arissa', 'sessions.json'),
    logger: createLogger(),
  });
  await sessionStore.ready;

  const registry = createCommandRegistry({
    config: {
      appName: 'Arissa',
      port: 8787,
      bindHost: '127.0.0.1',
      workspaceRoot,
      allowedOrigin: '*',
      clientRoot: '',
      sessionStorePath: path.join(workspaceRoot, '.arissa', 'sessions.json'),
      heartbeatIntervalMs: 15000,
      questProxyUrl: 'https://quest.example.internal',
      bridgeAuthToken: 'bridge-secret',
    },
    sessionStore,
    assistantProvider: createAssistantProvider(),
    transcriptionProvider: createTranscriptionProvider(),
  });

  const server = createHttpServer({
    config: {
      appName: 'Arissa',
      port: 8787,
      bindHost: '127.0.0.1',
      workspaceRoot,
      allowedOrigin: '*',
      clientRoot: '',
      sessionStorePath: path.join(workspaceRoot, '.arissa', 'sessions.json'),
      heartbeatIntervalMs: 15000,
      questProxyUrl: 'https://quest.example.internal',
      bridgeAuthToken: 'bridge-secret',
    },
    sessionStore,
    commandRegistry: registry,
  });

  await new Promise((resolve) => {
    server.listen(0, resolve);
  });

  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Test server did not start on a port.');
  }

  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await sessionStore.flush();
    await removeTreeWithRetry(workspaceRoot);
  });

  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
  };
}

test('bridge auth rejects unauthorized requests and accepts bearer tokens', async (t) => {
  const { baseUrl } = await createHarness(t);

  const unauthorized = await fetch(`${baseUrl}/health`);
  assert.equal(unauthorized.status, 401);
  const unauthorizedPayload = await unauthorized.json();
  assert.equal(unauthorizedPayload.ok, false);
  assert.equal(unauthorizedPayload.error, 'Unauthorized');
  assert.equal(unauthorized.headers.get('www-authenticate'), 'Bearer realm="Arissa"');

  const authorized = await fetch(`${baseUrl}/health`, {
    headers: {
      Authorization: 'Bearer bridge-secret',
    },
  });
  assert.equal(authorized.status, 200);
  const authorizedPayload = await authorized.json();
  assert.equal(authorizedPayload.ok, true);
});

test('bridge auth permits preflight for auth headers', async (t) => {
  const { baseUrl } = await createHarness(t);

  const response = await fetch(`${baseUrl}/v1/connect`, {
    method: 'OPTIONS',
    headers: {
      Origin: 'https://quest.example.internal',
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'authorization, content-type',
    },
  });

  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-headers'), 'Content-Type, Last-Event-ID, Authorization, X-Arissa-Token');
});
