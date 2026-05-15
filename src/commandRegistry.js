import crypto from 'node:crypto';
import { getQuestDeviceStatus, listQuestFiles } from './adapters/adbAdapter.js';
import { getGitStatus } from './adapters/gitAdapter.js';
import { getHttpsTunnelStatus, publishHttpsTunnel } from './adapters/tailscaleAdapter.js';
import { createQuestAccessStatus } from './questAccess.js';
import { runWorkspaceTests } from './adapters/testAdapter.js';
import {
  inspectWorkspacePath,
  listWorkspaceDirectory,
  findWorkspacePaths,
  readWorkspaceFile,
  summarizeWorkspaceOverview,
  summarizeWorkspaceTarget,
  searchWorkspace,
} from './adapters/workspaceInspectAdapter.js';
import { listWorkspaceProjects } from './adapters/workspaceAdapter.js';

const APPROVAL_TOKEN_TTL_MS = 10 * 60 * 1000;

export function createCommandRegistry({
  config,
  sessionStore,
  assistantProvider,
  transcriptionProvider,
}) {
  const commands = {
    status: {
      description: 'Return bridge, provider, and private HTTPS tunnel status.',
      approvalRequired: false,
      run: async ({ sessionId, source }) => ({
        ok: true,
        sessionId,
        command: 'status',
        output: {
          appName: config.appName,
          workspaceRoot: config.workspaceRoot,
          source: source ?? 'unknown',
          sessions: sessionStore.count(),
          questAccess: createQuestAccessStatus(config),
          questDevice: await getQuestDeviceStatus(config),
          providers: getProviderStatus(),
          transport: await getHttpsTunnelStatus(config.port),
        },
      }),
    },
    projects: {
      description: 'List workspace directories available to Arissa.',
      approvalRequired: false,
      run: async ({ sessionId, args }) => ({
        ok: true,
        sessionId,
        command: 'projects',
        output: {
          projects: await listWorkspaceProjects(config.workspaceRoot, args?.limit),
        },
      }),
    },
    'project-summary': {
      description: 'Summarize a workspace target with package, file, and git context.',
      approvalRequired: false,
      run: async ({ sessionId, args }) => {
        const summary = await summarizeWorkspaceTarget(config.workspaceRoot, args);
        let git = null;

        try {
          git = await getGitStatus(config.workspaceRoot, args);
        } catch {
          git = null;
        }

        return {
          ok: true,
          sessionId,
          command: 'project-summary',
          output: {
            ...summary,
            git,
          },
        };
      },
    },
    'workspace-overview': {
      description: 'Summarize a workspace or project with top-level entries and package metadata.',
      approvalRequired: false,
      run: async ({ sessionId, args }) => ({
        ok: true,
        sessionId,
        command: 'workspace-overview',
        output: await summarizeWorkspaceOverview(config.workspaceRoot, args),
      }),
    },
    'inspect-path': {
      description: 'Inspect one workspace path and return either directory contents or a file preview.',
      approvalRequired: false,
      run: async ({ sessionId, args }) => ({
        ok: true,
        sessionId,
        command: 'inspect-path',
        output: await inspectWorkspacePath(config.workspaceRoot, args),
      }),
    },
    'find-path': {
      description: 'Find workspace file paths that match a navigation query.',
      approvalRequired: false,
      run: async ({ sessionId, args }) => {
        const output = await findWorkspacePaths(config.workspaceRoot, args);

        return {
          ok: output.ok,
          sessionId,
          command: 'find-path',
          output,
          ...(output.ok ? {} : { error: output.error ?? 'Path search failed.' }),
        };
      },
    },
    'list-dir': {
      description: 'List files and folders within a workspace directory on this machine.',
      approvalRequired: false,
      run: async ({ sessionId, args }) => ({
        ok: true,
        sessionId,
        command: 'list-dir',
        output: await listWorkspaceDirectory(config.workspaceRoot, args),
      }),
    },
    'read-file': {
      description: 'Read a UTF-8 file from the workspace on this machine.',
      approvalRequired: false,
      run: async ({ sessionId, args }) => ({
        ok: true,
        sessionId,
        command: 'read-file',
        output: await readWorkspaceFile(config.workspaceRoot, args),
      }),
    },
    search: {
      description: 'Search workspace text on this machine with ripgrep.',
      approvalRequired: false,
      run: async ({ sessionId, args }) => {
        const output = await searchWorkspace(config.workspaceRoot, args);

        return {
          ok: output.ok,
          sessionId,
          command: 'search',
          output,
          ...(output.ok ? {} : { error: output.error ?? 'Search failed.' }),
        };
      },
    },
    'session-summary': {
      description: 'Summarize the current or selected session for fast Quest reorientation.',
      approvalRequired: false,
      run: async ({ sessionId, args }) => {
        const targetSessionId = normalizeSessionId(args?.sessionId) || sessionId;
        const session = sessionStore.get(targetSessionId);

        if (!session) {
          return {
            ok: false,
            sessionId,
            command: 'session-summary',
            error: `Unknown session: ${targetSessionId}`,
          };
        }

        return {
          ok: true,
          sessionId,
          command: 'session-summary',
          output: summarizeSession(session),
        };
      },
    },
    plan: {
      description: 'Return the current Arissa v1 roadmap summary.',
      approvalRequired: false,
      run: async ({ sessionId }) => ({
        ok: true,
        sessionId,
        command: 'plan',
        output: {
          summary:
            'V1 focuses on a proxy-first Quest client, a local bridge, handshake-backed session state, safe command routing, pluggable AI providers, and immersive response rendering.',
          nextMilestones: [
            'Integrate real transcription and assistant providers',
            'Harden the dedicated Quest proxy path and secure-origin deployment flow',
            'Add richer workspace-aware adapters beyond git and package test scripts',
            'Add summarized log and failure-follow-up commands',
          ],
        },
      }),
    },
    'quest-status': {
      description: 'Inspect the connected Meta Quest device through the local ADB bridge.',
      approvalRequired: false,
      run: async ({ sessionId }) => ({
        ok: true,
        sessionId,
        command: 'quest-status',
        output: await getQuestDeviceStatus(config),
      }),
    },
    'quest-files': {
      description: 'List files on the connected Meta Quest device through ADB.',
      approvalRequired: false,
      run: async ({ sessionId, args }) => {
        const output = await listQuestFiles(config, args);

        return {
          ok: output.ok,
          sessionId,
          command: 'quest-files',
          output,
          ...(output.ok ? {} : { error: output.error ?? 'Quest file listing failed.' }),
        };
      },
    },
    'https-status': {
      description: 'Inspect private HTTPS readiness through the local Tailscale CLI.',
      approvalRequired: false,
      run: async ({ sessionId }) => ({
        ok: true,
        sessionId,
        command: 'https-status',
        output: await getHttpsTunnelStatus(config.port),
      }),
    },
    'https-publish': {
      description: 'Publish the bridge on a private HTTPS Tailscale URL.',
      approvalRequired: true,
      approvalMessage: 'Publishing the bridge changes local Tailscale serve configuration.',
      run: async ({ sessionId }) => ({
        ok: true,
        sessionId,
        command: 'https-publish',
        output: await publishHttpsTunnel(config.port),
      }),
    },
    'git-status': {
      description: 'Inspect git state for the workspace root or a selected project.',
      approvalRequired: false,
      run: async ({ sessionId, args }) => ({
        ok: true,
        sessionId,
        command: 'git-status',
        output: await getGitStatus(config.workspaceRoot, args),
      }),
    },
    'run-tests': {
      description: 'Run the workspace package test script for the selected project.',
      approvalRequired: true,
      approvalMessage: 'Running tests can execute arbitrary project-defined scripts.',
      run: async ({ sessionId, args }) => {
        const output = await runWorkspaceTests(config.workspaceRoot, args);

        return {
          ok: output.ok,
          sessionId,
          command: 'run-tests',
          output,
          ...(output.ok ? {} : { error: output.error ?? 'Test run failed.' }),
        };
      },
    },
  };

  return {
    async execute(input = {}) {
      return executeCommand(input);
    },

    async executeVoice(input = {}) {
      const source = normalizeSource(input.source);
      const sessionId = sessionStore.ensureSession(input.sessionId, source);

      try {
        const transcription = transcriptionProvider.transcribe(input);
        if (!transcription?.ok) {
          const error = transcription?.error ?? 'Transcript text is required for voice intake.';
          sessionStore.record(sessionId, {
            type: 'voice.failed',
            source,
            error,
          });
          return {
            ok: false,
            sessionId,
            error,
          };
        }

        sessionStore.record(sessionId, {
          type: 'voice.received',
          source,
          transcript: transcription.transcript,
          confidence: transcription.confidence,
          transcriptionSource: transcription.source,
        });

        const voiceIntent = assistantProvider.resolveCommand(
          transcription.transcript,
          listCommandMetas(),
        );

        if (!voiceIntent?.command) {
          const error = `Unrecognized voice command: ${transcription.transcript}`;
          sessionStore.record(sessionId, {
            type: 'voice.unrecognized',
            source,
            transcript: transcription.transcript,
            availableCommands: listCommandMetas(),
            error,
          });
          return {
            ok: false,
            sessionId,
            error,
            transcript: transcription.transcript,
            availableCommands: listCommandMetas(),
          };
        }

        sessionStore.record(sessionId, {
          type: 'voice.command.resolved',
          source,
          transcript: transcription.transcript,
          command: voiceIntent.command,
          args: voiceIntent.args,
          matchedText: voiceIntent.matchedText,
          strategy: voiceIntent.strategy,
          requiresApproval: voiceIntent.requiresApproval,
        });

        const result = await executeCommand({
          ...input,
          sessionId,
          source,
          command: voiceIntent.command,
          args: voiceIntent.args,
          approvalToken: input.approvalToken,
          approvalNonce: input.approvalNonce,
        });

        sessionStore.record(sessionId, {
          type: result.approvalRequired
            ? 'voice.awaiting_approval'
            : result.ok
              ? 'voice.completed'
              : 'voice.failed',
          source,
          transcript: transcription.transcript,
          command: voiceIntent.command,
          args: voiceIntent.args,
          result: sanitizeApprovalResult(result),
        });

        return {
          ...result,
          transcript: transcription.transcript,
          voice: voiceIntent,
        };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown voice command error';
        sessionStore.record(sessionId, {
          type: 'voice.failed',
          source,
          error: message,
        });
        return {
          ok: false,
          sessionId,
          error: message,
        };
      }
    },

    async executeCommand(input = {}) {
      return executeCommand(input);
    },

    listCommands() {
      return listCommandMetas();
    },
    getProviderStatus,
  };

  async function executeCommand(input = {}) {
    const source = input.source ?? 'unknown';
    const sessionId = sessionStore.ensureSession(input.sessionId, source);
    const commandName = normalizeCommandName(input.command);
    const args = input.args ?? {};

    if (!commandName) {
      const error = 'Command is required.';
      sessionStore.record(sessionId, {
        type: 'command.failed',
        command: null,
        source,
        error,
      });
      return {
        ok: false,
        sessionId,
        error,
      };
    }

    const command = commands[commandName];
    if (!command) {
      const error = `Unknown command: ${commandName}`;
      sessionStore.record(sessionId, {
        type: 'command.failed',
        command: commandName,
        source,
        error,
        availableCommands: Object.keys(commands),
      });
      return {
        ok: false,
        sessionId,
        error,
        availableCommands: Object.keys(commands),
      };
    }

    if (command.approvalRequired) {
      const approvalToken = normalizeApprovalToken(
        input.approvalToken ?? input.approvalNonce ?? input.approvalChallenge,
      );
      const approvalDecision = resolveApproval({
        sessionId,
        source,
        commandName,
        args,
        command,
        approvalToken,
      });

      if (!approvalDecision.approved) {
        sessionStore.record(sessionId, {
          type: 'command.awaiting_approval',
          command: commandName,
          source,
          args,
          result: sanitizeApprovalResult(approvalDecision.result),
        });
        return approvalDecision.result;
      }
    }

    sessionStore.record(sessionId, {
      type: 'command.started',
      command: commandName,
      source,
      args,
    });

    try {
      const result = await command.run({
        sessionId,
        source,
        args,
      });

      sessionStore.record(sessionId, {
        type: result?.ok === false ? 'command.failed' : 'command.completed',
        command: commandName,
        source,
        result,
      });

      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown command error';
      sessionStore.record(sessionId, {
        type: 'command.failed',
        command: commandName,
        source,
        error: message,
      });
      return {
        ok: false,
        sessionId,
        command: commandName,
        error: message,
      };
    }
  }

  function getProviderStatus() {
    return {
      assistant: assistantProvider.describe(),
      transcription: transcriptionProvider.describe(),
    };
  }

  function listCommandMetas() {
    return Object.entries(commands).map(([name, meta]) => ({
      name,
      description: meta.description,
      approvalRequired: meta.approvalRequired,
    }));
  }

  function resolveApproval({
    sessionId,
    source,
    commandName,
    args,
    command,
    approvalToken,
  }) {
    const normalizedArgs = cloneValue(args ?? {});
    const argsFingerprint = fingerprintApprovalArgs(normalizedArgs);
    const pendingApproval = sessionStore.getPendingApproval(sessionId);
    const pendingMatches = Boolean(
      pendingApproval
      && pendingApproval.command === commandName
      && pendingApproval.fingerprint === argsFingerprint
    );

    if (approvalToken && pendingMatches && pendingApproval.token === approvalToken) {
      sessionStore.consumePendingApproval(sessionId, approvalToken);
      return { approved: true };
    }

    if (pendingMatches && pendingApproval) {
      return {
        approved: false,
        result: buildApprovalRequiredResult({
          sessionId,
          commandName,
          command,
          pendingApproval,
        }),
      };
    }

    const pendingApprovalRequest = {
      token: crypto.randomUUID(),
      command: commandName,
      source,
      requestedAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + APPROVAL_TOKEN_TTL_MS).toISOString(),
      args: normalizedArgs,
      fingerprint: argsFingerprint,
    };

    sessionStore.setPendingApproval(sessionId, pendingApprovalRequest);

    return {
      approved: false,
      result: buildApprovalRequiredResult({
        sessionId,
        commandName,
        command,
        pendingApproval: pendingApprovalRequest,
      }),
    };
  }

  function buildApprovalRequiredResult({
    sessionId,
    commandName,
    command,
    pendingApproval,
  }) {
    return {
      ok: false,
      sessionId,
      command: commandName,
      error: `Approval required for ${commandName}.`,
      approvalRequired: true,
      approvalPending: true,
      approvalMessage:
        command.approvalMessage
        ?? 'Approve the pending action, then resend with the approval token supplied by the bridge.',
      approvalToken: pendingApproval.token,
      approvalNonce: pendingApproval.token,
      approvalExpiresAt: pendingApproval.expiresAt,
    };
  }

  function sanitizeApprovalResult(result) {
    if (!result || typeof result !== 'object' || Array.isArray(result)) {
      return result;
    }

    const sanitized = cloneValue(result);
    delete sanitized.approvalToken;
    delete sanitized.approvalNonce;
    return sanitized;
  }

  function normalizeApprovalToken(value) {
    return normalizeOptionalString(value);
  }

  function fingerprintApprovalArgs(value) {
    return JSON.stringify(normalizeComparableValue(value));
  }

  function normalizeComparableValue(value) {
    if (Array.isArray(value)) {
      return value.map((entry) => normalizeComparableValue(entry));
    }

    if (value && typeof value === 'object') {
      return Object.keys(value)
        .sort()
        .reduce((accumulator, key) => {
          accumulator[key] = normalizeComparableValue(value[key]);
          return accumulator;
        }, {});
    }

    return value;
  }

  function summarizeSession(session) {
    const eventTypes = new Map();
    const commandCounts = new Map();
    const recentEvents = session.events.slice(-5).map((event) => ({
      type: event.type ?? 'session.event',
      command: event.command ?? null,
      error: event.error ?? null,
      recordedAt: event.recordedAt ?? null,
      source: event.source ?? null,
    }));

    for (const event of session.events) {
      if (event.type) {
        eventTypes.set(event.type, (eventTypes.get(event.type) ?? 0) + 1);
      }

      if (event.command) {
        commandCounts.set(event.command, (commandCounts.get(event.command) ?? 0) + 1);
      }
    }

    return {
      sessionId: session.sessionId,
      source: session.source,
      status: session.status,
      deviceId: session.deviceId,
      deviceLabel: session.deviceLabel,
      capabilities: session.capabilities,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      lastSeenAt: session.lastSeenAt,
      eventCount: session.eventCount,
      lastEventType: session.lastEventType,
      lastEventAt: session.lastEventAt,
      eventTypes: Object.fromEntries(eventTypes),
      commandCounts: Object.fromEntries(commandCounts),
      recentEvents,
    };
  }
}

function cloneValue(value) {
  if (value === undefined) {
    return undefined;
  }

  return typeof structuredClone === 'function'
    ? structuredClone(value)
    : JSON.parse(JSON.stringify(value));
}

function normalizeCommandName(value) {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim().toLowerCase();
}

function normalizeSessionId(value) {
  if (typeof value !== 'string') {
    return '';
  }

  return value.trim();
}

function normalizeSource(value) {
  if (typeof value !== 'string') {
    return 'unknown';
  }

  const trimmed = value.trim();
  return trimmed || 'unknown';
}

function normalizeOptionalString(value) {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed || undefined;
}
