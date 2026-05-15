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
  const workspaceRoot = await mkdtemp(path.join(os.tmpdir(), 'arissa-http-voice-'));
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
      workspaceRoot,
      allowedOrigin: '*',
      clientRoot: '',
      sessionStorePath: path.join(workspaceRoot, '.arissa', 'sessions.json'),
      heartbeatIntervalMs: 15000,
      questProxyUrl: 'https://quest.example.internal',
    },
    sessionStore,
    assistantProvider: createAssistantProvider(),
    transcriptionProvider: createTranscriptionProvider(),
  });

  const server = createHttpServer({
    config: {
      appName: 'Arissa',
      port: 8787,
      workspaceRoot,
      allowedOrigin: '*',
      clientRoot: '',
      sessionStorePath: path.join(workspaceRoot, '.arissa', 'sessions.json'),
      heartbeatIntervalMs: 15000,
      questProxyUrl: 'https://quest.example.internal',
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
    sessionStore,
  };
}

test('connect response advertises the session voice URL', async (t) => {
  const { baseUrl } = await createHarness(t);
  const response = await fetch(`${baseUrl}/v1/connect`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sessionId: 'quest-session',
      source: 'quest-browser',
      deviceId: 'quest-device',
      deviceLabel: 'Quest Browser',
    }),
  });

  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.voiceUrl, '/v1/sessions/quest-session/voice');
});

test('session voice route resolves a transcript into a command', async (t) => {
  const { baseUrl, sessionStore } = await createHarness(t);
  await fetch(`${baseUrl}/v1/connect`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      sessionId: 'voice-session',
      source: 'quest-browser',
      deviceId: 'quest-device',
    }),
  });

  const response = await fetch(`${baseUrl}/v1/sessions/voice-session/voice`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      transcript: 'projects',
      source: 'quest-voice',
    }),
  });

  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.ok, true);
  assert.equal(payload.command, 'projects');
  assert.equal(payload.transcript, 'projects');

  const session = sessionStore.get('voice-session');
  assert.equal(session?.lastEventType, 'voice.completed');
  assert.equal(session?.events.some((event) => event.type === 'voice.command.resolved'), true);
});
