export function createQuestAccessStatus(config) {
  const localHttpsUrl = getLocalHttpsUrl(config);
  const preferredUrl = config.questProxyUrl || localHttpsUrl || null;
  const modeLabel = config.questProxyUrl
    ? 'proxy'
    : localHttpsUrl
      ? 'local-https'
      : 'direct';

  return {
    mode: preferredUrl ? 'proxy' : 'direct',
    modeLabel,
    configured: Boolean(preferredUrl),
    reachable: null,
    preferredUrl,
    localBridgePort: config.port,
    localTls: {
      enabled: Boolean(config.tlsEnabled),
      port: config.tlsPort,
      hostname: config.questHostname || null,
      certPath: config.tlsCertPath || null,
      keyPath: config.tlsKeyPath || null,
      url: localHttpsUrl,
    },
  };
}

export function getLocalHttpsUrl(config) {
  if (!config.tlsEnabled || !config.questHostname) {
    return null;
  }

  const defaultPort = config.tlsPort === 443 || !config.tlsPort;
  const portSegment = defaultPort ? '' : `:${config.tlsPort}`;
  return `https://${config.questHostname}${portSegment}`;
}
