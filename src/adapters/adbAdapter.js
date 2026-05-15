import { access } from 'node:fs/promises';
import path from 'node:path';
import { runLocalCommand, truncateOutput } from './processAdapter.js';

export async function getQuestDeviceStatus(config = {}) {
  const adb = await resolveAdbInvocation(config);
  if (!adb) {
    return {
      ok: false,
      installed: false,
      connected: false,
      authorized: false,
      devices: [],
      error: 'ADB executable not found on this machine.',
    };
  }

  const listResult = await runAdb(adb, ['devices', '-l'], {
    timeoutMs: 10_000,
    rejectOnError: false,
  });

  if (listResult.exitCode !== 0) {
    return {
      ok: false,
      installed: true,
      connected: false,
      authorized: false,
      devices: [],
      executable: adb.command,
      baseArgs: adb.baseArgs,
      error: extractCommandError(listResult),
    };
  }

  const devices = parseAdbDevicesList(listResult.stdout);
  const quest = findQuestDevice(devices);

  if (!quest) {
    return {
      ok: true,
      installed: true,
      connected: false,
      authorized: false,
      executable: adb.command,
      baseArgs: adb.baseArgs,
      devices,
      error: 'No Quest device detected through ADB.',
    };
  }

  if (quest.state !== 'device') {
    return {
      ok: true,
      installed: true,
      connected: true,
      authorized: false,
      executable: adb.command,
      baseArgs: adb.baseArgs,
      devices,
      quest,
      error: `Quest device is present but not authorized (${quest.state}).`,
    };
  }

  const modelResult = await runAdb(adb, ['-s', quest.serial, 'shell', 'getprop', 'ro.product.model'], {
    timeoutMs: 10_000,
    rejectOnError: false,
  });

  return {
    ok: true,
    installed: true,
    connected: true,
    authorized: true,
    executable: adb.command,
    baseArgs: adb.baseArgs,
    devices,
    quest: {
      ...quest,
      model: (modelResult.stdout || quest.model || '').trim() || quest.model || null,
    },
  };
}

export async function listQuestFiles(config = {}, input = {}) {
  const status = await getQuestDeviceStatus(config);
  if (!status.ok || !status.authorized || !status.quest?.serial) {
    return {
      ok: false,
      connected: status.connected,
      authorized: status.authorized,
      quest: status.quest ?? null,
      error: status.error ?? 'Quest device is not ready.',
    };
  }

  const adb = {
    command: status.executable,
    baseArgs: status.baseArgs ?? [],
  };
  const targetPath = normalizeQuestPath(input.path);
  const result = await runAdb(
    adb,
    ['-s', status.quest.serial, 'shell', 'ls', '-la', targetPath],
    {
      timeoutMs: normalizeTimeout(input.timeoutMs),
      rejectOnError: false,
      maxBuffer: 2 * 1024 * 1024,
    },
  );

  return {
    ok: result.exitCode === 0,
    connected: true,
    authorized: true,
    quest: status.quest,
    path: targetPath,
    exitCode: result.exitCode,
    stdout: truncateOutput(result.stdout, 16_000),
    stderr: truncateOutput(result.stderr, 16_000),
    error: result.exitCode === 0 ? null : extractCommandError(result),
  };
}

async function resolveAdbInvocation(config = {}) {
  const configuredExecutable = config.adbExecutable || process.env.ARISSA_ADB_BIN || '';
  const configuredBaseArgs = Array.isArray(config.adbBaseArgs) ? config.adbBaseArgs : [];
  const candidates = [
    configuredExecutable || null,
    getDefaultAdbPath(),
    'adb',
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (candidate === 'adb') {
      return {
        command: candidate,
        baseArgs: configuredBaseArgs,
      };
    }

    try {
      await access(candidate);
      return {
        command: candidate,
        baseArgs: configuredBaseArgs,
      };
    } catch {
      continue;
    }
  }

  return null;
}

function getDefaultAdbPath() {
  const homeDir = process.env.USERPROFILE || process.env.HOME || '';
  if (!homeDir) {
    return '';
  }

  return path.join(homeDir, '.local', 'android', 'platform-tools', 'adb.exe');
}

function runAdb(adb, args, options) {
  return runLocalCommand(
    adb.command,
    [...(adb.baseArgs ?? []), ...args],
    options,
  );
}

function parseAdbDevicesList(stdout) {
  return String(stdout ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('List of devices attached'))
    .map(parseAdbDeviceLine)
    .filter(Boolean);
}

function parseAdbDeviceLine(line) {
  const [serial, state, ...rest] = line.split(/\s+/);
  if (!serial || !state) {
    return null;
  }

  const metadata = Object.fromEntries(
    rest
      .map((part) => {
        const separatorIndex = part.indexOf(':');
        if (separatorIndex === -1) {
          return null;
        }

        return [
          part.slice(0, separatorIndex),
          part.slice(separatorIndex + 1),
        ];
      })
      .filter(Boolean),
  );

  return {
    serial,
    state,
    product: metadata.product ?? null,
    model: metadata.model ? metadata.model.replaceAll('_', ' ') : null,
    device: metadata.device ?? null,
    transportId: metadata.transport_id ?? null,
    raw: line,
  };
}

function findQuestDevice(devices) {
  return devices.find((device) => {
    const haystack = [
      device.product,
      device.model,
      device.device,
      device.raw,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return haystack.includes('quest') || haystack.includes('panther') || haystack.includes('oculus');
  }) ?? null;
}

function normalizeQuestPath(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return '/sdcard/Download';
  }

  const trimmed = value.trim();
  return trimmed.startsWith('/') ? trimmed : `/sdcard/${trimmed.replace(/^\/+/, '')}`;
}

function normalizeTimeout(value) {
  const parsed = Number.parseInt(String(value ?? 15_000), 10);
  if (!Number.isFinite(parsed) || parsed < 5_000) {
    return 15_000;
  }

  return Math.min(parsed, 120_000);
}

function extractCommandError(result) {
  return (
    String(result.stderr ?? '').trim()
    || String(result.stdout ?? '').trim()
    || 'ADB command failed.'
  );
}
