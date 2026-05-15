import { execFile } from 'node:child_process';

export function runLocalCommand(
  command,
  args = [],
  {
    cwd,
    env,
    timeoutMs = 30_000,
    maxBuffer = 1024 * 1024,
    rejectOnError = true,
  } = {},
) {
  const startedAt = Date.now();

  return new Promise((resolve, reject) => {
    execFile(
      command,
      args,
      {
        cwd,
        env: {
          ...process.env,
          ...env,
        },
        timeout: timeoutMs,
        maxBuffer,
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        const result = {
          ok: !error,
          command,
          args,
          cwd: cwd ?? process.cwd(),
          stdout,
          stderr,
          durationMs: Date.now() - startedAt,
          exitCode: typeof error?.code === 'number' ? error.code : 0,
          timedOut: error?.killed === true,
        };

        if (!error || !rejectOnError) {
          resolve(result);
          return;
        }

        const wrappedError = new Error(
          stderr.trim() || stdout.trim() || error.message || 'Command execution failed.',
        );
        wrappedError.result = result;
        reject(wrappedError);
      },
    );
  });
}

export function truncateOutput(value, limit = 12_000) {
  const text = String(value ?? '').trim();
  if (!text || text.length <= limit) {
    return text;
  }

  return `${text.slice(0, limit)}\n... [truncated ${text.length - limit} chars]`;
}
