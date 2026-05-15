import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { getQuestDeviceStatus, listQuestFiles } from '../src/adapters/adbAdapter.js';
import { removeTreeWithRetry } from './testCleanup.js';

async function createFakeAdb(t, scriptSource) {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'arissa-adb-'));
  const scriptPath = path.join(tempDir, 'fake-adb.mjs');
  await writeFile(scriptPath, scriptSource, 'utf8');

  t.after(async () => {
    await removeTreeWithRetry(tempDir);
  });

  return {
    adbExecutable: process.execPath,
    adbBaseArgs: [scriptPath],
  };
}

test('getQuestDeviceStatus reports an authorized Quest device', async (t) => {
  const config = await createFakeAdb(t, `
    const args = process.argv.slice(2);
    if (args[0] === 'devices' && args[1] === '-l') {
      console.log('List of devices attached');
      console.log('340YC10G7Y13HR device product:panther model:Quest_3S device:panther transport_id:1');
      process.exit(0);
    }
    if (args[0] === '-s' && args[2] === 'shell' && args[3] === 'getprop') {
      console.log('Quest 3S');
      process.exit(0);
    }
    console.error('unexpected args', args.join(' '));
    process.exit(1);
  `);

  const result = await getQuestDeviceStatus(config);

  assert.equal(result.ok, true);
  assert.equal(result.connected, true);
  assert.equal(result.authorized, true);
  assert.equal(result.quest?.serial, '340YC10G7Y13HR');
  assert.equal(result.quest?.model, 'Quest 3S');
});

test('getQuestDeviceStatus surfaces unauthorized quest state', async (t) => {
  const config = await createFakeAdb(t, `
    const args = process.argv.slice(2);
    if (args[0] === 'devices' && args[1] === '-l') {
      console.log('List of devices attached');
      console.log('340YC10G7Y13HR unauthorized product:panther model:Quest_3S device:panther transport_id:1');
      process.exit(0);
    }
    process.exit(0);
  `);

  const result = await getQuestDeviceStatus(config);

  assert.equal(result.ok, true);
  assert.equal(result.connected, true);
  assert.equal(result.authorized, false);
  assert.match(result.error, /not authorized/i);
});

test('listQuestFiles returns remote directory output for authorized quest', async (t) => {
  const config = await createFakeAdb(t, `
    const args = process.argv.slice(2);
    if (args[0] === 'devices' && args[1] === '-l') {
      console.log('List of devices attached');
      console.log('340YC10G7Y13HR device product:panther model:Quest_3S device:panther transport_id:1');
      process.exit(0);
    }
    if (args[0] === '-s' && args[2] === 'shell' && args[3] === 'getprop') {
      console.log('Quest 3S');
      process.exit(0);
    }
    if (args[0] === '-s' && args[2] === 'shell' && args[3] === 'ls') {
      console.log('total 2');
      console.log('-rw-rw---- 1 u0_a1 media_rw 1234 2026-04-19 02:00 notes.txt');
      process.exit(0);
    }
    console.error('unexpected args', args.join(' '));
    process.exit(1);
  `);

  const result = await listQuestFiles(config, { path: '/sdcard/Documents' });

  assert.equal(result.ok, true);
  assert.equal(result.path, '/sdcard/Documents');
  assert.match(result.stdout, /notes\.txt/);
});
