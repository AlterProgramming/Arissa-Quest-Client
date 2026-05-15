import path from 'node:path';
import { access } from 'node:fs/promises';
import { runLocalCommand, truncateOutput } from './processAdapter.js';
import { readPackageManifest, resolveWorkspaceTarget } from './workspaceAdapter.js';

export async function runWorkspaceTests(workspaceRoot, input = {}) {
  const workspace = await resolveWorkspaceTarget(workspaceRoot, input);
  let manifestInfo;
  try {
    manifestInfo = await readPackageManifest(workspace.targetPath);
  } catch (error) {
    return {
      ok: false,
      workspace,
      error: error instanceof Error ? error.message : 'Failed to read package.json.',
    };
  }

  if (!manifestInfo?.manifest) {
    return {
      ok: false,
      workspace,
      error: `No package.json found in ${workspace.targetPath}.`,
    };
  }

  const script = normalizeOptionalString(input.script) ?? 'test';
  const scripts = manifestInfo.manifest.scripts ?? {};
  if (!scripts[script]) {
    return {
      ok: false,
      workspace,
      error: `No "${script}" script found in ${manifestInfo.manifestPath}.`,
      availableScripts: Object.keys(scripts),
    };
  }

  const runner = await resolveNpmRunner();
  const result = await runLocalCommand(
    runner.command,
    [...runner.baseArgs, 'run', script],
    {
      cwd: workspace.targetPath,
      env: runner.env,
      timeoutMs: normalizeTimeout(input.timeoutMs),
      rejectOnError: false,
      maxBuffer: 4 * 1024 * 1024,
    },
  );

  return {
    ok: result.exitCode === 0,
    workspace,
    script,
    runner: runner.label,
    exitCode: result.exitCode,
    durationMs: result.durationMs,
    stdout: truncateOutput(result.stdout, 16_000),
    stderr: truncateOutput(result.stderr, 16_000),
  };
}

async function resolveNpmRunner() {
  const nodeExecutable = process.execPath;
  const nodeInstallDir = path.dirname(nodeExecutable);
  const npmCli = path.join(
    nodeInstallDir,
    'node_modules',
    'npm',
    'bin',
    'npm-cli.js',
  );
  const npmCmd = path.join(nodeInstallDir, 'npm.cmd');

  try {
    await access(npmCli);
    return {
      command: nodeExecutable,
      baseArgs: [npmCli],
      env: buildRunnerEnv(nodeInstallDir),
      label: 'npm',
    };
  } catch {
    try {
      await access(npmCmd);
      return {
        command: npmCmd,
        baseArgs: [],
        env: buildRunnerEnv(nodeInstallDir),
        label: 'npm',
      };
    } catch {
      // Fall through to a plain npm lookup for non-Windows installs.
    }

    return {
      command: 'npm',
      baseArgs: [],
      env: buildRunnerEnv(nodeInstallDir),
      label: 'npm',
    };
  }
}

function buildRunnerEnv(nodeInstallDir) {
  const pathValue = process.env.PATH ?? process.env.Path ?? '';
  return {
    PATH: pathValue ? `${nodeInstallDir}${path.delimiter}${pathValue}` : nodeInstallDir,
  };
}

function normalizeOptionalString(value) {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed || undefined;
}

function normalizeTimeout(value) {
  const parsed = Number.parseInt(String(value ?? 120_000), 10);
  if (!Number.isFinite(parsed) || parsed < 5_000) {
    return 120_000;
  }

  return Math.min(parsed, 15 * 60_000);
}
