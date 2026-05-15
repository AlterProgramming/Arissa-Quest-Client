import { access } from 'node:fs/promises';
import { runLocalCommand } from './processAdapter.js';

export async function getHttpsTunnelStatus(bridgePort) {
  const executable = await resolveTailscaleExecutable();
  if (!executable) {
    return {
      ok: false,
      installed: false,
      ready: false,
      bridgePort,
      error: 'Tailscale CLI not found on this machine.',
    };
  }

  const versionResult = await runLocalCommand(executable, ['version'], {
    timeoutMs: 10_000,
    rejectOnError: false,
  });

  const base = {
    executable,
    installed: true,
    version: versionResult.stdout.split(/\r?\n/)[0]?.trim() || 'unknown',
    bridgePort,
  };

  const statusResult = await runLocalCommand(executable, ['status', '--json'], {
    timeoutMs: 10_000,
    rejectOnError: false,
  });

  if (statusResult.exitCode !== 0) {
    return {
      ...base,
      ok: false,
      ready: false,
      needsElevation: isAccessDenied(statusResult.stderr || statusResult.stdout),
      error: extractTailscaleError(statusResult),
    };
  }

  const status = JSON.parse(statusResult.stdout || '{}');
  const dnsName = normalizeDnsName(status?.Self?.DNSName);
  const backendState = status?.BackendState ?? 'unknown';

  const serveResult = await runLocalCommand(executable, ['serve', 'status', '--json'], {
    timeoutMs: 10_000,
    rejectOnError: false,
  });

  const serveConfig = serveResult.exitCode === 0
    ? JSON.parse(serveResult.stdout || '{}')
    : null;

  return {
    ...base,
    ok: true,
    ready: backendState === 'Running',
    backendState,
    dnsName,
    secureUrl: dnsName ? `https://${dnsName}` : null,
    tailscaleIps: Array.isArray(status?.TailscaleIPs) ? status.TailscaleIPs : [],
    tailnet: status?.CurrentTailnet?.Name ?? null,
    serveActive: hasServeConfig(serveConfig),
    serveConfig,
    serveError: serveResult.exitCode === 0 ? null : extractTailscaleError(serveResult),
  };
}

export async function publishHttpsTunnel(bridgePort) {
  const executable = await resolveTailscaleExecutable();
  if (!executable) {
    return {
      ok: false,
      installed: false,
      ready: false,
      bridgePort,
      error: 'Tailscale CLI not found on this machine.',
    };
  }

  const publishResult = await runLocalCommand(
    executable,
    ['serve', '--bg', '--yes', String(bridgePort)],
    {
      timeoutMs: 20_000,
      rejectOnError: false,
    },
  );

  if (publishResult.exitCode !== 0) {
    return {
      ok: false,
      installed: true,
      ready: false,
      bridgePort,
      executable,
      needsElevation: isAccessDenied(publishResult.stderr || publishResult.stdout),
      error: extractTailscaleError(publishResult),
    };
  }

  const status = await getHttpsTunnelStatus(bridgePort);
  return {
    ...status,
    ok: status.ok && status.serveActive,
    published: true,
    action: `tailscale serve --bg --yes ${bridgePort}`,
  };
}

async function resolveTailscaleExecutable() {
  const candidates = [
    process.env.ARISSA_TAILSCALE_BIN,
    process.platform === 'win32' ? 'C:\\Program Files\\Tailscale\\tailscale.exe' : null,
    'tailscale',
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (candidate === 'tailscale') {
      return candidate;
    }

    try {
      await access(candidate);
      return candidate;
    } catch {
      continue;
    }
  }

  return null;
}

function extractTailscaleError(result) {
  return (
    result.stderr.trim()
    || result.stdout.trim()
    || 'Tailscale command failed.'
  );
}

function normalizeDnsName(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim().replace(/\.$/, '');
  return trimmed || null;
}

function hasServeConfig(value) {
  return Boolean(
    value
    && typeof value === 'object'
    && !Array.isArray(value)
    && Object.keys(value).length > 0,
  );
}

function isAccessDenied(value) {
  return /access is denied/i.test(String(value ?? ''));
}
