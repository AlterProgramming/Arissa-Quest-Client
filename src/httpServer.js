import http from 'node:http';
import path from 'node:path';
import { promises as fs } from 'node:fs';
import { timingSafeEqual } from 'node:crypto';
import { createQuestAccessStatus } from './questAccess.js';

export function createHttpServer({ config, sessionStore, commandRegistry }) {
  return http.createServer(createRequestHandler({
    config,
    sessionStore,
    commandRegistry,
  }));
}

export function createRequestHandler({ config, sessionStore, commandRegistry }) {
  return async (request, response) => {
    const requestUrl = getRequestUrl(request);
    const pathname = normalizePathname(requestUrl.pathname);

    setCorsHeaders(response, config.allowedOrigin);

    try {
      if (request.method === 'OPTIONS') {
        response.writeHead(204);
        response.end();
        return;
      }

      if (!isAuthorizedRequest(request, config)) {
        writeUnauthorized(response);
        return;
      }

      if (request.method === 'GET' && pathname === '/health') {
        writeJson(response, 200, {
          ok: true,
          service: config.appName,
          uptimeSeconds: Math.round(process.uptime()),
          sessions: sessionStore.count(),
          providers: commandRegistry.getProviderStatus(),
          clientRoot: config.clientRoot,
          sessionStorePath: config.sessionStorePath,
          heartbeatIntervalMs: config.heartbeatIntervalMs,
          questAccess: createQuestAccessStatus(config),
        });
        return;
      }

      if (request.method === 'GET' && pathname === '/v1/commands') {
        writeJson(response, 200, {
          ok: true,
          commands: commandRegistry.listCommands(),
        });
        return;
      }

      if (request.method === 'POST' && pathname === '/v1/connect') {
        const body = await readJsonBody(request);
        const session = sessionStore.connect(body);
        writeJson(response, 200, {
          ok: true,
          deviceId: session.deviceId,
          sessionId: session.sessionId,
          heartbeatIntervalMs: config.heartbeatIntervalMs,
          eventsUrl: `/v1/sessions/${encodeURIComponent(session.sessionId)}/events`,
          voiceUrl: `/v1/sessions/${encodeURIComponent(session.sessionId)}/voice`,
          commandsUrl: '/v1/commands',
          questAccess: createQuestAccessStatus(config),
          session,
        });
        return;
      }

      if (request.method === 'POST' && pathname === '/v1/commands') {
        const body = await readJsonBody(request);
        const result = await commandRegistry.execute(body);
        writeJson(response, result.ok ? 200 : 400, result);
        return;
      }

      if (request.method === 'POST' && pathname === '/v1/voice') {
        const body = await readJsonBody(request);
        const result = await commandRegistry.executeVoice(body);
        writeJson(response, result.ok ? 200 : 400, result);
        return;
      }

      if (request.method === 'GET' && pathname === '/v1/sessions') {
        writeJson(response, 200, {
          ok: true,
          sessions: sessionStore.list(),
        });
        return;
      }

      if (request.method === 'POST' && pathname === '/v1/sessions') {
        const body = await readJsonBody(request);
        const session = sessionStore.createSession(body);
        writeJson(response, 200, {
          ok: true,
          session,
        });
        return;
      }

      const sessionVoiceMatch = pathname.match(/^\/v1\/sessions\/([^/]+)\/voice$/);
      if (request.method === 'POST' && sessionVoiceMatch) {
        const sessionId = decodePathSegment(sessionVoiceMatch[1]);
        const body = await readJsonBody(request);
        const result = await commandRegistry.executeVoice({
          ...body,
          sessionId,
        });
        writeJson(response, result.ok ? 200 : 400, result);
        return;
      }

      const sessionPathMatch = pathname.match(/^\/v1\/sessions\/([^/]+)$/);
      if (request.method === 'GET' && sessionPathMatch) {
        const sessionId = decodePathSegment(sessionPathMatch[1]);
        const session = sessionStore.get(sessionId);
        if (!session) {
          writeJson(response, 404, {
            ok: false,
            error: `Unknown session: ${sessionId}`,
          });
          return;
        }

        writeJson(response, 200, {
          ok: true,
          session,
        });
        return;
      }

      const sessionHeartbeatMatch = pathname.match(/^\/v1\/sessions\/([^/]+)\/heartbeat$/);
      if (request.method === 'POST' && sessionHeartbeatMatch) {
        const sessionId = decodePathSegment(sessionHeartbeatMatch[1]);
        const body = await readJsonBody(request);
        const session = sessionStore.heartbeat(sessionId, body);
        if (!session) {
          writeJson(response, 404, {
            ok: false,
            error: `Unknown session: ${sessionId}`,
          });
          return;
        }

        writeJson(response, 200, {
          ok: true,
          session,
        });
        return;
      }

      const sessionEventsMatch = pathname.match(/^\/v1\/sessions\/([^/]+)\/events$/);
      if (request.method === 'GET' && sessionEventsMatch) {
        const sessionId = decodePathSegment(sessionEventsMatch[1]);
        await streamEvents({
          request,
          response,
          sessionStore,
          sessionId,
          snapshot: sessionStore.get(sessionId),
        });
        return;
      }

      if (request.method === 'GET' && pathname === '/v1/events') {
        const requestedSessionId = requestUrl.searchParams.get('sessionId');
        const sessionId = requestedSessionId ? requestedSessionId.trim() : null;
        await streamEvents({
          request,
          response,
          sessionStore,
          sessionId,
          snapshot: sessionId ? sessionStore.get(sessionId) : {
            sessions: sessionStore.list(),
            sessionCount: sessionStore.count(),
          },
        });
        return;
      }

      if (request.method === 'GET' || request.method === 'HEAD') {
        const served = await tryServeStaticAsset({
          request,
          response,
          pathname,
          clientRoot: config.clientRoot,
        });

        if (served) {
          return;
        }

        if (pathname === '/') {
          writeHtml(response, 200, createLandingPage(config, sessionStore), request.method);
          return;
        }
      }

      writeJson(response, 404, {
        ok: false,
        error: 'Not found',
      });
    } catch (error) {
      const statusCode = typeof error?.statusCode === 'number' ? error.statusCode : 500;
      writeJson(response, statusCode, {
        ok: false,
        error: error instanceof Error ? error.message : 'Unknown server error',
      });
    }
  };
}

function setCorsHeaders(response, allowedOrigin) {
  response.setHeader('Access-Control-Allow-Origin', allowedOrigin);
  response.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  response.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Last-Event-ID, Authorization, X-Arissa-Token',
  );
}

function writeJson(response, statusCode, payload) {
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
  });
  response.end(JSON.stringify(payload, null, 2));
}

function writeUnauthorized(response) {
  response.writeHead(401, {
    'Content-Type': 'application/json; charset=utf-8',
    'WWW-Authenticate': 'Bearer realm="Arissa"',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify({
    ok: false,
    error: 'Unauthorized',
  }, null, 2));
}

function writeHtml(response, statusCode, html, method = 'GET') {
  response.writeHead(statusCode, {
    'Content-Type': 'text/html; charset=utf-8',
  });

  if (method === 'HEAD') {
    response.end();
    return;
  }

  response.end(html);
}

function writeSseEvent(response, eventName, payload) {
  if (eventName) {
    response.write(`event: ${eventName}\n`);
  }

  response.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function writeSseComment(response, comment) {
  response.write(`: ${comment}\n\n`);
}

async function streamEvents({
  request,
  response,
  sessionStore,
  sessionId,
  snapshot,
}) {
  response.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  response.flushHeaders?.();
  response.write('retry: 3000\n\n');
  writeSseEvent(response, 'snapshot', {
    sessionId: sessionId ?? null,
    snapshot,
  });

  const unsubscribe = sessionStore.subscribe((event) => {
    if (sessionId && event.sessionId !== sessionId) {
      return;
    }

    writeSseEvent(response, event.type ?? 'session.event', event);
  });

  const heartbeat = setInterval(() => {
    writeSseComment(response, 'keepalive');
  }, 15000);

  let cleanedUp = false;
  const cleanup = () => {
    if (cleanedUp) {
      return;
    }

    cleanedUp = true;
    clearInterval(heartbeat);
    unsubscribe();
    if (!response.writableEnded) {
      response.end();
    }
  };

  request.on('close', cleanup);
  response.on('close', cleanup);
}

async function tryServeStaticAsset({ request, response, pathname, clientRoot }) {
  if (!clientRoot || (request.method !== 'GET' && request.method !== 'HEAD')) {
    return false;
  }

  const resolvedClientRoot = path.resolve(clientRoot);
  const resolvedPath = resolvePathWithinRoot(resolvedClientRoot, pathname);

  if (resolvedPath) {
    const asset = await readStaticAsset(resolvedPath);
    if (asset) {
      writeStaticAsset(response, request.method, asset);
      return true;
    }
  }

  if (pathname === '/' || !path.extname(pathname)) {
    const indexAsset = await readStaticAsset(path.join(resolvedClientRoot, 'index.html'));
    if (indexAsset) {
      writeStaticAsset(response, request.method, indexAsset);
      return true;
    }
  }

  return false;
}

function writeStaticAsset(response, method, asset) {
  response.writeHead(200, {
    'Content-Type': asset.contentType,
    'Content-Length': asset.body.length,
  });

  if (method === 'HEAD') {
    response.end();
    return;
  }

  response.end(asset.body);
}

async function readStaticAsset(assetPath) {
  try {
    const stats = await fs.stat(assetPath);
    if (stats.isDirectory()) {
      return readStaticAsset(path.join(assetPath, 'index.html'));
    }

    if (!stats.isFile()) {
      return null;
    }

    return {
      body: await fs.readFile(assetPath),
      contentType: getContentType(assetPath),
    };
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') {
      return null;
    }

    throw error;
  }
}

function resolvePathWithinRoot(root, pathname) {
  const decodedPathname = decodePathname(pathname);
  const resolvedPath = path.resolve(root, `.${decodedPathname}`);
  const relativePath = path.relative(root, resolvedPath);

  if (relativePath.startsWith('..') || path.isAbsolute(relativePath)) {
    return null;
  }

  return resolvedPath;
}

function getContentType(filePath) {
  switch (path.extname(filePath).toLowerCase()) {
    case '.html':
      return 'text/html; charset=utf-8';
    case '.js':
    case '.mjs':
      return 'text/javascript; charset=utf-8';
    case '.css':
      return 'text/css; charset=utf-8';
    case '.json':
      return 'application/json; charset=utf-8';
    case '.svg':
      return 'image/svg+xml';
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.webp':
      return 'image/webp';
    case '.gif':
      return 'image/gif';
    case '.ico':
      return 'image/x-icon';
    case '.txt':
      return 'text/plain; charset=utf-8';
    case '.map':
      return 'application/json; charset=utf-8';
    case '.wasm':
      return 'application/wasm';
    case '.woff':
      return 'font/woff';
    case '.woff2':
      return 'font/woff2';
    default:
      return 'application/octet-stream';
  }
}

function createLandingPage(config, sessionStore) {
  const sessionCount = sessionStore.count();
  const questAccess = createQuestAccessStatus(config);
  const questAccessMarkup = questAccess.preferredUrl
    ? `<p>Quest access should use the dedicated proxy URL: <a href="${escapeHtml(
        questAccess.preferredUrl,
      )}">${escapeHtml(questAccess.preferredUrl)}</a>.</p>
      <p>The direct bridge port is for upstream local tooling only.</p>`
    : `<p>Connect local tooling to <code>http://&lt;bridge-host&gt;:${escapeHtml(
        String(config.port),
      )}</code>.</p>`;

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(config.appName)} bridge</title>
    <style>
      :root {
        color-scheme: dark;
        font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      }
      body {
        margin: 0;
        min-height: 100vh;
        background: radial-gradient(circle at top, #21304f, #0b1020 55%, #05070d);
        color: #eef2ff;
        display: grid;
        place-items: center;
        padding: 24px;
      }
      main {
        width: min(720px, 100%);
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 20px;
        background: rgba(10, 14, 27, 0.82);
        box-shadow: 0 24px 80px rgba(0, 0, 0, 0.35);
        padding: 28px;
      }
      code, pre {
        font-family: ui-monospace, SFMono-Regular, Consolas, "Liberation Mono", monospace;
      }
      a {
        color: #9bd5ff;
      }
      ul {
        padding-left: 20px;
      }
    </style>
  </head>
  <body>
    <main>
      <h1>${escapeHtml(config.appName)} bridge is running</h1>
      ${questAccessMarkup}
      <p>Sessions currently loaded: <strong>${escapeHtml(String(sessionCount))}</strong>.</p>
      <p>Persistence path: <code>${escapeHtml(config.sessionStorePath)}</code>.</p>
      <ul>
        <li><code>GET /health</code></li>
        <li><code>POST /v1/connect</code></li>
        <li><code>GET /v1/commands</code></li>
        <li><code>POST /v1/commands</code></li>
        <li><code>POST /v1/voice</code></li>
        <li><code>GET /v1/sessions</code></li>
        <li><code>POST /v1/sessions/:id/voice</code></li>
        <li><code>POST /v1/sessions/:id/heartbeat</code></li>
        <li><code>GET /v1/events</code></li>
      </ul>
      <p>If a top-level <code>client/</code> directory is present, the bridge will serve it here.</p>
    </main>
  </body>
</html>`;
}

function decodePathSegment(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function decodePathname(pathname) {
  try {
    return decodeURIComponent(pathname);
  } catch (error) {
    error.statusCode = 400;
    throw error;
  }
}

function normalizePathname(pathname) {
  if (!pathname || pathname === '/') {
    return '/';
  }

  return pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;
}

function getRequestUrl(request) {
  return new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`);
}

function isAuthorizedRequest(request, config) {
  if (!config?.bridgeAuthToken) {
    return true;
  }

  const providedToken = getRequestAuthToken(request);
  return constantTimeEquals(providedToken, config.bridgeAuthToken);
}

function getRequestAuthToken(request) {
  const authorization = request.headers.authorization;
  if (typeof authorization === 'string' && authorization.trim()) {
    const match = authorization.trim().match(/^Bearer\s+(.+)$/i);
    if (match) {
      return match[1].trim();
    }
  }

  const customToken = request.headers['x-arissa-token'];
  if (typeof customToken === 'string' && customToken.trim()) {
    return customToken.trim();
  }

  return '';
}

function constantTimeEquals(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string') {
    return false;
  }

  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }

  return timingSafeEqual(leftBuffer, rightBuffer);
}

async function readJsonBody(request) {
  const chunks = [];
  let byteLength = 0;

  for await (const chunk of request) {
    byteLength += chunk.length;
    if (byteLength > 1_048_576) {
      const error = new Error('Request body is too large.');
      error.statusCode = 413;
      throw error;
    }

    chunks.push(chunk);
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) {
    return {};
  }

  try {
    return JSON.parse(raw);
  } catch {
    const error = new Error('Request body must be valid JSON.');
    error.statusCode = 400;
    throw error;
  }
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
