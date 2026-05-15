import assert from 'node:assert/strict';
import { mkdir, mkdtemp, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  listWorkspaceProjects,
  resolveWorkspaceTarget,
} from '../src/adapters/workspaceAdapter.js';
import {
  listWorkspaceDirectory,
  readWorkspaceFile,
} from '../src/adapters/workspaceInspectAdapter.js';
import { removeTreeWithRetry } from './testCleanup.js';

async function createContainmentFixture(t) {
  const workspaceRoot = await mkdtemp(path.join(os.tmpdir(), 'arissa-containment-'));
  const outsideRoot = await mkdtemp(path.join(os.tmpdir(), 'arissa-outside-'));

  const safeProject = path.join(workspaceRoot, 'safe');
  const escapeProject = path.join(workspaceRoot, 'escape-project');
  const escapeDir = path.join(safeProject, 'escape');

  await mkdir(safeProject, { recursive: true });
  await mkdir(path.join(safeProject, 'src'), { recursive: true });
  await mkdir(outsideRoot, { recursive: true });

  await writeFile(path.join(safeProject, 'src', 'app.js'), 'export const ok = true;\n', 'utf8');
  await writeFile(path.join(outsideRoot, 'package.json'), '{"name":"outside"}', 'utf8');
  await writeFile(path.join(outsideRoot, 'secret.txt'), 'outside workspace\n', 'utf8');

  await symlink(outsideRoot, escapeProject, process.platform === 'win32' ? 'junction' : 'dir');
  await symlink(outsideRoot, escapeDir, process.platform === 'win32' ? 'junction' : 'dir');

  t.after(async () => {
    await removeTreeWithRetry(workspaceRoot);
    await removeTreeWithRetry(outsideRoot);
  });

  return {
    workspaceRoot,
    outsideRoot,
    safeProject,
    escapeProject,
  };
}

test('listWorkspaceProjects excludes symlinked projects that escape the workspace', async (t) => {
  const { workspaceRoot } = await createContainmentFixture(t);
  const result = await listWorkspaceProjects(workspaceRoot);

  assert.deepEqual(result, ['safe']);
});

test('resolveWorkspaceTarget rejects project symlinks that escape the workspace', async (t) => {
  const { workspaceRoot } = await createContainmentFixture(t);

  await assert.rejects(
    resolveWorkspaceTarget(workspaceRoot, { project: 'escape-project' }),
    /must stay within/i,
  );
});

test('directory listings skip nested escape links and file reads reject them', async (t) => {
  const { workspaceRoot } = await createContainmentFixture(t);

  const listing = await listWorkspaceDirectory(workspaceRoot, { project: 'safe' });
  assert.equal(listing.entries.some((entry) => entry.name === 'escape'), false);
  assert.equal(listing.entries.some((entry) => entry.path.includes('escape')), false);

  await assert.rejects(
    readWorkspaceFile(workspaceRoot, {
      project: 'safe',
      path: 'escape/secret.txt',
    }),
    /must stay within|does not exist/i,
  );
});
