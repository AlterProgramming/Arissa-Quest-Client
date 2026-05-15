import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createCommandRegistry } from '../src/commandRegistry.js';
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
  const workspaceRoot = await mkdtemp(path.join(os.tmpdir(), 'arissa-registry-'));
  await Promise.all([
    mkdir(path.join(workspaceRoot, 'alpha')),
    mkdir(path.join(workspaceRoot, 'beta')),
    mkdir(path.join(workspaceRoot, 'src')),
  ]);
  await writeFile(
    path.join(workspaceRoot, 'package.json'),
    JSON.stringify(
      {
        name: 'arissa-fixture',
        version: '1.2.3',
        private: true,
        scripts: {
          test: 'node --test',
          lint: 'echo lint',
        },
      },
      null,
      2,
    ),
    'utf8',
  );
  await writeFile(
    path.join(workspaceRoot, 'alpha', 'notes.txt'),
    'quest coding surface\nalpha line two\n',
    'utf8',
  );
  await writeFile(
    path.join(workspaceRoot, 'src', 'example.js'),
    'export const example = true;\nconsole.log(example);\n',
    'utf8',
  );
  await writeFile(
    path.join(workspaceRoot, 'fake-adb.mjs'),
    [
      "const args = process.argv.slice(2);",
      "if (args[0] === 'devices' && args[1] === '-l') {",
      "  console.log('List of devices attached');",
      "  console.log('340YC10G7Y13HR device product:panther model:Quest_3S device:panther transport_id:1');",
      "  process.exit(0);",
      "}",
      "if (args[0] === '-s' && args[2] === 'shell' && args[3] === 'getprop') {",
      "  console.log('Quest 3S');",
      "  process.exit(0);",
      "}",
      "if (args[0] === '-s' && args[2] === 'shell' && args[3] === 'ls') {",
      "  console.log('total 1');",
      "  console.log('-rw-rw---- 1 u0_a1 media_rw 42 2026-04-19 03:00 scratch.txt');",
      "  process.exit(0);",
      "}",
      "process.exit(0);",
      '',
    ].join('\n'),
    'utf8',
  );

  const sessionStore = createSessionStore({
    persistencePath: path.join(workspaceRoot, '.arissa', 'sessions.json'),
    logger: createLogger(),
  });
  await sessionStore.ready;

  t.after(async () => {
    await sessionStore.flush();
    await removeTreeWithRetry(workspaceRoot);
  });

  return {
    workspaceRoot,
    sessionStore,
    registry: createCommandRegistry({
      config: {
        appName: 'Arissa',
        port: 8787,
        workspaceRoot,
        adbExecutable: process.execPath,
        adbBaseArgs: [path.join(workspaceRoot, 'fake-adb.mjs')],
      },
      sessionStore,
      assistantProvider: createAssistantProvider(),
      transcriptionProvider: createTranscriptionProvider(),
    }),
  };
}

test('command registry exposes workspace and approval metadata', async (t) => {
  const { registry } = await createHarness(t);
  const commands = registry.listCommands();

  assert.equal(commands.some(({ name }) => name === 'https-status'), true);
  assert.equal(commands.some(({ name }) => name === 'git-status'), true);
  assert.equal(commands.some(({ name }) => name === 'workspace-overview'), true);
  assert.equal(commands.some(({ name }) => name === 'project-summary'), true);
  assert.equal(commands.some(({ name }) => name === 'find-path'), true);
  assert.equal(commands.some(({ name }) => name === 'inspect-path'), true);
  assert.equal(commands.some(({ name }) => name === 'session-summary'), true);
  assert.equal(commands.some(({ name }) => name === 'quest-status'), true);
  assert.equal(commands.some(({ name }) => name === 'quest-files'), true);
  assert.equal(commands.some(({ name }) => name === 'list-dir'), true);
  assert.equal(commands.some(({ name }) => name === 'read-file'), true);
  assert.equal(commands.some(({ name }) => name === 'search'), true);
  assert.deepEqual(
    commands.find(({ name }) => name === 'run-tests'),
    {
      name: 'run-tests',
      description: 'Run the workspace package test script for the selected project.',
      approvalRequired: true,
    },
  );
});

test('projects command lists workspace directories', async (t) => {
  const { registry } = await createHarness(t);
  const result = await registry.execute({
    command: 'projects',
    source: 'test-suite',
    args: { limit: 2 },
  });

  assert.equal(result.ok, true);
  assert.equal(result.command, 'projects');
  assert.deepEqual(result.output.projects, ['alpha', 'beta']);
});

test('workspace-overview summarizes workspace metadata', async (t) => {
  const { registry } = await createHarness(t);
  const result = await registry.execute({
    command: 'workspace-overview',
    source: 'test-suite',
  });

  assert.equal(result.ok, true);
  assert.equal(result.command, 'workspace-overview');
  assert.equal(result.output.packageManifest.name, 'arissa-fixture');
  assert.deepEqual(result.output.packageManifest.scripts, ['lint', 'test']);
  assert.equal(result.output.directory.count > 0, true);
});

test('project-summary includes package and git context', async (t) => {
  const { registry } = await createHarness(t);
  const result = await registry.execute({
    command: 'project-summary',
    source: 'test-suite',
  });

  assert.equal(result.ok, true);
  assert.equal(result.command, 'project-summary');
  assert.equal(result.output.packageManifest.name, 'arissa-fixture');
  assert.equal(Array.isArray(result.output.entries), true);
  assert.equal(result.output.git, null);
});

test('find-path locates matching workspace file paths', async (t) => {
  const { registry } = await createHarness(t);
  const result = await registry.execute({
    command: 'find-path',
    source: 'test-suite',
    args: {
      query: 'example',
    },
  });

  assert.equal(result.ok, true);
  assert.equal(result.command, 'find-path');
  assert.equal(result.output.count, 1);
  assert.equal(result.output.matches[0].path, path.join('src', 'example.js'));
});

test('inspect-path previews files without switching commands', async (t) => {
  const { registry } = await createHarness(t);
  const result = await registry.execute({
    command: 'inspect-path',
    source: 'test-suite',
    args: {
      path: path.join('src', 'example.js'),
    },
  });

  assert.equal(result.ok, true);
  assert.equal(result.command, 'inspect-path');
  assert.equal(result.output.target.type, 'file');
  assert.match(result.output.content, /export const example/);
});

test('session-summary reports recent command activity', async (t) => {
  const { registry } = await createHarness(t);
  const first = await registry.execute({
    command: 'projects',
    source: 'test-suite',
  });
  const result = await registry.execute({
    command: 'session-summary',
    source: 'test-suite',
    args: {
      sessionId: first.sessionId,
    },
  });

  assert.equal(result.ok, true);
  assert.equal(result.command, 'session-summary');
  assert.equal(result.output.sessionId, first.sessionId);
  assert.equal(result.output.commandCounts.projects >= 1, true);
  assert.equal(result.output.recentEvents.length > 0, true);
});

test('voice intake resolves an explicit command and records voice events', async (t) => {
  const { registry, sessionStore } = await createHarness(t);
  const result = await registry.executeVoice({
    sessionId: 'voice-session',
    source: 'quest-voice',
    transcript: 'projects',
  });

  assert.equal(result.ok, true);
  assert.equal(result.command, 'projects');
  assert.equal(result.transcript, 'projects');
  assert.equal(result.voice.command, 'projects');
  assert.equal(sessionStore.get(result.sessionId)?.lastEventType, 'voice.completed');
  assert.equal(
    sessionStore.get(result.sessionId)?.events.some((event) => event.type === 'voice.command.resolved'),
    true,
  );
});

test('approval-gated commands mint and redeem a session-bound token', async (t) => {
  const { registry, sessionStore } = await createHarness(t);
  const first = await registry.execute({
    command: 'run-tests',
    source: 'test-suite',
  });

  assert.equal(first.ok, false);
  assert.equal(first.approvalRequired, true);
  assert.match(first.approvalToken, /-/);

  const beforeRedeem = sessionStore.list().find((session) => session.sessionId === first.sessionId);
  assert.equal(beforeRedeem?.approvalPending, true);
  assert.equal(beforeRedeem?.approvalCommand, 'run-tests');

  const second = await registry.execute({
    sessionId: first.sessionId,
    command: 'run-tests',
    source: 'test-suite',
    approvalToken: first.approvalToken,
  });

  assert.equal(second.ok, true);
  assert.equal(second.command, 'run-tests');

  const afterRedeem = sessionStore.list().find((session) => session.sessionId === first.sessionId);
  assert.equal(afterRedeem?.approvalPending, false);
});

test('voice approval-gated commands mint and redeem a token', async (t) => {
  const { registry, sessionStore } = await createHarness(t);
  const first = await registry.executeVoice({
    sessionId: 'voice-session',
    source: 'quest-voice',
    transcript: 'run tests',
  });

  assert.equal(first.ok, false);
  assert.equal(first.approvalRequired, true);
  assert.equal(first.command, 'run-tests');
  assert.equal(first.transcript, 'run tests');
  assert.match(first.approvalToken, /-/);

  const session = sessionStore.get(first.sessionId);
  assert.equal(session?.lastEventType, 'voice.awaiting_approval');
  assert.equal(session?.events.some((event) => event.type === 'command.awaiting_approval'), true);
  assert.equal(session?.events.some((event) => event.type === 'voice.command.resolved'), true);

  const second = await registry.executeVoice({
    sessionId: first.sessionId,
    source: 'quest-voice',
    transcript: 'run tests',
    approvalToken: first.approvalToken,
  });

  assert.equal(second.ok, true);
  assert.equal(second.command, 'run-tests');
  assert.equal(second.transcript, 'run tests');
  assert.equal(sessionStore.get(first.sessionId)?.lastEventType, 'voice.completed');
});

test('read-file returns workspace file contents', async (t) => {
  const { registry } = await createHarness(t);
  const result = await registry.execute({
    command: 'read-file',
    source: 'test-suite',
    args: {
      project: 'alpha',
      path: 'notes.txt',
    },
  });

  assert.equal(result.ok, true);
  assert.equal(result.command, 'read-file');
  assert.match(result.output.content, /quest coding surface/);
});

test('search returns workspace matches', async (t) => {
  const { registry } = await createHarness(t);
  const result = await registry.execute({
    command: 'search',
    source: 'test-suite',
    args: {
      pattern: 'quest coding surface',
    },
  });

  assert.equal(result.ok, true);
  assert.equal(result.command, 'search');
  assert.equal(result.output.count, 1);
  assert.match(result.output.matches[0].path, /alpha[\\/]notes\.txt/);
});

test('quest-status reports adb-backed quest details', async (t) => {
  const { registry } = await createHarness(t);
  const result = await registry.execute({
    command: 'quest-status',
    source: 'test-suite',
  });

  assert.equal(result.ok, true);
  assert.equal(result.command, 'quest-status');
  assert.equal(result.output.connected, true);
  assert.equal(result.output.authorized, true);
  assert.equal(result.output.quest?.model, 'Quest 3S');
});

test('run-tests requires approval before execution', async (t) => {
  const { registry, sessionStore } = await createHarness(t);
  const result = await registry.execute({
    command: 'run-tests',
    source: 'test-suite',
  });

  assert.equal(result.ok, false);
  assert.equal(result.approvalRequired, true);
  assert.match(result.error, /Approval required/i);

  const session = sessionStore.get(result.sessionId);
  assert.equal(session?.lastEventType, 'command.awaiting_approval');
  assert.equal(session?.events.at(-1)?.command, 'run-tests');
});
