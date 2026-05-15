import path from 'node:path';
import { readdir, readFile, realpath, stat } from 'node:fs/promises';

export async function listWorkspaceProjects(workspaceRoot, limit = 12) {
  const resolvedWorkspaceRoot = await resolveCanonicalWorkspaceRoot(workspaceRoot);
  const entries = await readdir(resolvedWorkspaceRoot, { withFileTypes: true });
  const directories = await Promise.all(
    entries.map(async (entry) => {
      if (!entry.isDirectory() && !entry.isSymbolicLink()) {
        return null;
      }

      const candidatePath = path.join(resolvedWorkspaceRoot, entry.name);
      try {
        const canonicalCandidatePath = await resolveCanonicalExistingPathWithinRoot(
          resolvedWorkspaceRoot,
          candidatePath,
        );

        if (!canonicalCandidatePath) {
          return null;
        }

        const candidateStats = await stat(canonicalCandidatePath);
        return candidateStats.isDirectory() ? entry.name : null;
      } catch (error) {
        if (isSkipworthyContainmentError(error)) {
          return null;
        }

        throw error;
      }
    }),
  );

  return directories
    .filter((entry) => typeof entry === 'string' && entry.length > 0 && !entry.startsWith('.'))
    .sort((left, right) => left.localeCompare(right))
    .slice(0, normalizeLimit(limit));
}

export async function resolveWorkspaceTarget(workspaceRoot, input = {}) {
  const resolvedWorkspaceRoot = await resolveCanonicalWorkspaceRoot(workspaceRoot);
  const requestedProject = normalizeOptionalString(input.project);
  const requestedPath = normalizeOptionalString(input.path);

  let targetPath = resolvedWorkspaceRoot;
  if (requestedProject) {
    targetPath = path.resolve(resolvedWorkspaceRoot, requestedProject);
  } else if (requestedPath) {
    targetPath = path.resolve(resolvedWorkspaceRoot, requestedPath);
  }

  const canonicalTargetPath = await resolveCanonicalExistingPathWithinRoot(
    resolvedWorkspaceRoot,
    targetPath,
  );

  if (!canonicalTargetPath) {
    throw new Error(`Workspace target does not exist: ${targetPath}`);
  }

  const targetStats = await stat(canonicalTargetPath);
  if (!targetStats.isDirectory()) {
    throw new Error(`Workspace target must be a directory: ${canonicalTargetPath}`);
  }

  const relativePath = path.relative(resolvedWorkspaceRoot, canonicalTargetPath);

  return {
    workspaceRoot: resolvedWorkspaceRoot,
    requestedProject: requestedProject ?? null,
    requestedPath: requestedPath ?? null,
    targetPath: canonicalTargetPath,
    displayName: relativePath && relativePath !== '.' ? relativePath : path.basename(canonicalTargetPath),
  };
}

export async function readPackageManifest(targetPath) {
  const canonicalTargetPath = await resolveCanonicalExistingPath(targetPath);
  if (!canonicalTargetPath) {
    return null;
  }

  const manifestPath = path.join(canonicalTargetPath, 'package.json');
  const canonicalManifestPath = await resolveCanonicalExistingPathWithinRoot(
    canonicalTargetPath,
    manifestPath,
  );

  if (!canonicalManifestPath) {
    return null;
  }

  try {
    const raw = await readFile(canonicalManifestPath, 'utf8');
    return {
      manifestPath: canonicalManifestPath,
      manifest: JSON.parse(raw),
    };
  } catch (error) {
    if (error?.code === 'ENOENT') {
      return null;
    }

    if (error instanceof SyntaxError) {
      throw new Error(`Invalid package.json in ${canonicalTargetPath}: ${error.message}`);
    }

    throw error;
  }
}

export async function resolveCanonicalWorkspaceRoot(workspaceRoot) {
  const resolvedWorkspaceRoot = path.resolve(workspaceRoot);
  const canonicalWorkspaceRoot = await resolveCanonicalExistingPath(resolvedWorkspaceRoot);

  if (!canonicalWorkspaceRoot) {
    throw new Error(`Workspace root does not exist: ${resolvedWorkspaceRoot}`);
  }

  const rootStats = await stat(canonicalWorkspaceRoot);
  if (!rootStats.isDirectory()) {
    throw new Error(`Workspace root must be a directory: ${canonicalWorkspaceRoot}`);
  }

  return canonicalWorkspaceRoot;
}

export async function resolveCanonicalExistingPathWithinRoot(rootPath, candidatePath) {
  const canonicalCandidatePath = await resolveCanonicalExistingPath(candidatePath);

  if (!canonicalCandidatePath) {
    return null;
  }

  if (!isPathWithinRoot(rootPath, canonicalCandidatePath)) {
    throw new Error(`Workspace target must stay within ${rootPath}.`);
  }

  return canonicalCandidatePath;
}

async function resolveCanonicalExistingPath(candidatePath) {
  try {
    return await realpath(candidatePath);
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') {
      return null;
    }

    throw error;
  }
}

function isPathWithinRoot(rootPath, candidatePath) {
  const relativePath = path.relative(rootPath, candidatePath);
  return relativePath === '' || (!relativePath.startsWith('..') && !path.isAbsolute(relativePath));
}

export function isSkipworthyContainmentError(error) {
  return Boolean(
    error
    && typeof error === 'object'
    && 'message' in error
    && typeof error.message === 'string'
    && /must stay within/i.test(error.message),
  );
}

function normalizeLimit(limit) {
  const parsed = Number.parseInt(String(limit ?? 12), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return 12;
  }

  return Math.min(parsed, 100);
}

function normalizeOptionalString(value) {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed || undefined;
}
