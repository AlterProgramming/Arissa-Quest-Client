import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { runWorkspaceTests } from '../src/adapters/testAdapter.js';
import { removeTreeWithRetry } from './testCleanup.js';

test('runWorkspaceTests executes the package test script', async (t) => {
  const workspaceRoot = await mkdtemp(path.join(os.tmpdir(), 'arissa-tests-'));

  t.after(async () => {
    await removeTreeWithRetry(workspaceRoot);
  });

  await writeFile(
    path.join(workspaceRoot, 'package.json'),
    JSON.stringify({
      name: 'arissa-fixture',
      private: true,
      type: 'module',
      scripts: {
        test: 'node --test ./fixture.test.js',
      },
    }, null, 2),
  );

  await writeFile(
    path.join(workspaceRoot, 'fixture.test.js'),
    [
      "import assert from 'node:assert/strict';",
      "import test from 'node:test';",
      '',
      "test('fixture', () => {",
      "  assert.equal(2 + 2, 4);",
      '});',
      '',
    ].join('\n'),
  );

  const result = await runWorkspaceTests(workspaceRoot, { timeoutMs: 30_000 });

  assert.equal(result.ok, true);
  assert.equal(result.script, 'test');
  assert.equal(result.exitCode, 0);
  assert.equal(result.workspace.targetPath, workspaceRoot);
  assert.equal(result.runner, 'npm');
});
