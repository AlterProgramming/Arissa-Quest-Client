import path from 'node:path';

export function loadConfig() {
  const port = Number.parseInt(process.env.ARISSA_PORT ?? '8787', 10);
  const tlsPort = Number.parseInt(process.env.ARISSA_TLS_PORT ?? '8788', 10);
  const bindHost = normalizeOptionalHostname(process.env.ARISSA_BIND_HOST ?? '127.0.0.1');
  const heartbeatIntervalMs = Number.parseInt(
    process.env.ARISSA_HEARTBEAT_INTERVAL_MS ?? '15000',
    10,
  );
  const workspaceRoot = path.resolve(
    process.env.ARISSA_WORKSPACE_ROOT ?? process.cwd(),
  );
  const clientRoot = path.resolve(
    process.env.ARISSA_CLIENT_ROOT ?? path.join(workspaceRoot, 'client'),
  );
  const sessionStorePath = path.resolve(
    process.env.ARISSA_SESSION_STORE_PATH
      ?? path.join(workspaceRoot, '.arissa', 'sessions.json'),
  );
  const questProxyUrl = normalizeOptionalUrl(
    process.env.ARISSA_QUEST_PROXY_URL
      ?? process.env.ARISSA_PUBLIC_BASE_URL
      ?? '',
  );
  const bridgeAuthToken = normalizeOptionalToken(process.env.ARISSA_BRIDGE_TOKEN);
  const tlsKeyPath = normalizeOptionalPath(process.env.ARISSA_TLS_KEY_PATH);
  const tlsCertPath = normalizeOptionalPath(process.env.ARISSA_TLS_CERT_PATH);
  const questHostname = normalizeOptionalHostname(process.env.ARISSA_QUEST_HOSTNAME);
  const tlsEnabled = Boolean(tlsKeyPath && tlsCertPath);
  const adbExecutable = normalizeOptionalPathOrCommand(process.env.ARISSA_ADB_BIN);
  const adbBaseArgs = normalizeOptionalArgs(process.env.ARISSA_ADB_ARGS);

  return {
    appName: 'Arissa',
    port: Number.isFinite(port) ? port : 8787,
    tlsPort: Number.isFinite(tlsPort) ? tlsPort : 8788,
    bindHost: bindHost || '127.0.0.1',
    heartbeatIntervalMs:
      Number.isFinite(heartbeatIntervalMs) && heartbeatIntervalMs >= 5000
        ? heartbeatIntervalMs
        : 15000,
    allowedOrigin: process.env.ARISSA_ALLOWED_ORIGIN ?? '*',
    workspaceRoot,
    clientRoot,
    sessionStorePath,
    questProxyUrl,
    bridgeAuthToken,
    questHostname,
    tlsEnabled,
    tlsKeyPath,
    tlsCertPath,
    adbExecutable,
    adbBaseArgs,
  };
}

function normalizeOptionalUrl(value) {
  if (typeof value !== 'string') {
    return '';
  }

  const trimmed = value.trim();
  return trimmed.endsWith('/') ? trimmed.slice(0, -1) : trimmed;
}

function normalizeOptionalPath(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return '';
  }

  return path.resolve(value.trim());
}

function normalizeOptionalHostname(value) {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

function normalizeOptionalPathOrCommand(value) {
  if (typeof value !== 'string') {
    return '';
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return '';
  }

  if (/^[a-z]+$/i.test(trimmed)) {
    return trimmed;
  }

  return path.resolve(trimmed);
}

function normalizeOptionalToken(value) {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim();
}

function normalizeOptionalArgs(value) {
  if (typeof value !== 'string') {
    return [];
  }

  const trimmed = value.trim();
  if (!trimmed) {
    return [];
  }

  return trimmed
    .split(/\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
}
