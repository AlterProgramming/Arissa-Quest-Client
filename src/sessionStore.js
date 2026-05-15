import crypto from 'node:crypto';
import { createSessionPersistence } from './sessionPersistence.js';

export function createSessionStore({
  persistencePath = '',
  logger = console,
} = {}) {
  const sessions = new Map();
  const listeners = new Set();
  const persistence = createSessionPersistence({
    filePath: persistencePath,
    logger,
  });
  const ready = hydrate();

  return {
    ready,

    createSession(input = {}) {
      return connectSession(input, { emitConnectEvent: false });
    },

    connect(input = {}) {
      return connectSession(input, { emitConnectEvent: true });
    },

    ensureSession(sessionId, source = 'unknown') {
      return ensureSession(sessionId, source);
    },

    get(sessionId) {
      const resolvedSessionId = normalizeExistingSessionId(sessionId);
      if (!resolvedSessionId) {
        return null;
      }

      return getSession(resolvedSessionId, { includeEvents: true });
    },

    list() {
      return [...sessions.values()]
        .sort((left, right) => right.updatedAt.localeCompare(left.updatedAt))
        .map((session) => summarizeSession(session));
    },

    heartbeat(sessionId, input = {}) {
      const resolvedSessionId = normalizeExistingSessionId(sessionId);
      if (!resolvedSessionId) {
        return null;
      }

      const session = sessions.get(resolvedSessionId);
      if (!session) {
        return null;
      }

      const now = new Date().toISOString();
      applySessionPatch(session, {
        source: normalizeOptionalString(input.source),
        deviceId: normalizeOptionalString(input.deviceId),
        deviceLabel: normalizeOptionalString(input.deviceLabel),
        capabilities: normalizeCapabilities(input.capabilities),
        status: 'connected',
        lastSeenAt: now,
      }, now);

      publish({
        type: 'session.heartbeat',
        sessionId: resolvedSessionId,
        session: summarizeSession(session),
      });
      schedulePersist();

      return snapshotSession(session);
    },

    getPendingApproval(sessionId) {
      const resolvedSessionId = normalizeExistingSessionId(sessionId);
      if (!resolvedSessionId) {
        return null;
      }

      const session = sessions.get(resolvedSessionId);
      if (!session) {
        return null;
      }

      const pendingApproval = normalizePendingApproval(session.pendingApproval);
      if (!pendingApproval) {
        return null;
      }

      if (isApprovalExpired(pendingApproval)) {
        removePendingApproval(session);
        return null;
      }

      return cloneValue(pendingApproval);
    },

    setPendingApproval(sessionId, approval) {
      const resolvedSessionId = normalizeExistingSessionId(sessionId);
      if (!resolvedSessionId) {
        return null;
      }

      const session = sessions.get(resolvedSessionId);
      if (!session) {
        return null;
      }

      const normalizedApproval = normalizePendingApproval(approval);
      if (!normalizedApproval) {
        removePendingApproval(session);
        return null;
      }

      const previousSummary = summarizeSession(session);
      session.pendingApproval = cloneValue(normalizedApproval);
      session.updatedAt = new Date().toISOString();

      if (hasSessionChanged(previousSummary, summarizeSession(session))) {
        publish({
          type: 'session.updated',
          sessionId: resolvedSessionId,
          session: summarizeSession(session),
        });
        schedulePersist();
      }

      return cloneValue(session.pendingApproval);
    },

    consumePendingApproval(sessionId, token) {
      const resolvedSessionId = normalizeExistingSessionId(sessionId);
      if (!resolvedSessionId) {
        return null;
      }

      const session = sessions.get(resolvedSessionId);
      if (!session) {
        return null;
      }

      const pendingApproval = normalizePendingApproval(session.pendingApproval);
      if (!pendingApproval || isApprovalExpired(pendingApproval)) {
        removePendingApproval(session);
        return null;
      }

      if (normalizeOptionalString(token) !== pendingApproval.token) {
        return null;
      }

      removePendingApproval(session);
      return cloneValue(pendingApproval);
    },

    clearPendingApproval(sessionId) {
      const resolvedSessionId = normalizeExistingSessionId(sessionId);
      if (!resolvedSessionId) {
        return null;
      }

      const session = sessions.get(resolvedSessionId);
      if (!session) {
        return null;
      }

      return removePendingApproval(session);
    },

    record(sessionId, event) {
      const resolvedSessionId = ensureSession(sessionId);
      return appendEvent(resolvedSessionId, event);
    },

    count() {
      return sessions.size;
    },

    subscribe(listener) {
      if (typeof listener !== 'function') {
        return () => {};
      }

      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    flush() {
      return ready.then(() => persistence.flush());
    },
  };

  async function hydrate() {
    const storedSessions = await persistence.load();

    for (const storedSession of storedSessions) {
      const restoredSession = restoreSession(storedSession);
      if (!restoredSession) {
        continue;
      }

      sessions.set(restoredSession.sessionId, restoredSession);
    }
  }

  function connectSession(input, { emitConnectEvent }) {
    const source = normalizeSource(input.source);
    const deviceId = normalizeOptionalString(input.deviceId) ?? `quest-${crypto.randomUUID()}`;
    const deviceLabel = normalizeOptionalString(input.deviceLabel) ?? 'Quest Browser';
    const capabilities = normalizeCapabilities(input.capabilities);
    const now = new Date().toISOString();
    const sessionId = ensureSession(input.sessionId, source, {
      deviceId,
      deviceLabel,
      capabilities,
      status: 'connected',
      lastSeenAt: now,
    });

    if (emitConnectEvent) {
      appendEvent(sessionId, {
        type: 'session.connected',
        source,
        deviceId,
        deviceLabel,
        capabilities,
      });
    }

    return getSession(sessionId, { includeEvents: true });
  }

  function ensureSession(sessionId, source = 'unknown', patch = {}) {
    const resolvedSessionId = normalizeSessionId(sessionId);
    const resolvedSource = normalizeSource(source);
    const now = new Date().toISOString();
    let session = sessions.get(resolvedSessionId);

    if (!session) {
        session = {
          sessionId: resolvedSessionId,
          source: resolvedSource,
          createdAt: now,
          updatedAt: now,
        lastSeenAt: patch.lastSeenAt ?? now,
          status: patch.status ?? 'idle',
          deviceId: patch.deviceId ?? null,
          deviceLabel: patch.deviceLabel ?? null,
          capabilities: patch.capabilities ?? {},
          pendingApproval: patch.pendingApproval ? cloneValue(patch.pendingApproval) : null,
          events: [],
        };
      sessions.set(resolvedSessionId, session);
      publish({
        type: 'session.created',
        sessionId: resolvedSessionId,
        session: summarizeSession(session),
      });
      schedulePersist();
      return resolvedSessionId;
    }

    const previousSummary = summarizeSession(session);
    applySessionPatch(session, {
      source: resolvedSource !== 'unknown' ? resolvedSource : undefined,
      ...patch,
    }, now);

    if (hasSessionChanged(previousSummary, summarizeSession(session))) {
      publish({
        type: 'session.updated',
        sessionId: resolvedSessionId,
        session: summarizeSession(session),
      });
      schedulePersist();
    }

    return resolvedSessionId;
  }

  function getSession(sessionId, { includeEvents = true } = {}) {
    const session = sessions.get(sessionId);
    if (!session) {
      return null;
    }

    return includeEvents ? snapshotSession(session) : summarizeSession(session);
  }

  function summarizeSession(session) {
    const lastEvent = session.events.at(-1) ?? null;

    return {
      sessionId: session.sessionId,
      source: session.source,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      lastSeenAt: session.lastSeenAt,
      status: session.status,
      deviceId: session.deviceId,
      deviceLabel: session.deviceLabel,
      capabilities: cloneValue(session.capabilities),
      pendingApproval: summarizePendingApproval(session.pendingApproval),
      approvalPending: Boolean(session.pendingApproval),
      approvalCommand: session.pendingApproval?.command ?? null,
      approvalRequestedAt: session.pendingApproval?.requestedAt ?? null,
      approvalExpiresAt: session.pendingApproval?.expiresAt ?? null,
      eventCount: session.events.length,
      lastEventType: lastEvent?.type ?? null,
      lastEventAt: lastEvent?.recordedAt ?? null,
    };
  }

  function snapshotSession(session) {
    return {
      ...summarizeSession(session),
      events: session.events.map((entry) => cloneValue(entry)),
    };
  }

  function appendEvent(sessionId, event) {
    const session = sessions.get(sessionId);
    if (!session) {
      return null;
    }

    const entry = {
      ...(event ? cloneValue(event) : {}),
      eventId: crypto.randomUUID(),
      recordedAt: new Date().toISOString(),
    };

    session.events.push(entry);
    session.updatedAt = entry.recordedAt;
    session.lastSeenAt = entry.recordedAt;
    if (entry.type === 'session.connected') {
      session.status = 'connected';
    }

    publish({
      type: entry.type ?? 'session.event',
      sessionId,
      event: cloneValue(entry),
      session: summarizeSession(session),
    });
    schedulePersist();

    return cloneValue(entry);
  }

  function publish(event) {
    for (const listener of listeners) {
      listener(cloneValue(event));
    }
  }

  function applySessionPatch(session, patch, now) {
    if (patch.source) {
      session.source = normalizeSource(patch.source);
    }

    if (patch.deviceId !== undefined) {
      session.deviceId = patch.deviceId ?? null;
    }

    if (patch.deviceLabel !== undefined) {
      session.deviceLabel = patch.deviceLabel ?? null;
    }

    if (patch.capabilities !== undefined) {
      session.capabilities = patch.capabilities ?? {};
    }

    if (patch.status) {
      session.status = patch.status;
    }

    if (patch.lastSeenAt) {
      session.lastSeenAt = patch.lastSeenAt;
    }

    session.updatedAt = now;
  }

  function schedulePersist() {
    void ready.then(() => persistence.save(serializeSessions()));
  }

  function removePendingApproval(session) {
    const previousSummary = summarizeSession(session);
    session.pendingApproval = null;
    session.updatedAt = new Date().toISOString();

    if (hasSessionChanged(previousSummary, summarizeSession(session))) {
      publish({
        type: 'session.updated',
        sessionId: session.sessionId,
        session: summarizeSession(session),
      });
      schedulePersist();
    }

    return true;
  }

  function serializeSessions() {
    return [...sessions.values()].map((session) => ({
      sessionId: session.sessionId,
      source: session.source,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      lastSeenAt: session.lastSeenAt,
      status: session.status,
      deviceId: session.deviceId,
      deviceLabel: session.deviceLabel,
      capabilities: cloneValue(session.capabilities),
      pendingApproval: cloneValue(session.pendingApproval),
      events: session.events.map((entry) => cloneValue(entry)),
    }));
  }
}

function normalizeSessionId(value) {
  const existingSessionId = normalizeExistingSessionId(value);
  return existingSessionId || crypto.randomUUID();
}

function normalizeExistingSessionId(value) {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim();
}

function normalizeSource(value) {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed) {
      return trimmed;
    }
  }

  return 'unknown';
}

function normalizeOptionalString(value) {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed || undefined;
}

function normalizeCapabilities(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  return cloneValue(value);
}

function summarizePendingApproval(value) {
  const pendingApproval = normalizePendingApproval(value);
  if (!pendingApproval) {
    return null;
  }

  return {
    command: pendingApproval.command,
    source: pendingApproval.source,
    requestedAt: pendingApproval.requestedAt,
    expiresAt: pendingApproval.expiresAt,
  };
}

function normalizePendingApproval(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  const token = normalizeOptionalString(value.token);
  const command = normalizeOptionalString(value.command);
  if (!token || !command) {
    return null;
  }

  const requestedAt = normalizeTimestamp(value.requestedAt) ?? new Date().toISOString();
  const expiresAt = normalizeTimestamp(value.expiresAt) ?? null;

  if (expiresAt && expiresAt <= requestedAt) {
    return null;
  }

  return {
    token,
    command,
    source: normalizeSource(value.source),
    requestedAt,
    expiresAt,
    args: cloneValue(value.args ?? {}),
    fingerprint: normalizeOptionalString(value.fingerprint) ?? null,
  };
}

function isApprovalExpired(approval, now = new Date().toISOString()) {
  if (!approval?.expiresAt) {
    return false;
  }

  return approval.expiresAt <= now;
}

function hasSessionChanged(previous, next) {
  return JSON.stringify(previous) !== JSON.stringify(next);
}

function cloneValue(value) {
  if (value === undefined) {
    return undefined;
  }

  return typeof structuredClone === 'function'
    ? structuredClone(value)
    : JSON.parse(JSON.stringify(value));
}

function restoreSession(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  const sessionId = normalizeExistingSessionId(value.sessionId);
  if (!sessionId) {
    return null;
  }

  const createdAt = normalizeTimestamp(value.createdAt) ?? new Date().toISOString();
  const updatedAt = normalizeTimestamp(value.updatedAt) ?? createdAt;
  const lastSeenAt = normalizeTimestamp(value.lastSeenAt) ?? updatedAt;

  return {
    sessionId,
    source: normalizeSource(value.source),
    createdAt,
    updatedAt,
    lastSeenAt,
    status: normalizeOptionalString(value.status) ?? 'idle',
    deviceId: normalizeOptionalString(value.deviceId) ?? null,
    deviceLabel: normalizeOptionalString(value.deviceLabel) ?? null,
    capabilities: normalizeCapabilities(value.capabilities),
    pendingApproval: normalizePendingApproval(value.pendingApproval),
    events: normalizeEvents(value.events),
  };
}

function normalizeEvents(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((entry) => normalizeEvent(entry))
    .filter(Boolean)
    .sort((left, right) => left.recordedAt.localeCompare(right.recordedAt));
}

function normalizeEvent(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  return {
    ...cloneValue(value),
    eventId: normalizeOptionalString(value.eventId) ?? crypto.randomUUID(),
    recordedAt: normalizeTimestamp(value.recordedAt) ?? new Date().toISOString(),
  };
}

function normalizeTimestamp(value) {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed || undefined;
}
