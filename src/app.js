import https from 'node:https';
import { readFile } from 'node:fs/promises';
import { createHttpServer, createRequestHandler } from './httpServer.js';
import { createCommandRegistry } from './commandRegistry.js';
import { createSessionStore } from './sessionStore.js';
import { loadConfig } from './config.js';
import { createAssistantProvider } from './providers/assistantProvider.js';
import { createTranscriptionProvider } from './providers/transcriptionProvider.js';
import { getLocalHttpsUrl } from './questAccess.js';

const config = loadConfig();
const sessionStore = createSessionStore({
  persistencePath: config.sessionStorePath,
});
const assistantProvider = createAssistantProvider();
const transcriptionProvider = createTranscriptionProvider();
const commandRegistry = createCommandRegistry({
  config,
  sessionStore,
  assistantProvider,
  transcriptionProvider,
});

await sessionStore.ready;

const server = createHttpServer({
  config,
  sessionStore,
  commandRegistry,
});

server.listen(config.port, config.bindHost, () => {
  const localHttpsUrl = getLocalHttpsUrl(config);
  const questAccessMessage = config.questProxyUrl
    ? `quest proxy: ${config.questProxyUrl}`
    : localHttpsUrl
      ? `quest proxy: ${localHttpsUrl}`
      : 'quest proxy: not configured';
  console.log(
    `[Arissa] bridge listening on http://${config.bindHost}:${config.port} (${questAccessMessage}, bind host: ${config.bindHost}, workspace root: ${config.workspaceRoot}, client root: ${config.clientRoot}, session store: ${config.sessionStorePath})`,
  );
});

if (config.tlsEnabled) {
  const credentials = await loadTlsCredentials(config);
  const handler = createRequestHandler({
    config,
    sessionStore,
    commandRegistry,
  });
  const tlsServer = https.createServer(credentials, handler);

  tlsServer.listen(config.tlsPort, config.bindHost, () => {
    console.log(
      `[Arissa] quest HTTPS listening on ${getLocalHttpsUrl(config) ?? `https://${config.bindHost}:${config.tlsPort}`}`,
    );
  });
}

async function loadTlsCredentials(config) {
  const [key, cert] = await Promise.all([
    readFile(config.tlsKeyPath),
    readFile(config.tlsCertPath),
  ]);

  return { key, cert };
}
