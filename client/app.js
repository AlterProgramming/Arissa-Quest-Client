const STORAGE_KEY = 'arissa.quest-client.v1';
const MAX_TIMELINE_ENTRIES = 60;
const DEFAULT_PANEL_LAYOUT = {
  connection: { x: 24, y: 24 },
  timeline: { x: 24, y: 350 },
  mic: { x: 800, y: 24 },
  commands: { x: 800, y: 430 },
  health: { x: 800, y: 760 },
};
const DEFAULT_STATE = {
  bridgeUrl: deriveDefaultBridgeUrl(),
  sessionId: '',
  deviceId: '',
  deviceLabel: 'Quest Browser',
  source: 'quest-browser',
  command: 'status',
  args: '{}',
  voiceDraft: '',
  voiceUrl: '',
  approved: false,
  pendingApproval: null,
  timeline: [],
  viewMode: 'regular',
  layoutMode: 'terminal',
  panelLayout: DEFAULT_PANEL_LAYOUT,
  voiceState: 'idle',
  commandState: 'waiting',
  approvalState: 'off',
  latestResponseTitle: '',
  hiddenTimelineCount: 0,
};

const state = {
  ...DEFAULT_STATE,
  commands: [],
  health: null,
  recorder: null,
  recorderStream: null,
  recorderChunks: [],
  recorderUrl: '',
  heartbeatIntervalMs: 15000,
  eventSource: null,
  heartbeatTimer: 0,
  reconnectTimer: 0,
  reconnectAttempts: 0,
};

const els = {
  commandDock: document.getElementById('command-dock'),
  bridgeUrl: document.getElementById('bridge-url'),
  sessionId: document.getElementById('session-id'),
  deviceLabel: document.getElementById('device-label'),
  source: document.getElementById('source'),
  commandSelect: document.getElementById('command-select'),
  commandInput: document.getElementById('command-input'),
  dockCommandInput: document.getElementById('dock-command-input'),
  argsInput: document.getElementById('args-input'),
  dockArgsInput: document.getElementById('dock-args-input'),
  approvalToggle: document.getElementById('approval-toggle'),
  approvalHelp: document.getElementById('approval-help'),
  voiceState: document.getElementById('voice-state'),
  commandState: document.getElementById('command-state'),
  approvalState: document.getElementById('approval-state'),
  micState: document.getElementById('mic-state'),
  draftState: document.getElementById('draft-state'),
  resolveVoice: document.getElementById('resolve-voice'),
  jumpDock: document.getElementById('jump-dock'),
  jumpTimeline: document.getElementById('jump-timeline'),
  jumpCommands: document.getElementById('jump-commands'),
  viewMode: document.getElementById('view-mode'),
  timelinePanel: document.getElementById('timeline-panel'),
  timelineStatus: document.getElementById('timeline-status'),
  voiceDraft: document.getElementById('voice-draft'),
  audioPreview: document.getElementById('audio-preview'),
  commandList: document.getElementById('command-list'),
  timeline: document.getElementById('timeline'),
  healthCard: document.getElementById('health-card'),
  bridgeStatus: document.getElementById('bridge-status'),
  micStatus: document.getElementById('mic-status'),
  sessionStatus: document.getElementById('session-status'),
  bridgeDot: document.getElementById('bridge-dot'),
  micDot: document.getElementById('mic-dot'),
  sessionDot: document.getElementById('session-dot'),
  bridgeHelp: document.getElementById('bridge-help'),
  micHelp: document.getElementById('mic-help'),
  refreshBridge: document.getElementById('refresh-bridge'),
  connect: document.getElementById('connect'),
  sendCommand: document.getElementById('send-command'),
  dockSendCommand: document.getElementById('dock-send-command'),
  saveSettings: document.getElementById('save-settings'),
  clearTimeline: document.getElementById('clear-timeline'),
  startMic: document.getElementById('start-mic'),
  stopMic: document.getElementById('stop-mic'),
  layoutReset: document.getElementById('layout-reset'),
  layoutFocus: document.getElementById('layout-focus'),
  workbench: document.getElementById('workbench'),
};

function deriveDefaultBridgeUrl() {
  if (window.location?.origin?.startsWith('http')) {
    if (window.location.port === '4173' && window.location.hostname) {
      return `${window.location.protocol}//${window.location.hostname}:8787`;
    }

    return window.location.origin;
  }

  return 'http://localhost:8787';
}

function updateBridgeGuidance(health = null, connection = null) {
  const questAccess = connection?.questAccess || health?.questAccess || {};
  const preferredQuestUrl = questAccess.preferredUrl || '';

  if (preferredQuestUrl) {
    els.bridgeHelp.textContent =
      `Quest should open ${preferredQuestUrl}. The bridge URL below is only the upstream service behind that HTTPS entrypoint.`;
    return;
  }

  els.bridgeHelp.textContent =
    'Set ARISSA_QUEST_PROXY_URL, or configure ARISSA_QUEST_HOSTNAME with local TLS on this machine. The bridge URL below is only for local upstream and desktop debugging.';
}

function generateSessionId() {
  if (globalThis.crypto?.randomUUID) {
    return `quest-${crypto.randomUUID().slice(0, 8)}`;
  }

  return `quest-${Date.now().toString(36)}`;
}

function generateDeviceId() {
  if (globalThis.crypto?.randomUUID) {
    return `quest-${crypto.randomUUID()}`;
  }

  return `quest-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function readSavedState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return;
    }

    const saved = JSON.parse(raw);
    Object.assign(state, DEFAULT_STATE, saved);
    state.voiceDraft = '';
    state.approved = false;
    state.timeline = Array.isArray(saved.timeline)
      ? saved.timeline.map((entry) => ({
        title: entry.title,
        time: entry.time,
        sessionId: entry.sessionId,
        source: entry.source,
        body: entry.body,
        kind: entry.kind,
        badge: entry.badge,
        tone: entry.tone,
        isFresh: false,
      }))
      : [];
    state.hiddenTimelineCount = Number.isFinite(saved.hiddenTimelineCount) ? saved.hiddenTimelineCount : 0;
    state.panelLayout = {
      ...DEFAULT_PANEL_LAYOUT,
      ...(saved.panelLayout || {}),
    };
    state.pendingApproval = null;
  } catch {
    Object.assign(state, DEFAULT_STATE);
  }
}

function persistState() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      bridgeUrl: state.bridgeUrl,
      sessionId: state.sessionId,
      deviceId: state.deviceId,
      deviceLabel: state.deviceLabel,
      source: state.source,
      command: state.command,
      args: state.args,
      voiceUrl: state.voiceUrl,
      timeline: state.timeline.slice(0, MAX_TIMELINE_ENTRIES).map((entry) => ({
        title: entry.title,
        time: entry.time,
        sessionId: entry.sessionId,
        source: entry.source,
        body: sanitizeTimelineBodyForStorage(entry.body),
        kind: entry.kind,
        badge: entry.badge,
        tone: entry.tone,
        isFresh: Boolean(entry.isFresh),
      })),
      viewMode: state.viewMode,
      layoutMode: state.layoutMode,
      panelLayout: state.panelLayout,
      voiceState: state.voiceState,
      commandState: state.commandState,
      approvalState: state.approvalState,
      latestResponseTitle: state.latestResponseTitle,
      hiddenTimelineCount: state.hiddenTimelineCount,
    }),
  );
}

function normalizeBridgeUrl(value) {
  const trimmed = String(value ?? '').trim();
  if (!trimmed) {
    return '';
  }

  return trimmed.endsWith('/') ? trimmed.slice(0, -1) : trimmed;
}

function joinUrl(base, path) {
  return new URL(path, `${normalizeBridgeUrl(base)}/`).toString();
}

function setBadge(dot, labelEl, tone, text) {
  dot.className = `dot ${tone || ''}`.trim();
  labelEl.textContent = text;
}

function setSessionStatus() {
  if (state.sessionId) {
    setBadge(els.sessionDot, els.sessionStatus, 'good', `Session ${state.sessionId}`);
    return;
  }

  setBadge(els.sessionDot, els.sessionStatus, '', 'Session not set');
}

function setBridgeStatus(tone, text) {
  setBadge(els.bridgeDot, els.bridgeStatus, tone, text);
}

function setMicStatus(tone, text) {
  setBadge(els.micDot, els.micStatus, tone, text);
}

function setWorkflowChip(element, label, text) {
  if (!element) {
    return;
  }

  element.textContent = `${label}: ${text}`;
}

function setVoiceState(text, tone = '') {
  state.voiceState = text;
  setWorkflowChip(els.voiceState, 'Voice', text);
  if (tone === 'good') {
    els.voiceState?.setAttribute('data-tone', 'good');
  } else if (tone === 'warn') {
    els.voiceState?.setAttribute('data-tone', 'warn');
  } else if (tone === 'bad') {
    els.voiceState?.setAttribute('data-tone', 'bad');
  } else {
    els.voiceState?.removeAttribute('data-tone');
  }
}

function setMicWorkflowState(text) {
  setWorkflowChip(els.micState, 'Mic', text);
  const tone = /blocked|denied|error/i.test(text)
    ? 'bad'
    : /recording|heard|ready|draft/i.test(text)
      ? 'good'
      : /listening|captured/i.test(text)
        ? 'warn'
        : '';
  if (tone) {
    els.micState?.setAttribute('data-tone', tone);
  } else {
    els.micState?.removeAttribute('data-tone');
  }
}

function setCommandState(text) {
  state.commandState = text;
  setWorkflowChip(els.commandState, 'Command', text);
  const tone = /error|failed|blocked/i.test(text)
    ? 'bad'
    : /working|resolving|queued|waiting|retrying/i.test(text)
      ? 'warn'
      : /ready|done|resolved/i.test(text)
        ? 'good'
        : '';
  if (tone) {
    els.commandState?.setAttribute('data-tone', tone);
  } else {
    els.commandState?.removeAttribute('data-tone');
  }
}

function setApprovalState(text) {
  state.approvalState = text;
  setWorkflowChip(els.approvalState, 'Approval', text);
  const tone = /required|waiting|token/i.test(text)
    ? 'warn'
    : /armed|off/i.test(text)
      ? 'good'
      : /blocked|error/i.test(text)
        ? 'bad'
        : '';
  if (tone) {
    els.approvalState?.setAttribute('data-tone', tone);
  } else {
    els.approvalState?.removeAttribute('data-tone');
  }
}

function syncWorkflowState() {
  setVoiceState(state.voiceState || (state.voiceDraft.trim() ? 'draft ready' : 'idle'));
  setCommandState(state.commandState || 'waiting');
  setApprovalState(state.approvalState || (state.pendingApproval ? 'token ready' : 'off'));
  setMicWorkflowState(window.isSecureContext ? 'ready' : 'blocked');
  if (els.draftState) {
    setWorkflowChip(els.draftState, 'Draft', state.voiceDraft.trim() ? 'ready' : 'empty');
  }
}

function syncInputsFromState() {
  els.bridgeUrl.value = state.bridgeUrl;
  els.sessionId.value = state.sessionId;
  els.deviceLabel.value = state.deviceLabel;
  els.source.value = state.source;
  els.commandInput.value = state.command;
  els.dockCommandInput.value = state.command;
  els.argsInput.value = state.args;
  els.dockArgsInput.value = state.args;
  els.approvalToggle.checked = state.approved;
  els.voiceDraft.value = state.voiceDraft;
  setSessionStatus();
  syncWorkflowState();
}

function ensureSessionId() {
  if (!state.sessionId) {
    state.sessionId = generateSessionId();
    els.sessionId.value = state.sessionId;
  }

  setSessionStatus();
}

function ensureDeviceId() {
  if (!state.deviceId) {
    state.deviceId = generateDeviceId();
  }
}

function parseArgs(text) {
  const raw = String(text ?? '').trim();
  if (!raw) {
    return {};
  }

  const parsed = JSON.parse(raw);
  return parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)
    ? { value: parsed }
    : parsed;
}

function normalizeApprovalText(value) {
  return String(value ?? '').trim();
}

function normalizeApprovalArgsText(value) {
  const normalized = normalizeApprovalText(value);
  return normalized.length ? normalized : '{}';
}

function normalizeApprovalTokenText(value) {
  return normalizeApprovalText(value);
}

function buildApprovalFingerprint(commandName, argsText) {
  return `${normalizeCommandName(commandName)}|${normalizeApprovalArgsText(argsText)}`;
}

function clearPendingApproval() {
  state.pendingApproval = null;
}

function rememberPendingApproval({
  command = '',
  argsText = '{}',
  transcript = '',
  token = '',
  nonce = '',
  expiresAt = '',
}) {
  const approvalToken = normalizeApprovalText(token);
  if (!approvalToken) {
    clearPendingApproval();
    return;
  }

  state.pendingApproval = {
    command: normalizeCommandName(command),
    argsText: normalizeApprovalArgsText(argsText),
    transcript: normalizeApprovalText(transcript),
    token: approvalToken,
    nonce: normalizeApprovalTokenText(nonce) || approvalToken,
    expiresAt: normalizeApprovalText(expiresAt),
    fingerprint: buildApprovalFingerprint(command, argsText),
  };
}

function getApprovalPayload(commandName, argsText, transcript = '') {
  if (!state.approved) {
    return {};
  }

  const pending = state.pendingApproval;
  if (!pending) {
    return {};
  }

  if (pending.expiresAt) {
    const expiresAt = Date.parse(pending.expiresAt);
    if (Number.isFinite(expiresAt) && Date.now() > expiresAt) {
      clearPendingApproval();
      return {};
    }
  }

  const nextFingerprint = buildApprovalFingerprint(commandName, argsText);
  if (pending.fingerprint !== nextFingerprint) {
    return {};
  }

  if (pending.transcript && transcript && pending.transcript !== normalizeApprovalText(transcript)) {
    return {};
  }

  return {
    approvalToken: pending.token,
    approvalNonce: pending.nonce || pending.token,
  };
}

function sanitizeSensitivePayload(value, { redactTranscript = false } = {}) {
  if (Array.isArray(value)) {
    return value.map((entry) => sanitizeSensitivePayload(entry, { redactTranscript }));
  }

  if (!value || typeof value !== 'object') {
    return value;
  }

  return Object.entries(value).reduce((accumulator, [key, entryValue]) => {
    if (key === 'approvalToken' || key === 'approvalNonce' || key === 'approvalChallenge') {
      return accumulator;
    }

    if (redactTranscript && key === 'transcript') {
      accumulator[key] = typeof entryValue === 'string' && entryValue.trim().length
        ? '[redacted transcript]'
        : '';
      return accumulator;
    }

    accumulator[key] = sanitizeSensitivePayload(entryValue, { redactTranscript });
    return accumulator;
  }, {});
}

function sanitizeTimelineBodyForStorage(body) {
  if (typeof body !== 'string') {
    return body;
  }

  const parsed = parseTimelineBody(body);
  if (!parsed || parsed === body) {
    return body;
  }

  try {
    return JSON.stringify(sanitizeSensitivePayload(parsed, { redactTranscript: true }), null, 2);
  } catch {
    return body;
  }
}

function summarizePayloadObject(payload) {
  if (!payload || typeof payload !== 'object') {
    return null;
  }

  return payload.event ?? payload.result ?? payload.output ?? payload;
}

function buildDebugBody(payload, options = {}) {
  const value = summarizePayloadObject(payload);
  if (value === null || value === undefined) {
    return '';
  }

  try {
    return JSON.stringify(sanitizeSensitivePayload(value, options), null, 2);
  } catch {
    return String(value);
  }
}

function trackPendingApproval(result, { commandName = '', argsText = '{}', transcript = '' } = {}) {
  if (!result || typeof result !== 'object') {
    clearPendingApproval();
    return;
  }

  if (!result.approvalRequired) {
    clearPendingApproval();
    return;
  }

  const approvalToken = normalizeApprovalTokenText(result.approvalToken || result.approvalNonce);
  if (!approvalToken) {
    clearPendingApproval();
    return;
  }

  rememberPendingApproval({
    command: result.command || commandName,
    argsText,
    transcript,
    token: approvalToken,
    nonce: result.approvalNonce || approvalToken,
    expiresAt: result.approvalExpiresAt,
  });
}

function buildTimelineRecord({
  title,
  summary,
  payload,
  redactTranscript = false,
  sessionId = state.sessionId,
  source = state.source,
  kind = '',
  badge = '',
  tone = '',
}) {
  return createTimelineEntry({
    title,
    body: summary,
    debugBody: buildDebugBody(payload, { redactTranscript }),
    sessionId,
    source,
    kind,
    badge,
    tone,
  });
}

function summarizeEventBody(eventName, payload) {
  const event = payload?.event ?? payload;
  const commandName = event?.command || payload?.command || '';
  const result = event?.result ?? payload?.result ?? event;

  if (eventName === 'session.connected') {
    return `Connected ${event?.session?.deviceLabel || state.deviceLabel}.`;
  }

  if (eventName === 'voice.received') {
    return 'Heard a voice draft and queued it for resolution.';
  }

  if (eventName === 'voice.command.resolved') {
    return commandName
      ? `Resolved voice to ${commandName}.`
      : 'Resolved a voice draft.';
  }

  if (eventName === 'voice.awaiting_approval') {
    return commandName
      ? `Voice needs approval for ${commandName}.`
      : 'Voice needs approval.';
  }

  if (eventName === 'voice.completed') {
    return commandName
      ? `Voice command completed ${commandName}.`
      : 'Voice command completed.';
  }

  if (eventName === 'voice.failed') {
    return commandName
      ? `Voice command failed for ${commandName}.`
      : 'Voice command failed.';
  }

  if (eventName === 'command.started') {
    return commandName
      ? `Working on ${commandName}.`
      : 'Working on command.';
  }

  if (eventName === 'command.awaiting_approval') {
    return commandName
      ? `Approval required for ${commandName}.`
      : 'Approval required.';
  }

  if (eventName === 'command.completed') {
    const summary = commandName ? summarizeStructuredCommand(commandName, result) : '';
    return summary || 'Command completed.';
  }

  if (eventName === 'command.failed') {
    const error = result?.error || payload?.error || event?.error;
    return error
      ? `Command failed${commandName ? ` for ${commandName}` : ''}: ${error}.`
      : (commandName ? `Command failed for ${commandName}.` : 'Command failed.');
  }

  return '';
}

function summarizeHealth(health) {
  const providers = health.providers || {};
  const assistant = providers.assistant || {};
  const transcription = providers.transcription || {};
  const questAccess = health.questAccess || {};

  return [
    `Service: ${health.service || 'unknown'}`,
    `Uptime: ${health.uptimeSeconds ?? 'n/a'}s`,
    `Sessions: ${health.sessions ?? 'n/a'}`,
    `Quest access mode: ${questAccess.modeLabel || questAccess.mode || 'unknown'}`,
    `Quest configured: ${questAccess.configured ? 'yes' : 'no'}`,
    `Quest reachable: ${questAccess.reachable ?? 'unknown'}`,
    `Quest URL: ${questAccess.preferredUrl || 'not set'}`,
    `Local TLS: ${questAccess.localTls?.enabled ? 'enabled' : 'disabled'}`,
    `Local TLS URL: ${questAccess.localTls?.url || 'not set'}`,
    `Assistant: ${assistant.name || assistant.mode || 'unknown'} (${assistant.ready ? 'ready' : 'not ready'})`,
    `Transcription: ${transcription.name || transcription.mode || 'unknown'} (${transcription.ready ? 'ready' : 'not ready'})`,
    `Heartbeat: ${health.heartbeatIntervalMs ?? 'n/a'}ms`,
  ].join('\n');
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function parseTimelineBody(text) {
  if (typeof text !== 'string') {
    return null;
  }

  const trimmed = text.trim();
  if (!(trimmed.startsWith('{') || trimmed.startsWith('['))) {
    return null;
  }

  try {
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
}

function summarizeList(items, limit = 6, formatter = (value) => value) {
  const normalized = Array.isArray(items)
    ? items.map(formatter).filter(Boolean)
    : [];
  if (!normalized.length) {
    return '';
  }

  const visible = normalized.slice(0, limit).join(', ');
  return normalized.length > limit ? `${visible}, and ${normalized.length - limit} more` : visible;
}

function summarizeStructuredCommand(commandName, parsed) {
  const output = parsed?.output && typeof parsed.output === 'object' ? parsed.output : parsed;

  switch (commandName) {
    case 'status': {
      const questMode = output.questAccess?.modeLabel || output.questAccess?.mode || 'unknown';
      const sessions = output.sessions ?? 'unknown';
      const providerMode = output.providers?.assistant?.mode || 'unknown';
      return `Arissa is online. I can see ${sessions} active session${sessions === 1 ? '' : 's'}, Quest access mode is ${questMode}, and the assistant resolver is running in ${providerMode} mode.`;
    }
    case 'projects': {
      const projects = Array.isArray(output.projects) ? output.projects : [];
      if (!projects.length) {
        return 'I did not get any project entries back.';
      }

      return `I found ${projects.length} top-level project entries: ${summarizeList(projects)}. If one is the target, say "let's work on ${projects[0]}".`;
    }
    case 'project-summary': {
      const displayName = output.workspace?.displayName || output.packageManifest?.name || 'this project';
      const scripts = summarizeList(output.packageManifest?.scripts || []);
      const entries = summarizeList(output.entries || [], 6, (entry) => entry.type === 'directory' ? `${entry.name}/` : entry.name);
      return `${displayName} looks like a ${output.packageManifest?.type || 'project'} workspace with ${output.entryCount ?? output.entries?.length ?? 0} top-level entries. Key areas include ${entries || 'the usual source folders'}.${scripts ? ` Available scripts: ${scripts}.` : ''}`;
    }
    case 'workspace-overview': {
      const target = output.target?.displayName || output.workspace?.displayName || 'the workspace';
      const entries = summarizeList(output.directory?.entries || [], 6, (entry) => entry.type === 'directory' ? `${entry.name}/` : entry.name);
      return `Workspace overview for ${target}: ${output.directory?.count ?? 0} visible entries, including ${entries || 'no notable entries yet'}.`;
    }
    case 'inspect-path':
    case 'list-dir': {
      const target = output.target?.path || output.workspace?.requestedPath || output.workspace?.displayName || 'that path';
      if (Array.isArray(output.entries)) {
        const entries = summarizeList(output.entries, 8, (entry) => entry.type === 'directory' ? `${entry.name}/` : entry.name);
        return `Inside ${target}, I found ${output.count ?? output.entries.length} entries: ${entries}.`;
      }

      if (output.content) {
        return `I opened ${target} and pulled lines ${output.target?.startLine || output.file?.startLine || 1}-${output.target?.endLine || output.file?.endLine || 'end'}.`;
      }

      break;
    }
    case 'read-file': {
      const file = output.file || output.target || {};
      return `Opened ${file.path || 'the file'} lines ${file.startLine || 1}-${file.endLine || file.totalLines || '?'}.`;
    }
    case 'search': {
      if (output.ok === false) {
        return `Search failed: ${output.error || 'unknown error'}`;
      }
      const matches = summarizeList(output.matches || [], 5, (match) => `${match.path}:${match.line}`);
      return `Search for "${output.pattern}" found ${output.count ?? 0} match${output.count === 1 ? '' : 'es'}${matches ? `, including ${matches}` : ''}.`;
    }
    case 'git-status': {
      const entries = Array.isArray(output.entries) ? output.entries : [];
      if (!entries.length) {
        return `Git reports the ${output.branch || 'current'} branch is clean.`;
      }
      const changed = summarizeList(entries, 6, (entry) => `${entry.status} ${entry.path}`);
      return `Git reports ${entries.length} change${entries.length === 1 ? '' : 's'} on ${output.branch || 'the current branch'}: ${changed}.`;
    }
    case 'session-summary': {
      return `Session ${output.sessionId || output.current?.sessionId || state.sessionId} is active with ${output.eventCount || output.current?.eventCount || 0} recorded events.`;
    }
    case 'quest-status': {
      const connected = output.connected ?? output.quest?.state === 'device';
      return connected
        ? `The Quest is connected over ADB as ${output.quest?.model || output.model || 'the headset'}.`
        : 'The Quest is not currently connected over ADB.';
    }
    case 'quest-files': {
      const entries = summarizeList(output.entries || [], 8, (entry) => entry.type === 'directory' ? `${entry.name}/` : entry.name);
      return `Quest files view loaded ${output.count ?? output.entries?.length ?? 0} entries${entries ? `, including ${entries}` : ''}.`;
    }
    case 'https-status': {
      return `Transport status is ${output.ok ? 'ready' : 'not ready'}. Preferred secure URL: ${output.secureUrl || output.questAccess?.preferredUrl || 'not set'}.`;
    }
    case 'run-tests': {
      return output.ok
        ? 'The test run completed successfully.'
        : `The test run failed${output.error ? `: ${output.error}` : '.'}`;
    }
    default:
      return '';
  }

  return '';
}

function summarizeRegularTimelineEntry(entry) {
  if (typeof entry.body === 'string' && entry.body.trim() && !(entry.body.trim().startsWith('{') || entry.body.trim().startsWith('['))) {
    return entry.body;
  }

  const parsed = parseTimelineBody(entry.body);
  if (!parsed) {
    return typeof entry.body === 'string' ? entry.body : entry.title;
  }

  const commandName = parsed.command || parsed.event?.command || '';

  if (entry.kind === 'session') {
    return `Connected ${parsed.session?.deviceLabel || entry.source || 'session'}. Session id: ${parsed.sessionId || parsed.session?.sessionId || entry.sessionId}.`;
  }

  if (entry.kind === 'voice') {
    if (commandName) {
      return `I heard a voice draft and resolved it to ${commandName}.`;
    }

    return 'I heard a voice draft.';
  }

  if (entry.kind === 'approval') {
    const approvalMessage = parsed.approvalMessage || parsed.error || parsed.message;
    return approvalMessage
      ? `${entry.title}. ${approvalMessage}`
      : `${entry.title}. Review the request and approve it if you want me to continue.`;
  }

  if (commandName) {
    const summary = summarizeStructuredCommand(commandName, parsed);
    if (summary) {
      return summary;
    }
  }

  if (parsed.error) {
    return `${entry.title}. ${parsed.error}`;
  }

  return entry.title;
}

function normalizeCommandName(value) {
  return String(value ?? '').trim().toLowerCase();
}

function normalizeLocalCommand(value) {
  const normalized = normalizeCommandName(value)
    .replaceAll(/[?!.,]+/g, '')
    .replaceAll(/\s+/g, ' ')
    .trim();

  if ([
    'show-latest-response',
    'show latest response',
    'show me latest response',
    'show me the latest response',
    'show me the latest request response',
    'latest response',
    'latest request response',
  ].includes(normalized)) {
    return 'show-latest-response';
  }

  return '';
}

function findCommandMeta(name) {
  const normalized = normalizeCommandName(name);
  if (!normalized) {
    return null;
  }

  return state.commands.find((command) => normalizeCommandName(command.name) === normalized) ?? null;
}

function resolveCurrentCommandMeta() {
  return findCommandMeta(els.commandInput.value.trim() || els.commandSelect.value.trim());
}

function resetApproval() {
  state.approved = false;
  els.approvalToggle.checked = false;
}

function updateApprovalUi(message = '') {
  const command = resolveCurrentCommandMeta();

  if (!command) {
    els.approvalToggle.disabled = true;
    els.approvalHelp.textContent = message
      || 'Unknown commands are rejected by the bridge. Connect to load the allowlisted command set.';
    setApprovalState('off');
    return;
  }

  if (!command.approvalRequired) {
    resetApproval();
    els.approvalToggle.disabled = true;
    els.approvalHelp.textContent = message || `${command.name} is marked safe and does not need explicit approval.`;
    setApprovalState('off');
    return;
  }

  els.approvalToggle.disabled = false;
  els.approvalHelp.textContent = message
    || (state.pendingApproval
      ? `${command.name} has an approval token ready. Send it again to redeem the token.`
      : `${command.name} is approval-gated. Send it once to receive a server-issued approval token, then resend to continue.`);
  setApprovalState(state.pendingApproval ? 'token ready' : (message ? 'waiting' : 'required'));
}

function focusDock() {
  els.commandDock?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  els.dockCommandInput?.focus({ preventScroll: true });
}

function focusTimeline() {
  const panel = els.workbench?.querySelector('[data-panel-id="timeline"]');
  panel?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function announceTimelineStatus(message) {
  if (!els.timelineStatus) {
    return;
  }

  els.timelineStatus.textContent = message;
  window.clearTimeout(announceTimelineStatus.timerId);
  announceTimelineStatus.timerId = window.setTimeout(() => {
    renderTimeline();
  }, 1800);
}

announceTimelineStatus.timerId = 0;

function revealLatestResponse() {
  if (!state.timeline.length) {
    announceTimelineStatus('There is no response to show yet.');
    return true;
  }

  focusTimeline();
  const latestCard = els.timeline?.querySelector('.timeline-card');
  if (latestCard) {
    latestCard.classList.remove('is-targeted');
    void latestCard.offsetWidth;
    latestCard.classList.add('is-targeted');
    latestCard.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => latestCard.classList.remove('is-targeted'), 2200);
  }

  announceTimelineStatus(`Showing latest response: ${state.latestResponseTitle || state.timeline[0]?.title || 'Latest response'}.`);
  return true;
}

function focusCommands() {
  if (state.viewMode !== 'debug') {
    setViewMode('debug');
  }

  const panel = els.workbench?.querySelector('[data-panel-id="commands"]');
  panel?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function renderHealthCard(health) {
  els.healthCard.innerHTML = '';
  const head = document.createElement('div');
  head.className = 'card-head';
  head.innerHTML = `
    <span class="card-title">${health.ok ? 'Bridge online' : 'Bridge issue'}</span>
    <span>${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
  `;

  const pre = document.createElement('pre');
  pre.textContent = summarizeHealth(health);
  els.healthCard.append(head, pre);
}

function renderCommands(commands) {
  els.commandList.innerHTML = '';
  els.commandSelect.innerHTML = '';

  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = 'Select a known command';
  els.commandSelect.appendChild(placeholder);

  if (!commands.length) {
    const empty = document.createElement('div');
    empty.className = 'card';
    empty.innerHTML = '<pre>Connect to the bridge to load the command registry.</pre>';
    els.commandList.appendChild(empty);
    updateApprovalUi('Connect to the bridge to discover which commands require explicit approval.');
    return;
  }

  for (const command of commands) {
    const option = document.createElement('option');
    option.value = command.name;
    option.textContent = command.name;
    els.commandSelect.appendChild(option);

    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = `command-pill ${command.approvalRequired ? 'risky' : 'safe'}`;
    pill.innerHTML = `
      <div>
        <strong>${escapeHtml(command.name)}</strong>
        <span>${escapeHtml(command.description)}</span>
      </div>
      <span>${command.approvalRequired ? 'approval' : 'safe'}</span>
    `;
    pill.addEventListener('click', () => {
      els.commandSelect.value = command.name;
      els.commandInput.value = command.name;
      els.dockCommandInput.value = command.name;
      state.command = command.name;
      resetApproval();
      updateApprovalUi();
      persistState();
      focusDock();
    });
    els.commandList.appendChild(pill);
  }

  if (state.command && findCommandMeta(state.command)) {
    els.commandSelect.value = state.command;
  } else if (!els.commandSelect.value && commands[0]) {
    els.commandSelect.value = commands[0].name;
  }

  updateApprovalUi();
}

function renderTimeline() {
  els.timeline.innerHTML = '';
  if (els.timelineStatus) {
    const hiddenNotice = state.hiddenTimelineCount > 0
      ? ` Showing latest ${MAX_TIMELINE_ENTRIES}; ${state.hiddenTimelineCount} older entr${state.hiddenTimelineCount === 1 ? 'y is' : 'ies are'} hidden.`
      : '';
    els.timelineStatus.textContent = `${state.latestResponseTitle || 'Waiting for a new response.'}${hiddenNotice}`;
  }

  if (!state.timeline.length) {
    const empty = document.createElement('div');
    empty.className = 'card';
    empty.innerHTML = '<pre>No commands yet. Speak a draft or type a command, then send it to watch Arissa queue, work, and answer.</pre>';
    els.timeline.appendChild(empty);
    return;
  }

  for (const entry of state.timeline) {
    const card = document.createElement('article');
    card.className = `card timeline-card ${entry.kind ? `kind-${entry.kind}` : ''}`.trim();
    if (entry.tone) {
      card.classList.add(`tone-${entry.tone}`);
    }
    if (entry.isFresh) {
      card.classList.add('is-fresh');
    }

    const head = document.createElement('div');
    head.className = 'card-head';
    head.innerHTML = `
      <span class="card-title">${escapeHtml(entry.title)}</span>
      <span class="card-meta">
        ${entry.isFresh ? '<span class="timeline-badge fresh">new</span>' : ''}
        ${entry.badge ? `<span class="timeline-badge">${escapeHtml(entry.badge)}</span>` : ''}
        <span>${escapeHtml(entry.time)}</span>
      </span>
    `;

    const meta = document.createElement('div');
    meta.className = 'split';
    meta.innerHTML = `
      <div class="subtle">Session<br /><strong>${escapeHtml(entry.sessionId || 'n/a')}</strong></div>
      <div class="subtle">Source<br /><strong>${escapeHtml(entry.source || 'n/a')}</strong></div>
    `;

    const pre = document.createElement('pre');
    pre.textContent = state.viewMode === 'debug'
      ? (entry.debugBody || entry.body)
      : summarizeRegularTimelineEntry(entry);

    card.append(head, meta, pre);
    els.timeline.append(card);
  }
}

function applyWorkbenchLayout() {
  if (!els.workbench) {
    return;
  }

  els.workbench.classList.toggle('terminal-focus', state.layoutMode === 'terminal');

  for (const panel of els.workbench.querySelectorAll('.spatial-panel')) {
    const panelId = panel.dataset.panelId;
    const position = state.panelLayout?.[panelId] || DEFAULT_PANEL_LAYOUT[panelId] || { x: 24, y: 24 };
    panel.style.left = `${position.x}px`;
    panel.style.top = `${position.y}px`;
  }
}

function setLayoutMode(mode) {
  state.layoutMode = mode;
  els.layoutFocus.textContent = mode === 'terminal' ? 'Workbench View' : 'Arissa Focus';
  persistState();
  applyWorkbenchLayout();
}

function applyViewMode() {
  const mode = state.viewMode === 'debug' ? 'debug' : 'regular';
  state.viewMode = mode;
  document.body.dataset.viewMode = mode;
  if (els.viewMode) {
    els.viewMode.textContent = mode === 'regular' ? 'Debug View' : 'Regular View';
  }
  persistState();
}

function setViewMode(mode) {
  state.viewMode = mode === 'debug' ? 'debug' : 'regular';
  applyViewMode();
}

function resetWorkbenchLayout() {
  state.panelLayout = structuredClone(DEFAULT_PANEL_LAYOUT);
  persistState();
  applyWorkbenchLayout();
}

function dockPanel(panelId, target) {
  const presets = {
    left: {
      connection: { x: 24, y: 24 },
      timeline: { x: 24, y: 350 },
      mic: { x: 24, y: 860 },
      commands: { x: 24, y: 1180 },
      health: { x: 24, y: 1510 },
    },
    center: {
      connection: { x: 220, y: 24 },
      timeline: { x: 120, y: 330 },
      mic: { x: 220, y: 980 },
      commands: { x: 220, y: 1300 },
      health: { x: 220, y: 1630 },
    },
    right: {
      connection: { x: 800, y: 24 },
      timeline: { x: 640, y: 350 },
      mic: { x: 800, y: 980 },
      commands: { x: 800, y: 1300 },
      health: { x: 800, y: 1630 },
    },
  };

  const preset = presets[target];
  if (!preset || !preset[panelId]) {
    return;
  }

  state.panelLayout = {
    ...state.panelLayout,
    [panelId]: preset[panelId],
  };
  persistState();
  applyWorkbenchLayout();
}

function attachWorkbenchInteractions() {
  if (!els.workbench) {
    return;
  }

  let activePanel = null;
  let dragOffsetX = 0;
  let dragOffsetY = 0;

  for (const panel of els.workbench.querySelectorAll('.spatial-panel')) {
    const dragbar = panel.querySelector('.panel-dragbar');
    if (!dragbar) {
      continue;
    }

    dragbar.addEventListener('pointerdown', (event) => {
      if (window.innerWidth <= 980) {
        return;
      }

      activePanel = panel;
      const rect = panel.getBoundingClientRect();
      const workbenchRect = els.workbench.getBoundingClientRect();
      dragOffsetX = event.clientX - rect.left;
      dragOffsetY = event.clientY - rect.top;
      panel.classList.add('dragging', 'focused');
      dragbar.setPointerCapture(event.pointerId);

      const move = (moveEvent) => {
        if (!activePanel) {
          return;
        }

        const nextX = moveEvent.clientX - workbenchRect.left - dragOffsetX;
        const nextY = moveEvent.clientY - workbenchRect.top - dragOffsetY;
        activePanel.style.left = `${Math.max(12, nextX)}px`;
        activePanel.style.top = `${Math.max(12, nextY)}px`;
      };

      const up = () => {
        if (!activePanel) {
          return;
        }

        const panelId = activePanel.dataset.panelId;
        state.panelLayout = {
          ...state.panelLayout,
          [panelId]: {
            x: Number.parseFloat(activePanel.style.left),
            y: Number.parseFloat(activePanel.style.top),
          },
        };
        activePanel.classList.remove('dragging');
        persistState();
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        activePanel = null;
      };

      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up, { once: true });
    });
  }

  for (const button of els.workbench.querySelectorAll('.panel-dock')) {
    button.addEventListener('click', () => {
      const panel = button.closest('.spatial-panel');
      if (!panel) {
        return;
      }

      dockPanel(panel.dataset.panelId, button.dataset.dockTarget);
    });
  }
}

function syncCommandInputs(fromDock = false) {
  const commandValue = fromDock
    ? els.dockCommandInput.value.trim()
    : els.commandInput.value.trim();
  const argsValue = fromDock
    ? (els.dockArgsInput.value.trim() || '{}')
    : (els.argsInput.value.trim() || '{}');

  els.commandInput.value = commandValue;
  els.dockCommandInput.value = commandValue;
  els.argsInput.value = argsValue;
  els.dockArgsInput.value = argsValue;
  state.command = commandValue;
  state.args = argsValue;
}

function highlightCommandDock() {
  if (!els.commandDock) {
    return;
  }

  els.commandDock.classList.remove('highlighted');
  // Force a restart of the animation so repeated connects still pulse.
  void els.commandDock.offsetWidth;
  els.commandDock.classList.add('highlighted');
  els.dockCommandInput?.focus();

  window.setTimeout(() => {
    els.commandDock?.classList.remove('highlighted');
  }, 1400);
}

function pushTimelineLegacy(entry) {
  const freshEntry = { ...entry, isFresh: true };
  state.timeline = [freshEntry, ...state.timeline.map((item) => ({ ...item, isFresh: false }))].slice(0, 24);
  state.latestResponseTitle = `${freshEntry.time} · ${freshEntry.title}`;
  if (els.timelinePanel) {
    els.timelinePanel.classList.remove('has-fresh-response');
    void els.timelinePanel.offsetWidth;
    els.timelinePanel.classList.add('has-fresh-response');
    window.setTimeout(() => els.timelinePanel?.classList.remove('has-fresh-response'), 1800);
  }
  persistState();
  renderTimeline();
}

function createTimelineEntry({
  title,
  body,
  debugBody = '',
  sessionId = state.sessionId,
  source = state.source,
  kind = '',
  badge = '',
  tone = '',
}) {
  return {
    title,
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    sessionId,
    source,
    body,
    debugBody,
    kind,
    badge,
    tone,
    isFresh: false,
  };
}

function pushTimeline(entry) {
  const freshEntry = { ...entry, isFresh: true };
  const nextTimeline = [freshEntry, ...state.timeline.map((item) => ({ ...item, isFresh: false }))];
  if (nextTimeline.length > MAX_TIMELINE_ENTRIES) {
    state.hiddenTimelineCount += nextTimeline.length - MAX_TIMELINE_ENTRIES;
  }
  state.timeline = nextTimeline.slice(0, MAX_TIMELINE_ENTRIES);
  state.latestResponseTitle = `${freshEntry.time} - ${freshEntry.title}`;
  if (els.timelinePanel) {
    els.timelinePanel.classList.remove('has-fresh-response');
    void els.timelinePanel.offsetWidth;
    els.timelinePanel.classList.add('has-fresh-response');
    window.setTimeout(() => els.timelinePanel?.classList.remove('has-fresh-response'), 1800);
  }
  persistState();
  renderTimeline();
}

async function fetchJson(path, options = {}) {
  const response = await fetch(joinUrl(state.bridgeUrl, path), {
    headers: options.body
      ? {
          'Content-Type': 'application/json',
          ...(options.headers || {}),
        }
      : (options.headers || {}),
    ...options,
  });

  const text = await response.text();
  const data = text ? JSON.parse(text) : {};

  if (!response.ok) {
    const error = new Error(data.error || `Request failed with ${response.status}`);
    error.status = response.status;
    error.data = data;
    throw error;
  }

  return data;
}

function getClientCapabilities() {
  return {
    microphone: Boolean(window.isSecureContext && navigator.mediaDevices?.getUserMedia && window.MediaRecorder),
    eventStream: Boolean(window.EventSource),
    audioPlayback: Boolean(document.createElement('audio').canPlayType),
  };
}

function clearReconnectTimer() {
  if (state.reconnectTimer) {
    window.clearTimeout(state.reconnectTimer);
    state.reconnectTimer = 0;
  }
}

function clearHeartbeatTimer() {
  if (state.heartbeatTimer) {
    window.clearInterval(state.heartbeatTimer);
    state.heartbeatTimer = 0;
  }
}

function closeEventSource() {
  if (state.eventSource) {
    state.eventSource.close();
    state.eventSource = null;
  }
}

function setConnectedSession(session) {
  if (!session) {
    return;
  }

  if (session.sessionId) {
    state.sessionId = session.sessionId;
    els.sessionId.value = session.sessionId;
  }

  if (session.deviceId) {
    state.deviceId = session.deviceId;
  }

  if (session.deviceLabel) {
    state.deviceLabel = session.deviceLabel;
    els.deviceLabel.value = session.deviceLabel;
  }

  setCommandState('ready');
  setSessionStatus();
  persistState();
}

function handleSnapshot(payload) {
  if (payload?.snapshot) {
    setConnectedSession(payload.snapshot);
  }
}

function handleServerEvent(eventName, payload) {
  const event = payload?.event ?? payload;

  if (payload?.session) {
    setConnectedSession(payload.session);
  } else if (payload?.sessionId) {
    state.sessionId = payload.sessionId;
    els.sessionId.value = state.sessionId;
    setSessionStatus();
  }

  if (eventName === 'session.heartbeat') {
    return;
  }

  if (eventName === 'session.connected') {
    pushTimeline(buildTimelineRecord({
      title: `Connected ${payload?.session?.deviceLabel || state.deviceLabel}`,
      summary: summarizeEventBody(eventName, payload) || 'Session connected.',
      payload,
      sessionId: payload.sessionId || state.sessionId,
      source: event?.source || state.source,
      kind: 'session',
      badge: 'connected',
      tone: 'good',
    }));
    return;
  }

  if (eventName === 'voice.received') {
    setVoiceState('heard', 'good');
    setMicWorkflowState('heard');
    pushTimeline(buildTimelineRecord({
      title: 'Heard voice draft',
      summary: summarizeEventBody(eventName, payload) || 'Heard a voice draft.',
      payload,
      sessionId: payload.sessionId || state.sessionId,
      source: event?.source || state.source,
      kind: 'voice',
      badge: 'heard',
      tone: 'good',
    }));
    return;
  }

  if (eventName === 'voice.command.resolved') {
    const commandName = event?.command || '';
    const resolvedArgs = event?.args || {};

    if (commandName) {
      els.commandSelect.value = commandName;
      els.commandInput.value = commandName;
      els.dockCommandInput.value = commandName;
      state.command = commandName;
    }

    if (resolvedArgs && Object.keys(resolvedArgs).length > 0) {
      const argsJson = JSON.stringify(resolvedArgs, null, 2);
      els.argsInput.value = argsJson;
      els.dockArgsInput.value = argsJson;
      state.args = argsJson;
    }

    setCommandState(commandName ? `resolved ${commandName}` : 'resolved voice draft');
    updateApprovalUi(event?.requiresApproval ? event?.result?.approvalMessage || '' : '');
    trackPendingApproval(event?.result, {
      commandName,
      argsText: state.args,
      transcript: state.voiceDraft,
    });
    pushTimeline(buildTimelineRecord({
      title: `Resolved voice to ${commandName || 'command'}`,
      summary: summarizeEventBody(eventName, payload) || `Resolved voice to ${commandName || 'command'}.`,
      payload,
      redactTranscript: true,
      sessionId: payload.sessionId || state.sessionId,
      source: event?.source || state.source,
      kind: 'voice',
      badge: 'resolved',
      tone: 'good',
    }));
    return;
  }

  if (eventName === 'voice.awaiting_approval') {
    const commandName = event?.command || 'command';
    trackPendingApproval(event?.result, {
      commandName,
      argsText: state.args,
      transcript: state.voiceDraft,
    });
    setCommandState(`waiting on approval for ${commandName}`);
    updateApprovalUi(event?.result?.approvalMessage || '');
    pushTimeline(buildTimelineRecord({
      title: `Voice needs approval for ${commandName}`,
      summary: summarizeEventBody(eventName, payload) || `Voice needs approval for ${commandName}.`,
      payload: event?.result ?? payload,
      redactTranscript: true,
      sessionId: payload.sessionId || state.sessionId,
      source: event?.source || state.source,
      kind: 'approval',
      badge: 'approval required',
      tone: 'warn',
    }));
    return;
  }

  if (eventName === 'voice.completed') {
    const commandName = event?.command || 'command';
    setVoiceState('complete', 'good');
    setCommandState(`done ${commandName}`);
    clearPendingApproval();
    pushTimeline(buildTimelineRecord({
      title: `Voice command completed ${commandName}`,
      summary: summarizeEventBody(eventName, payload) || `Voice command completed ${commandName}.`,
      payload: event?.result ?? payload,
      redactTranscript: true,
      sessionId: payload.sessionId || state.sessionId,
      source: event?.source || state.source,
      kind: 'success',
      badge: 'done',
      tone: 'good',
    }));
    return;
  }

  if (eventName === 'voice.failed') {
    setVoiceState('error', 'bad');
    setCommandState('voice failed');
    clearPendingApproval();
    pushTimeline(buildTimelineRecord({
      title: 'Voice command failed',
      summary: summarizeEventBody(eventName, payload) || 'Voice command failed.',
      payload: event?.result ?? payload,
      redactTranscript: true,
      sessionId: payload.sessionId || state.sessionId,
      source: event?.source || state.source,
      kind: 'error',
      badge: 'failed',
      tone: 'bad',
    }));
    return;
  }

  if (eventName === 'command.started') {
    const commandName = event?.command || 'command';
    setCommandState(`working ${commandName}`);
    pushTimeline(buildTimelineRecord({
      title: `Working on ${commandName}`,
      summary: summarizeEventBody(eventName, payload) || `Working on ${commandName}.`,
      payload: event?.result ?? payload,
      sessionId: payload.sessionId || state.sessionId,
      source: event?.source || state.source,
      kind: 'command',
      badge: 'working',
      tone: 'warn',
    }));
    return;
  }

  if (eventName === 'command.awaiting_approval') {
    const commandName = event?.command || 'command';
    trackPendingApproval(event?.result, {
      commandName,
      argsText: state.args,
    });
    updateApprovalUi(event?.result?.approvalMessage || '');
    setCommandState(`waiting on approval for ${commandName}`);
    pushTimeline(buildTimelineRecord({
      title: `Approval required for ${commandName}`,
      summary: summarizeEventBody(eventName, payload) || `Approval required for ${commandName}.`,
      payload: event?.result ?? payload,
      sessionId: payload.sessionId || state.sessionId,
      source: event?.source || state.source,
      kind: 'approval',
      badge: 'approval required',
      tone: 'warn',
    }));
    return;
  }

  if (eventName === 'command.completed' || eventName === 'command.failed') {
    const commandName = event?.command || 'command';
    const title = eventName === 'command.completed' ? `Completed ${commandName}` : `Failed ${commandName}`;
    const result = event?.result ?? payload;

    setCommandState(eventName === 'command.completed' ? 'ready' : 'retry needed');
    resetApproval();
    updateApprovalUi();
    clearPendingApproval();
    persistState();

    pushTimeline(buildTimelineRecord({
      title,
      summary: summarizeEventBody(eventName, payload) || title,
      payload: result,
      sessionId: payload.sessionId || state.sessionId,
      source: event?.source || state.source,
      kind: eventName === 'command.completed' ? 'success' : 'error',
      badge: eventName === 'command.completed' ? 'done' : 'failed',
      tone: eventName === 'command.completed' ? 'good' : 'bad',
    }));
  }
}

function attachEventStream(eventsPath) {
  closeEventSource();

  if (!window.EventSource || !eventsPath) {
    els.bridgeHelp.textContent =
      'This browser cannot keep a live event stream open. Commands will still work, but reconnect state will be limited.';
    return;
  }

  const stream = new EventSource(joinUrl(state.bridgeUrl, eventsPath));
  state.eventSource = stream;

  stream.onopen = () => {
    state.reconnectAttempts = 0;
    clearReconnectTimer();
    setBridgeStatus('good', 'Connected');
  };

  stream.onerror = () => {
    if (state.eventSource !== stream) {
      return;
    }

    closeEventSource();
    setBridgeStatus('warn', 'Reconnecting');
    scheduleReconnect();
  };

  const eventNames = [
    'snapshot',
    'session.created',
    'session.updated',
    'session.connected',
    'session.heartbeat',
    'voice.received',
    'voice.command.resolved',
    'voice.awaiting_approval',
    'voice.completed',
    'voice.failed',
    'command.started',
    'command.awaiting_approval',
    'command.completed',
    'command.failed',
    'session.event',
  ];

  for (const eventName of eventNames) {
    stream.addEventListener(eventName, (event) => {
      const payload = JSON.parse(event.data);
      if (eventName === 'snapshot') {
        handleSnapshot(payload);
        return;
      }

      handleServerEvent(eventName, payload);
    });
  }
}

async function sendHeartbeat() {
  if (!state.sessionId || !state.bridgeUrl) {
    return;
  }

  try {
    await fetchJson(`/v1/sessions/${encodeURIComponent(state.sessionId)}/heartbeat`, {
      method: 'POST',
      body: JSON.stringify({
        source: state.source,
        deviceId: state.deviceId,
        deviceLabel: state.deviceLabel,
        capabilities: getClientCapabilities(),
      }),
    });
  } catch {
    setBridgeStatus('warn', 'Heartbeat lost');
  }
}

function startHeartbeat() {
  clearHeartbeatTimer();
  state.heartbeatTimer = window.setInterval(sendHeartbeat, state.heartbeatIntervalMs);
}

function scheduleReconnect() {
  if (state.reconnectTimer) {
    return;
  }

  state.reconnectAttempts += 1;
  const delay = Math.min(30000, 1000 * (2 ** Math.min(state.reconnectAttempts, 4)));

  state.reconnectTimer = window.setTimeout(() => {
    state.reconnectTimer = 0;
    connectBridge({ reconnecting: true, quiet: true });
  }, delay);
}

async function connectBridge({ reconnecting = false, quiet = false } = {}) {
  state.bridgeUrl = normalizeBridgeUrl(els.bridgeUrl.value);
  state.sessionId = els.sessionId.value.trim();
  state.deviceLabel = els.deviceLabel.value.trim() || DEFAULT_STATE.deviceLabel;
  state.source = els.source.value.trim() || DEFAULT_STATE.source;
  persistState();
  setSessionStatus();
  ensureDeviceId();

  if (!state.bridgeUrl) {
    setBridgeStatus('warn', 'Bridge URL missing');
    return;
  }

  clearReconnectTimer();
  clearHeartbeatTimer();
  closeEventSource();
  setBridgeStatus('warn', reconnecting ? 'Reconnecting' : 'Connecting');

  try {
    const [health, commands, connection] = await Promise.all([
      fetchJson('/health'),
      fetchJson('/v1/commands'),
      fetchJson('/v1/connect', {
        method: 'POST',
        body: JSON.stringify({
          sessionId: state.sessionId || undefined,
          deviceId: state.deviceId,
          deviceLabel: state.deviceLabel,
          source: state.source,
          capabilities: getClientCapabilities(),
        }),
      }),
    ]);

    state.health = health;
    state.commands = commands.commands || [];
    state.heartbeatIntervalMs = connection.heartbeatIntervalMs || health.heartbeatIntervalMs || 15000;
    state.voiceUrl = connection.voiceUrl || '/v1/voice';
    setConnectedSession(connection.session);
    setCommandState('ready');
    setApprovalState(state.pendingApproval ? 'token ready' : 'off');
    renderHealthCard(health);
    renderCommands(state.commands);
    attachEventStream(connection.eventsUrl);
    startHeartbeat();
    setBridgeStatus('good', 'Connected');
    updateBridgeGuidance(health, connection);
    highlightCommandDock();

    if (!quiet) {
      pushTimeline(createTimelineEntry({
        title: reconnecting ? 'Session reconnected' : 'Session connected',
        body: `Session ${reconnecting ? 'reconnected' : 'connected'}.`,
        debugBody: JSON.stringify({
          deviceId: state.deviceId,
          sessionId: state.sessionId,
          heartbeatIntervalMs: state.heartbeatIntervalMs,
          eventsUrl: connection.eventsUrl,
        }, null, 2),
      }));
    }
  } catch (error) {
    setBridgeStatus(reconnecting ? 'warn' : 'bad', reconnecting ? 'Reconnect failed' : 'Bridge unreachable');
    setCommandState(reconnecting ? 'retrying' : 'waiting');
    els.bridgeHelp.textContent = `Could not reach the bridge at ${state.bridgeUrl}: ${
      error instanceof Error ? error.message : 'Unknown bridge error'
    }`;
    renderCommands([]);
    renderHealthCard({
      ok: false,
      service: 'Arissa bridge',
      uptimeSeconds: 0,
      sessions: 0,
      heartbeatIntervalMs: state.heartbeatIntervalMs,
      providers: {},
    });

    if (reconnecting) {
      scheduleReconnect();
    }
  }
}

async function sendCommand() {
  if (!state.eventSource || !state.sessionId) {
    await connectBridge({ quiet: true });
  }

  ensureSessionId();

  syncCommandInputs();
  const knownCommand = els.commandSelect.value.trim();
  const typedCommand = els.commandInput.value.trim();
  const command = typedCommand || knownCommand;
  const localCommand = normalizeLocalCommand(command);

  if (!command) {
    pushTimeline(createTimelineEntry({
      title: 'Command blocked',
      body: 'A command name is required.',
    }));
    return;
  }

  if (localCommand === 'show-latest-response') {
    revealLatestResponse();
    return;
  }

  let args;
  try {
    args = parseArgs(els.argsInput.value);
  } catch (error) {
    pushTimeline(createTimelineEntry({
      title: 'Argument parse failed',
      body: `Invalid JSON arguments: ${error.message}`,
      debugBody: `Invalid JSON arguments: ${error.message}`,
    }));
    return;
  }

  state.command = command;
  state.args = els.argsInput.value.trim() || '{}';
  state.source = els.source.value.trim() || DEFAULT_STATE.source;
  const approvalPayload = getApprovalPayload(command, state.args);
  const approvalArmed = Boolean(Object.keys(approvalPayload).length);
  setCommandState(`queued ${command}`);
  setApprovalState(approvalArmed ? 'token ready' : (resolveCurrentCommandMeta()?.approvalRequired ? 'required' : 'off'));
  persistState();

  pushTimeline(createTimelineEntry({
    title: `Queued ${command}`,
    body: approvalArmed ? `Queued ${command} with approval token.` : `Queued ${command}.`,
    debugBody: buildDebugBody({
      command,
      sessionId: state.sessionId,
      source: state.source,
      args,
      approvalToken: approvalPayload.approvalToken,
      approvalNonce: approvalPayload.approvalNonce,
    }),
    kind: 'command',
    badge: 'queued',
    tone: 'warn',
  }));

  try {
    const requestPayload = {
      command,
      sessionId: state.sessionId,
      source: state.source,
      args,
      ...approvalPayload,
    };
    const result = await fetchJson('/v1/commands', {
      method: 'POST',
      body: JSON.stringify(requestPayload),
    });

    if (result.sessionId) {
      state.sessionId = result.sessionId;
      els.sessionId.value = result.sessionId;
      setSessionStatus();
    }

    trackPendingApproval(result, {
      commandName: command,
      argsText: state.args,
    });

    if (!state.eventSource) {
      pushTimeline(createTimelineEntry({
        title: result.ok ? `Completed ${result.command || command}` : `Failed ${result.command || command}`,
        body: result.ok
          ? summarizeStructuredCommand(result.command || command, result) || `Completed ${result.command || command}.`
          : (result.approvalRequired
            ? `Approval required for ${result.command || command}.`
            : `Failed ${result.command || command}.`),
        debugBody: buildDebugBody(result),
        sessionId: result.sessionId || state.sessionId,
        kind: result.ok ? 'success' : 'error',
        badge: result.ok ? 'done' : 'failed',
        tone: result.ok ? 'good' : 'bad',
      }));
    }

    if (result.approvalRequired) {
      updateApprovalUi(result.approvalMessage || '');
      setCommandState(`waiting on approval for ${result.command || command}`);
      setApprovalState('token ready');
    } else {
      clearPendingApproval();
      setCommandState(result.ok ? `done ${result.command || command}` : `failed ${result.command || command}`);
      setApprovalState(result.ok ? 'off' : 'error');
    }
    persistState();
  } catch (error) {
    const errorData = error instanceof Error ? error.data : null;
    if (errorData?.approvalRequired) {
      updateApprovalUi(errorData.approvalMessage || '');
      setCommandState(`waiting on approval for ${command}`);
      trackPendingApproval(errorData, {
        commandName: command,
        argsText: state.args,
      });

      if (!state.eventSource) {
        pushTimeline(createTimelineEntry({
          title: `Approval needed for ${command}`,
          body: `Approval needed for ${command}.`,
          debugBody: buildDebugBody(errorData),
          kind: 'approval',
          badge: 'approval required',
          tone: 'warn',
        }));
      }

      return;
    }

    setCommandState(`error ${command}`);
    pushTimeline(createTimelineEntry({
      title: `Bridge error for ${command}`,
      body: errorData
        ? `Bridge error for ${command}.`
        : (error instanceof Error ? error.message : 'Unknown bridge error'),
      debugBody: errorData
        ? buildDebugBody(errorData)
        : (error instanceof Error ? error.message : 'Unknown bridge error'),
      kind: 'error',
      badge: 'error',
      tone: 'bad',
    }));
  }
}

async function sendVoiceDraft() {
  const transcript = els.voiceDraft.value.trim();
  if (!transcript) {
    pushTimeline(createTimelineEntry({
      title: 'Voice draft blocked',
      body: 'Add a voice draft before resolving it.',
      debugBody: 'Add a voice draft before resolving it.',
      kind: 'voice',
      badge: 'empty',
      tone: 'warn',
    }));
    setVoiceState('idle');
    setMicWorkflowState(window.isSecureContext ? 'ready' : 'blocked');
    return;
  }

  if (!state.eventSource || !state.sessionId) {
    await connectBridge({ quiet: true });
  }

  ensureSessionId();

  state.voiceDraft = transcript;
  state.source = els.source.value.trim() || DEFAULT_STATE.source;
  const approvalPayload = getApprovalPayload(state.command || els.commandInput.value.trim(), state.args, transcript);
  const approvalArmed = Boolean(Object.keys(approvalPayload).length);
  setVoiceState('resolving', 'good');
  setCommandState('resolving voice draft');
  setApprovalState(approvalArmed ? 'token ready' : 'off');
  setMicWorkflowState(window.isSecureContext ? 'ready' : 'blocked');
  if (els.draftState) {
    setWorkflowChip(els.draftState, 'Draft', 'queued');
  }
  persistState();

  pushTimeline(createTimelineEntry({
    title: 'Queued voice draft',
    body: approvalArmed ? 'Queued voice draft with approval token.' : 'Queued voice draft.',
    debugBody: buildDebugBody({
      transcript,
      sessionId: state.sessionId,
      source: state.source,
      deviceId: state.deviceId,
      deviceLabel: state.deviceLabel,
      approvalToken: approvalPayload.approvalToken,
      approvalNonce: approvalPayload.approvalNonce,
    }, { redactTranscript: true }),
    kind: 'voice',
    badge: 'queued',
    tone: 'warn',
  }));

  try {
    const result = await fetchJson(state.voiceUrl || '/v1/voice', {
      method: 'POST',
      body: JSON.stringify({
        transcript,
        sessionId: state.sessionId,
        source: state.source,
        deviceId: state.deviceId,
        deviceLabel: state.deviceLabel,
        confidence: 1,
        ...approvalPayload,
      }),
    });

    if (result.sessionId) {
      state.sessionId = result.sessionId;
      els.sessionId.value = result.sessionId;
      setSessionStatus();
    }

    if (result.voice?.command) {
      els.commandSelect.value = result.voice.command;
      els.commandInput.value = result.voice.command;
      els.dockCommandInput.value = result.voice.command;
      state.command = result.voice.command;
    }

    if (result.voice?.args && Object.keys(result.voice.args).length > 0) {
      const argsJson = JSON.stringify(result.voice.args, null, 2);
      els.argsInput.value = argsJson;
      els.dockArgsInput.value = argsJson;
      state.args = argsJson;
    }

    trackPendingApproval(result, {
      commandName: result.voice?.command || result.command || state.command || '',
      argsText: state.args,
      transcript,
    });

    if (result.approvalRequired) {
      setApprovalState('token ready');
      updateApprovalUi(result.approvalMessage || '');
    } else {
      clearPendingApproval();
      setApprovalState('off');
    }

    if (!state.eventSource) {
      pushTimeline(createTimelineEntry({
        title: result.ok
          ? `Voice resolved to ${result.voice?.command || result.command || 'command'}`
          : `Voice rejected`,
        body: result.ok
          ? `Voice resolved to ${result.voice?.command || result.command || 'command'}.`
          : 'Voice request rejected.',
        debugBody: buildDebugBody(result, { redactTranscript: true }),
        sessionId: result.sessionId || state.sessionId,
        kind: result.ok ? 'success' : 'error',
        badge: result.ok ? 'resolved' : 'failed',
        tone: result.ok ? 'good' : 'bad',
      }));
    }

    setVoiceState(
      result.approvalRequired ? 'approval needed' : (result.ok ? 'resolved' : 'error'),
      result.approvalRequired ? 'warn' : (result.ok ? 'good' : 'bad'),
    );
    setCommandState(result.approvalRequired ? 'waiting on approval' : (result.ok ? 'ready' : 'voice failed'));
    persistState();
  } catch (error) {
    const errorData = error instanceof Error ? error.data : null;
    if (errorData?.approvalRequired) {
      trackPendingApproval(errorData, {
        commandName: state.command || els.commandInput.value.trim(),
        argsText: state.args,
        transcript,
      });
    }
    setVoiceState('error', 'bad');
    setCommandState('voice failed');
    pushTimeline(createTimelineEntry({
      title: 'Voice bridge error',
      body: errorData
        ? 'Voice bridge error.'
        : (error instanceof Error ? error.message : 'Unknown voice bridge error'),
      debugBody: errorData
        ? buildDebugBody(errorData, { redactTranscript: true })
        : (error instanceof Error ? error.message : 'Unknown voice bridge error'),
      kind: 'error',
      badge: 'error',
      tone: 'bad',
    }));
  }
}

async function startMicCapture() {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    setMicStatus('warn', 'Mic unavailable');
    setVoiceState('blocked', 'warn');
    setMicWorkflowState('blocked');
    els.micHelp.textContent =
      'This browser context cannot access the microphone yet. Serve the client over HTTPS or localhost to enable recording.';
    return;
  }

  try {
    setVoiceState('listening', 'good');
    setMicWorkflowState('listening');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const recorder = new MediaRecorder(stream);
    state.recorder = recorder;
    state.recorderStream = stream;
    state.recorderChunks = [];

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        state.recorderChunks.push(event.data);
      }
    };

    recorder.onstop = () => {
      const mimeType = state.recorder?.mimeType || 'audio/webm';
      const blob = new Blob(state.recorderChunks, { type: mimeType });
      if (state.recorderUrl) {
        URL.revokeObjectURL(state.recorderUrl);
      }

      state.recorderUrl = URL.createObjectURL(blob);
      els.audioPreview.src = state.recorderUrl;
      els.audioPreview.hidden = false;
      els.voiceDraft.focus();
      els.voiceDraft.value = state.voiceDraft || 'Transcribe this recording and convert it into a bridge command.';
      state.voiceDraft = els.voiceDraft.value;
      setVoiceState(state.voiceDraft.trim() ? 'draft ready' : 'heard', 'good');
      setMicWorkflowState(state.voiceDraft.trim() ? 'draft ready' : 'captured');
      if (els.draftState) {
        setWorkflowChip(els.draftState, 'Draft', state.voiceDraft.trim() ? 'ready' : 'captured');
      }
      pushTimeline(createTimelineEntry({
        title: 'Heard voice draft',
        body: 'Heard voice draft from local audio capture.',
        debugBody: buildDebugBody({
          voiceDraft: state.voiceDraft,
          audioType: mimeType,
          secureContext: window.isSecureContext,
        }, { redactTranscript: true }),
        kind: 'voice',
        badge: 'heard',
        tone: 'good',
      }));
      persistState();
      setMicStatus('good', 'Recording captured');
      els.micHelp.textContent =
        'Audio has been captured locally. The next bridge iteration can transcribe or attach it to a command.';
      if (state.recorderStream) {
        state.recorderStream.getTracks().forEach((track) => track.stop());
      }
      state.recorder = null;
      state.recorderStream = null;
      els.startMic.disabled = false;
      els.stopMic.disabled = true;
    };

    recorder.start();
    setMicStatus('good', 'Recording');
    setVoiceState('listening', 'good');
    setMicWorkflowState('recording');
    els.micHelp.textContent = 'Recording audio. Stop when you have the spoken command draft.';
    els.startMic.disabled = true;
    els.stopMic.disabled = false;
  } catch (error) {
    setMicStatus('bad', 'Mic denied');
    setVoiceState('mic denied', 'bad');
    setMicWorkflowState('blocked');
    els.micHelp.textContent = error instanceof Error
      ? `Microphone permission failed: ${error.message}`
      : 'Microphone permission failed.';
  }
}

function stopMicCapture() {
  if (state.recorder && state.recorder.state !== 'inactive') {
    state.recorder.stop();
  }
  if (state.voiceDraft.trim()) {
    setVoiceState('draft ready', 'good');
    setMicWorkflowState('draft ready');
  }
}

function attachListeners() {
  const syncCommandField = (fromDock = false) => {
    syncCommandInputs(fromDock);
    clearPendingApproval();
    resetApproval();
    updateApprovalUi();
    persistState();
  };

  const syncVoiceDraftField = () => {
    state.voiceDraft = els.voiceDraft.value;
    setVoiceState(state.voiceDraft.trim() ? 'draft ready' : 'idle', state.voiceDraft.trim() ? 'good' : '');
    setMicWorkflowState(state.voiceDraft.trim() ? 'draft ready' : (window.isSecureContext ? 'ready' : 'blocked'));
    if (els.draftState) {
      setWorkflowChip(els.draftState, 'Draft', state.voiceDraft.trim() ? 'ready' : 'empty');
    }
    clearPendingApproval();
    persistState();
  };

  for (const chip of document.querySelectorAll('[data-preset-command]')) {
    chip.addEventListener('click', () => {
      const commandName = normalizeCommandName(chip.dataset.presetCommand);
      if (!commandName) {
        return;
      }

      const commandMeta = findCommandMeta(commandName);
      els.commandSelect.value = commandMeta?.name || commandName;
      els.commandInput.value = commandMeta?.name || commandName;
      els.dockCommandInput.value = commandMeta?.name || commandName;
      state.command = commandMeta?.name || commandName;

      const presetArgs = chip.dataset.presetArgs?.trim();
      if (presetArgs) {
        els.argsInput.value = presetArgs;
        els.dockArgsInput.value = presetArgs;
        state.args = presetArgs;
      }

      resetApproval();
      updateApprovalUi();
      persistState();
      focusDock();
    });
  }

  els.bridgeUrl.addEventListener('change', () => {
    state.bridgeUrl = normalizeBridgeUrl(els.bridgeUrl.value);
    persistState();
  });

  els.sessionId.addEventListener('change', () => {
    state.sessionId = els.sessionId.value.trim();
    persistState();
    setSessionStatus();
  });

  els.deviceLabel.addEventListener('change', () => {
    state.deviceLabel = els.deviceLabel.value.trim() || DEFAULT_STATE.deviceLabel;
    persistState();
  });

  els.source.addEventListener('change', () => {
    state.source = els.source.value.trim() || DEFAULT_STATE.source;
    persistState();
  });

  els.commandSelect.addEventListener('change', () => {
    if (els.commandSelect.value) {
      els.commandInput.value = els.commandSelect.value;
      els.dockCommandInput.value = els.commandSelect.value;
      state.command = els.commandSelect.value;
      resetApproval();
      updateApprovalUi();
      persistState();
    }
  });

  els.commandInput.addEventListener('input', () => syncCommandField(false));
  els.commandInput.addEventListener('change', () => syncCommandField(false));

  els.dockCommandInput.addEventListener('input', () => syncCommandField(true));
  els.dockCommandInput.addEventListener('change', () => syncCommandField(true));

  els.argsInput.addEventListener('input', () => syncCommandField(false));
  els.argsInput.addEventListener('change', () => syncCommandField(false));

  els.dockArgsInput.addEventListener('input', () => syncCommandField(true));
  els.dockArgsInput.addEventListener('change', () => syncCommandField(true));

  els.approvalToggle.addEventListener('change', () => {
    state.approved = els.approvalToggle.checked;
    updateApprovalUi();
    persistState();
  });

  els.voiceDraft.addEventListener('input', syncVoiceDraftField);
  els.voiceDraft.addEventListener('change', syncVoiceDraftField);

  els.resolveVoice?.addEventListener('click', sendVoiceDraft);

  els.refreshBridge.addEventListener('click', () => connectBridge({ quiet: true }));
  els.connect.addEventListener('click', () => connectBridge());
  els.sendCommand.addEventListener('click', sendCommand);
  els.dockSendCommand.addEventListener('click', () => {
    syncCommandInputs(true);
    sendCommand();
  });
  els.saveSettings.addEventListener('click', () => {
    state.bridgeUrl = normalizeBridgeUrl(els.bridgeUrl.value);
    state.sessionId = els.sessionId.value.trim();
    state.deviceLabel = els.deviceLabel.value.trim() || DEFAULT_STATE.deviceLabel;
    state.source = els.source.value.trim() || DEFAULT_STATE.source;
    syncCommandInputs();
    state.command = els.commandInput.value.trim() || els.commandSelect.value.trim() || DEFAULT_STATE.command;
    state.args = els.argsInput.value.trim() || '{}';
    state.approved = els.approvalToggle.checked;
    clearPendingApproval();
    persistState();
    setSessionStatus();
    setBridgeStatus('warn', 'Settings saved');
  });
  els.clearTimeline.addEventListener('click', () => {
    state.timeline = [];
    state.hiddenTimelineCount = 0;
    state.latestResponseTitle = '';
    persistState();
    renderTimeline();
  });
  els.startMic.addEventListener('click', startMicCapture);
  els.stopMic.addEventListener('click', stopMicCapture);
  els.layoutReset.addEventListener('click', resetWorkbenchLayout);
  els.layoutFocus.addEventListener('click', () => {
    setLayoutMode(state.layoutMode === 'terminal' ? 'workbench' : 'terminal');
  });
  els.viewMode?.addEventListener('click', () => {
    setViewMode(state.viewMode === 'debug' ? 'regular' : 'debug');
  });
  els.jumpDock?.addEventListener('click', focusDock);
  els.jumpTimeline?.addEventListener('click', focusTimeline);
  els.jumpCommands?.addEventListener('click', focusCommands);
  document.addEventListener('keydown', handleGlobalShortcuts);
}

function handleGlobalShortcuts(event) {
  if (event.defaultPrevented) {
    return;
  }

  if (event.ctrlKey && event.key === 'Enter') {
    event.preventDefault();
    sendCommand();
    return;
  }

  if (!event.altKey || event.metaKey || event.ctrlKey) {
    return;
  }

  if (event.key === '0') {
    event.preventDefault();
    resetWorkbenchLayout();
    setLayoutMode('terminal');
    return;
  }

  if (event.key === '1') {
    event.preventDefault();
    focusDock();
    return;
  }

  if (event.key === '2') {
    event.preventDefault();
    focusTimeline();
    return;
  }

  if (event.key === '3') {
    event.preventDefault();
    focusCommands();
  }
}

function initialize() {
  readSavedState();
  ensureDeviceId();
  syncInputsFromState();
  renderTimeline();
  renderCommands([]);
  attachListeners();
  attachWorkbenchInteractions();
  setBridgeStatus('warn', 'Bridge idle');
  setMicStatus('warn', window.isSecureContext ? 'Mic ready' : 'Mic needs HTTPS');
  setCommandState('waiting');
  setApprovalState('off');
  setMicWorkflowState(window.isSecureContext ? 'ready' : 'blocked');
  setVoiceState(state.voiceDraft.trim() ? 'draft ready' : 'idle', state.voiceDraft.trim() ? 'good' : '');
  updateApprovalUi();
  updateBridgeGuidance();
  applyViewMode();
  applyWorkbenchLayout();
  setLayoutMode(state.layoutMode || 'terminal');

  if (!window.isSecureContext) {
    els.micHelp.textContent =
      'This page is not in a secure context, so browser microphone capture will stay disabled until you serve it over HTTPS or localhost.';
    els.startMic.disabled = true;
  }

  window.addEventListener('beforeunload', () => {
    clearReconnectTimer();
    clearHeartbeatTimer();
    closeEventSource();
  });

  connectBridge({ quiet: true });
}

initialize();
