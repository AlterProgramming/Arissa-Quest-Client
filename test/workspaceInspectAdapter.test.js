import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  listWorkspaceDirectory,
  readWorkspaceFile,
  searchWorkspace,
} from '../src/adapters/workspaceInspectAdapter.js';
import { removeTreeWithRetry } from './testCleanup.js';

async function createWorkspaceFixture(t) {
  const workspaceRoot = await mkdtemp(path.join(os.tmpdir(), 'arissa-inspect-'));
  await mkdir(path.join(workspaceRoot, 'src'));
  await writeFile(
    path.join(workspaceRoot, 'src', 'example.js'),
    [
      "export function greet(name) {",
      "  return `hello ${name}`;",
      '}',
      '',
      "export const marker = 'quest-surface';",
      '',
    ].join('\n'),
    'utf8',
  );

  t.after(async () => {
    await removeTreeWithRetry(workspaceRoot);
  });

  return workspaceRoot;
}

test('listWorkspaceDirectory returns sorted directory entries', async (t) => {
  const workspaceRoot = await createWorkspaceFixture(t);
  const result = await listWorkspaceDirectory(workspaceRoot, { path: 'src' });

  assert.equal(result.count, 1);
  assert.equal(result.entries[0].name, 'example.js');
  assert.equal(result.entries[0].path, path.join('src', 'example.js'));
});

test('readWorkspaceFile returns a bounded text slice', async (t) => {
  const workspaceRoot = await createWorkspaceFixture(t);
  const result = await readWorkspaceFile(workspaceRoot, {
    path: 'src/example.js',
    startLine: 2,
    endLine: 4,
  });

  assert.equal(result.file.path, path.join('src', 'example.js'));
  assert.equal(result.file.startLine, 2);
  assert.equal(result.file.endLine, 4);
  assert.match(result.content, /hello/);
  assert.doesNotMatch(result.content, /greet\(name\)/);
});

test('searchWorkspace returns ripgrep matches within workspace', async (t) => {
  const workspaceRoot = await createWorkspaceFixture(t);
  const result = await searchWorkspace(workspaceRoot, {
    pattern: 'quest-surface',
  });

  assert.equal(result.ok, true);
  assert.equal(result.count, 1);
  assert.equal(result.matches[0].path, path.join('src', 'example.js'));
  assert.match(result.matches[0].preview, /quest-surface/);
});
