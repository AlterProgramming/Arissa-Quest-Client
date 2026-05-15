import path from 'node:path';
import { readdir, readFile, stat } from 'node:fs/promises';
import { runLocalCommand, truncateOutput } from './processAdapter.js';
import {
  readPackageManifest,
  isSkipworthyContainmentError,
  resolveCanonicalExistingPathWithinRoot,
  resolveWorkspaceTarget,
} from './workspaceAdapter.js';

export async function listWorkspaceDirectory(workspaceRoot, input = {}) {
  const workspace = await resolveWorkspaceTarget(workspaceRoot, input);
  const maxEntries = normalizeEntryLimit(input.limit, 200);
  const entries = await readdir(workspace.targetPath, { withFileTypes: true });

  const listed = (await Promise.all(
    entries
      .sort((left, right) => left.name.localeCompare(right.name))
      .slice(0, maxEntries)
      .map(async (entry) => {
        try {
          const entryPath = path.join(workspace.targetPath, entry.name);
          const canonicalEntryPath = await resolveCanonicalExistingPathWithinRoot(
            workspace.workspaceRoot,
            entryPath,
          );

          if (!canonicalEntryPath) {
            return null;
          }

          const entryStats = await stat(canonicalEntryPath);

          return {
            name: entry.name,
            path: relativeDisplayPath(workspace.workspaceRoot, canonicalEntryPath),
            type: entryStats.isDirectory() ? 'directory' : 'file',
            size: entryStats.isDirectory() ? null : entryStats.size,
            modifiedAt: entryStats.mtime.toISOString(),
          };
        } catch (error) {
          if (isSkipworthyContainmentError(error)) {
            return null;
          }

          throw error;
        }
      }),
  )).filter((entry) => entry !== null);

  return {
    workspace,
    count: listed.length,
    truncated: entries.length > listed.length,
    entries: listed,
  };
}

export async function readWorkspaceFile(workspaceRoot, input = {}) {
  const target = await resolveWorkspaceFile(workspaceRoot, input);
  const raw = await readFile(target.targetPath, 'utf8');
  const range = normalizeLineRange(input, raw);
  const lines = raw.split(/\r?\n/);
  const slice = lines.slice(range.startLine - 1, range.endLine);

  return {
    workspace: target.workspace,
    file: {
      path: relativeDisplayPath(target.workspace.workspaceRoot, target.targetPath),
      absolutePath: target.targetPath,
      encoding: 'utf8',
      totalLines: lines.length,
      startLine: range.startLine,
      endLine: range.endLine,
      truncated: range.endLine < lines.length,
    },
    content: slice.join('\n'),
  };
}

export async function searchWorkspace(workspaceRoot, input = {}) {
  const workspace = await resolveWorkspaceTarget(workspaceRoot, input);
  const pattern = normalizeSearchPattern(input.pattern);
  const maxMatches = normalizeEntryLimit(input.limit, 200);
  const args = [
    '--line-number',
    '--with-filename',
    '--color',
    'never',
    '--max-count',
    String(maxMatches),
    pattern,
    workspace.targetPath,
  ];

  const result = await runLocalCommand('rg', args, {
    cwd: workspace.targetPath,
    timeoutMs: normalizeTimeout(input.timeoutMs),
    rejectOnError: false,
    maxBuffer: 4 * 1024 * 1024,
  });

  if (result.exitCode !== 0 && result.exitCode !== 1) {
    return {
      ok: false,
      workspace,
      pattern,
      error: result.stderr.trim() || result.stdout.trim() || 'Search failed.',
    };
  }

  const matches = (await Promise.all(
    String(result.stdout ?? '')
      .split(/\r?\n/)
      .filter(Boolean)
      .map(async (line) => {
        try {
          return await parseRipgrepLine(workspace.workspaceRoot, workspace.targetPath, line);
        } catch (error) {
          if (isSkipworthyContainmentError(error)) {
            return null;
          }

          throw error;
        }
      }),
  )).filter((entry) => entry !== null);

  return {
    ok: true,
    workspace,
    pattern,
    count: matches.length,
    truncated: matches.length >= maxMatches,
    matches,
    stderr: truncateOutput(result.stderr, 8_000),
  };
}

export async function inspectWorkspacePath(workspaceRoot, input = {}) {
  const target = await resolveWorkspacePath(workspaceRoot, input);

  if (target.type === 'directory') {
    return inspectWorkspaceDirectory(target, input);
  }

  return inspectWorkspaceFile(target, input);
}

export async function summarizeWorkspaceTarget(workspaceRoot, input = {}) {
  const workspace = await resolveWorkspaceTarget(workspaceRoot, input);
  const manifestData = await readPackageManifest(workspace.targetPath);
  const listing = await listWorkspaceDirectory(workspaceRoot, {
    ...input,
    project: workspace.requestedProject ?? undefined,
    path: workspace.requestedPath ?? undefined,
    limit: normalizeEntryLimit(input.limit, 12),
  });

  return {
    workspace,
    packageManifest: manifestData
      ? {
          path: relativeDisplayPath(workspace.workspaceRoot, manifestData.manifestPath),
          name: manifestData.manifest.name ?? null,
          version: manifestData.manifest.version ?? null,
          type: manifestData.manifest.type ?? null,
          private: Boolean(manifestData.manifest.private),
          scripts: Object.keys(manifestData.manifest.scripts ?? {}).sort(),
          hasTestScript: typeof manifestData.manifest.scripts?.test === 'string',
        }
      : null,
    entries: listing.entries,
    entryCount: listing.count,
    truncated: listing.truncated,
    markers: {
      hasReadme: listing.entries.some((entry) => /^readme/i.test(entry.name)),
      hasSrcDir: listing.entries.some((entry) => entry.type === 'directory' && entry.name === 'src'),
      hasTestsDir: listing.entries.some((entry) => entry.type === 'directory' && /^(test|tests)$/.test(entry.name)),
      hasPackageJson: listing.entries.some((entry) => entry.type === 'file' && entry.name === 'package.json'),
    },
  };
}

export async function summarizeWorkspaceOverview(workspaceRoot, input = {}) {
  const workspace = await resolveWorkspaceTarget(workspaceRoot, input);
  const [directory, manifestInfo] = await Promise.all([
    listWorkspaceDirectory(workspaceRoot, {
      project: input.project,
      path: input.path,
      limit: input.limit,
    }),
    readPackageManifest(workspace.targetPath),
  ]);

  return {
    workspace: directory.workspace,
    target: {
      path: workspace.targetPath,
      displayName: workspace.displayName,
    },
    directory,
    packageManifest: manifestInfo
      ? summarizePackageManifest(manifestInfo.manifest, manifestInfo.manifestPath)
      : null,
  };
}

export async function findWorkspacePaths(workspaceRoot, input = {}) {
  const workspace = await resolveWorkspaceTarget(workspaceRoot, input);
  const query = normalizeSearchPattern(input.query ?? input.pattern ?? input.path);
  const maxMatches = normalizeEntryLimit(input.limit, 100);
  const result = await runLocalCommand('rg', ['--files', workspace.targetPath], {
    cwd: workspace.targetPath,
    timeoutMs: normalizeTimeout(input.timeoutMs),
    rejectOnError: false,
    maxBuffer: 4 * 1024 * 1024,
  });

  if (result.exitCode !== 0 && result.exitCode !== 1) {
    return {
      ok: false,
      workspace,
      query,
      error: result.stderr.trim() || result.stdout.trim() || 'Path search failed.',
    };
  }

  const matches = (await Promise.all(
    String(result.stdout ?? '')
      .split(/\r?\n/)
      .filter(Boolean)
      .map(async (line) => {
        try {
          const candidatePath = path.resolve(workspace.targetPath, line);
          const canonicalCandidatePath = await resolveCanonicalExistingPathWithinRoot(
            workspace.workspaceRoot,
            candidatePath,
          );

          if (!canonicalCandidatePath) {
            return null;
          }

          const displayPath = relativeDisplayPath(workspace.workspaceRoot, canonicalCandidatePath);
          if (!displayPath.toLowerCase().includes(query.toLowerCase())) {
            return null;
          }

          return displayPath;
        } catch (error) {
          if (isSkipworthyContainmentError(error)) {
            return null;
          }

          throw error;
        }
      }),
  ))
    .filter((candidate) => candidate !== null)
    .sort((left, right) => rankPathMatch(left, query) - rankPathMatch(right, query) || left.localeCompare(right))
    .slice(0, maxMatches)
    .map((candidate) => ({
      path: candidate,
      name: path.basename(candidate),
    }));

  return {
    ok: true,
    workspace,
    query,
    count: matches.length,
    truncated: matches.length >= maxMatches,
    matches,
    stderr: truncateOutput(result.stderr, 8_000),
  };
}

async function resolveWorkspaceFile(workspaceRoot, input) {
  const filePath = normalizeRequiredFilePath(input.path);
  const workspace = await resolveWorkspaceTarget(workspaceRoot, {
    project: input.project,
    path: input.basePath,
  });
  const targetPath = path.resolve(workspace.targetPath, filePath);
  const canonicalTargetPath = await resolveCanonicalExistingPathWithinRoot(
    workspace.workspaceRoot,
    targetPath,
  );

  if (!canonicalTargetPath) {
    throw new Error(`Workspace target does not exist: ${targetPath}`);
  }

  const targetStats = await stat(canonicalTargetPath);
  if (!targetStats.isFile()) {
    throw new Error(`Workspace target must be a file: ${canonicalTargetPath}`);
  }

  return {
    workspace,
    targetPath: canonicalTargetPath,
  };
}

async function resolveWorkspacePath(workspaceRoot, input) {
  const pathText = normalizeRequiredFilePath(input.path);
  const workspace = await resolveWorkspaceTarget(workspaceRoot, {
    project: input.project,
    path: input.basePath,
  });
  const targetPath = path.resolve(workspace.targetPath, pathText);
  const canonicalTargetPath = await resolveCanonicalExistingPathWithinRoot(
    workspace.workspaceRoot,
    targetPath,
  );

  if (!canonicalTargetPath) {
    throw new Error(`Path must stay within ${workspace.workspaceRoot}.`);
  }

  const targetStats = await stat(canonicalTargetPath);

  return {
    workspace,
    targetPath: canonicalTargetPath,
    targetStats,
    type: targetStats.isDirectory() ? 'directory' : 'file',
  };
}

async function inspectWorkspaceDirectory(target, input) {
  const entries = await readdir(target.targetPath, { withFileTypes: true });
  const maxEntries = normalizeEntryLimit(input.limit, 60);
  const listed = (await Promise.all(
    entries
      .sort((left, right) => left.name.localeCompare(right.name))
      .slice(0, maxEntries)
      .map(async (entry) => {
        try {
          const entryPath = path.join(target.targetPath, entry.name);
          const canonicalEntryPath = await resolveCanonicalExistingPathWithinRoot(
            target.workspace.workspaceRoot,
            entryPath,
          );

          if (!canonicalEntryPath) {
            return null;
          }

          const entryStats = await stat(canonicalEntryPath);

          return {
            name: entry.name,
            path: relativeDisplayPath(target.workspace.workspaceRoot, canonicalEntryPath),
            type: entryStats.isDirectory() ? 'directory' : 'file',
            size: entryStats.isDirectory() ? null : entryStats.size,
            modifiedAt: entryStats.mtime.toISOString(),
          };
        } catch (error) {
          if (isSkipworthyContainmentError(error)) {
            return null;
          }

          throw error;
        }
      }),
  )).filter((entry) => entry !== null);

  return {
    workspace: target.workspace,
    target: {
      path: relativeDisplayPath(target.workspace.workspaceRoot, target.targetPath),
      absolutePath: target.targetPath,
      type: 'directory',
      modifiedAt: target.targetStats.mtime.toISOString(),
    },
    count: listed.length,
    truncated: entries.length > listed.length,
    entries: listed,
  };
}

async function inspectWorkspaceFile(target, input) {
  const raw = await readFile(target.targetPath, 'utf8');
  const range = normalizeLineRange(input, raw);
  const lines = raw.split(/\r?\n/);
  const slice = lines.slice(range.startLine - 1, range.endLine);

  return {
    workspace: target.workspace,
    target: {
      path: relativeDisplayPath(target.workspace.workspaceRoot, target.targetPath),
      absolutePath: target.targetPath,
      type: 'file',
      encoding: 'utf8',
      totalLines: lines.length,
      size: target.targetStats.size,
      modifiedAt: target.targetStats.mtime.toISOString(),
      startLine: range.startLine,
      endLine: range.endLine,
      truncated: range.endLine < lines.length,
    },
    content: slice.join('\n'),
  };
}

async function parseRipgrepLine(workspaceRoot, workspaceBasePath, line) {
  const match = line.match(/^(.*?):(\d+):(.*)$/);
  if (!match) {
    return null;
  }

  const candidatePath = path.isAbsolute(match[1])
    ? match[1]
    : path.resolve(workspaceBasePath, match[1]);
  const canonicalPath = await resolveCanonicalExistingPathWithinRoot(workspaceRoot, candidatePath);
  if (!canonicalPath) {
    return null;
  }

  return {
    path: relativeDisplayPath(workspaceRoot, canonicalPath),
    line: Number.parseInt(match[2], 10),
    preview: match[3],
  };
}

function relativeDisplayPath(workspaceRoot, targetPath) {
  const relativePath = path.relative(workspaceRoot, targetPath);
  return relativePath && relativePath !== '.' ? relativePath : path.basename(targetPath);
}

function normalizeRequiredFilePath(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('A relative file path is required.');
  }

  return value.trim();
}

function normalizeSearchPattern(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('A search pattern is required.');
  }

  return value.trim();
}

function normalizeOptionalString(value) {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed || undefined;
}

function summarizePackageManifest(manifest, manifestPath) {
  const scripts = manifest?.scripts && typeof manifest.scripts === 'object'
    ? Object.keys(manifest.scripts).sort()
    : [];

  return {
    manifestPath,
    name: normalizeOptionalString(manifest?.name) ?? null,
    version: normalizeOptionalString(manifest?.version) ?? null,
    private: typeof manifest?.private === 'boolean' ? manifest.private : null,
    type: normalizeOptionalString(manifest?.type) ?? null,
    main: normalizeOptionalString(manifest?.main) ?? null,
    scripts,
    dependencyCounts: {
      dependencies: countObjectKeys(manifest?.dependencies),
      devDependencies: countObjectKeys(manifest?.devDependencies),
      peerDependencies: countObjectKeys(manifest?.peerDependencies),
    },
  };
}

function countObjectKeys(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return 0;
  }

  return Object.keys(value).length;
}

function rankPathMatch(candidate, query) {
  const normalizedCandidate = candidate.toLowerCase();
  const normalizedQuery = query.toLowerCase();
  const baseName = path.basename(candidate).toLowerCase();

  if (baseName === normalizedQuery) {
    return 0;
  }

  if (baseName.startsWith(normalizedQuery)) {
    return 1;
  }

  if (normalizedCandidate.includes(`${path.sep}${normalizedQuery}`) || normalizedCandidate.includes(normalizedQuery)) {
    return 2;
  }

  return 3;
}

function normalizeLineRange(input, raw) {
  const totalLines = raw.split(/\r?\n/).length;
  const startLine = normalizePositiveInteger(input.startLine, 1);
  const defaultLineSpan = 120;
  const requestedEndLine = normalizePositiveInteger(input.endLine, startLine + defaultLineSpan - 1);
  const endLine = Math.min(Math.max(requestedEndLine, startLine), totalLines);

  return {
    startLine: Math.min(startLine, totalLines),
    endLine,
  };
}

function normalizeEntryLimit(value, maximum) {
  const parsed = Number.parseInt(String(value ?? 60), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return Math.min(60, maximum);
  }

  return Math.min(parsed, maximum);
}

function normalizePositiveInteger(value, fallback) {
  const parsed = Number.parseInt(String(value ?? fallback), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }

  return parsed;
}

function normalizeTimeout(value) {
  const parsed = Number.parseInt(String(value ?? 20_000), 10);
  if (!Number.isFinite(parsed) || parsed < 5_000) {
    return 20_000;
  }

  return Math.min(parsed, 120_000);
}
