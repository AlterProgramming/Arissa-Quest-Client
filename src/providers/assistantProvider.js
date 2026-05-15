export function createAssistantProvider() {
  return {
    describe() {
      return {
        mode: 'mock-rules',
        ready: true,
        purpose: 'Quest voice drafts are interpreted into bridge commands with a local rule set.',
      };
    },

    resolveCommand(transcript, commandMetas = []) {
      const normalizedTranscript = normalizeUtterance(transcript);
      if (!normalizedTranscript) {
        return null;
      }

      const commandMap = buildCommandMap(commandMetas);
      const normalizedCommand = commandMap.byAlias.get(normalizedTranscript);
      if (normalizedCommand) {
        return createResolvedIntent(normalizedCommand, {}, normalizedTranscript, 'exact', commandMap);
      }

      return resolveHeuristicCommand(normalizedTranscript, commandMap);
    },
  };
}

function buildCommandMap(commandMetas) {
  const byAlias = new Map();
  const byCommand = new Map();

  for (const meta of commandMetas) {
    const commandName = typeof meta === 'string'
      ? normalizeOptionalString(meta)
      : normalizeOptionalString(meta?.name);
    if (!commandName) {
      continue;
    }

    const normalized = normalizeCommandName(commandName);
    if (!normalized) {
      continue;
    }

    byCommand.set(commandName, {
      name: commandName,
      approvalRequired: typeof meta === 'string' ? false : meta?.approvalRequired === true,
      description: typeof meta === 'string' ? '' : (normalizeOptionalString(meta?.description) ?? ''),
    });
    byAlias.set(normalized, commandName);
    byAlias.set(normalized.replaceAll('-', ' '), commandName);
  }

  return {
    byAlias,
    byCommand,
  };
}

function resolveHeuristicCommand(transcript, commandMap) {
  const staticIntent = resolveStaticIntent(transcript, commandMap);
  if (staticIntent) {
    return staticIntent;
  }

  const pathIntent = resolvePathIntent(transcript, commandMap);
  if (pathIntent) {
    return pathIntent;
  }

  const searchIntent = resolveSearchIntent(transcript, commandMap);
  if (searchIntent) {
    return searchIntent;
  }

  return {
    command: '',
    args: {},
    matchedText: transcript,
    strategy: 'unresolved',
    requiresApproval: false,
    error: 'Could not map the voice draft to a known command.',
    suggestion: 'Try a direct command like "status", "project summary", "inspect path src", or "search TODO".',
  };
}

function resolveStaticIntent(transcript, commandMap) {
  const intents = [
    { patterns: ['status', 'bridge status'], command: 'status' },
    { patterns: ['projects', 'list projects'], command: 'projects' },
    { patterns: ['project summary', 'workspace summary', 'summarize project'], command: 'project-summary' },
    { patterns: ['workspace overview'], command: 'workspace-overview' },
    { patterns: ['session summary', 'summarize session'], command: 'session-summary' },
    { patterns: ['quest status', 'headset status'], command: 'quest-status' },
    { patterns: ['git status', 'repo status'], command: 'git-status' },
    { patterns: ['https status', 'tunnel status'], command: 'https-status' },
    { patterns: ['plan', 'roadmap'], command: 'plan' },
    { patterns: ['run tests', 'test project', 'run test'], command: 'run-tests' },
  ];

  for (const intent of intents) {
    if (!commandMap.byCommand.has(intent.command)) {
      continue;
    }

    if (intent.patterns.some((pattern) => transcript === pattern || transcript.includes(pattern))) {
      return createResolvedIntent(intent.command, {}, transcript, 'heuristic', commandMap);
    }
  }

  return null;
}

function resolvePathIntent(transcript, commandMap) {
  const inspectMatch = transcript.match(/^(?:inspect|open|show)\s+(?:path\s+)?(.+)$/);
  if (inspectMatch && commandMap.byCommand.has('inspect-path')) {
    return createResolvedIntent('inspect-path', {
      path: cleanQuotedValue(inspectMatch[1]),
    }, transcript, 'heuristic', commandMap);
  }

  const readMatch = transcript.match(/^(?:read|open)\s+(?:file\s+)?(.+)$/);
  if (readMatch && commandMap.byCommand.has('read-file')) {
    return createResolvedIntent('read-file', {
      path: cleanQuotedValue(readMatch[1]),
    }, transcript, 'heuristic', commandMap);
  }

  const listMatch = transcript.match(/^(?:list|show)\s+(?:directory|folder|dir)\s+(.+)$/);
  if (listMatch && commandMap.byCommand.has('list-dir')) {
    return createResolvedIntent('list-dir', {
      path: cleanQuotedValue(listMatch[1]),
    }, transcript, 'heuristic', commandMap);
  }

  const findMatch = transcript.match(/^(?:find|locate|jump to)\s+(?:file|path)?\s*(.+)$/);
  if (findMatch && commandMap.byCommand.has('find-path')) {
    return createResolvedIntent('find-path', {
      query: cleanQuotedValue(findMatch[1]),
    }, transcript, 'heuristic', commandMap);
  }

  return null;
}

function resolveSearchIntent(transcript, commandMap) {
  if (!commandMap.byCommand.has('search')) {
    return null;
  }

  const searchMatch = transcript.match(/^(?:search|find text|grep)\s+(.+)$/);
  if (!searchMatch) {
    return null;
  }

  return createResolvedIntent('search', {
    pattern: cleanQuotedValue(searchMatch[1]),
  }, transcript, 'heuristic', commandMap);
}

function createResolvedIntent(command, args, matchedText, strategy, commandMap) {
  const meta = commandMap.byCommand.get(command);
  return {
    command,
    args,
    matchedText,
    strategy,
    requiresApproval: meta?.approvalRequired === true,
  };
}

function normalizeCommandName(value) {
  return normalizeUtterance(value)?.replaceAll(/\s+/g, '-') ?? '';
}

function normalizeUtterance(value) {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim().toLowerCase();
}

function cleanQuotedValue(value) {
  const text = normalizeOptionalString(value) ?? '';
  return text.replace(/^["']|["']$/g, '').trim();
}

function normalizeOptionalString(value) {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed || undefined;
}
